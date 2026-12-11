import { Chess, type PieceSymbol } from 'chess.js';

const material: Record<PieceSymbol, number> = { p: 100, n: 320, b: 335, r: 500, q: 950, k: 0 };
const mate = 100_000;

function evaluate(game: Chess): number {
    const board = game.board();
    let phase = 0;
    let score = 0;
    let kingScore = 0;
    const bishops = { w: 0, b: 0 };
    const pawnFiles = { w: Array<number>(8).fill(0), b: Array<number>(8).fill(0) };

    board.forEach((rank, row) => rank.forEach((piece, file) => {
        if (!piece) return;
        const sign = piece.color === 'w' ? 1 : -1;
        const advance = piece.color === 'w' ? 6 - row : row - 1;
        const center = 7 - Math.abs(row - 3.5) - Math.abs(file - 3.5);
        let placement = 0;
        switch (piece.type) {
            case 'p': {
                pawnFiles[piece.color][file]++;
                placement = advance * 9 + center * 3;
                const enemy = piece.color === 'w' ? 'b' : 'w';
                const ranksAhead = piece.color === 'w' ? board.slice(0, row) : board.slice(row + 1);
                if (!ranksAhead.some(rank => rank.slice(Math.max(0, file - 1), file + 2)
                    .some(other => other?.type === 'p' && other.color === enemy))) {
                    placement += Math.max(0, advance) ** 2 * 3;
                }
                break;
            }
            case 'n': phase += 1; placement = center * 9; break;
            case 'b': phase += 1; bishops[piece.color]++; placement = center * 5 + Math.max(0, advance) * 2; break;
            case 'r': phase += 2; placement = advance === 5 ? 18 : center * 2; break;
            case 'q': phase += 4; placement = center * 2; break;
            case 'k': kingScore += sign * center; break;
        }
        score += sign * (material[piece.type] + placement);
    }));
    score += 30 * (Number(bishops.w >= 2) - Number(bishops.b >= 2));
    for (const color of ['w', 'b'] as const) {
        const sign = color === 'w' ? 1 : -1;
        pawnFiles[color].forEach((count, file, files) => {
            if (!count) return;
            score -= sign * (Math.max(0, count - 1) * 15 + (!(files[file - 1] || files[file + 1]) ? count * 12 : 0));
        });
    }
    score += kingScore * (10 - Math.min(24, phase) * 0.85);
    return game.turn() === 'w' ? score : -score;
}

function movePriority(move: string): number {
    if (move.endsWith('#')) return 20_000;
    const victim = move.includes('x') ? 1000 : 0;
    const promotion = move.includes('=') ? 800 : 0;
    const attacker = /^[KQRBN]/.test(move) ? material[move[0].toLowerCase() as PieceSymbol] : 100;
    return victim + promotion + (move.endsWith('+') ? 120 : 0) +
        (move.startsWith('O-O') ? 80 : 0) - (victim ? attacker / 10 : 0);
}

export function chooseChessMove(game: Chess, timeMs = 750): string | undefined {
    const root = game.moves().sort((a, b) => movePriority(b) - movePriority(a));
    if (root.length < 2 || root[0].endsWith('#')) return root[0];
    const deadline = performance.now() + timeMs;
    let interrupted = false;
    let nodes = 0;

    function search(depth: number, alpha: number, beta: number, ply: number, quietDepth: number): number {
        if (++nodes > 28_000 || performance.now() >= deadline) {
            interrupted = true;
            return 0;
        }
        const moves = game.moves();
        const inCheck = game.isCheck();
        if (!moves.length) return inCheck ? -mate + ply : 0;
        if (game.isDrawByFiftyMoves() || game.isThreefoldRepetition() || game.isInsufficientMaterial()) return 0;

        let best = -Infinity;
        let candidates = moves;
        if (depth <= 0 && !inCheck) {
            best = evaluate(game);
            if (best >= beta || quietDepth <= 0) return best;
            alpha = Math.max(alpha, best);
            candidates = candidates.filter(move => move.includes('x') || move.includes('='));
        } else if (depth <= 0 && quietDepth <= -2) {
            return evaluate(game);
        }

        for (const move of candidates.sort((a, b) => movePriority(b) - movePriority(a))) {
            game.move(move);
            const score = -search(depth - 1, -beta, -alpha, ply + 1, quietDepth - Number(depth <= 0));
            game.undo();
            if (interrupted) return 0;
            best = Math.max(best, score);
            alpha = Math.max(alpha, best);
            if (alpha >= beta) break;
        }
        return best;
    }

    let best = root[0];
    for (let depth = 1; depth <= 7; depth++) {
        let score = -Infinity;
        let nextBest = best;
        // Reuse the previous iteration's best move to improve pruning.
        for (const move of [best, ...root.filter(move => move !== best)]) {
            game.move(move);
            const value = -search(depth - 1, -Infinity, -score, 1, 4);
            game.undo();
            if (interrupted) return best;
            if (value > score) {
                score = value;
                nextBest = move;
            }
        }
        best = nextBest;
        if (Math.abs(score) >= mate - 100) break;
    }
    return best;
}
