import { getIdentity, sign, trustedPeers, verify } from './identity';
import { envelope, MAX_MESSAGE, VERSION, wire, type Packet, type Profile } from './protocol';
import { decodeSignal, encodeSignal, sha256, type Signal } from './signaling';
import { WebRTCTransport } from './transport';

type Phase = 'Idle' | 'Creating offer' | 'Waiting for guest' | 'Scanning offer' | 'Creating answer' |
    'Waiting for host' | 'Connecting' | 'Verifying' | 'Connected' | 'Reconnecting' | 'Disconnected' | 'Failed' | 'Closed';

interface ConnectionView {
    phase: Phase;
    role?: 'host' | 'guest';
    profile?: Profile;
    peer?: Profile;
    signal?: string;
    latency?: number;
    connectedAt?: number;
    verificationCode?: string;
    candidatePair?: string;
    error?: string;
    messages: { owner: string; text: string }[];
    diagnostics: Record<string, unknown>;
}

const empty: ConnectionView = { phase: 'Idle', messages: [], diagnostics: {} };
type Identity = Awaited<ReturnType<typeof getIdentity>>;

class ConnectionManager {
    private view = empty;
    private listeners = new Set<() => void>();
    private subscribers = new Set<(packet: Packet) => void | Promise<void>>();
    private transport?: WebRTCTransport;
    private timer?: ReturnType<typeof setInterval>;
    private generation = 0;
    private identity?: Identity;
    private offer?: Signal;
    private answer?: Signal;
    private transcript?: string;
    private localNonce = '';
    private remote?: { profile: Profile; nonce: string };
    private verified = false;
    private acknowledged = false;
    private incoming = 0;
    private outgoing = 0;
    private recent = new Set<string>();
    private lastSeen = 0;
    private deadline = 0;
    private ping?: { token: string; start: number };
    private rate = { start: 0, count: 0 };
    private chatSent = 0;
    private chatReceived = 0;
    private queue = Promise.resolve();
    private queued = 0;

    getSnapshot = () => this.view;
    getServerSnapshot = () => empty;
    subscribe = (listener: () => void) => {
        this.listeners.add(listener);
        return () => { this.listeners.delete(listener); };
    };
    onPacket = (callback: (packet: Packet) => void | Promise<void>) => {
        this.subscribers.add(callback);
        return () => { this.subscribers.delete(callback); };
    };

    private update(change: Partial<ConnectionView> = {}) {
        this.view = {
            ...this.view, ...change,
            diagnostics: { ...this.transport?.diagnostics(), protocol: VERSION, sent: this.outgoing, received: this.incoming },
        };
        for (const listener of this.listeners) listener();
    }

    async loadProfile() {
        try {
            this.identity ??= await getIdentity();
            this.update({ profile: this.identity.profile });
        } catch {
            this.update({ error: 'LocalLink needs a secure context and access to local storage.' });
        }
    }

    private reset(phase: Phase, error?: string) {
        this.generation++;
        clearInterval(this.timer);
        const transport = this.transport;
        this.transport = undefined;
        transport?.close();
        this.offer = this.answer = undefined;
        this.transcript = undefined;
        this.remote = undefined;
        this.verified = this.acknowledged = false;
        this.incoming = this.outgoing = 0;
        this.recent.clear();
        this.deadline = this.lastSeen = 0;
        this.ping = undefined;
        this.chatSent = this.chatReceived = 0;
        this.rate = { start: 0, count: 0 };
        this.queue = Promise.resolve();
        this.queued = 0;
        this.view = { ...empty, profile: this.identity?.profile };
        this.update({ phase, error });
    }

    close() {
        if (this.view.phase === 'Connected') {
            try { this.send({ type: 'DISCONNECT' }); } catch { /* channel already lost */ }
        }
        this.reset('Closed');
    }

    prepareGuest() {
        this.reset('Scanning offer');
        this.update({ role: 'guest' });
    }

    private async begin(phase: Phase, role: ConnectionView['role'], run: (current: number) => Promise<void>) {
        this.reset(phase);
        this.update({ role });
        const current = this.generation;
        try {
            if (!isSecureContext || typeof RTCPeerConnection === 'undefined' || !globalThis.crypto?.subtle) {
                throw new Error('LocalLink requires a secure context, WebRTC and Web Crypto. Try a current browser or WebView.');
            }
            const identity = await getIdentity();
            if (current !== this.generation) return;
            this.identity = identity;
            this.update({ profile: identity.profile });
            this.localNonce = crypto.randomUUID();
            this.transport = new WebRTCTransport({
                open: () => this.enqueue(current, () => this.open()),
                message: raw => {
                    if (current !== this.generation) return;
                    if (typeof raw !== 'string' || raw.length > MAX_MESSAGE || this.queued >= 80) {
                        this.reset('Failed', 'The peer exceeded LocalLink message limits.');
                        return;
                    }
                    this.queued++;
                    this.enqueue(current, async () => {
                        try { await this.receive(raw, current); }
                        finally { if (current === this.generation) this.queued--; }
                    });
                },
                change: () => {
                    if (current !== this.generation) return;
                    const phase = this.view.phase;
                    if (this.transport?.diagnostics().peer === 'failed' &&
                        (phase === 'Connected' || phase === 'Reconnecting')) {
                        this.reset('Failed', 'WebRTC could not reach the peer. Check hotspot isolation, then pair again.');
                    } else if (this.transport?.diagnostics().peer === 'disconnected' && this.view.phase === 'Connected') {
                        this.update({ phase: 'Reconnecting', error: 'The local network was interrupted.' });
                    } else {
                        this.update();
                    }
                },
                close: () => {
                    if (current === this.generation) this.reset('Disconnected', 'The channel closed. Pair again to reconnect.');
                },
            });
            await run(current);
        } catch (error) {
            if (current === this.generation) this.reset('Failed', displayError(error));
        }
    }

