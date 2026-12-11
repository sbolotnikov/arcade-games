'use client';

import { nearbyPath } from '@/features/platform/runtime';
import { chooseCheckersMove, loadCheckersHabits, recordCheckersMove } from '@/utils/checkersAi';
import { chooseChessMove } from '@/utils/chessAi';
import ChessPawn from '@/components/ChessPawn';
import { useEffect, useMemo, useState } from 'react';
import { Chess, type Move, type PieceSymbol, type Square } from 'chess.js';
import { ArrowLeft, RotateCcw } from 'lucide-react';
import {
    checkersDraw, checkersMoves, moveChecker, newCheckers,
    type Checker, type CheckersMove, type Side,
} from '@/utils/checkers';

type Game = 'chess' | 'checkers' | 'russian-checkers';
type BoardMove =
    | { game: 'chess'; from: number; to: number; move: Move }
    | ({ game: 'checkers' } & CheckersMove);

const chessPieces: Record<PieceSymbol, string> = {
    k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '',
};
const pieceNames: Record<PieceSymbol, string> = {
    k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn',
};
const files = 'abcdefgh';
const squareName = (index: number) => `${files[index % 8]}${8 - Math.floor(index / 8)}`;
const squareIndex = (square: Square) => (8 - Number(square[1])) * 8 + files.indexOf(square[0]);
const sideName = (side: Side) => side === 'w' ? 'White' : 'Black';

