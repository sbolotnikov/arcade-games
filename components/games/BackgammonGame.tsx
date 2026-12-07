'use client';

import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, RotateCcw } from 'lucide-react';
import Link from 'next/link';
import FullscreenButton from '@/components/FullscreenButton';
import { backgammonSvg, diceSvg } from '@/data/backgammonSvg';
import {
    applyMove, BAR, computerMoves, legalMoves, OFF, opponent, pipCount, slot, startingPosition,
    turnDice, type Move, type Position, type Side,
} from '@/utils/backgammon';
import styles from './BackgammonGame.module.css';

const svgUrl = (svg: string) => 'data:image/svg+xml,' + encodeURIComponent(svg);
const checkers = [svgUrl(backgammonSvg.ivory), svgUrl(backgammonSvg.garnet)];
const diceArt = diceSvg.map(svgUrl);
const topPoints = Array.from({ length: 12 }, (_, index) => index + 12);
const bottomPoints = Array.from({ length: 12 }, (_, index) => 11 - index);
const sideName = (side: Side) => side === 1 ? 'Ivory' : 'Garnet';
const rollDie = () => 1 + Math.floor(Math.random() * 6);

interface Match {
    position: Position;
    side: Side;
    phase: 'opening' | 'roll' | 'move' | 'won';
    rolled: number[];
    dice: number[];
    lastMove?: Move;
    opening?: boolean;
}

const newMatch = (): Match => ({ position: startingPosition(), side: 1, phase: 'opening', rolled: [], dice: [] });

function roll(match: Match): Match {
    const first = rollDie();
    let second = rollDie();
    const opening = match.phase === 'opening';
    if (opening) {
        while (first === second) second = rollDie();
    }
    return {
        ...match, side: opening ? (first > second ? 1 : -1) : match.side,
        phase: 'move', rolled: [first, second], dice: turnDice(first, second), opening, lastMove: undefined,
    };
}

function nextTurn(match: Match): Match {
    return { ...match, side: opponent(match.side), phase: 'roll', dice: [], rolled: [], opening: false };
}

function play(match: Match, move: Move): Match {
    const position = applyMove(match.position, match.side, move);
    const dice = match.dice.slice();
    dice.splice(dice.indexOf(move.die), 1);
    const updated = { ...match, position, dice, lastMove: move };
    if (position.off[slot(match.side)] === 15) return { ...updated, phase: 'won' };
    return dice.length ? updated : nextTurn(updated);
}

function Checker({ side }: { side: Side }) {
    return <img src={checkers[slot(side)]} alt="" draggable={false} className={styles.checker} />;
}

