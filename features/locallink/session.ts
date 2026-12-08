import { adapterFor, opposite, sameMove, type GameState } from './adapters';
import { connection, displayError } from './connection';
import { clockSchema, journalSchema, headerSchema, outcomeSchema, type Clock, 
    type MatchConfig, type MatchHeader, type Outcome, type Packet, type Proposal, type Takeback, type WireMove } from './protocol';
import { createDeal, extendedMove } from './raceAdapters';
import { sha256 } from './signaling';
import { z } from 'zod';

const recordSchema = z.strictObject({
    header: headerSchema,
    log: journalSchema.array().max(2048),
    outcome: outcomeSchema.optional(),
    result: z.strictObject({ winner: z.enum(['black', 'white']).nullable(), reason: z.string().max(180) }).optional(),
    clock: clockSchema.optional(),
});
type Record = z.infer<typeof recordSchema>;
const prefix = 'arcade_locallink_match_v1:';
export function savedMatches(): Record[] {
    const records: Record[] = [];
    for (let index = 0; index < localStorage.length; index++) {
        const key = localStorage.key(index);
        if (!key?.startsWith(prefix)) continue;
        try {
            const parsed = recordSchema.safeParse(JSON.parse(localStorage.getItem(key)!));
            if (parsed.success && key === prefix + parsed.data.header.id) records.push(parsed.data);
        } catch { /* Ignore malformed old storage. */ }
    }
    return records.reverse();
}

interface Match {
    record: Record;
    state: GameState;
    hash: string;
    lastMove?: WireMove;
    positions: { state: GameState; clock?: Clock; lastMove?: WireMove }[];
}
interface Resume {
    match: Match;
    count: number;
    hash: string;
    known?: Record;
    outcome?: Outcome;
    clock?: Clock;
}
interface SessionView {
    match?: Match;
    invite?: MatchHeader;
    accepted?: boolean;
    resume?: { header: MatchHeader; count: number };
    pending?: boolean;
    paused?: boolean;
    notice?: string;
    draw?: 'sent' | 'received';
    takeback?: 'sent' | 'received' | 'approved';
    clock?: Clock;
}
const empty: SessionView = {};
const clockSettings = { '5+0': [300_000, 0], '10+5': [600_000, 5000] } as const;

function initialClock(config: MatchConfig): Clock | undefined {
    if (config.time === 'untimed') return;
    const [time] = clockSettings[config.time];
    return { black: time, white: time };
}

function stableConfig(config: MatchConfig) { return JSON.stringify(configSchemaValues(config)); }
function configSchemaValues(config: MatchConfig) {
    const values = [config.game, config.engine, config.rules, config.hostColor, config.time, config.chat, config.takebacks];
    return config.game === 'tile-rummy' ? [...values, config.deal, config.minimum ?? 30] : values;
}
function actorColor(header: MatchHeader, actor: string) {
    if (actor === header.host.id) return header.config.hostColor;
    if (actor === header.guest.id) return opposite(header.config.hostColor);
    return null;
}
function final(match: Match) { return match.record.outcome ?? match.state.result; }

async function init(header: MatchHeader): Promise<Match> {
    const adapter = adapterFor(header.config);
    const state = adapter.create(header.config);
    const hash = await sha256(JSON.stringify([header.id, stableConfig(header.config), header.host.id,
        header.guest.id, adapter.canonical(state)]));
    if (hash !== header.initial) throw new Error('The initial board differs on the two devices.');
    return { record: { header, log: [], clock: initialClock(header.config) }, state, hash, positions: [] };
}

export async function applyTransaction(match: Match, proposal: Proposal, actor: string, clock?: Clock): Promise<Match> {
    const { header, log } = match.record;
    const adapter = adapterFor(header.config);
    if (final(match) || proposal.sequence !== log.length + 1 || proposal.previous !== match.hash ||
        actorColor(header, actor) !== match.state.turn || log.some(entry => entry.id === proposal.id)) {
        throw new Error('That move is stale, out of turn, or already committed.');
    }
    const offered = proposal.move;
    const move = adapter.resolve ? adapter.resolve(match.state, offered)
        : !extendedMove(offered).some(value => value !== null) &&
            adapter.legal(match.state, header.config).find(candidate => sameMove(candidate, offered));
    if (!move) throw new Error('That move is not legal for this position.');
    if ((header.config.time !== 'untimed') !== Boolean(clock)) throw new Error('Move clock configuration differs.');
    const state = adapter.apply(match.state, move, header.config);
    const next = await sha256(JSON.stringify([match.hash, proposal.sequence, actor, move.to, move.from ?? null,
        move.promotion ?? null, ...(adapter.resolve ? [extendedMove(move)] : []), adapter.canonical(state)]));
    return { state, hash: next, lastMove: move,
        positions: header.config.takebacks
            ? [...match.positions, { state: match.state, lastMove: match.lastMove, clock: log.at(-1)?.clock ?? initialClock(header.config) }]
            : match.positions,
        record: { ...match.record, clock, log: [...log, { ...proposal, actor, next, clock }] } };
}