export function StrategyBoardGame({ game, onExit }: { game: Game; onExit: () => void }) {
    const variant = game === 'russian-checkers' ? 'russian' : 'american';
    const title = game === 'chess' ? 'Chess' : game === 'russian-checkers' ? 'Russian Checkers' : 'Checkers';
    const [habits, setHabits] = useState(() => loadCheckersHabits(variant));
    const [mode, setMode] = useState<'local' | 'computer'>('local');
    const [playerSide, setPlayerSide] = useState<Side>(game === 'chess' ? 'w' : 'b');
    const [chessHistory, setChessHistory] = useState<string[]>([]);
    const [checkers, setCheckers] = useState(() => newCheckers(variant));
    const [selected, setSelected] = useState<number | null>(null);
    const [promotion, setPromotion] = useState<BoardMove[]>([]);
    const [undoHistory, setUndoHistory] = useState<{ chessHistory: string[]; checkers: ReturnType<typeof newCheckers>; lastMove: BoardMove | null }[]>([]);
    const [lastMove, setLastMove] = useState<BoardMove | null>(null);

    const chess = useMemo(() => {
        const position = new Chess();
        chessHistory.forEach(move => position.move(move));
        return position;
    }, [chessHistory]);
    const moves = useMemo<BoardMove[]>(() => game === 'chess'
        ? chess.moves({ verbose: true }).map(move => ({
            game: 'chess', from: squareIndex(move.from), to: squareIndex(move.to), move,
        }))
        : checkersMoves(checkers).map(move => ({ game: 'checkers', ...move })), [game, chess, checkers]);

    const turn = game === 'chess' ? chess.turn() : checkers.turn;
    const inCheck = game === 'chess' && chess.isCheck();
    let result: string | null = null;
    if (game === 'chess') {
        if (chess.isCheckmate()) result = `${sideName(turn === 'w' ? 'b' : 'w')} wins by checkmate`;
        else if (chess.isStalemate()) result = 'Draw by stalemate';
        else if (chess.isThreefoldRepetition()) result = 'Draw by repetition';
        else if (chess.isInsufficientMaterial()) result = 'Draw by insufficient material';
        else if (chess.isDraw()) result = 'Draw by the fifty-move rule';
    } else if (!moves.length) {
        result = `${sideName(turn === 'w' ? 'b' : 'w')} wins`;
    } else {
        result = checkersDraw(checkers);
    }

    const computerTurn = mode === 'computer' && turn !== playerSide && !result;
    const activeSquare = game !== 'chess' ? checkers.forcedFrom ?? selected : selected;
    const forcedJump = game !== 'chess' && checkers.forcedFrom !== null;

    function undo() {
        const previous = undoHistory.at(-1);
        if (!previous) return;
        setUndoHistory(history => history.slice(0, -1));
        setChessHistory(previous.chessHistory);
        setCheckers(previous.checkers);
        setLastMove(previous.lastMove);
        setSelected(null);
        setPromotion([]);
    }

    function reset() {
        setUndoHistory([]);
        setChessHistory([]);
        setCheckers(newCheckers(variant));
        setSelected(null);
        setPromotion([]);
        setLastMove(null);
    }

    useEffect(() => {
        if (!computerTurn || game !== 'chess' || !moves.length) return;
        let worker: Worker | undefined;
        let fallbackTimer: number | undefined;
        let completed = false;
        function finish(san?: string) {
            if (completed) return;
            const best = moves.find(move => move.game === 'chess' && move.move.san === san);
            if (best?.game !== 'chess') return;
            completed = true;
            worker?.terminate();
            window.clearTimeout(fallbackTimer);
            setChessHistory(history => [...history, best.move.san]);
            setLastMove(best);
        }
        function fallback() {
            if (completed) return;
            worker?.terminate();
            window.clearTimeout(fallbackTimer);
            const position = new Chess();
            chessHistory.forEach(move => position.move(move));
            finish(chooseChessMove(position, 125));
        }
        try {
            worker = new Worker(new URL('../../utils/chessAi.worker.ts', import.meta.url));
            worker.onmessage = ({ data }: MessageEvent<string | undefined>) => {
                if (data) finish(data);
                else fallback();
            };
            worker.onerror = fallback;
            worker.postMessage(chessHistory);
            fallbackTimer = window.setTimeout(fallback, 2200);
        } catch {
            fallbackTimer = window.setTimeout(fallback, 0);
        }
        return () => {
            completed = true;
            worker?.terminate();
            window.clearTimeout(fallbackTimer);
        };
    }, [computerTurn, game, moves, chessHistory]);

    useEffect(() => {
        if (!computerTurn || game === 'chess' || !moves.length) return;
        const timer = window.setTimeout(() => {
            const best = chooseCheckersMove(checkers, habits);
            if (!best) return;
            setCheckers(moveChecker(checkers, best));
            setLastMove({ game: 'checkers', ...best });
        }, 300);
        return () => window.clearTimeout(timer);
    }, [computerTurn, moves, checkers, game, habits]);

    function play(move: BoardMove) {
        if (mode === 'local' || !forcedJump) {
            setUndoHistory(history => [...history, { chessHistory, checkers, lastMove }]);
        }
        if (move.game === 'chess') setChessHistory(history => [...history, move.move.san]);
        else {
            if (mode === 'computer') setHabits(recordCheckersMove(checkers, move, habits));
            setCheckers(moveChecker(checkers, move));
        }
        setLastMove(move);
        setSelected(null);
        setPromotion([]);
    }

    function selectSquare(index: number) {
        if (result || computerTurn || promotion.length) return;
        const choices = moves.filter(move => move.from === activeSquare && move.to === index);
        if (choices.length > 1) setPromotion(choices);
        else if (choices.length === 1) play(choices[0]);
        else if (!forcedJump) setSelected(index !== selected && moves.some(move => move.from === index) ? index : null);
    }

    const board = game === 'chess'
        ? chess.board().flat().map(piece => piece ? { side: piece.color, type: piece.type } : null)
        : checkers.board;
    const flipped = mode === 'computer' && playerSide === 'b';
    const displayBoard = flipped ? [...board].reverse() : board;
    const status = result || (computerTurn ? 'Computer is thinking…' :
        `${sideName(turn)} to move${inCheck ? ' · Check' : forcedJump ? ' · Continue jumping' :
            game !== 'chess' && moves.some(move => move.game === 'checkers' && move.capture !== null) ? ' · Capture required' : ''}`);

    return (
        <main className="h-dvh overflow-y-auto overscroll-contain bg-slate-950 px-3 py-4 text-slate-100 sm:px-6">
            <div className="mx-auto flex w-full max-w-xl flex-col gap-3">
                <header className="flex items-center justify-between gap-2">
                    <button type="button" onClick={onExit} className="inline-flex min-h-11 items-center gap-2 rounded-lg px-2 hover:bg-slate-800">
                        <ArrowLeft size={18} /> Arcade
                    </button>
                    <h1 className="text-center text-base font-bold sm:text-xl">{title}</h1>
                    <div className="flex gap-1">
                        <button type="button" onClick={undo} disabled={!undoHistory.length}
                            className="min-h-11 rounded-lg px-2 hover:bg-slate-800 disabled:opacity-40">
                            Undo
                        </button>
                        <button type="button" onClick={reset} className="inline-flex min-h-11 items-center gap-2 rounded-lg px-2 hover:bg-slate-800">
                            <RotateCcw size={16} /> Restart
                        </button>
                    </div>
                </header>
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="flex min-h-11 items-center gap-2 text-sm">
                        Mode
                        <select value={mode} onChange={event => {
                            setMode(event.target.value === 'computer' ? 'computer' : 'local');
                            reset();
                        }} className="min-h-11 rounded-lg border border-slate-600 bg-slate-900 px-2">
                            <option value="local">Two Players (Local)</option>
                            <option value="computer">{game === 'chess' ? 'Vs. Computer' : 'Vs. Adaptive Computer'}</option>
                        </select>
                    </label>
                    <a href={nearbyPath(game)} className="inline-flex min-h-11 items-center rounded-lg border border-cyan-300/35 px-3 text-xs font-semibold text-cyan-200 hover:bg-cyan-300/10">Nearby Multiplayer</a>
                    {mode === 'computer' && (
                        <label className="flex min-h-11 items-center gap-2 text-sm">
                            Play as
                            <select value={playerSide} onChange={event => {
                                setPlayerSide(event.target.value === 'b' ? 'b' : 'w');
                                reset();
                            }} className="min-h-11 rounded-lg border border-slate-600 bg-slate-900 px-2">
                                <option value="w">White</option>
                                <option value="b">Black</option>
                            </select>
                        </label>
                    )}
                    <p role="status" className="text-sm font-semibold text-amber-200">{status}</p>
                </div>
                <div className="relative mx-auto w-full max-w-[min(100%,calc(100dvh-10rem))] max-sm:max-w-full">
                    <div aria-label={`${title} board`} className="grid aspect-square w-full grid-cols-8 grid-rows-8 overflow-hidden rounded-lg border-2 border-slate-600">
                        {displayBoard.map((piece, displayIndex) => {
                            const index = flipped ? 63 - displayIndex : displayIndex;
                            const dark = (Math.floor(index / 8) + index % 8) % 2 === 1;
                            const target = moves.some(move => move.from === activeSquare && move.to === index);
                            const marked = lastMove?.from === index || lastMove?.to === index;
                            const name = !piece ? 'empty' : `${sideName(piece.side)} ${'type' in piece ? pieceNames[piece.type] : piece.king ? 'king' : 'checker'}`;
                            return (
                                <button key={index} type="button" aria-label={`${squareName(index)}, ${name}${target ? ', legal destination' : ''}`}
                                    aria-pressed={activeSquare === index}
                                    aria-disabled={Boolean(result || computerTurn || promotion.length)}
                                    onClick={() => selectSquare(index)}
                                    className={`relative grid min-w-0 touch-manipulation select-none place-items-center focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-sky-500 ${dark ? 'bg-teal-800' : 'bg-stone-200'} ${marked ? 'shadow-[inset_0_0_0_3px_rgba(251,191,36,0.55)]' : ''} ${activeSquare === index ? 'ring-4 ring-inset ring-amber-400' : ''}`}>
                                    {displayIndex % 8 === 0 && <span aria-hidden className={`pointer-events-none absolute left-0.5 top-0 text-[9px] font-bold ${dark ? 'text-teal-100' : 'text-teal-950'}`}>{8 - Math.floor(index / 8)}</span>}
                                    {displayIndex >= 56 && <span aria-hidden className={`pointer-events-none absolute bottom-0 right-0.5 text-[9px] font-bold ${dark ? 'text-teal-100' : 'text-teal-950'}`}>{files[index % 8]}</span>}
                                    {piece && ('type' in piece ? (piece.type === 'p' ? <ChessPawn white={piece.side === 'w'} /> : (
                                        <span aria-hidden className="pointer-events-none leading-none text-[clamp(1rem,min(8vw,8dvh),3rem)]"
                                            style={{ color: piece.side === 'w' ? '#fff8e5' : '#101827', WebkitTextStroke: piece.side === 'w' ? '1px #263245' : '1px #8796a4' }}>
                                            {chessPieces[piece.type]}
                                        </span>
                                    )) : <CheckerDisc piece={piece} captured={checkers.pendingCaptures.includes(index)} />)}
                                    {target && <span aria-hidden className={`pointer-events-none absolute rounded-full ${piece ? 'size-4/5 border-4 border-amber-400' : 'size-1/4 bg-amber-400 ring-1 ring-slate-900/60'}`} />}
                                </button>
                            );
                        })}
                    </div>
                    {promotion.length > 0 && (
                        <div role="group" aria-label="Pawn promotion" className="absolute inset-0 flex items-center justify-center bg-slate-950/75">
                            <div className="rounded-xl border border-slate-600 bg-slate-900 p-3 text-center shadow-xl">
                                <p className="mb-2 font-semibold">Promote pawn</p>
                                <div className="flex flex-wrap justify-center gap-1">
                                    {promotion.map(choice => {
                                        if (choice.game !== 'chess' || !choice.move.promotion) return null;
                                        const type = choice.move.promotion;
                                        return <button autoFocus={type === 'q'} key={type} type="button" aria-label={pieceNames[type]}
                                            onClick={() => play(choice)} className="min-h-11 min-w-11 rounded-lg bg-slate-700 text-2xl hover:bg-slate-600">{chessPieces[type]}</button>;
                                    })}
                                </div>
                                <button type="button" onClick={() => setPromotion([])} className="mt-1 min-h-11 px-3 text-sm">Cancel</button>
                            </div>
                        </div>
                    )}
                </div>
                <p className="text-center text-xs text-slate-400">
                    {game === 'checkers' ? 'American checkers · Black moves first · Jumps are mandatory' : game === 'russian-checkers'
                        ? 'White moves first · Backward captures · Flying kings' : 'White moves first'}
                </p>
            </div>
        </main>
    );
}

function CheckerDisc({ piece, captured }: { piece: Checker; captured: boolean }) {
    return <span aria-hidden className={`grid aspect-square w-[68%] place-items-center rounded-full border-2 text-[clamp(0.6rem,3vw,1rem)] font-bold shadow-md ${captured ? 'opacity-35' : ''} ${piece.side === 'w' ? 'border-stone-400 bg-stone-100 text-slate-900' : 'border-slate-400 bg-slate-900 text-amber-200'}`}>
        {piece.king ? 'K' : ''}
    </span>;
}
