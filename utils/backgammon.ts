export type Side = 1 | -1;
export const BAR = 24;
export const OFF = 25;
export interface Position {
    points: number[];
    bar: [number, number];
    off: [number, number];
}
export interface Move {
    from: number;
    to: number;
    die: number;
}

export const slot = (side: Side) => side === 1 ? 0 : 1;
export const opponent = (side: Side): Side => side === 1 ? -1 : 1;
const distance = (point: number, side: Side) => side === 1 ? point + 1 : 24 - point;

export function startingPosition(): Position {
    const points = Array<number>(24).fill(0);
    for (const [point, count] of [[23, 2], [12, 5], [7, 3], [5, 5]]) {
        points[point] = count;
        points[23 - point] = -count;
    }
    return { points, bar: [0, 0], off: [0, 0] };
}

export function pipCount(position: Position, side: Side): number {
    return position.points.reduce((total, count, point) =>
        total + Math.max(0, count * side) * distance(point, side), position.bar[slot(side)] * 25);
}

function movesForDie(position: Position, side: Side, die: number): Move[] {
    const { points, bar } = position;
    if (bar[slot(side)]) {
        const to = side === 1 ? 24 - die : die - 1;
        return points[to] * side >= -1 ? [{ from: BAR, to, die }] : [];
    }

    const occupied = points.flatMap((count, point) => count * side > 0 ? [point] : []);
    const furthest = Math.max(0, ...occupied.map(point => distance(point, side)));
    const moves: Move[] = [];
    for (const from of occupied) {
        const remaining = distance(from, side);
        const to = from - side * die;
        if (die < remaining && points[to] * side >= -1) {
            moves.push({ from, to, die });
        } else if (furthest <= 6 && (die === remaining || (die > remaining && furthest === remaining))) {
            moves.push({ from, to: OFF, die });
        }
    }
    return moves;
}

export function applyMove(position: Position, side: Side, move: Move): Position {
    const points = position.points.slice();
    const bar: Position['bar'] = [...position.bar];
    const off: Position['off'] = [...position.off];
    if (move.from === BAR) bar[slot(side)]--;
    else points[move.from] -= side;
    if (move.to === OFF) off[slot(side)]++;
    else {
        if (points[move.to] === -side) {
            bar[slot(opponent(side))]++;
            points[move.to] = 0;
        }
        points[move.to] += side;
    }
    return { points, bar, off };
}

interface Turn {
    position: Position;
    moves: Move[];
    dice: number[];
}

function legalTurns(position: Position, side: Side, dice: number[], keepFirstMove = false): Turn[] {
    let frontier: Turn[] = [{ position, moves: [], dice: [...dice].sort() }];
    // At each depth, discard branches that use fewer dice whenever any branch can continue.
    while (frontier.length) {
        const next = new Map<string, Turn>();
        for (const turn of frontier) {
            for (const die of new Set(turn.dice)) {
                for (const move of movesForDie(turn.position, side, die)) {
                    const result = applyMove(turn.position, side, move);
                    const remaining = turn.dice.slice();
                    remaining.splice(remaining.indexOf(die), 1);
                    const first = turn.moves[0] ?? move;
                    // Keep the first move when needed for selection or the higher-die rule.
                    const firstKey = keepFirstMove ? `${first.from}:${first.to}:${first.die}` : first.die;
                    const key = `${result.points}/${result.bar}/${result.off}/${remaining}/${firstKey}`;
                    if (!next.has(key)) next.set(key, { position: result, moves: [...turn.moves, move], dice: remaining });
                }
            }
        }
        if (!next.size) break;
        frontier = [...next.values()];
    }
    if (dice.length === 2 && frontier[0].moves.length === 1) {
        const higher = Math.max(...frontier.map(turn => turn.moves[0].die));
        return frontier.filter(turn => turn.moves[0].die === higher);
    }
    return frontier;
}

export function legalMoves(position: Position, side: Side, dice: number[]): Move[] {
    const moves = new Map<string, Move>();
    for (const turn of legalTurns(position, side, dice, true)) {
        const move = turn.moves[0];
        if (move) moves.set(`${move.from}:${move.to}:${move.die}`, move);
    }
    return [...moves.values()];
}

