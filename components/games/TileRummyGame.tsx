'use client';

import { nearbyPath } from '@/features/platform/runtime';
import { useEffect, useState } from 'react';

import { colors, points, inOrder, newMatch, validMeld, playMelds, draw, commitTable, type Match, type Seat, type Tile } from '@/utils/tileRummy';

const tileStyles = [
    'border-rose-500 text-rose-800', 'border-blue-500 text-blue-800',
    'border-emerald-500 text-emerald-800', 'border-amber-500 text-amber-800',
];
function findMeld(rack: Tile[]) {
    const candidates: Tile[][] = [];
    for (let number = 1; number <= 13; number++) {
        const set = colors.flatMap((_, color) => {
            const tile = rack.find(item => item.color === color && item.number === number);
            return tile ? [tile] : [];
        });
        if (set.length >= 3) candidates.push(set);
    }
    colors.forEach((_, color) => {
        for (let start = 1; start <= 11; start++) {
            const run: Tile[] = [];
            for (let number = start; number <= 13; number++) {
                const tile = rack.find(item => item.color === color && item.number === number);
                if (!tile) break;
                run.push(tile);
            }
            if (run.length >= 3) candidates.push(run);
        }
    });
    return candidates.sort((a, b) => points(b) - points(a))[0];
}

function computerMove(match: Match, minimum: number) {
    let rack = match.racks[match.turn];
    const melds: Tile[][] = [];
    for (let meld = findMeld(rack); meld; meld = findMeld(rack)) {
        melds.push(meld);
        rack = rack.filter(tile => !meld.includes(tile));
    }
    if (melds.length && (match.opened[match.turn] || points(melds.flat()) >= minimum)) {
        return playMelds(match, melds);
    }
    if (match.opened[match.turn] || minimum === 0) {
        for (const [index, meld] of match.table.entries()) {
            const tile = rack.find(item => validMeld([...meld, item]));
            if (tile) return playMelds(match, [], { index, tiles: [tile] });
        }
    }
    return draw(match);
}

interface NearbyRummy {
    match: Match;
    seat: Seat;
    minimum: number;
    canAct: boolean;
    submit(table?: number[][]): void;
}