async function replay(record: Record): Promise<Match> {
    let match = await init(record.header);
    for (const entry of record.log) {
        match = 'move' in entry ? await applyTransaction(match, entry, entry.actor, entry.clock)
            : await applyTakeback(match, entry);
        if (match.hash !== entry.next) throw new Error('Saved move history differs from its recorded hash.');
    }
    return { ...match, record };
}

async function applyTakeback(match: Match, undo: Omit<Takeback, 'next' | 'clock'>): Promise<Match> {
    const { header, log } = match.record;
    const prior = match.positions.at(-1);
    if (!header.config.takebacks || !prior || final(match) || undo.previous !== match.hash ||
        undo.sequence !== log.length + 1 || undo.sequence > 2048 || !actorColor(header, undo.actor) ||
        log.some(entry => entry.id === undo.id)) throw new Error('This takeback cannot be applied.');
    const adapter = adapterFor(header.config);
    const next = await sha256(JSON.stringify([match.hash, undo.sequence, undo.actor, 'takeback', adapter.canonical(prior.state)]));
    return {
        state: prior.state, hash: next, lastMove: prior.lastMove, positions: match.positions.slice(0, -1),
        record: { ...match.record, clock: prior.clock, log: [...log, { ...undo, next, clock: prior.clock }] },
    };
}

class SessionManager {
    private view = empty;
    private listeners = new Set<() => void>();
    private receiving?: Resume;
    private sending?: Match;
    private outstanding?: Proposal;
    private inFlight = false;
    private clockAt = 0;
    private clockTimer?: ReturnType<typeof setInterval>;
    private ackTimer?: ReturnType<typeof setTimeout>;

    constructor() {
        connection.onPacket(packet => this.receive(packet));
        connection.subscribe(() => {
            const phase = connection.getSnapshot().phase;
            if (phase === 'Connected' && this.view.match && this.view.paused && !this.view.pending &&
                connection.getSnapshot().role === 'host' && this.view.notice === 'Connection interrupted.') {
                try { this.resumeClock(this.view.match); } catch { /* remain paused */ }
            } else if (phase !== 'Connected' && this.view.match && !this.view.paused) {
                const clock = this.isHost() ? this.remaining(this.view.match) : this.view.clock;
                const match = { ...this.view.match, record: { ...this.view.match.record, clock } };
                try { this.save(match); } catch { /* Existing committed saves remain usable. */ }
                this.stopClock();
                this.update({ match, paused: true, clock, notice: 'Connection interrupted.' });
            }
            if (['Closed', 'Disconnected', 'Failed'].includes(phase) && (this.view.match || this.view.invite || this.view.resume || this.sending || this.receiving)) {
                this.stopClock();
                clearTimeout(this.ackTimer);
                this.update({ match: undefined, invite: undefined, resume: undefined, pending: false, paused: false,
                    draw: undefined, takeback: undefined, clock: undefined, notice: 'The connection ended. Re-pair to continue a saved match.' });
                this.outstanding = undefined;
                this.sending = this.receiving = undefined;
            }
        });
    }

    snapshot = () => this.view;
    serverSnapshot = () => empty;
    subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
    color() {
        const match = this.view.match;
        return match ? actorColor(match.record.header, connection.getSnapshot().profile!.id) : null;
    }
    private update(change: Partial<SessionView>) {
        this.view = { ...this.view, ...change };
        for (const listener of this.listeners) listener();
    }
    private save(match: Match) {
        localStorage.setItem(prefix + match.record.header.id, JSON.stringify({ ...match.record, result: final(match) ?? undefined }));
    }
    private isHost() { return connection.getSnapshot().role === 'host'; }
    private peers() {
        const { phase, profile, peer } = connection.getSnapshot();
        if (phase !== 'Connected' || !profile || !peer) throw new Error('Pair with your opponent first.');
        return { profile, peer };
    }
    private assertParticipants(header: MatchHeader) {
        const { profile, peer } = this.peers();
        const host = this.isHost() ? profile : peer;
        const guest = this.isHost() ? peer : profile;
        if (host.id !== header.host.id || host.key !== header.host.key ||
            guest.id !== header.guest.id || guest.key !== header.guest.key) {
            throw new Error('This match belongs to different players or requires the original host.');
        }
    }

