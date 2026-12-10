import { checkersDraw, checkersMoves, moveChecker, type CheckersMove, type CheckersPosition } from './checkers';

export interface CheckersHabits {
    edge: number;
    advance: number;
}

const initialHabits = { edge: 0.5, advance: 0.5 };
const isEdge = (square: number) => square % 8 < 2 || square % 8 > 5;

export function loadCheckersHabits(variant: CheckersPosition['variant']): CheckersHabits {
    try {
        const saved = JSON.parse(localStorage.getItem('arcade_checkers_habits_' + variant) ?? 'null');
        if ([saved?.edge, saved?.advance].every(value => Number.isFinite(value) && value >= 0 && value <= 1)) return saved;
    } catch { /* Storage is optional. */ }
    return initialHabits;
}

export function recordCheckersMove(position: CheckersPosition, move: CheckersMove, previous: CheckersHabits): CheckersHabits {
    if (move.capture !== null) return previous;
    const promotes = position.turn === 'b' ? move.to > move.from : move.to < move.from;
    const habits = {
        edge: previous.edge * 0.92 + Number(isEdge(move.to)) * 0.08,
        advance: position.board[move.from]?.king ? previous.advance * 0.92 + Number(promotes) * 0.08 : previous.advance,
    };
    try { localStorage.setItem('arcade_checkers_habits_' + position.variant, JSON.stringify(habits)); }
    catch { /* Still usable for the current match. */ }
    return habits;
}

export function chooseCheckersMove(position: CheckersPosition, habits = initialHabits): CheckersMove | undefined {
    const root = checkersMoves(position);
    if (root.length < 2) return root[0];

    const computer = position.turn;
    const russian = position.variant === 'russian';
    const maxDepth = position.board.filter(Boolean).length > 10 ? 7 : 10;
    let nodes = 0;
    let exhausted = false;
    const deadline = performance.now() + 65;
    const win = 100_000;

    function evaluate(state: CheckersPosition) {
        return state.board.reduce((total, piece, square) => {
            if (!piece || state.pendingCaptures.includes(square)) return total;
            const row = Math.floor(square / 8);
            const column = square % 8;
            const progress = piece.side === 'b' ? row : 7 - row;
            const central = 7 - Math.abs(row - 3.5) - Math.abs(column - 3.5);
            const mobility = piece.king ? central * (russian ? 4 : 2) : progress * 4 + central * 2;
            const homeGuard = !piece.king && progress === 0 ? 7 : 0;
            const lane = isEdge(square) ? habits.edge - 0.5 : 0.5 - habits.edge;
            const adjustment = piece.side === computer ? lane * 6 + homeGuard * (habits.advance - 0.5) : 0;
            const value = (piece.king ? (russian ? 245 : 175) : 100) + mobility + homeGuard + adjustment;
            return total + (piece.side === computer ? value : -value);
        }, 0);
    }

    function ordered(state: CheckersPosition, moves: CheckersMove[]) {
        const rate = (move: CheckersMove) => {
            const row = Math.floor(move.to / 8);
            const promotion = !state.board[move.from]?.king && row === (state.turn === 'b' ? 7 : 0);
            return (move.capture === null ? 0 : state.board[move.capture]?.king ? 20 : 10) +
                Number(promotion) * 8 - Math.abs(move.to % 8 - 3.5);
        };
        return moves.slice().sort((a, b) => rate(b) - rate(a));
    }

    function search(state: CheckersPosition, depth: number, alpha: number, beta: number, ply: number, extensions: number): number {
        if (++nodes > 30_000 || ((nodes & 63) === 0 && performance.now() >= deadline)) {
            exhausted = true;
            return 0;
        }
        const moves = checkersMoves(state);
        if (!moves.length) return state.turn === computer ? -win + ply : win - ply;
        if (checkersDraw(state)) return 0;
        if (depth <= 0 && state.forcedFrom === null && (moves[0].capture === null || extensions <= 0)) return evaluate(state);
        const maximize = state.turn === computer;
        let best = maximize ? -Infinity : Infinity;
        for (const move of ordered(state, moves)) {
            const next = moveChecker(state, move);
            const turnEnded = next.turn !== state.turn;
            const score = search(next, depth - Number(turnEnded), alpha, beta, ply + 1,
                extensions - Number(depth <= 0 && turnEnded));
            if (exhausted) return 0;
            if (maximize) {
                best = Math.max(best, score);
                alpha = Math.max(alpha, best);
            } else {
                best = Math.min(best, score);
                beta = Math.min(beta, best);
            }
            if (alpha >= beta) break;
        }
        return best;
    }

    let best = ordered(position, root)[0];
    for (let depth = 1; depth <= maxDepth; depth++) {
        let score = -Infinity;
        let candidate = best;
        for (const move of [best, ...root.filter(move => move !== best)]) {
            const next = moveChecker(position, move);
            const value = search(next, depth - Number(next.turn !== computer), score, Infinity, 1, 4);
            if (exhausted) break;
            if (value > score) {
                score = value;
                candidate = move;
            }
        }
        if (exhausted) break;
        best = candidate;
        if (score >= win - 100) break;
    }
    return best;
}
