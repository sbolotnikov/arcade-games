export type Side = 'w' | 'b';
export type CheckersVariant = 'american' | 'russian';
export type Checker = { side: Side; king: boolean };
export type CheckersPosition = {
    board: (Checker | null)[];
    turn: Side;
    forcedFrom: number | null;
    pendingCaptures: number[];
    quietTurns: number;
    repetitions: Record<string, number>;
    variant: CheckersVariant;
};
export type CheckersMove = { from: number; to: number; capture: number | null };

export function newCheckers(variant: CheckersVariant = 'american'): CheckersPosition {
    const position: CheckersPosition = {
        board: Array.from({ length: 64 }, (_, index) => {
            const row = Math.floor(index / 8);
            if ((row + index % 8) % 2 === 0 || row === 3 || row === 4) return null;
            return { side: row < 3 ? 'b' : 'w', king: false };
        }),
        turn: variant === 'russian' ? 'w' : 'b',
        forcedFrom: null,
        pendingCaptures: [],
        quietTurns: 0,
        repetitions: {},
        variant,
    };
    position.repetitions[positionKey(position)] = 1;
    return position;
}

function positionKey({ board, turn }: CheckersPosition) {
    return turn + board.map(piece => !piece ? '.' : piece.king ? piece.side.toUpperCase() : piece.side).join('');
}

export function checkersDraw(position: CheckersPosition) {
    if (position.variant === 'russian') {
        if (position.forcedFrom !== null) return null;
        if (position.repetitions[positionKey(position)] >= 3) return 'Draw by repetition';
        return position.quietTurns >= 30 ? 'Draw after 15 king moves per side without a capture' : null;
    }
    return position.quietTurns >= 80 ? 'Draw after 40 moves per side without a capture or man move' : null;
}

function onBoard(row: number, col: number) {
    return row >= 0 && row < 8 && col >= 0 && col < 8;
}

export function checkersMoves({ board, turn, forcedFrom, pendingCaptures, variant }: CheckersPosition): CheckersMove[] {
    const steps: CheckersMove[] = [];
    const jumps: CheckersMove[] = [];

    board.forEach((piece, from) => {
        if (!piece || piece.side !== turn || (forcedFrom !== null && forcedFrom !== from)) return;
        const row = Math.floor(from / 8);
        const col = from % 8;
        const forward = piece.side === 'b' ? 1 : -1;
        const flying = variant === 'russian' && piece.king;
        const directions = piece.king || variant === 'russian' ? [-1, 1] : [forward];
        for (const dr of directions) {
            for (const dc of [-1, 1]) {
                let captured: number | null = null;
                const reach = flying ? 7 : 2;
                for (let distance = 1; distance <= reach; distance++) {
                    const r = row + dr * distance;
                    const c = col + dc * distance;
                    if (!onBoard(r, c)) break;
                    const to = r * 8 + c;
                    const target = board[to];
                    if (target) {
                        if (target.side === turn || captured !== null || pendingCaptures.includes(to)) break;
                        captured = to;
                    } else if (captured !== null) {
                        jumps.push({ from, to, capture: captured });
                    } else {
                        if (piece.king || dr === forward) steps.push({ from, to, capture: null });
                        if (!flying) break;
                    }
                }
            }
        }
    });

    return jumps.length || forcedFrom !== null ? jumps : steps;
}

export function moveChecker(position: CheckersPosition, move: CheckersMove): CheckersPosition {
    const board = [...position.board];
    const piece = board[move.from]!;
    const crowns = !piece.king && Math.floor(move.to / 8) === (piece.side === 'b' ? 7 : 0);
    const russian = position.variant === 'russian';
    let pendingCaptures = position.pendingCaptures;
    board[move.from] = null;
    board[move.to] = crowns ? { ...piece, king: true } : piece;
    if (move.capture !== null) {
        if (russian) pendingCaptures = [...pendingCaptures, move.capture];
        else board[move.capture] = null;
    }
    const next = {
        ...position,
        board,
        pendingCaptures,
        forcedFrom: move.to,
        quietTurns: move.capture !== null || !piece.king ? 0 : position.quietTurns + 1,
    };
    if ((russian || !crowns) && move.capture !== null && checkersMoves(next).length) return next;
    for (const captured of pendingCaptures) board[captured] = null;
    const completed: CheckersPosition = {
        ...next, pendingCaptures: [], forcedFrom: null, turn: position.turn === 'b' ? 'w' : 'b',
    };
    if (russian) {
        const key = positionKey(completed);
        const repetitions = completed.quietTurns ? position.repetitions : {};
        completed.repetitions = { ...repetitions, [key]: (repetitions[key] ?? 0) + 1 };
    }
    return completed;
}
