'use client';

import { nativeHaptic } from '@/features/platform/NativeRuntime';
import { useEffect, useState, useSyncExternalStore } from 'react';
import ChessPawn from '@/components/ChessPawn';
import { BackgammonGame } from '@/components/games/BackgammonGame';
import { TileRummyGame } from '@/components/games/TileRummyGame';
import type { BackgammonState, RummyState } from './raceAdapters';
import { adapterFor, games, opposite, type Color } from './adapters';
import { connection, displayError } from './connection';
import { download } from './Pairing';
import { session, savedMatches } from './session';
import type { MatchConfig, WireMove } from './protocol';

export const localButton = 'min-h-11 rounded-lg border border-cyan-300/35 px-4 py-2 font-semibold hover:bg-cyan-300/15 disabled:opacity-50';
const panel = 'grid gap-3 rounded-2xl border border-slate-700 bg-slate-900 p-4';
const field = 'min-h-11 rounded-lg border border-slate-600 bg-slate-950 px-3';
const colorLabel = (color: Color) => color === 'black' ? 'Black' : 'White';
const renderClock = (ms: number) => `${Math.floor(Math.ceil(ms / 1000) / 60)}:${String(Math.ceil(ms / 1000) % 60).padStart(2, '0')}`;

export function useLocalMatch() {
    return useSyncExternalStore(session.subscribe, session.snapshot, session.serverSnapshot);
}

