import type { GameAdapter, GameState } from './adapters';
import type { MatchConfig, WireMove } from './protocol';
import { BAR, OFF, legalMoves, newBackgammonMatch, nextBackgammonTurn, playBackgammon, rollBackgammon,
    type BackgammonMatch } from '../../utils/backgammon';
import { commitTable, draw, newMatch, points, type Match } from '../../utils/tileRummy';

export type BackgammonState = GameState & { backgammon: BackgammonMatch };
export type RummyState = GameState & { rummy: Match };

// Rejection sampling avoids weighting low results when the bound does not divide 256.
function randomIndex(bound: number): number {
    const bytes = new Uint8Array(1);
    const limit = 256 - 256 % bound;
    do { crypto.getRandomValues(bytes); } while (bytes[0] >= limit);
    return bytes[0] % bound;
}

export function createDeal(): number[] {
    const deal = Array.from({ length: 104 }, (_, id) => id);
    for (let i = deal.length - 1; i > 0; i--) {
        const j = randomIndex(i + 1);
        [deal[i], deal[j]] = [deal[j], deal[i]];
    }
    return deal;
}

function backgammonView(backgammon: BackgammonMatch): BackgammonState {
    const turn = backgammon.side === 1 ? 'white' : 'black';
    return {
        backgammon, board: [], turn,
        note: backgammon.phase === 'opening' ? 'Opening roll' : backgammon.phase === 'roll' ? 'Roll the dice' : undefined,
        result: backgammon.phase === 'won' ? { winner: turn, reason: 'All 15 checkers borne off' } : null,
    };
}

export const backgammonAdapter: GameAdapter<BackgammonState> = {
    id: 'backgammon', title: 'Backgammon', version: 'arcade-backgammon@1', rulesets: ['standard'],
    size: 0, boardStyle: 'backgammon',
    create: () => backgammonView(newBackgammonMatch()),
    legal: ({ backgammon }) => backgammon.phase === 'move'
        ? legalMoves(backgammon.position, backgammon.side, backgammon.dice) : [],
    authorize({ backgammon }, move) {
        if (move.action !== 'roll') return move;
        if ((backgammon.phase !== 'roll' && backgammon.phase !== 'opening') ||
            move.roll || move.melds || move.die !== undefined || move.from !== undefined || move.promotion || move.to !== 0) {
            throw new Error('Invalid dice roll request.');
        }
        const first = randomIndex(6) + 1;
        let second = randomIndex(6) + 1;
        while (backgammon.phase === 'opening' && first === second) second = randomIndex(6) + 1;
        return { ...move, roll: [first, second] };
    },
    resolve({ backgammon }, move) {
        if (move.promotion || move.melds) throw new Error('Invalid Backgammon action.');
        if (move.action === 'roll' && move.to === 0 && move.from === undefined && move.die === undefined &&
            move.roll && (backgammon.phase === 'roll' || (backgammon.phase === 'opening' && move.roll[0] !== move.roll[1]))) return move;
        if (backgammon.phase === 'move' && !move.roll) {
            const moves = legalMoves(backgammon.position, backgammon.side, backgammon.dice);
            if (move.action === 'pass' && move.to === 0 && move.from === undefined && move.die === undefined && !moves.length) return move;
            if (!move.action && move.from >= 0 && move.from <= BAR && move.to <= OFF &&
                moves.some(legal => legal.from === move.from && legal.to === move.to && legal.die === move.die)) return move;
        }
        throw new Error('That move is not legal for this Backgammon position.');
    },
    apply: ({ backgammon }, move) => backgammonView(move.action === 'roll'
        ? rollBackgammon(backgammon, move.roll[0], move.roll[1])
        : move.action === 'pass' ? nextBackgammonTurn(backgammon)
            : playBackgammon(backgammon, { from: move.from, to: move.to, die: move.die })),
    canonical: ({ backgammon }) => [backgammon.position, backgammon.side, backgammon.phase, backgammon.rolled, backgammon.dice],
};

function rummyView(rummy: Match): RummyState {
    const turn = rummy.turn === 0 ? 'black' : 'white';
    const finished = rummy.racks.some(rack => rack.length === 0) || rummy.passes >= 2;
    const black = points(rummy.racks[0]);
    const white = points(rummy.racks[1]);
    return {
        rummy, board: [], turn,
        result: finished ? {
            winner: black === white ? null : black < white ? 'black' : 'white',
            reason: 'Rack points: ' + black + ' to ' + white,
        } : null,
    };
}

export const rummyAdapter: GameAdapter<RummyState> = {
    id: 'tile-rummy', title: 'Tile Rummy', version: 'arcade-tile-rummy@1', rulesets: ['standard'],
    size: 0, boardStyle: 'rummy',
    create(config) {
        if (!config.deal || config.deal.length !== 104 || new Set(config.deal).size !== 104 ||
            config.deal.some(id => !Number.isInteger(id) || id < 0 || id > 103)) throw new Error('Invalid Tile Rummy deal.');
        return rummyView(newMatch(config.deal));
    },
    legal: () => [],
    resolve(state, move) {
        if (!state.result && !move.promotion && !move.roll && move.die === undefined && move.from === undefined && move.to === 0) {
            if (move.action === 'draw' && !move.melds) return move;
            if (move.action === 'meld' && move.melds) return move;
        }
        throw new Error('Invalid Tile Rummy action.');
    },
    apply: ({ rummy }, move, config: MatchConfig) => rummyView(move.action === 'draw'
        ? draw(rummy) : commitTable(rummy, move.melds, config.minimum ?? 30)),
    canonical: ({ rummy }) => [rummy.racks.map(rack => rack.map(tile => tile.id)), rummy.pile.map(tile => tile.id),
        rummy.table.map(group => group.map(tile => tile.id)), rummy.turn, rummy.passes, rummy.opened],
};

export function extendedMove(move: WireMove) {
    return [move.action ?? null, move.die ?? null, move.roll ?? null, move.melds ?? null];
}