export function BackgammonGame({ onExit }: { onExit?: () => void }) {
    const [mode, setMode] = useState<'local' | 'computer'>('local');
    const [match, setMatch] = useState(newMatch);
    const [selected, setSelected] = useState<number | null>(null);
    const [choices, setChoices] = useState<Move[]>([]);
    const [computerPlan, setComputerPlan] = useState<Move[] | null>(null);
    const { position, phase, side, dice, rolled, lastMove, opening } = match;
    const computerTurn = mode === 'computer' && side === -1 && phase !== 'won';
    const moves = useMemo(() => phase === 'move' ? legalMoves(position, side, dice) : [],
        [position, side, dice, phase]);
    const activeSource = position.bar[slot(side)] && moves.length ? BAR : selected;
    const targets = moves.filter(move => move.from === activeSource);
    const label = computerTurn ? 'Computer' : sideName(side);

    function reset() {
        setMatch(newMatch());
        setSelected(null);
        setChoices([]);
        setComputerPlan(null);
    }

    useEffect(() => {
        if (!computerTurn || phase !== 'move' || !moves.length || computerPlan !== null) return;
        let active = true;
        let worker: Worker | undefined;
        let fallbackTimer: number | undefined;
        const fallback = () => {
            worker?.terminate();
            fallbackTimer = window.setTimeout(() => {
                if (active) setComputerPlan(computerMoves(position, side, dice));
            }, 0);
        };
        try {
            worker = new Worker(new URL('../../utils/backgammon.worker.ts', import.meta.url));
            worker.onmessage = (event: MessageEvent<Move[]>) => {
                if (active) setComputerPlan(event.data);
            };
            worker.onerror = fallback;
            worker.postMessage({ position, side, dice });
        } catch {
            fallback();
        }
        return () => {
            active = false;
            worker?.terminate();
            window.clearTimeout(fallbackTimer);
        };
    }, [computerTurn, phase, moves.length, computerPlan, position, side, dice]);

    useEffect(() => {
        if (!computerTurn) return;
        const move = computerPlan?.[0];
        const advance = phase === 'roll' || (phase === 'move' && (!moves.length || move));
        if (!advance) return;
        const timer = window.setTimeout(() => {
            if (phase === 'roll') setMatch(roll(match));
            else if (move && moves.length) setMatch(play(match, move));
            else setMatch(nextTurn(match));
            setComputerPlan(move && computerPlan.length > 1 ? computerPlan.slice(1) : null);
        }, phase === 'roll' ? 620 : 450);
        return () => window.clearTimeout(timer);
    }, [computerTurn, phase, computerPlan, match, moves.length]);

    function commit(move: Move) {
        setMatch(play(match, move));
        setSelected(null);
        setChoices([]);
    }

    function select(point: number) {
        if (computerTurn || phase !== 'move') return;
        const destinations = targets.filter(move => move.to === point);
        if (destinations.length === 1) {
            commit(destinations[0]);
            return;
        }
        setChoices(destinations);
        if (!destinations.length) {
            setSelected(point !== activeSource && moves.some(move => move.from === point) ? point : null);
        }
    }

    function pointButton(point: number, row: number, index: number) {
        const count = position.points[point];
        const source = !computerTurn && moves.some(move => move.from === point);
        const target = !computerTurn && targets.some(move => move.to === point);
        const selectedPoint = !computerTurn && activeSource === point;
        return (
            <button type="button" key={point} style={{ gridRow: row, gridColumn: index + (index < 6 ? 1 : 2) }}
                className={styles.point} data-bottom={row === 2} data-source={source}
                data-target={target} data-selected={selectedPoint}
                data-last={lastMove?.to === point}
                aria-label={`Point ${point + 1}${count ? `, ${Math.abs(count)} ${sideName(count > 0 ? 1 : -1)}` : ', empty'}${target ? ', legal destination' : ''}`}
                aria-pressed={selectedPoint} disabled={!source && !target} onClick={() => select(point)}>
                <span className={styles.number}>{point + 1}</span>
                <span className={styles.stack}>
                    {Array.from({ length: Math.min(Math.abs(count), 5) }, (_, checker) =>
                        <Checker key={checker} side={count > 0 ? 1 : -1} />)}
                    {Math.abs(count) > 5 && <span className={styles.count}>{Math.abs(count)}</span>}
                </span>
                {target && <span className={styles.target} />}
            </button>
        );
    }

    const status = phase === 'opening' ? 'Roll to decide who starts'
        : phase === 'won' ? `${mode === 'computer' && side === -1 ? 'Computer' : sideName(side)} wins!`
        : phase === 'roll' ? `${label} to roll`
        : !moves.length ? `${label} has no legal move`
        : computerTurn ? 'Computer is playing'
        : activeSource === BAR ? `${label} must enter from the bar`
        : activeSource === null ? `${label} to move` : 'Choose a highlighted destination';

    const diceFaces = rolled.length ? turnDice(rolled[0], rolled[1]) : [];
    const offTarget = !computerTurn && targets.some(move => move.to === OFF);

    return (
        <main className={styles.page}>
            <div className={styles.shell}>
                <header className={styles.header}>
                    {onExit
                        ? <button type="button" className={styles.control} onClick={onExit}><ArrowLeft size={16} /> Arcade</button>
                        : <Link href="/" className={styles.control}><ArrowLeft size={16} /> Arcade</Link>}
                    <h1>Backgammon</h1>
                    <button type="button" className={styles.control} onClick={reset}><RotateCcw size={15} /> Restart</button>
                </header>

                <div className={styles.toolbar}>
                    <label>Mode
                        <select value={mode} onChange={event => {
                            setMode(event.target.value === 'computer' ? 'computer' : 'local');
                            reset();
                        }}>
                            <option value="local">2 players</option>
                            <option value="computer">1 player vs computer</option>
                        </select>
                    </label>
                    <p role="status">{status}</p>
                </div>

                <div className={styles.scores}>
                    {([1, -1] as const).map(player => (
                        <section key={player} className={styles.score} data-active={phase !== 'opening' && side === player}
                            aria-label={sideName(player)}>
                            <Checker side={player} />
                            <div>
                                <h2>{mode === 'computer' ? (player === 1 ? 'You · Ivory' : 'Computer · Garnet') : sideName(player)}</h2>
                                <span>{pipCount(position, player)} pips · {position.off[slot(player)]}/15 off</span>
                            </div>
                        </section>
                    ))}
                </div>

                <div className={styles.frame}>
                    <div className={styles.board} role="group" aria-label="Backgammon board"
                        style={{ backgroundImage: `url("${svgUrl(backgammonSvg.board)}")` }}>
                        {topPoints.map((point, index) => pointButton(point, 1, index))}
                        {bottomPoints.map((point, index) => pointButton(point, 2, index))}
                        {([-1, 1] as const).map((player, index) => (
                            <div key={player} className={styles.bar} style={{ gridRow: index + 1 }}
                                data-active={!computerTurn && side === player && activeSource === BAR}
                                aria-label={`${sideName(player)} bar, ${position.bar[slot(player)]} checkers`}>
                                <span>BAR</span>
                                {position.bar[slot(player)] > 0 && <Checker side={player} />}
                                {position.bar[slot(player)] > 0 && <strong>{position.bar[slot(player)]}</strong>}
                            </div>
                        ))}
                    </div>
                </div>

                <div className={styles.actions}>
                    <div className={styles.dice} aria-label={diceFaces.length
                        ? `Rolled ${rolled.join(' and ')}. ${dice.length ? `Dice left: ${dice.join(', ')}` : 'No dice left'}`
                        : 'Dice have not been rolled'}>
                        {diceFaces.length ? diceFaces.map((die, index) => {
                            const used = diceFaces.slice(0, index + 1).filter(face => face === die).length >
                                dice.filter(face => face === die).length;
                            return <img key={index} src={diceArt[die - 1]} alt="" data-used={used} />;
                        }) : <span>Dice</span>}
                        {opening && <small>Ivory / Garnet</small>}
                    </div>
                    <div className={styles.buttons}>
                        {choices.length > 1 ? choices.map(move =>
                            <button key={move.die} className={styles.action} type="button" onClick={() => commit(move)}>Use {move.die}</button>)
                            : phase === 'won' ? <button className={styles.action} type="button" onClick={reset}>Play again</button>
                            : phase === 'opening' || phase === 'roll'
                                ? <button className={styles.action} type="button" disabled={computerTurn} onClick={() => {
                                    setMatch(roll(match));
                                    setSelected(null);
                                }}>{phase === 'opening' ? 'Opening roll' : 'Roll dice'}</button>
                            : !moves.length ? <button className={styles.action} type="button" disabled={computerTurn} onClick={() => {
                                setSelected(null);
                                setMatch(nextTurn(match));
                            }}>Pass turn</button>
                            : <button className={styles.action} type="button" disabled={!offTarget} onClick={() => select(OFF)}>Bear off</button>}
                    </div>
                </div>

                <div className={styles.utilities}>
                    <FullscreenButton className={styles.control} />
                    <details className={styles.rules}>
                        <summary>How to play</summary>
                        <p>The higher opening die goes first and uses both dice. Ivory moves from point 24 toward 1. Garnet moves from 1 toward 24. Select a checker, then a highlighted point. Doubles give four moves.</p>
                        <p>Two opposing checkers block a point. Landing on a single opposing checker sends it to the bar, and checkers on the bar must re-enter before any others move. Use as many dice as possible. If only one of two dice can be played, use the higher one when possible.</p>
                        <p>Once all your checkers are in your last six points, select one and choose Bear off. Use its exact die or, if you have no checkers further back, a higher die. First to bear off all 15 wins. This is a single game without a doubling cube.</p>
                    </details>
                </div>
            </div>
        </main>
    );
}