    async invite(config: MatchConfig) {
        if (!this.isHost() || this.view.match || this.view.invite || this.view.resume || this.sending) return;
        const { profile: host, peer: guest } = this.peers();
        if (config.game === 'tile-rummy') config = { ...config, deal: createDeal() };
        const adapter = adapterFor(config);
        const id = crypto.randomUUID();
        const initial = await sha256(JSON.stringify([id, stableConfig(config), host.id, guest.id,
            adapter.canonical(adapter.create(config))]));
        if (this.view.invite || this.view.match) return;
        const header = { id, host, guest, config, initial };
        this.assertParticipants(header);
        connection.send({ type: 'GAME_INVITE', match: header });
        this.update({ invite: header, accepted: false, notice: undefined });
    }

    reply(accept: boolean) {
        const invite = this.view.invite;
        if (!invite || this.isHost()) return;
        connection.send({ type: accept ? 'GAME_INVITE_ACCEPT' : 'GAME_INVITE_REJECT', match: invite.id });
        this.update(accept ? { accepted: true } : { invite: undefined, accepted: false });
    }

    async start() {
        const header = this.view.invite;
        if (!header || !this.view.accepted || !this.isHost() || this.inFlight) return;
        this.inFlight = true;
        try {
            const match = await init(header);
            this.assertParticipants(header);
            this.save(match);
            connection.send({ type: 'MATCH_START', match: header.id });
            this.enter(match);
        } finally { this.inFlight = false; }
    }

    private enter(match: Match, paused = false) {
        this.stopClock();
        this.update({ match, invite: undefined, accepted: false, paused, pending: false,
            resume: undefined, notice: undefined, draw: undefined, takeback: undefined, clock: match.record.clock });
        if (!paused) this.startClock();
    }

    async move(move: WireMove) {
        const match = this.view.match;
        if (!match || final(match) || this.view.pending || this.view.paused || this.inFlight ||
            this.color() !== match.state.turn) return;
        const { profile } = this.peers();
        const proposal = { id: crypto.randomUUID(), sequence: match.record.log.length + 1, previous: match.hash, move };
        if (this.isHost()) await this.commit(match, proposal, profile.id);
        else {
            connection.send({ type: 'MOVE_PROPOSE', match: match.record.header.id, proposal });
            this.outstanding = proposal;
            this.waitForAck();
        }
    }

    private waitForAck() {
        clearTimeout(this.ackTimer);
        this.update({ pending: true });
        this.ackTimer = setTimeout(() => {
            const match = this.view.match;
            if (!match || !this.view.pending) return;
            this.stopClock();
            this.update({ paused: true, notice: 'Move confirmation timed out. Recover the saved match.' });
            if (connection.getSnapshot().phase !== 'Connected') return;
            try {
                if (this.isHost()) this.offerRecovery(match);
                else connection.send({ type: 'STATE_REQUEST', match: match.record.header.id });
            } catch { this.update({ notice: 'Re-pair to recover the saved match.' }); }
        }, 9000);
    }

    private async commit(match: Match, proposal: Proposal, actor: string) {
        if (this.inFlight || this.view.pending || this.view.paused) throw new Error('A move is already being processed.');
        this.inFlight = true;
        try {
            const clock = this.remaining(match);
            if (clock?.[match.state.turn] === 0) {
                this.end({ winner: opposite(match.state.turn), reason: 'timeout' });
                return;
            }
            const setting = match.record.header.config.time;
            const adapter = adapterFor(match.record.header.config);
            const authorized = { ...proposal, move: adapter.authorize?.(match.state, proposal.move) ?? proposal.move };
            const next = await applyTransaction(match, authorized, actor, clock);
            if (clock && setting !== 'untimed' && authorized.move.action !== 'roll' && (match.state.turn !== next.state.turn || next.state.result)) {
                clock[match.state.turn] += clockSettings[setting][1];
            }
            this.assertParticipants(match.record.header);
            if (this.view.match !== match || this.view.paused) throw new Error('The match changed before committing the move.');
            this.save(next);
            this.stopClock();
            this.update({ match: next, clock, notice: undefined, takeback: undefined });
            this.waitForAck();
            connection.send({ type: 'MOVE_COMMIT', match: next.record.header.id, commit: { ...authorized, actor, next: next.hash, clock } });
        } finally { this.inFlight = false; }
    }