    private enqueue(current: number, task: () => Promise<void>) {
        this.queue = this.queue.then(async () => {
            if (current === this.generation) await task();
        }).catch(error => {
            if (current === this.generation) this.reset('Failed', displayError(error));
        });
    }

    createOffer() {
        return this.begin('Creating offer', 'host', async current => {
            const offer = await this.transport!.offer();
            const signal = await encodeSignal(offer);
            if (current !== this.generation) return;
            this.offer = offer;
            this.deadline = offer.expires;
            this.update({ phase: 'Waiting for guest', signal });
            this.monitor();
        });
    }

    async submitSignal(text: string) {
        const current = this.generation;
        const signal = await decodeSignal(text);
        if (current !== this.generation) return;
        if (this.view.phase === 'Scanning offer' || this.view.phase === 'Failed') {
            if (signal.type !== 'offer') throw new Error('Scan or paste the host’s offer first.');
            await this.begin('Creating answer', 'guest', async session => {
                const answer = await this.transport!.answer(signal);
                const encoded = await encodeSignal(answer);
                const transcript = await sha256(JSON.stringify([signal.sdp, answer.sdp]));
                if (session !== this.generation) return;
                this.offer = signal;
                this.answer = answer;
                this.transcript = transcript;
                this.deadline = signal.expires;
                this.update({ phase: 'Waiting for host', signal: encoded });
                this.monitor();
            });
        } else {
            if (this.view.phase !== 'Waiting for guest' || !this.offer ||
                signal.type !== 'answer' || signal.session !== this.offer.session || signal.expires !== this.offer.expires) {
                throw new Error('This answer does not match the active host offer.');
            }
            const transcript = await sha256(JSON.stringify([this.offer.sdp, signal.sdp]));
            if (current !== this.generation) return;
            this.answer = signal;
            this.transcript = transcript;
            this.deadline = Date.now() + 40_000;
            this.update({ phase: 'Connecting', signal: undefined });
            try {
                await this.transport!.accept(signal);
            } catch {
                if (current === this.generation) this.reset('Failed', 'The browser rejected this answer. Start a new pairing.');
            }
        }
    }

    answerScanned() {
        if (this.view.role !== 'guest' || this.view.phase !== 'Waiting for host') return;
        this.deadline = Math.min(this.answer!.expires, Date.now() + 40_000);
        this.update({ phase: 'Connecting' });
    }

    private async open() {
        if (!this.offer || !this.answer || !this.transcript || !this.identity) throw new Error('Pairing was incomplete.');
        this.deadline = Date.now() + 15_000;
        this.update({ phase: 'Verifying', signal: undefined });
        this.send({ type: 'HELLO', profile: this.identity.profile, nonce: this.localNonce });
    }

    private proof(sender: Profile, nonce: string, recipient: Profile, recipientNonce: string) {
        return JSON.stringify([VERSION, this.offer!.session, this.transcript, sender, nonce, recipient, recipientNonce]);
    }

    send(packet: Packet) {
        const payload = wire.parse(packet);
        if (!this.transport || !this.identity || !this.offer) throw new Error('No active LocalLink pairing.');
        const sequence = this.outgoing + 1;
        this.transport.send(JSON.stringify({
            version: VERSION, connection: this.offer.session, session: this.offer.session,
            id: crypto.randomUUID(), sender: this.identity.profile.id, sequence, timestamp: Date.now(), payload,
        }));
        this.outgoing = sequence;
        this.update();
    }