export function turnDice(first: number, second: number): number[] {
    return first === second ? [first, first, first, first] : [first, second];
}

function positionValue(position: Position, side: Side): number {
    const other = opponent(side);
    const off = position.off[slot(side)];
    const enemyOff = position.off[slot(other)];
    if (off === 15) return 10000;
    if (enemyOff === 15) return -10000;

    const { points, bar } = position;
    const contact = bar.some(Boolean) ||
        23 - [...points].reverse().findIndex(count => count > 0) > points.findIndex(count => count < 0);

    function structure(player: Side): number {
        let value = 0;
        let prime = 0;
        for (let point = 0; point < 24; point++) {
            const count = points[point] * player;
            const pips = distance(point, player);
            if (!contact) {
                // Prefer distributing checkers across the home board to reduce wasted pips.
                if (pips <= 6 && count > 2) value -= (count - 2) * (7 - pips) * 0.2;
                continue;
            }
            if (count >= 2) {
                prime++;
                value += (pips >= 4 && pips <= 8 ? 4 : 1.3) + Math.min(prime - 1, 4) * 1.1;
                if (pips <= 6 && bar[slot(opponent(player))]) value += 3;
            } else {
                prime = 0;
                if (count === 1) value -= 1.5;
            }
        }
        return value - (contact ? 8 * bar[slot(player)] : 0);
    }

    return (pipCount(position, other) - pipCount(position, side)) * 0.55 +
        (off - enemyOff) * (contact ? 2 : 4) + structure(side) - structure(other);
}

export function computerMoves(position: Position, side: Side, dice: number[]): Move[] {
    const unique = new Map<string, Turn>();
    for (const turn of legalTurns(position, side, dice)) {
        const result = turn.position;
        unique.set(`${result.points}/${result.bar}/${result.off}`, turn);
    }
    const shortlist = [...unique.values()]
        .map(turn => ({ ...turn, score: positionValue(turn.position, side) }))
        .sort((left, right) => right.score - left.score)
        .slice(0, 5);
    if (shortlist.length === 1 || shortlist[0].score === 10000) return shortlist[0].moves;

    // Compare the strongest candidates across all 36 equally likely opponent rolls.
    const other = opponent(side);
    let best = shortlist[0].moves;
    let bestScore = -Infinity;
    for (const turn of shortlist) {
        let expected = 0;
        for (let first = 1; first <= 6; first++) {
            for (let second = first; second <= 6; second++) {
                const replies = legalTurns(turn.position, other, turnDice(first, second));
                let worst = Infinity;
                for (const reply of replies) worst = Math.min(worst, positionValue(reply.position, side));
                expected += worst * (first === second ? 1 : 2);
            }
        }
        const score = turn.score * 0.2 + expected / 36 * 0.8;
        if (score > bestScore) {
            bestScore = score;
            best = turn.moves;
        }
    }
    return best;
}


export interface BackgammonMatch {
    position: Position;
    side: Side;
    phase: 'opening' | 'roll' | 'move' | 'won';
    rolled: number[];
    dice: number[];
    lastMove?: Move;
    opening?: boolean;
}

export const newBackgammonMatch = (): BackgammonMatch => ({ position: startingPosition(), side: 1, phase: 'opening', rolled: [], dice: [] });

export function rollBackgammon(match: BackgammonMatch, first: number, second: number): BackgammonMatch {
    const opening = match.phase === 'opening';
    return {
        ...match, side: opening ? (first > second ? 1 : -1) : match.side,
        phase: 'move', rolled: [first, second], dice: turnDice(first, second), opening, lastMove: undefined,
    };
}

export function nextBackgammonTurn(match: BackgammonMatch): BackgammonMatch {
    return { ...match, side: opponent(match.side), phase: 'roll', dice: [], rolled: [], opening: false };
}

export function playBackgammon(match: BackgammonMatch, move: Move): BackgammonMatch {
    const position = applyMove(match.position, match.side, move);
    const dice = match.dice.slice();
    dice.splice(dice.indexOf(move.die), 1);
    const updated = { ...match, position, dice, lastMove: move };
    if (position.off[slot(match.side)] === 15) return { ...updated, phase: 'won' };
    return dice.length ? updated : nextBackgammonTurn(updated);
}