    private stopClock() {
        clearInterval(this.clockTimer);
        this.clockAt = 0;
    }

    private remaining(match: Match): Clock | undefined {
        const clock = match.record.clock && { ...match.record.clock };
        if (clock && this.clockAt && !final(match)) {
            clock[match.state.turn] = Math.max(0, clock[match.state.turn] - Math.round(performance.now() - this.clockAt));
        }
        return clock;
    }

    private startClock() {
        this.stopClock();
        const match = this.view.match;
        if (!match?.record.clock || final(match)) return;
        this.clockAt = performance.now();
        let ticks = 0;
        this.clockTimer = setInterval(() => {
            if (this.view.paused || this.view.pending) return;
            const clock = this.remaining(match)!;
            this.update({ clock });
            if (this.isHost()) {
                if (this.inFlight) return;
                try {
                    if (!clock[match.state.turn]) this.end({ winner: opposite(match.state.turn), reason: 'timeout' });
                    else if (++ticks % 8 === 0) connection.send({ type: 'CLOCK_SYNC', match: match.record.header.id, clock });
                } catch (error) {
                    this.stopClock();
                    this.update({ paused: true, notice: displayError(error) });
                    try { connection.send({ type: 'MATCH_PAUSE', match: match.record.header.id, clock }); } catch { /* channel closed */ }
                }
            }
        }, 250);
    }

    private resumeClock(match: Match) {
        this.update({ paused: false, notice: undefined });
        connection.send({ type: 'MATCH_RESUME', match: match.record.header.id, clock: match.record.clock });
        this.startClock();
    }

    private end(outcome: Outcome) {
        const current = this.view.match;
        if (!current || final(current)) return;
        const clock = this.remaining(current);
        const match = { ...current, record: { ...current.record, outcome, clock } };
        this.save(match);
        this.stopClock();
        clearTimeout(this.ackTimer);
        this.outstanding = undefined;
        this.update({ match, draw: undefined, clock, pending: false });
        connection.send({ type: 'MATCH_END', match: match.record.header.id, outcome });
    }

    action(action: 'RESIGN' | 'DRAW_OFFER' | 'DRAW_ACCEPT' | 'DRAW_REJECT' | 'RETURN_LOBBY') {
        const match = this.view.match;
        if (!match || this.view.paused || this.view.pending) return;
        if (action === 'RETURN_LOBBY') {
            if (!final(match)) return;
            connection.send({ type: action, match: match.record.header.id });
            this.exit(match);
        } else if (!final(match)) {
            if (action === 'RESIGN' && this.isHost()) this.end({ winner: opposite(this.color()!), reason: 'resignation' });
            else if (action === 'DRAW_ACCEPT' && this.isHost() && this.view.draw === 'received') this.end({ winner: null, reason: 'draw agreement' });
            else {
                if (action === 'DRAW_OFFER' && this.view.draw) return;
                if ((action === 'DRAW_ACCEPT' || action === 'DRAW_REJECT') && this.view.draw !== 'received') return;
                connection.send({ type: action, match: match.record.header.id });
                if (action !== 'RESIGN') this.update({ draw: action === 'DRAW_OFFER' ? 'sent' : undefined });
                else this.update({ pending: true });
            }
        }
    }

    async takeback(action: 'TAKEBACK_REQUEST' | 'TAKEBACK_ACCEPT' | 'TAKEBACK_REJECT') {
        const match = this.view.match;
        if (!match || !match.record.header.config.takebacks || final(match) ||
            !match.positions.length || this.view.pending || this.view.paused || this.inFlight) return;
        const id = match.record.header.id;
        if (action === 'TAKEBACK_REQUEST') {
            if (this.view.takeback) return;
            this.update({ takeback: 'sent' });
            connection.send({ type: action, match: id, hash: match.hash });
        } else if (this.view.takeback === 'received') {
            if (action === 'TAKEBACK_ACCEPT' && this.isHost()) {
                await this.commitTakeback(match, match.record.header.guest.id);
            } else {
                this.update({ takeback: action === 'TAKEBACK_ACCEPT' ? 'approved' : undefined });
                connection.send({ type: action, match: id, hash: match.hash });
            }
        }
    }

