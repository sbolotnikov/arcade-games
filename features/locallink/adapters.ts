import { Chess, type Square } from 'chess.js';
import type { OthelloBoard, OthelloDisc, RenjuBoard, RenjuRuleMode } from '../../types';
import { createInitialBoard, getValidMoves, applyOthelloMove } from '../../utils/othello';
import { checkersDraw, checkersMoves, moveChecker, newCheckers, type CheckersPosition, type CheckersVariant } from '../../utils/checkers';
import { BOARD_SIZE, checkRenjuFoul, checkWinAt, createInitialBoard as createRenju } from '../../utils/renju';
import { backgammonAdapter, rummyAdapter } from './raceAdapters';
import type { MatchConfig, WireMove } from './protocol';

export type Color = 'black' | 'white';
export type Result = { winner: Color | null; reason: string };
export type BoardCell = { color: Color; piece?: string; captured?: boolean } | null;
export interface GameState {
    board: BoardCell[];
    turn: Color;
    result: Result | null;
    forcedFrom?: number | null;
    note?: string;
}
export interface GameAdapter<State extends GameState = GameState> {
    id: MatchConfig['game'];
    title: string;
    version: string;
    rulesets: readonly string[];
    size: number;
    boardStyle: 'othello' | 'strategy' | 'renju' | 'backgammon' | 'rummy';
    create(config: MatchConfig): State;
    legal(state: State, config: MatchConfig): WireMove[];
    authorize?(state: State, move: WireMove): WireMove;
    resolve?(state: State, move: WireMove): WireMove;
    apply(state: State, move: WireMove, config: MatchConfig): State;
    canonical(state: State): unknown;
}
export const opposite = (color: Color): Color => color === 'black' ? 'white' : 'black';
export const colorOf = (side: string): Color => side.toLowerCase() === 'b' ? 'black' : 'white';
export const sameMove = (a: WireMove, b: WireMove) => a.to === b.to && a.from === b.from && a.promotion === b.promotion;

type OthelloState = GameState & { discs: OthelloBoard };
const colorToDisc = (color: Color): OthelloDisc => color === 'black' ? 'B' : 'W';
function othelloView(discs: OthelloBoard, turn: Color, result: Result | null, note?: string): OthelloState {
    return { discs, board: discs.flat().map(piece => piece ? { color: colorOf(piece) } : null), turn, result, note };
}

export const othelloAdapter: GameAdapter<OthelloState> = {
    id: 'othello', title: 'Othello', version: 'arcade-othello@1', rulesets: ['standard'], size: 8, boardStyle: 'othello',
    create: () => othelloView(createInitialBoard(), 'black', null),
    legal: state => state.result ? [] : getValidMoves(state.discs, colorToDisc(state.turn))
        .map(move => ({ to: move.row * 8 + move.col })),
    apply: (state, move) => {
        const side = colorToDisc(state.turn);
        const placement = getValidMoves(state.discs, side).find(item => item.row * 8 + item.col === move.to)!;
        const next = applyOthelloMove(state.discs, placement, side);
        const other = opposite(state.turn);
        if (getValidMoves(next, colorToDisc(other)).length) return othelloView(next, other, null);
        if (getValidMoves(next, side).length) return othelloView(next, state.turn, null, (other === 'black' ? 'Black' : 'White') + ' passes');
        const discs = next.flat();
        const black = discs.filter(disc => disc === 'B').length;
        const white = discs.filter(disc => disc === 'W').length;
        return othelloView(next, state.turn, {
            winner: black === white ? null : black > white ? 'black' : 'white',
            reason: `Black ${black} – White ${white}`,
        });
    },
    canonical: state => [state.discs, state.turn, state.result],
};

const toIndex = (square: Square) => (8 - Number(square[1])) * 8 + square.charCodeAt(0) - 97;
const toSquare = (index: number) => (String.fromCharCode(97 + index % 8) + (8 - Math.floor(index / 8))) as Square;
type ChessState = GameState & { engine: Chess; history: string[] };

function chessPosition(history: string[]): ChessState {
    const engine = new Chess();
    for (const move of history) engine.move(move);
    const turn = colorOf(engine.turn());
    const draw = engine.isStalemate() ? 'Stalemate' : engine.isThreefoldRepetition() ? 'Threefold repetition'
        : engine.isInsufficientMaterial() ? 'Insufficient material' : engine.isDraw() ? 'Draw by move limit' : null;
    return {
        engine, history, turn,
        board: engine.board().flat().map(piece => piece ? { color: colorOf(piece.color), piece: piece.type } : null),
        result: engine.isCheckmate() ? { winner: opposite(turn), reason: 'Checkmate' } : draw ? { winner: null, reason: draw } : null,
        note: engine.inCheck() ? 'Check' : undefined,
    };
}

