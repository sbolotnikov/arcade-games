import type { OthelloBoard, OthelloDisc, OthelloMove } from '../types';

const BOARD_SIZE = 8;

const DIRECTIONS = [
    [-1, -1], [-1, 0], [-1, 1],
    [0, -1],           [0, 1],
    [1, -1],  [1, 0],  [1, 1]
];

export const createInitialBoard = (): OthelloBoard => {
    const board: OthelloBoard = Array(BOARD_SIZE).fill(null).map(() => Array(BOARD_SIZE).fill(null));
    board[3][3] = 'W';
    board[3][4] = 'B';
    board[4][3] = 'B';
    board[4][4] = 'W';
    return board;
};

// Check and collect flipped discs for a prospective move
export const getFlippedDiscs = (board: OthelloBoard, row: number, col: number, player: OthelloDisc): { row: number; col: number }[] => {
    if (board[row][col] !== null) return [];

    const opponent: OthelloDisc = player === 'B' ? 'W' : 'B';
    const flipped: { row: number; col: number }[] = [];

    for (const [dr, dc] of DIRECTIONS) {
        let r = row + dr;
        let c = col + dc;
        const dirFlipped: { row: number; col: number }[] = [];

        while (r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE && board[r][c] === opponent) {
            dirFlipped.push({ row: r, col: c });
            r += dr;
            c += dc;
        }

        if (r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE && board[r][c] === player && dirFlipped.length > 0) {
            flipped.push(...dirFlipped);
        }
    }

    return flipped;
};

// Calculate all legal moves for a given player
export const getValidMoves = (board: OthelloBoard, player: OthelloDisc): OthelloMove[] => {
    const validMoves: OthelloMove[] = [];
    for (let r = 0; r < BOARD_SIZE; r++) {
        for (let c = 0; c < BOARD_SIZE; c++) {
            if (board[r][c] === null) {
                const flipped = getFlippedDiscs(board, r, c, player);
                if (flipped.length > 0) {
                    validMoves.push({ row: r, col: c, flipped });
                }
            }
        }
    }
    return validMoves;
};

type Difficulty = 'rookie' | 'adaptive' | 'grandmaster';
const corners = [[0, 0], [0, 7], [7, 0], [7, 7]] as const;
const opposite = (disc: OthelloDisc): OthelloDisc => disc === 'B' ? 'W' : 'B';
const inside = (r: number, c: number) => r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE;

export function applyOthelloMove(board: OthelloBoard, move: OthelloMove, side: OthelloDisc) {
    const next = board.map(row => row.slice());
    next[move.row][move.col] = side;
    for (const { row, col } of move.flipped) next[row][col] = side;
    return next;
}

function discMargin(board: OthelloBoard, side: OthelloDisc) {
    let margin = 0;
    for (const row of board) {
        for (const disc of row) {
            if (disc) margin += disc === side ? 1 : -1;
        }
    }
    return margin;
}

function evaluate(
    board: OthelloBoard, side: OthelloDisc, weights: number[][],
    empties: number, mobility: number, opposingMobility: number,
) {
    let score = (mobility - opposingMobility) * (empties > 12 ? 16 : 9);
    for (let r = 0; r < BOARD_SIZE; r++) {
        for (let c = 0; c < BOARD_SIZE; c++) {
            const disc = board[r][c];
            if (!disc) continue;
            const sign = disc === side ? 1 : -1;
            const onEdge = r === 0 || r === 7 || c === 0 || c === 7;
            const weight = weights[r]?.[c] ?? 0;
            score += sign * Math.max(-12, Math.min(12, weight / 5 || 0));
            score += sign * (empties <= 12 ? 4 + (12 - empties) * 2 : -2);
            if (DIRECTIONS.some(([dr, dc]) => inside(r + dr, c + dc) && board[r + dr][c + dc] === null)) {
                score -= sign * (onEdge ? 4 : 8);
            }
        }
    }

    const anchored = new Set<number>();
    for (const [r, c] of corners) {
        const disc = board[r][c];
        const dr = r === 0 ? 1 : -1;
        const dc = c === 0 ? 1 : -1;
        if (disc) {
            score += disc === side ? 120 : -120;
            for (let k = 1; k < BOARD_SIZE && board[r + k * dr][c] === disc; k++) anchored.add((r + k * dr) * 8 + c);
            for (let k = 1; k < BOARD_SIZE && board[r][c + k * dc] === disc; k++) anchored.add(r * 8 + c + k * dc);
        } else {
            for (const [nr, nc, penalty] of [[r + dr, c + dc, 48], [r + dr, c, 22], [r, c + dc, 22]]) {
                const neighbor = board[nr][nc];
                if (neighbor) score += neighbor === side ? -penalty : penalty;
            }
        }
    }
    for (const square of anchored) {
        score += board[Math.floor(square / 8)][square % 8] === side ? 18 : -18;
    }
    return score;
}