    private async commitTakeback(match: Match, actor: string) {
        if (this.inFlight || this.view.paused || this.view.pending) return;
        this.inFlight = true;
        try {
            const request = { id: crypto.randomUUID(), sequence: match.record.log.length + 1, actor, previous: match.hash };
            const next = await applyTakeback(match, request);
            this.assertParticipants(match.record.header);
            if (this.view.match?.hash !== match.hash || this.view.paused) throw new Error('The board changed during the takeback request.');
            this.save(next);
            this.stopClock();
            this.update({ match: next, clock: next.record.clock, takeback: undefined });
            this.waitForAck();
            connection.send({ type: 'TAKEBACK_COMMIT', match: match.record.header.id,
                undo: { ...request, next: next.hash, clock: next.record.clock } });
        } finally { this.inFlight = false; }
    }

    private exit(match: Match) {
        this.stopClock();
        this.update({ match: undefined, clock: undefined, pending: false, paused: false,
            draw: undefined, takeback: undefined, notice: final(match)?.reason });
    }

    async recover(id: string) {
        if (!this.isHost() || this.view.invite || this.sending || this.view.resume) return;
        const saved = savedMatches().find(record => record.header.id === id);
        if (!saved) throw new Error('Saved match is unavailable.');
        this.assertParticipants(saved.header);
        this.offerRecovery(await replay(saved));
    }

    private offerRecovery(match: Match) {
        this.sending = match;
        this.stopClock();
        this.update({ match: this.view.match ? match : undefined, pending: true, paused: true, notice: 'Waiting for your opponent to verify recovery.' });
        connection.send({ type: 'RESUME_REQUEST', match: match.record.header, count: match.record.log.length,
            hash: match.hash, outcome: match.record.outcome, clock: match.record.clock });
    }

    replyResume(accept: boolean) {
        const incoming = this.receiving;
        if (!incoming) return;
        const match = incoming.match.record.header.id;
        connection.send({ type: accept ? 'RESUME_ACCEPT' : 'RESUME_REJECT', match });
        this.update({ resume: undefined, paused: true, pending: accept, notice: accept ? 'Verifying saved move history.' : 'Recovery declined.' });
        if (accept) connection.send({ type: 'HISTORY_REQUEST', match, offset: 0 });
        else this.receiving = undefined;
    }