    private async receive(raw: unknown, current: number) {
        const now = Date.now();
        if (now - this.rate.start >= 1000) this.rate = { start: now, count: 0 };
        if (++this.rate.count > 40 || typeof raw !== 'string' || raw.length > MAX_MESSAGE) {
            throw new Error('Peer exceeded the LocalLink message limits.');
        }
        const parsed = envelope.safeParse(JSON.parse(raw));
        if (!parsed.success) throw new Error('Invalid message or incompatible LocalLink version. Update both devices.');
        const message = parsed.data;
        if (message.session !== this.offer?.session || message.connection !== this.offer?.session ||
            (this.remote && message.sender !== this.remote.profile.id)) throw new Error('Message belongs to a different pairing or player.');
        if (message.sequence <= this.incoming || this.recent.has(message.id)) return;
        if (message.sequence !== this.incoming + 1) throw new Error('Message sequence is incomplete. Re-pair to recover.');
        this.incoming++;
        this.recent.add(message.id);
        if (this.recent.size > 128) this.recent.delete(this.recent.values().next().value!);
        this.lastSeen = Date.now();
        const payload = message.payload;

        if (payload.type === 'HELLO') {
            if (this.remote || payload.profile.id !== message.sender || payload.profile.id === this.identity!.profile.id) {
                throw new Error('Each device needs a different LocalLink identity.');
            }
            const trusted = trustedPeers().find(peer => peer.id === payload.profile.id);
            if (trusted && trusted.key !== payload.profile.key) {
                throw new Error('A remembered opponent’s key changed. Verify their identity before removing the old trust entry.');
            }
            this.remote = payload;
            const proof = await sign(this.identity!, this.proof(this.identity!.profile, this.localNonce, payload.profile, payload.nonce));
            if (current === this.generation) this.send({ type: 'AUTH_RESPONSE', proof });
        } else if (payload.type === 'AUTH_RESPONSE') {
            const remote = this.remote;
            if (!remote || this.verified || !await verify(remote.profile, payload.proof,
                this.proof(remote.profile, remote.nonce, this.identity!.profile, this.localNonce))) {
                throw new Error('Peer identity verification failed.');
            }
            if (current !== this.generation) return;
            this.verified = true;
            this.send({ type: 'HELLO_ACK' });
            this.confirm();
        } else if (payload.type === 'HELLO_ACK') {
            if (!this.remote || this.acknowledged) throw new Error('Unexpected handshake acknowledgement.');
            this.acknowledged = true;
            this.confirm();
        } else {
            if (this.view.phase !== 'Connected' && this.view.phase !== 'Reconnecting') {
                throw new Error('The peer sent data before authentication completed.');
            }
            if (this.view.phase === 'Reconnecting') this.update({ phase: 'Connected', error: undefined });
            if (payload.type === 'PING') this.send({ type: 'PONG', token: payload.token });
            else if (payload.type === 'PONG' && payload.token === this.ping?.token) {
                this.update({ latency: Math.round(performance.now() - this.ping.start) });
                this.ping = undefined;
            } else if (payload.type === 'DISCONNECT') {
                this.reset('Disconnected', 'The other player ended the connection.');
                return;
            } else if (payload.type === 'CHAT_MESSAGE' && now - this.chatReceived >= 450) {
                this.chatReceived = now;
                this.addMessage(this.remote!.profile.name, payload.text);
            }
            for (const receive of this.subscribers) await receive(payload);
        }
        if (current === this.generation) this.update();
    }

    private confirm() {
        if (this.verified && this.acknowledged) {
            this.deadline = 0;
            this.update({ phase: 'Connected', peer: this.remote!.profile, connectedAt: Date.now(),
                verificationCode: this.transcript!.slice(0, 6).toUpperCase() });
            const transport = this.transport;
            transport?.selectedPair().then(candidatePair => {
                if (this.transport === transport) this.update({ candidatePair });
            }).catch(() => { /* Browsers can restrict candidate stats. */ });
            this.testPeer();
        }
    }

    testPeer() {
        if (this.view.phase !== 'Connected' && this.view.phase !== 'Reconnecting') return;
        const token = crypto.randomUUID();
        this.ping = { token, start: performance.now() };
        this.send({ type: 'PING', token });
    }

    chat(text: string) {
        if (this.view.phase !== 'Connected') throw new Error('The other player is not connected.');
        if (Date.now() - this.chatSent < 500) throw new Error('Wait a moment before sending another message.');
        const clean = text.trim();
        this.send({ type: 'CHAT_MESSAGE', text: clean });
        this.chatSent = Date.now();
        this.addMessage('You', clean);
    }

    private addMessage(owner: string, text: string) {
        this.update({ messages: [...this.view.messages.slice(-39), { owner, text }] });
    }

    private monitor() {
        clearInterval(this.timer);
        this.timer = setInterval(() => {
            if (this.deadline && Date.now() > this.deadline) {
                this.reset('Failed', this.view.phase.startsWith('Waiting') ? 'Pairing expired. Create a fresh offer.' :
                    'The answer was exchanged, but the peer did not respond. Keep both screens open, check local network permissions, or try a shared Wi-Fi network.');
            } else if (this.view.phase === 'Connected' || this.view.phase === 'Reconnecting') {
                const elapsed = Date.now() - this.lastSeen;
                if (elapsed > 40_000) this.reset('Disconnected', 'The peer stopped responding. Re-pair to reconnect.');
                else {
                    if (elapsed > 14_000) this.update({ phase: 'Reconnecting', error: 'Waiting for the peer to respond.' });
                    try { this.testPeer(); } catch { /* wait for the channel or heartbeat deadline */ }
                }
            }
        }, 3500);
    }
}

export const connection = new ConnectionManager();

export function displayError(error: unknown) {
    if (error instanceof DOMException) return 'The browser rejected the operation or denied access. Verify permissions and try again.';
    if (error instanceof Error && !['ZodError', 'SyntaxError'].includes(error.name)) return error.message.slice(0, 240);
    return 'The LocalLink data is invalid or incompatible.';
}