function movePriority(board: OthelloBoard, move: OthelloMove) {
    const { row, col } = move;
    const r = row < 4 ? 0 : 7;
    const c = col < 4 ? 0 : 7;
    const dr = Math.abs(row - r);
    const dc = Math.abs(col - c);
    if (dr === 0 && dc === 0) return 100;
    if (dr <= 1 && dc <= 1 && board[r][c] === null) return dr && dc ? -40 : -20;
    return dr === 0 || dc === 0 ? 10 : 0;
}

export function chooseOthelloMove(
    board: OthelloBoard, side: OthelloDisc, weights: number[][],
    difficulty: Difficulty, training = false,
): OthelloMove | null {
    const moves = getValidMoves(board, side);
    if (moves.length <= 1) return moves[0] ?? null;

    const empties = board.reduce((sum, row) => sum + row.filter(cell => cell === null).length, 0);
    const ordered = (position: OthelloBoard, legal: OthelloMove[]) =>
        legal.sort((a, b) => movePriority(position, b) - movePriority(position, a));
    ordered(board, moves);
    if (difficulty === 'rookie') {
        return moves.reduce((best, move) => {
            const score = (candidate: OthelloMove) => movePriority(board, candidate)
                + (weights[candidate.row]?.[candidate.col] ?? 0) / 8 + candidate.flipped.length * 2;
            return score(move) > score(best) ? move : best;
        });
    }

    const grandmaster = difficulty === 'grandmaster';
    const depth = training ? 1 : empties <= (grandmaster ? 12 : 9) ? empties : grandmaster ? 6 : 4;
    const deadline = performance.now() + (grandmaster ? 230 : 100);
    let nodes = 0;
    let interrupted = false;

    function search(position: OthelloBoard, toMove: OthelloDisc, remaining: number, empty: number,
        alpha: number, beta: number): number {
        if (!training && (++nodes & 63) === 0 && performance.now() >= deadline) {
            interrupted = true;
            return 0;
        }
        const opponent = opposite(toMove);
        const legal = getValidMoves(position, toMove);
        if (!legal.length) {
            if (empty && getValidMoves(position, opponent).length) {
                return -search(position, opponent, remaining, empty, -beta, -alpha);
            }
            const margin = discMargin(position, toMove);
            return Math.sign(margin) * 100_000 + margin;
        }
        if (remaining === 0) {
            return evaluate(position, toMove, weights, empty, legal.length, getValidMoves(position, opponent).length);
        }
        let best = -Infinity;
        for (const move of ordered(position, legal)) {
            const value = -search(applyOthelloMove(position, move, toMove), opponent, remaining - 1, empty - 1, -beta, -alpha);
            if (interrupted) return 0;
            best = Math.max(best, value);
            alpha = Math.max(alpha, value);
            if (alpha >= beta) break;
        }
        return best;
    }

    // Keep the last fully evaluated depth if the next search exceeds the time budget.
    let best = moves[0];
    for (let horizon = 1; horizon <= depth; horizon++) {
        if (horizon > 1 && performance.now() >= deadline) break;
        let value = -Infinity;
        let candidate = best;
        const rootMoves = [best, ...moves.filter(move => move !== best)];
        for (const move of rootMoves) {
            const score = -search(applyOthelloMove(board, move, side), opposite(side), horizon - 1, empties - 1, -Infinity, -value);
            if (interrupted) break;
            if (score > value) {
                value = score;
                candidate = move;
            }
        }
        if (interrupted) break;
        best = candidate;
    }
    return best;
}