const chessAdapter: GameAdapter<ChessState> = {
    id: 'chess', title: 'Chess', version: 'chess.js@1.4.0', rulesets: ['standard'], size: 8, boardStyle: 'strategy',
    create: () => chessPosition([]),
    legal: state => state.result ? [] : state.engine.moves({ verbose: true }).map(move => ({
        from: toIndex(move.from), to: toIndex(move.to), promotion: move.promotion as WireMove['promotion'],
    })),
    apply: (state, move) => {
        const from = toSquare(move.from!);
        const san = state.engine.moves({ square: from, verbose: true })
            .find(candidate => candidate.to === toSquare(move.to) && candidate.promotion === move.promotion)!.san;
        return chessPosition([...state.history, san]);
    },
    canonical: state => [state.engine.fen(), state.history],
};

type CheckersState = GameState & { position: CheckersPosition };
function checkerPosition(position: CheckersPosition): CheckersState {
    const turn = colorOf(position.turn);
    const noMoves = !checkersMoves(position).length;
    const draw = checkersDraw(position);
    return {
        position, turn, forcedFrom: position.forcedFrom,
        board: position.board.map((piece, index) => piece ? {
            color: colorOf(piece.side), piece: piece.king ? 'king' : undefined,
            captured: position.pendingCaptures.includes(index),
        } : null),
        result: noMoves ? { winner: opposite(turn), reason: 'No legal moves' } : draw ? { winner: null, reason: draw } : null,
        note: position.forcedFrom === null ? undefined : 'Continue the capture',
    };
}

function checkersAdapter(variant: CheckersVariant): GameAdapter<CheckersState> {
    const russian = variant === 'russian';
    return {
        id: russian ? 'russian-checkers' : 'checkers',
        title: russian ? 'Russian Checkers' : 'Checkers',
        version: 'arcade-checkers-' + variant + '@1', rulesets: [variant], size: 8, boardStyle: 'strategy',
        create: () => checkerPosition(newCheckers(variant)),
        legal: state => state.result ? [] : checkersMoves(state.position).map(({ from, to }) => ({ from, to })),
        apply: (state, move) => checkerPosition(moveChecker(state.position, checkersMoves(state.position)
            .find(candidate => candidate.from === move.from && candidate.to === move.to)!)),
        canonical: state => {
            const { board, turn, forcedFrom, pendingCaptures, quietTurns, repetitions } = state.position;
            return [board.map(piece => piece ? [piece.side, piece.king] : null), turn, forcedFrom, pendingCaptures,
                quietTurns, Object.entries(repetitions).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0), variant];
        },
    };
}

type RenjuState = GameState & { stones: RenjuBoard };
function renjuPosition(stones: RenjuBoard, turn: Color, result: Result | null): RenjuState {
    return { stones, board: stones.flat().map(piece => piece ? { color: colorOf(piece) } : null), turn, result };
}

const renjuAdapter: GameAdapter<RenjuState> = {
    id: 'renju', title: 'Renju', version: 'arcade-renju@1', rulesets: ['renju', 'freestyle'], size: BOARD_SIZE, boardStyle: 'renju',
    create: () => renjuPosition(createRenju(), 'black', null),
    legal: (state, config) => state.result ? [] : state.stones.flatMap((row, r) => row.flatMap((piece, c) =>
        piece || (state.turn === 'black' && config.rules === 'renju' && checkRenjuFoul(state.stones, r, c).isFoul)
            ? [] : [{ to: r * BOARD_SIZE + c }])),
    apply: (state, move, config) => {
        const row = Math.floor(move.to / BOARD_SIZE);
        const col = move.to % BOARD_SIZE;
        const stones = state.stones.map(line => [...line]);
        const player = state.turn === 'black' ? 'B' : 'W';
        stones[row][col] = player;
        const win = checkWinAt(stones, row, col, player, config.rules as RenjuRuleMode).isWin;
        const result = win ? { winner: state.turn, reason: 'Five in a row' }
            : stones.every(line => line.every(Boolean)) ? { winner: null, reason: 'Full board' } : null;
        return renjuPosition(stones, result ? state.turn : opposite(state.turn), result);
    },
    canonical: state => [state.stones, state.turn, state.result],
};

export const games: GameAdapter[] = [othelloAdapter, chessAdapter, checkersAdapter('american'), checkersAdapter('russian'), renjuAdapter, backgammonAdapter, rummyAdapter];

export function adapterFor(config: MatchConfig) {
    const adapter = games.find(game => game.id === config.game);
    if (!adapter || adapter.version !== config.engine || !adapter.rulesets.includes(config.rules)) {
        throw new Error('Game rules or engine version differ. Update both devices.');
    }
    return adapter;
}