export function TileRummyGame({ onExit, nearby }: { onExit?: () => void; nearby?: NearbyRummy }) {
    const [mode, setMode] = useState<'local' | 'computer'>('local');
    const [localMinimum, setMinimum] = useState(30);
    const [draftTable, setDraftTable] = useState<Tile[][] | null>(null);
    const [localMatch, setMatch] = useState<Match | null>(null);
    const [hidden, setHidden] = useState(false);
    const [selected, setSelected] = useState<number[]>([]);
    const [staged, setStaged] = useState<Tile[][]>([]);
    const [message, setMessage] = useState('');
    const match = nearby?.match ?? localMatch;
    const minimum = nearby?.minimum ?? localMinimum;
    const computerTurn = mode === 'computer' && match?.turn === 1;
    const finished = Boolean(match && (match.racks.some(rack => !rack.length) || match.passes >= 2));

    useEffect(() => {
        if (!match || !computerTurn || finished) return;
        const timer = window.setTimeout(() => {
            setMatch(computerMove(match, minimum));
        }, 500);
        return () => window.clearTimeout(timer);
    }, [match, computerTurn, finished, minimum]);

    function start() {
        setMatch(newMatch());
        setHidden(false);
        clearDraft();
    }

    function clearDraft() {
        setSelected([]);
        setStaged([]);
        setDraftTable(null);
        setMessage('');
    }

    function endTurn(next: Match) {
        setMatch(next);
        clearDraft();
        setHidden(mode === 'local');
    }

    const rack = match?.racks[nearby?.seat ?? match.turn] ?? [];
    const table = draftTable ?? match?.table ?? [];
    const used = new Set([...table, ...staged].flat().map(tile => tile.id));
    const canUseTable = Boolean(match?.opened[match.turn] || minimum === 0);
    const chosen = [...rack.filter(tile => !used.has(tile.id)), ...table.flat()]
        .filter(tile => selected.includes(tile.id));

    function toggle(tile: Tile) {
        setSelected(previous => previous.includes(tile.id)
            ? previous.filter(id => id !== tile.id) : [...previous, tile.id]);
        setMessage('');
    }

    function takeFromTable() {
        return table.map(meld => meld.filter(tile => !selected.includes(tile.id)));
    }

    function commit() {
        if (!match) return;
        const groups = [...table.filter(meld => meld.length), ...staged].map(meld => meld.map(tile => tile.id));
        try {
            const next = commitTable(match, groups, minimum);
            if (nearby) nearby.submit(groups);
            else endTurn(next);
        } catch (error) {
            setMessage(error instanceof Error ? error.message : 'Invalid meld.');
        }
    }
    const canAct = Boolean(match && !hidden && !computerTurn && !finished && (!nearby || nearby.canAct));
    const player = (seat: Seat) => mode === 'computer' ? (seat === 0 ? 'You' : 'Computer') : `Player ${seat + 1}`;
    const winner = match && (points(match.racks[0]) === points(match.racks[1])
        ? 'Draw' : `${player(points(match.racks[0]) < points(match.racks[1]) ? 0 : 1)} wins`);

    return (
        <div className={nearby ? 'text-slate-100' : 'h-dvh overflow-y-auto bg-slate-950 p-3 text-slate-100 sm:p-6'}>
            <div className="mx-auto grid max-w-4xl gap-4">
                {!nearby && <>
                <header className="flex flex-wrap items-center justify-between gap-2">
                    <button type="button" onClick={onExit} className="min-h-11 rounded-lg px-3 hover:bg-slate-800">← Arcade</button>
                    <h1 className="text-xl font-bold">Tile Rummy</h1>
                    <label className="flex items-center gap-2">Mode
                        <select value={mode} onChange={event => {
                            setMode(event.target.value === 'computer' ? 'computer' : 'local');
                            start();
                        }} className="min-h-11 rounded-lg border border-slate-700 bg-slate-900 px-2">
                            <option value="local">Two Players</option>
                            <option value="computer">Vs. Computer</option>
                        </select>
                    </label>
                    <a className="text-sm text-cyan-200 underline" href={nearbyPath("tile-rummy")}>Nearby Multiplayer</a>
                </header>
                <label className="flex items-center gap-2 text-sm">
                    Opening minimum
                    <select value={minimum} onChange={event => {
                        setMinimum(Number(event.target.value));
                        clearDraft();
                    }} className="min-h-11 rounded-lg border border-slate-700 bg-slate-900 px-2">
                        <option value={30}>30 points</option>
                        <option value={20}>20 points</option>
                        <option value={10}>10 points</option>
                        <option value={0}>None</option>
                    </select>
                </label>
                </>}
                <p className="text-sm text-slate-300">Build runs of consecutive numbers in one color or sets of the same number in different colors. Every group must have at least three tiles when you end your turn.</p>
                {!match ? (
                    <button type="button" onClick={start} className="min-h-12 rounded-xl bg-teal-300 font-bold text-slate-950">Start Game</button>
                ) : (
                    <>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            {!nearby && <p role="status" className="font-semibold text-teal-200">{finished ? winner : computerTurn ? 'Computer is thinking…' : `${player(match.turn)} to play`}</p>}
                            <p className="text-sm text-slate-300">{player(0)}: {match.racks[0].length} · {player(1)}: {match.racks[1].length} · Draw pile: {match.pile.length}</p>
                            {!nearby && <button type="button" onClick={start} className="min-h-11 rounded-lg border border-slate-700 px-3">Restart</button>}
                        </div>
                        <section className="rounded-xl border border-teal-800 bg-teal-950/70 p-3">
                            <h2 className="mb-2 font-semibold">Table</h2>
                            {!table.some(meld => meld.length) && <p className="text-sm text-teal-100/70">Played melds appear here.</p>}
                            <div className="flex flex-wrap gap-3">
                                {table.map((meld, index) => {
                                    if (!meld.length) return null;
                                    const remaining = takeFromTable()[index];
                                    const canExtend = canAct && canUseTable && chosen.length > 0
                                        && chosen.some(tile => !meld.includes(tile)) && validMeld([...remaining, ...chosen]);
                                    return (
                                        <div key={index} className="grid gap-1 rounded-lg bg-slate-950/60 p-2">
                                            <div className="flex flex-wrap gap-1">
                                                {meld.map(tile => canAct && canUseTable ? (
                                                    <button key={tile.id} type="button"
                                                        aria-label={`Table ${colors[tile.color]} ${tile.number}`}
                                                        aria-pressed={selected.includes(tile.id)}
                                                        className="touch-manipulation rounded aria-pressed:ring-2 aria-pressed:ring-cyan-300"
                                                        onClick={() => toggle(tile)}>
                                                        <TileFace tile={tile} />
                                                    </button>
                                                ) : <TileFace key={tile.id} tile={tile} />)}
                                            </div>
                                            {!validMeld(meld) && <span className="text-xs text-amber-200">Incomplete group</span>}
                                            {canExtend && <button type="button" className="min-h-11 rounded bg-teal-800 px-2" onClick={() => {
                                                const next = takeFromTable();
                                                next[index] = [...remaining, ...chosen].sort(inOrder);
                                                setDraftTable(next);
                                                setSelected([]);
                                            }}>Add to group</button>}
                                        </div>
                                    );
                                })}
                            </div>
                        </section>
                        {hidden && !finished && <button type="button" onClick={() => setHidden(false)} className="min-h-12 rounded-xl bg-teal-300 font-bold text-slate-950">Reveal {player(match.turn)}’s rack</button>}
                        {(canAct || nearby) && (
                            <section className="grid gap-3 rounded-xl border border-slate-700 bg-slate-900 p-3">
                                <h2 className="font-semibold">Your rack</h2>
                                <div className="flex flex-wrap gap-1.5">
                                    {rack.filter(tile => !used.has(tile.id)).map(tile => (
                                        <button type="button" key={tile.id} disabled={!canAct} aria-label={`${colors[tile.color]} ${tile.number}`} aria-pressed={selected.includes(tile.id)}
                                            className="rounded touch-manipulation aria-pressed:ring-2 aria-pressed:ring-cyan-300"
                                            onClick={() => toggle(tile)}>
                                            <TileFace tile={tile} />
                                        </button>
                                    ))}
                                </div>
                                {staged.length > 0 && <p className="text-sm text-teal-200">{staged.length} melds ready · {points(staged.flat())} points</p>}
                                {message && <p role="alert" className="text-sm text-amber-200">{message}</p>}
                                {canAct && <div className="flex flex-wrap gap-2 [&_button]:min-h-11 [&_button]:rounded-lg [&_button]:bg-slate-700 [&_button]:px-3 [&_button:disabled]:opacity-40">
                                    <button type="button" disabled={!chosen.length} onClick={() => {
                                        if (!validMeld(chosen)) {
                                            setMessage('Choose a valid run or set of at least three tiles.');
                                            return;
                                        }
                                        setDraftTable(takeFromTable());
                                        setStaged([...staged, [...chosen].sort(inOrder)]);
                                        setSelected([]);
                                        setMessage('');
                                    }}>Stage meld</button>
                                    <button type="button" disabled={!draftTable && !staged.length} onClick={commit}>Finish turn</button>
                                    <button type="button" disabled={!draftTable && !staged.length && !chosen.length} onClick={clearDraft}>Reset draft</button>
                                    <button type="button" onClick={() => nearby ? nearby.submit() : endTurn(draw(match))}>{match.pile.length ? 'Draw and end turn' : 'Pass turn'}</button>
                                </div>}
                            </section>
                        )}
                    </>
                )}
            </div>
        </div>
    );
}

function TileFace({ tile }: { tile: Tile }) {
    return <span title={`${colors[tile.color]} ${tile.number}`} className={`grid h-12 w-10 place-items-center rounded border-b-4 bg-stone-100 font-mono font-black ${tileStyles[tile.color]}`}>{tile.number}<span className="text-[9px] leading-none">{colors[tile.color][0]}</span></span>;
}