    private async receive(packet: Packet) {
        if (connection.getSnapshot().phase !== 'Connected') return;
        const host = this.isHost();
        const match = this.view.match;
        const invite = this.view.invite;
        try {
            if (packet.type === 'GAME_INVITE' && !host && !match && !invite && !this.receiving) {
                this.assertParticipants(packet.match);
                await init(packet.match);
                this.update({ invite: packet.match, accepted: false, notice: undefined });
            } else if (packet.type === 'GAME_INVITE_ACCEPT' && host && invite?.id === packet.match) {
                this.update({ accepted: true });
            } else if (packet.type === 'GAME_INVITE_REJECT' && host && invite?.id === packet.match) {
                this.update({ invite: undefined, accepted: false, notice: 'Your opponent declined the invitation.' });
            } else if (packet.type === 'MATCH_START' && !host && invite?.id === packet.match && this.view.accepted) {
                const starting = await init(invite);
                this.save(starting);
                this.enter(starting);
            } else if (packet.type === 'RESUME_REQUEST' && !host && !invite && (!match || match.record.header.id === packet.match.id)) {
                this.assertParticipants(packet.match);
                const known = savedMatches().find(entry => entry.header.id === packet.match.id);
                if (known && (known.log.length > packet.count || known.header.initial !== packet.match.initial ||
                    (known.outcome && JSON.stringify(known.outcome) !== JSON.stringify(packet.outcome)))) {
                    connection.send({ type: 'RESUME_REJECT', match: packet.match.id });
                    throw new Error('The peer’s saved history is behind or belongs to a different match.');
                }
                this.receiving = { match: await init(packet.match), count: packet.count, hash: packet.hash,
                    known, outcome: packet.outcome, clock: packet.clock };
                this.stopClock();
                this.update({ resume: { header: packet.match, count: packet.count }, paused: true });
            } else if (packet.type === 'HISTORY_REQUEST' && host && this.sending?.record.header.id === packet.match) {
                connection.send({ type: 'HISTORY_RESPONSE', match: packet.match, offset: packet.offset,
                    commits: this.sending.record.log.slice(packet.offset, packet.offset + 12) });
            } else if (packet.type === 'HISTORY_RESPONSE' && !host && this.receiving?.match.record.header.id === packet.match && this.view.pending) {
                const recovery = this.receiving;
                if (recovery.match.record.log.length !== packet.offset ||
                    packet.offset + packet.commits.length > recovery.count) throw new Error('Recovery history is out of sequence.');
                let recovered = recovery.match;
                for (const tx of packet.commits) {
                    recovered = 'move' in tx ? await applyTransaction(recovered, tx, tx.actor, tx.clock) : await applyTakeback(recovered, tx);
                    const known = recovery.known?.log[tx.sequence - 1];
                    if (recovered.hash !== tx.next || (known && (known.next !== tx.next || known.id !== tx.id))) {
                        throw new Error('Recovery cannot confirm the saved move history.');
                    }
                }
                recovery.match = recovered;
                const offset = recovered.record.log.length;
                if (offset < recovery.count) {
                    if (!packet.commits.length) throw new Error('The peer sent incomplete history.');
                    connection.send({ type: 'HISTORY_REQUEST', match: packet.match, offset });
                } else {
                    if (recovered.hash !== recovery.hash) throw new Error('The recovered state hash differs.');
                    recovered.record = { ...recovered.record, outcome: recovery.outcome, clock: recovery.clock };
                    this.save(recovered);
                    this.receiving = undefined;
                    clearTimeout(this.ackTimer);
                    this.outstanding = undefined;
                    this.enter(recovered, true);
                    connection.send({ type: 'STATE_SYNC_COMPLETE', match: packet.match, hash: recovered.hash });
                }
            } else if (packet.type === 'STATE_SYNC_COMPLETE' && host && this.sending?.record.header.id === packet.match) {
                const recovered = this.sending;
                if (recovered.hash !== packet.hash) throw new Error('The recovered state hash differs.');
                this.sending = undefined;
                clearTimeout(this.ackTimer);
                this.enter(recovered);
                this.resumeClock(recovered);
            } else if (packet.type === 'RESUME_REJECT' && host && this.sending?.record.header.id === packet.match) {
                this.sending = undefined;
                this.update({ pending: false, notice: 'Your opponent declined recovery.' });
            } else if (match && 'match' in packet && packet.match === match.record.header.id) {
                if (packet.type === 'MOVE_PROPOSE' && host) {
                    try { await this.commit(match, packet.proposal, match.record.header.guest.id); }
                    catch { connection.send({ type: 'MOVE_REJECT', match: packet.match, move: packet.proposal.id }); }
                } else if (packet.type === 'MOVE_COMMIT' && !host) {
                    const entry = packet.commit;
                    try {
                        if (entry.actor === match.record.header.guest.id) {
                            const requested = this.outstanding?.move;
                            const confirmed = entry.move.action === 'roll' ? { ...entry.move, roll: undefined } : entry.move;
                            if (entry.id !== this.outstanding?.id || !requested || !sameMove(requested, confirmed) ||
                                JSON.stringify(extendedMove(requested)) !== JSON.stringify(extendedMove(confirmed))) {
                                throw new Error('Commit did not correspond to your move.');
                            }
                        }
                        const next = await applyTransaction(match, entry, entry.actor, entry.clock);
                        if (next.hash !== entry.next) throw new Error('The resulting state hash differs.');
                        this.save(next);
                        this.outstanding = undefined;
                        clearTimeout(this.ackTimer);
                        this.update({ match: next, clock: entry.clock, pending: false, notice: undefined, takeback: undefined });
                        connection.send({ type: 'MOVE_ACK', match: packet.match, sequence: entry.sequence, hash: next.hash });
                        this.startClock();
                    } catch {
                        this.stopClock();
                        this.update({ paused: true, notice: 'The boards differ. Verifying move history is required.' });
                        connection.send({ type: 'STATE_REQUEST', match: packet.match });
                    }
                } else if (packet.type === 'TAKEBACK_REQUEST' && packet.hash === match.hash && !final(match) &&
                    match.record.header.config.takebacks && match.positions.length) {
                    if (!this.view.takeback) this.update({ takeback: 'received' });
                    else if (host && this.view.takeback === 'sent') await this.commitTakeback(match, match.record.header.host.id);
                } else if (packet.type === 'TAKEBACK_ACCEPT' && host && packet.hash === match.hash && this.view.takeback === 'sent') {
                    await this.commitTakeback(match, match.record.header.host.id);
                } else if (packet.type === 'TAKEBACK_REJECT' && packet.hash === match.hash && this.view.takeback === 'sent') {
                    this.update({ takeback: undefined, notice: 'Takeback declined.' });
                } else if (packet.type === 'TAKEBACK_COMMIT' && !host) {
                    const undo = packet.undo;
                    const approved = undo.actor === match.record.header.host.id
                        ? this.view.takeback === 'approved' || this.view.takeback === 'sent'
                        : this.view.takeback === 'sent';
                    if (!approved) throw new Error('The takeback was not agreed by both players.');
                    const restored = await applyTakeback(match, undo);
                    if (restored.hash !== undo.next) throw new Error('The takeback state hash differs.');
                    this.save(restored);
                    this.update({ match: restored, clock: restored.record.clock, takeback: undefined, pending: false });
                    connection.send({ type: 'MOVE_ACK', match: packet.match, sequence: undo.sequence, hash: undo.next });
                    this.startClock();
                } else if (packet.type === 'MOVE_ACK' && host && this.view.pending) {
                    if (packet.sequence !== match.record.log.length || packet.hash !== match.hash) {
                        this.offerRecovery(match);
                        return;
                    }
                    clearTimeout(this.ackTimer);
                    this.update({ pending: false });
                    this.startClock();
                } else if (packet.type === 'MOVE_REJECT' && !host && packet.move === this.outstanding?.id) {
                    this.outstanding = undefined;
                    clearTimeout(this.ackTimer);
                    this.update({ pending: false, notice: 'Your move was rejected. Check the current turn and try again.' });
                } else if (packet.type === 'STATE_REQUEST' && host && !this.sending) {
                    this.offerRecovery(match);
                } else if (packet.type === 'CLOCK_SYNC' && !host && match.record.clock && !this.view.paused) {
                    this.update({ match: { ...match, record: { ...match.record, clock: packet.clock } }, clock: packet.clock });
                    this.startClock();
                } else if (packet.type === 'MATCH_PAUSE' && !host) {
                    this.stopClock();
                    this.update({ paused: true, clock: packet.clock, notice: 'The host paused the match. Recover from the saved moves.' });
                } else if (packet.type === 'MATCH_RESUME' && !host && !this.receiving) {
                    this.update({ match: { ...match, record: { ...match.record, clock: packet.clock } },
                        clock: packet.clock, notice: undefined, paused: false, pending: false });
                    this.startClock();
                } else if (packet.type === 'DRAW_OFFER' && !final(match) && !this.view.draw) {
                    this.update({ draw: 'received' });
                } else if (packet.type === 'DRAW_ACCEPT' && host && this.view.draw === 'sent') {
                    this.end({ winner: null, reason: 'draw agreement' });
                } else if (packet.type === 'DRAW_REJECT' && this.view.draw === 'sent') {
                    this.update({ draw: undefined, notice: 'Draw declined.' });
                } else if (packet.type === 'RESIGN' && host && !this.view.pending) {
                    this.end({ winner: match.record.header.config.hostColor, reason: 'resignation' });
                } else if (packet.type === 'MATCH_END' && !host && !final(match)) {
                    const ended = { ...match, record: { ...match.record, outcome: packet.outcome } };
                    this.save(ended);
                    clearTimeout(this.ackTimer);
                    this.stopClock();
                    this.update({ match: ended, pending: false, draw: undefined });
                } else if (packet.type === 'RETURN_LOBBY' && final(match)) {
                    this.exit(match);
                }
            }
        } catch (error) {
            this.stopClock();
            this.update({ paused: Boolean(match), pending: false, notice: displayError(error) });
        }
    }

    remove(id: string) {
        if (this.view.match?.record.header.id === id) throw new Error('End the current match before deleting its history.');
        localStorage.removeItem(prefix + id);
        this.update({});
    }

    getResult = final;
}

export const session = new SessionManager();
