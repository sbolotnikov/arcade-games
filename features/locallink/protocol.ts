import { z } from 'zod';

export const VERSION = 1;
export const MAX_MESSAGE = 12_000;
export const identifier = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
export const digest = z.string().regex(/^[a-f0-9]{64}$/);
export const profileSchema = z.strictObject({
    id: identifier,
    name: z.string().min(1).max(24),
    key: z.string().regex(/^[A-Za-z0-9_-]{87}$/),
});

export const configSchema = z.strictObject({
    game: z.enum(['othello', 'chess', 'checkers', 'russian-checkers', 'renju', 'backgammon', 'tile-rummy']),
    engine: z.string().min(1).max(64),
    rules: z.string().min(1).max(32),
    hostColor: z.enum(['black', 'white']),
    time: z.enum(['untimed', '5+0', '10+5']),
    chat: z.boolean(),
    takebacks: z.boolean().default(false),
    deal: z.number().int().min(0).max(103).array().length(104).optional(),
    minimum: z.union([z.literal(0), z.literal(10), z.literal(20), z.literal(30)]).optional(),
});
export type MatchConfig = z.infer<typeof configSchema>;
export const moveSchema = z.strictObject({
    to: z.number().int().min(0).max(224),
    from: z.number().int().min(0).max(224).optional(),
    promotion: z.enum(['q', 'r', 'b', 'n']).optional(),
    action: z.enum(['roll', 'pass', 'draw', 'meld']).optional(),
    die: z.number().int().min(1).max(6).optional(),
    roll: z.tuple([z.number().int().min(1).max(6), z.number().int().min(1).max(6)]).optional(),
    melds: z.number().int().min(0).max(103).array().min(3).max(13).array().min(1).max(34).optional(),
});
export type WireMove = z.infer<typeof moveSchema>;
const sequence = z.number().int().min(0).max(2048);
export const clockSchema = z.strictObject({ black: z.number().int().nonnegative().max(86400000), white: z.number().int().nonnegative().max(86400000) });
export const proposalSchema = z.strictObject({ id: identifier, sequence, previous: digest, move: moveSchema });
export const commitSchema = proposalSchema.extend({ actor: identifier, next: digest, clock: clockSchema.optional() });
export const takebackSchema = z.strictObject({
    id: identifier, sequence, actor: identifier, previous: digest, next: digest, clock: clockSchema.optional(),
});
export const journalSchema = z.union([commitSchema, takebackSchema]);
export type Takeback = z.infer<typeof takebackSchema>;
export const outcomeSchema = z.strictObject({
    winner: z.enum(['black', 'white']).nullable(),
    reason: z.enum(['resignation', 'draw agreement', 'timeout']),
});
export const headerSchema = z.strictObject({
    id: identifier,
    host: profileSchema,
    guest: profileSchema,
    config: configSchema,
    initial: digest,
});
export type MatchHeader = z.infer<typeof headerSchema>;
export type Proposal = z.infer<typeof proposalSchema>;
export type Commit = z.infer<typeof commitSchema>;
export type Clock = z.infer<typeof clockSchema>;
export type Outcome = z.infer<typeof outcomeSchema>;

export const wire = z.discriminatedUnion('type', [
    z.strictObject({ type: z.literal('GAME_INVITE'), match: headerSchema }),
    z.strictObject({ type: z.literal('GAME_INVITE_ACCEPT'), match: identifier }),
    z.strictObject({ type: z.literal('GAME_INVITE_REJECT'), match: identifier }),
    z.strictObject({ type: z.literal('MATCH_START'), match: identifier }),
    z.strictObject({ type: z.literal('MOVE_PROPOSE'), match: identifier, proposal: proposalSchema }),
    z.strictObject({ type: z.literal('MOVE_COMMIT'), match: identifier, commit: commitSchema }),
    z.strictObject({ type: z.literal('MOVE_ACK'), match: identifier, sequence, hash: digest }),
    z.strictObject({ type: z.literal('MOVE_REJECT'), match: identifier, move: identifier }),
    z.strictObject({ type: z.literal('STATE_REQUEST'), match: identifier }),
    z.strictObject({ type: z.literal('HISTORY_REQUEST'), match: identifier, offset: sequence }),
    z.strictObject({ type: z.literal('HISTORY_RESPONSE'), match: identifier, offset: sequence, commits: journalSchema.array().max(12) }),
    z.strictObject({ type: z.literal('STATE_SYNC_COMPLETE'), match: identifier, hash: digest }),
    z.strictObject({ type: z.literal('RESUME_REQUEST'), match: headerSchema, count: sequence, hash: digest, outcome: outcomeSchema.optional(), clock: clockSchema.optional() }),
    z.strictObject({ type: z.literal('RESUME_ACCEPT'), match: identifier }),
    z.strictObject({ type: z.literal('RESUME_REJECT'), match: identifier }),
    z.strictObject({ type: z.literal('RESIGN'), match: identifier }),
    z.strictObject({ type: z.literal('DRAW_OFFER'), match: identifier }),
    z.strictObject({ type: z.literal('DRAW_ACCEPT'), match: identifier }),
    z.strictObject({ type: z.literal('DRAW_REJECT'), match: identifier }),
    z.strictObject({ type: z.literal('TAKEBACK_REQUEST'), match: identifier, hash: digest }),
    z.strictObject({ type: z.literal('TAKEBACK_ACCEPT'), match: identifier, hash: digest }),
    z.strictObject({ type: z.literal('TAKEBACK_REJECT'), match: identifier, hash: digest }),
    z.strictObject({ type: z.literal('TAKEBACK_COMMIT'), match: identifier, undo: takebackSchema }),
    z.strictObject({ type: z.literal('MATCH_END'), match: identifier, outcome: outcomeSchema }),
    z.strictObject({ type: z.literal('MATCH_PAUSE'), match: identifier, clock: clockSchema.optional() }),
    z.strictObject({ type: z.literal('MATCH_RESUME'), match: identifier, clock: clockSchema.optional() }),
    z.strictObject({ type: z.literal('CLOCK_SYNC'), match: identifier, clock: clockSchema }),
    z.strictObject({ type: z.literal('RETURN_LOBBY'), match: identifier }),
    z.strictObject({ type: z.literal('HELLO'), profile: profileSchema, nonce: identifier }),
    z.strictObject({ type: z.literal('AUTH_RESPONSE'), proof: z.string().regex(/^[A-Za-z0-9_-]{86}$/) }),
    z.strictObject({ type: z.literal('HELLO_ACK') }),
    z.strictObject({ type: z.literal('PING'), token: identifier }),
    z.strictObject({ type: z.literal('PONG'), token: identifier }),
    z.strictObject({ type: z.literal('DISCONNECT') }),
    z.strictObject({ type: z.literal('CHAT_MESSAGE'), text: z.string().trim().min(1).max(240) }),
]);
export type Packet = z.infer<typeof wire>;
export type Profile = z.infer<typeof profileSchema>;
export const envelope = z.strictObject({
    version: z.literal(VERSION),
    connection: identifier,
    session: identifier,
    sender: identifier,
    sequence: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
    id: identifier,
    timestamp: z.number().int().nonnegative(),
    payload: wire,
});