export default function Lobby() {
    const peer = useSyncExternalStore(connection.subscribe, connection.getSnapshot, connection.getServerSnapshot);
    const view = useLocalMatch();
    const [gameId, setGameId] = useState<MatchConfig['game']>('othello');
    const [rules, setRules] = useState('');
    const [side, setSide] = useState<Color | 'random'>('random');
    const [time, setTime] = useState<MatchConfig['time']>('untimed');
    const [minimum, setMinimum] = useState<NonNullable<MatchConfig['minimum']>>(30);
    const [chat, setChat] = useState(true);
    const [takebacks, setTakebacks] = useState(false);
    const [error, setError] = useState('');
    const [saved, setSaved] = useState<ReturnType<typeof savedMatches>>([]);

    useEffect(() => {
        const requested = window.location.hash.slice(1);
        const game = games.find(item => item.id === requested);
        if (game) setGameId(game.id);
    }, []);
    useEffect(() => {
        try { setSaved(savedMatches()); }
        catch { setError('Local match storage is unavailable.'); }
    }, [view.match, view.notice, peer.profile]);

    const host = peer.role === 'host';
    const game = games.find(item => item.id === gameId) ?? games[0];
    const { match, invite, accepted, resume } = view;
    const action = async (run: () => unknown) => {
        setError('');
        try { await run(); } catch (error) { setError(displayError(error)); }
    };
    const inviteGame = () => session.invite({
        game: game.id, engine: game.version, rules: game.rulesets.includes(rules) ? rules : game.rulesets[0],
        hostColor: side === 'random' ? (crypto.getRandomValues(new Uint8Array(1))[0] % 2 ? 'black' : 'white') : side,
        time, chat, takebacks, minimum: game.id === 'tile-rummy' ? minimum : undefined,
    });

    return <>
        {peer.phase === 'Connected' && !match && !invite && !resume && <section className={panel}>
            <h2 className="text-lg font-bold">Multiplayer lobby</h2>
            {host ? <div className="grid gap-3 sm:grid-cols-2">
                <label className="grid gap-1">Game<select className={field} value={game.id} onChange={event => {
                    setGameId(event.target.value as MatchConfig['game']);
                    setRules('');
                }}>{games.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
                <label className="grid gap-1">Rules<select className={field}
                    value={game.rulesets.includes(rules) ? rules : game.rulesets[0]}
                    onChange={event => setRules(event.target.value)}>
                    {game.rulesets.map(item => <option key={item}>{item}</option>)}
                </select></label>
                <label className="grid gap-1">Host color<select className={field} value={side}
                    onChange={event => setSide(event.target.value as typeof side)}>
                    <option value="random">Random</option><option value="black">Black</option><option value="white">White</option>
                </select></label>
                <label className="grid gap-1">Time control<select className={field} value={time}
                    onChange={event => setTime(event.target.value as MatchConfig['time'])}>
                    <option value="untimed">Untimed</option><option value="5+0">5 minutes</option><option value="10+5">10 minutes + 5 seconds</option>
                </select></label>
                {game.id === 'tile-rummy' && <label className="grid gap-1">Opening minimum
                    <select className={field} value={minimum} onChange={event => setMinimum(Number(event.target.value) as typeof minimum)}>
                        <option value={30}>30 points</option><option value={20}>20 points</option>
                        <option value={10}>10 points</option><option value={0}>None</option>
                    </select>
                </label>}
                <label className="flex items-center gap-2"><input type="checkbox" checked={chat} onChange={event => setChat(event.target.checked)} /> Enable chat</label>
                <label className="flex items-center gap-2"><input type="checkbox" checked={takebacks} onChange={event => setTakebacks(event.target.checked)} /> Enable takebacks</label>
                <button className={localButton} disabled={view.pending} onClick={() => action(inviteGame)}>Invite opponent</button>
            </div> : <p>Waiting for the host to choose a game.</p>}
        </section>}
        {invite && <section className={panel}>
            <h2 className="font-bold">{adapterFor(invite.config).title} invitation</h2>
            <p>{invite.config.rules} · {invite.config.time} · Host plays {gameSide(invite.config.game, invite.config.hostColor)} · Chat {invite.config.chat ? 'on' : 'off'} ? Takebacks {invite.config.takebacks ? 'on' : 'off'}{invite.config.game === 'tile-rummy' ? ' ? Opening minimum ' + (invite.config.minimum ?? 30) : ''}</p>
            {host ? <button className={localButton} disabled={!accepted} onClick={() => action(() => session.start())}>
                {accepted ? 'Start match' : 'Waiting for opponent'}
            </button> : !accepted ? <div className="flex flex-wrap gap-2">
                <button className={localButton} onClick={() => action(() => session.reply(true))}>Accept and ready</button>
                <button className={localButton} onClick={() => action(() => session.reply(false))}>Decline invitation</button>
            </div> : <p>Ready. Waiting for the host to start.</p>}
        </section>}
        {resume && <section className={panel}>
            <h2 className="font-bold">Recover {adapterFor(resume.header.config).title}</h2>
            <p>Verify the saved history of {resume.count} actions before resuming.</p>
            <div className="flex flex-wrap gap-2">
                <button className={localButton} onClick={() => action(() => session.replyResume(true))}>Verify and resume</button>
                <button className={localButton} onClick={() => action(() => session.replyResume(false))}>Decline recovery</button>
            </div>
        </section>}
        {match && <NearbyBoard key={match.record.header.id} run={action} />}
        {saved.length > 0 && !match && !invite && !resume && <section className={panel}>
            <h2 className="font-bold">Saved multiplayer matches</h2>
            {saved.map(record => {
                const canResume = host && record.header.host.id === peer.profile?.id && record.header.guest.id === peer.peer?.id;
                return <div className="border-t border-slate-700 pt-3" key={record.header.id}>
                    <p className="font-semibold">{games.find(item => item.id === record.header.config.game)?.title ?? record.header.config.game} · {record.log.length} actions</p>
                    <p className="text-sm text-slate-300">{record.header.host.name} / {record.header.guest.name}{record.outcome ? ' · ' + record.outcome.reason : ''}</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                        {canResume && <button className={localButton} onClick={() => action(() => session.recover(record.header.id))}>Resume saved match</button>}
                        <button className={localButton} onClick={() => download('locallink-match-' + record.header.id + '.json', JSON.stringify(record, null, 2))}>Export history</button>
                        <button className={localButton} onClick={() => {
                            if (window.confirm('Delete this saved multiplayer match from this device?')) {
                                action(() => { session.remove(record.header.id); setSaved(savedMatches()); });
                            }
                        }}>Delete match</button>
                    </div>
                </div>;
            })}
        </section>}
        {view.notice && <p role="status" className="text-amber-200">{view.notice}</p>}
        {error && <p role="alert" className="text-amber-200">{error}</p>}
    </>;
}

function gameSide(game: MatchConfig['game'], color: Color) {
    if (game === 'backgammon') return color === 'white' ? 'Ivory' : 'Garnet';
    if (game === 'tile-rummy') return color === 'black' ? 'Player 1' : 'Player 2';
    return colorLabel(color);
}

function RenjuLines() {
    return <svg aria-hidden className="pointer-events-none absolute inset-0 size-full" viewBox="0 0 150 150">
        {Array.from({ length: 15 }, (_, index) => {
            const point = index * 10 + 5;
            return <path key={index} d={`M 5 ${point} H 145 M ${point} 5 V 145`} fill="none" stroke="#552a12" strokeWidth=".4" />;
        })}
        {[[3, 3], [3, 11], [7, 7], [11, 3], [11, 11]].map(([row, col]) =>
            <circle key={row * 15 + col} cx={col * 10 + 5} cy={row * 10 + 5} r=".85" fill="#552a12" />)}
    </svg>;
}

const chessGlyphs: Record<string, string> = { n: '♞', b: '♝', r: '♜', q: '♛', k: '♚' };
function NearbyBoard({ run }: { run(fn: () => unknown): Promise<void> }) {
    const view = useLocalMatch();
    const { match, pending, paused, draw, clock, takeback } = view;
    const [selected, setSelected] = useState<number | null>(null);
    const [promotion, setPromotion] = useState<WireMove[]>([]);
    if (!match) return null;

    const { state, record } = match;
    const { config } = record.header;
    const adapter = adapterFor(config);
    const color = session.color();
    const result = session.getResult(match);
    const playable = !result && !pending && !paused && state.turn === color &&
        connection.getSnapshot().phase === 'Connected';
    const legal = playable ? adapter.legal(state, config) : [];
    const index = state.forcedFrom ?? selected;
    const last = match.lastMove?.to;
    const flipped = adapter.boardStyle === 'strategy' && color === 'black';

    function select(cell: number) {
        if (!playable) return;
        const moves = legal.filter(move => move.to === cell && (move.from === undefined || move.from === index));
        if (moves.length === 1) {
            setSelected(null);
            run(() => session.move(moves[0]));
        } else if (moves.length > 1) setPromotion(moves);
        else if (legal.some(move => move.from === cell)) {
            setSelected(cell);
            nativeHaptic();
        }
    }

    function requestRematch() {
        session.action('RETURN_LOBBY');
        return session.invite({ ...config, hostColor: opposite(config.hostColor) });
    }

    return <section className={panel}>
        <div className="flex flex-wrap items-start justify-between gap-2">
            <div><h2 className="text-xl font-bold">{adapter.title}</h2>
                <p className="text-sm">You play {gameSide(adapter.id, color ?? 'black')} · {record.log.length} committed actions</p></div>
            {clock && <p className="rounded bg-slate-950 px-3 py-2 font-mono">Black {renderClock(clock.black)} · White {renderClock(clock.white)}</p>}
        </div>
        <p role="status" className="text-cyan-200">{result ? (result.winner ? gameSide(adapter.id, result.winner) + ' wins · ' : 'Draw · ') + result.reason
            : paused ? 'Match paused' : pending ? 'Waiting for move confirmation' : `${gameSide(adapter.id, state.turn)} to move${state.note ? ' · ' + state.note : ''}`}</p>
        {adapter.id === 'backgammon' ? <BackgammonGame key={match.hash} nearby={{
            match: (state as BackgammonState).backgammon,
            canAct: playable,
            submit: action => run(() => session.move(typeof action === 'string' ? { action, to: 0 } : action)),
        }} /> : adapter.id === 'tile-rummy' ? <TileRummyGame key={match.hash} nearby={{
            match: (state as RummyState).rummy,
            seat: color === 'black' ? 0 : 1,
            minimum: config.minimum ?? 30,
            canAct: playable,
            submit: melds => run(() => session.move(melds ? { action: 'meld', to: 0, melds } : { action: 'draw', to: 0 })),
        }} /> : <div className={`relative mx-auto grid aspect-square w-full overflow-hidden rounded border border-slate-500 ${adapter.boardStyle === 'renju'
            ? 'max-w-[min(100%,85dvh)] bg-[#daa257]' : 'max-w-[min(100%,66dvh)]'}`}
            role="group" aria-label={adapter.title + ' board'} style={{
                gridTemplateColumns: `repeat(${adapter.size}, minmax(0, 1fr))`,
                gridTemplateRows: `repeat(${adapter.size}, minmax(0, 1fr))`,
            }}>
            {adapter.boardStyle === 'renju' && <RenjuLines />}
            {state.board.map((_, display) => {
                const cell = flipped ? state.board.length - 1 - display : display;
                const piece = state.board[cell];
                const source = legal.some(move => move.from === cell);
                const destination = legal.some(move => move.to === cell && (move.from === undefined || move.from === index));
                const dark = (Math.floor(cell / adapter.size) + cell % adapter.size) % 2 === 1;
                const tile = adapter.boardStyle === 'othello' ? 'border-emerald-950 bg-emerald-800'
                    : adapter.boardStyle === 'renju' ? 'border-transparent' : dark ? 'border-teal-900 bg-teal-800' : 'border-stone-300 bg-stone-200';
                const glyph = piece?.piece && chessGlyphs[piece.piece];
                const label = adapter.id === 'chess' ? String.fromCharCode(97 + cell % 8) + (8 - Math.floor(cell / 8))
                    : `Row ${Math.floor(cell / adapter.size) + 1}, column ${cell % adapter.size + 1}`;
                return <button key={cell} className={`relative grid min-h-0 min-w-0 place-items-center border touch-manipulation focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-amber-200 ${tile} ${index === cell ? 'ring-2 ring-inset ring-amber-300' : ''}`}
                    type="button" aria-label={label + (piece ? ', ' + colorLabel(piece.color) + (piece.piece ? ' ' + piece.piece : '') : '')
                        + (destination ? ', legal destination' : '')}
                    onClick={() => select(cell)} disabled={!source && !destination}>
                    {piece && (adapter.id === 'chess' && piece.piece === 'p' ? <ChessPawn white={piece.color === 'white'} /> : glyph
                        ? <span aria-hidden className={`text-[clamp(1rem,5.6vw,2.7rem)] leading-none ${piece.color === 'black' ? 'text-slate-950' : 'text-white [text-shadow:0_1px_2px_#0f172a]'}`}>{glyph}</span>
                        : <span aria-hidden className={`grid aspect-square w-3/4 place-items-center rounded-full border-2 shadow-md ${piece.color === 'black' ? 'border-slate-600 bg-slate-950 text-amber-200' : 'border-stone-400 bg-stone-50 text-slate-900'} ${piece.captured ? 'opacity-35' : ''}`}>{piece.piece === 'king' ? '♛' : ''}</span>)}
                    {destination && <span aria-hidden className={`pointer-events-none absolute rounded-full ${adapter.boardStyle === 'renju'
                        ? 'size-[18%] bg-amber-950/35' : 'size-1/4 bg-amber-300 ring-1 ring-slate-900'}`} />}
                    {last === cell && <span aria-hidden className={`pointer-events-none absolute border-2 border-cyan-300/85 ${adapter.boardStyle === 'renju'
                        ? 'size-[35%] rounded-full' : 'inset-0'}`} />}
                </button>;
            })}
        </div>}
        {promotion.length > 0 && <div className="flex flex-wrap gap-2" role="group" aria-label="Promotion">
            {promotion.map(move => <button className={localButton} key={move.promotion} onClick={() => {
                setPromotion([]); setSelected(null); run(() => session.move(move));
            }}>Promote to {({ q: 'queen', r: 'rook', b: 'bishop', n: 'knight' })[move.promotion!]}</button>)}
            <button className={localButton} onClick={() => setPromotion([])}>Cancel promotion</button>
        </div>}
        <div className="flex flex-wrap gap-2">
            {result ? <>
                <button className={localButton} disabled={paused || pending} onClick={() => run(() => session.action('RETURN_LOBBY'))}>Return to lobby</button>
                {connection.getSnapshot().role === 'host' && <button className={localButton} disabled={paused || pending}
                    onClick={() => run(requestRematch)}>Invite rematch</button>}
            </> : <>
                <button className={localButton} disabled={paused || pending || Boolean(draw)} onClick={() => run(() => session.action('DRAW_OFFER'))}>Offer draw</button>
                <button className={localButton} disabled={paused || pending} onClick={() => {
                    if (window.confirm('Resign this match?')) run(() => session.action('RESIGN'));
                }}>Resign</button>
                {draw === 'received' && <><button className={localButton} onClick={() => run(() => session.action('DRAW_ACCEPT'))}>Accept draw</button>
                    <button className={localButton} onClick={() => run(() => session.action('DRAW_REJECT'))}>Decline draw</button></>}
                {draw === 'sent' && <span className="self-center">Draw offered</span>}
                {config.takebacks && !takeback && <button className={localButton} disabled={paused || pending || !match.positions.length}
                    onClick={() => run(() => session.takeback('TAKEBACK_REQUEST'))}>Request takeback</button>}
                {takeback === 'received' && <>
                    <button className={localButton} disabled={paused || pending} onClick={() => run(() => session.takeback('TAKEBACK_ACCEPT'))}>Accept takeback</button>
                    <button className={localButton} disabled={paused || pending} onClick={() => run(() => session.takeback('TAKEBACK_REJECT'))}>Decline takeback</button>
                </>}
                {(takeback === 'sent' || takeback === 'approved') && <span className="self-center">Waiting for takeback confirmation</span>}
            </>}
        </div>
    </section>;
}
