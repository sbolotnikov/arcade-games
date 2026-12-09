import { expiry, type Signal } from './signaling';
import { MAX_MESSAGE, VERSION } from './protocol';

export interface LocalLinkTransport {
    send(message: string): void;
    close(): void;
    diagnostics(): Record<string, unknown>;
}

interface Handlers {
    open(): void;
    message(raw: unknown): void;
    change(): void;
    close(): void;
}

export class WebRTCTransport implements LocalLinkTransport {
    private readonly peer = new RTCPeerConnection({ iceServers: [], iceTransportPolicy: 'all' });
    private readonly candidateTypes = new Set<string>();
    private channel?: RTCDataChannel;

    constructor(private handlers: Handlers) {
        this.peer.ondatachannel = ({ channel }) => {
            if (this.channel || channel.label !== 'locallink' || !channel.ordered ||
                channel.maxRetransmits !== null || channel.maxPacketLifeTime !== null) channel.close();
            else this.bind(channel);
        };
        this.peer.onicecandidate = ({ candidate }) => {
            if (candidate?.type) this.candidateTypes.add(candidate.type);
            this.handlers.change();
        };
        this.peer.onconnectionstatechange = () => this.handlers.change();
        this.peer.oniceconnectionstatechange = () => this.handlers.change();
        this.peer.onicegatheringstatechange = () => this.handlers.change();
    }

    private bind(channel: RTCDataChannel) {
        this.channel = channel;
        channel.onopen = () => this.handlers.open();
        channel.onmessage = ({ data }) => this.handlers.message(data);
        channel.onclose = () => this.handlers.close();
        channel.onerror = () => this.handlers.close();
    }

    async offer(): Promise<Signal> {
        this.bind(this.peer.createDataChannel('locallink', { ordered: true }));
        await this.peer.setLocalDescription(await this.peer.createOffer());
        return this.description('offer', crypto.randomUUID(), Date.now() + expiry);
    }

    async answer(offer: Signal): Promise<Signal> {
        // Keep trickle ICE open while the other device is still scanning our answer.
        const remoteSdp = /^a=ice-options:.*\btrickle\b/m.test(offer.sdp)
            ? offer.sdp.replace(/^a=end-of-candidates\r?\n/gm, '') : offer.sdp;
        await this.peer.setRemoteDescription({ type: 'offer', sdp: remoteSdp });
        await this.peer.setLocalDescription(await this.peer.createAnswer());
        return this.description('answer', offer.session, offer.expires);
    }

    accept(answer: Signal) {
        return this.peer.setRemoteDescription({ type: 'answer', sdp: answer.sdp });
    }

    private async description(type: Signal['type'], session: string, expires: number): Promise<Signal> {
        await new Promise<void>((resolve, reject) => {
            const cleanup = () => {
                clearTimeout(timer);
                this.peer.removeEventListener('icegatheringstatechange', check);
            };
            const check = () => {
                if (this.peer.iceGatheringState === 'complete') {
                    cleanup();
                    resolve();
                }
            };
            const timer = setTimeout(() => {
                cleanup();
                if (this.peer.localDescription?.sdp.includes('a=candidate:')) resolve();
                else reject(new Error('ICE gathering timed out. Check local network permissions and try again.'));
            }, 8_000);
            this.peer.addEventListener('icegatheringstatechange', check);
            check();
        });
        const sdp = this.peer.localDescription?.sdp;
        if (!sdp || !/^a=candidate:.* typ host/m.test(sdp)) {
            throw new Error('No local ICE candidates were available. Check Wi-Fi and browser local network permissions.');
        }
        return { version: VERSION, session, expires, type, sdp };
    }

    send(message: string) {
        if (this.channel?.readyState !== 'open') throw new Error('The WebRTC channel is not open.');
        if (message.length > MAX_MESSAGE || this.channel.bufferedAmount > 256_000) {
            throw new Error('The LocalLink message exceeds the channel limit.');
        }
        this.channel.send(message);
    }

    close() {
        if (this.channel) {
            this.channel.onclose = null;
            this.channel.onerror = null;
            this.channel.close();
        }
        this.peer.close();
    }

    async selectedPair() {
        const stats = await this.peer.getStats();
        const reports = [...stats.values()];
        const transport = reports.find(report => report.type === 'transport' && report.selectedCandidatePairId);
        const pair = transport && stats.get(transport.selectedCandidatePairId);
        if (!pair) return;
        const local = stats.get(pair.localCandidateId);
        const remote = stats.get(pair.remoteCandidateId);
        const classify = (candidate: RTCStats & {candidateType?: string; protocol?: string}) =>
            [candidate?.candidateType, candidate?.protocol].filter(Boolean).join(' ');
        return [classify(local), classify(remote)].filter(Boolean).join(' / ') || undefined;
    }

    diagnostics() {
        return {
            peer: this.peer.connectionState,
            ice: this.peer.iceConnectionState,
            gathering: this.peer.iceGatheringState,
            channel: this.channel?.readyState ?? 'none',
            candidateTypes: [...this.candidateTypes],
        };
    }
}
