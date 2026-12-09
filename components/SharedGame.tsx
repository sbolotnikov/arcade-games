'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Play } from 'lucide-react';
import { useNativeBack } from '@/features/platform/NativeRuntime';
import ArcadeGame, { type ArcadeControls } from './ArcadeGame';
import FullscreenButton from './FullscreenButton';

interface SharedGameProps {
    id: string;
    title: string;
    description: string;
    poster: string;
    unifiedControls?: boolean;
}

export default function SharedGame({ id, title, description, poster, unifiedControls }: SharedGameProps) {
    const [detectedControls, setDetectedControls] = useState<ArcadeControls>('keyboard');
    const [chosenControls, setChosenControls] = useState<ArcadeControls | null>(null);
    const [playerName, setPlayerName] = useState('Guest');
    const [playing, setPlaying] = useState(false);

    useEffect(() => {
        const coarse = window.matchMedia('(pointer: coarse)').matches;
        const fine = window.matchMedia('(any-pointer: fine)').matches;
        if (coarse || (!fine && navigator.maxTouchPoints > 0)) setDetectedControls('on-screen');
        try {
            const savedName = localStorage.getItem('arcade_player');
            if (savedName) setPlayerName(savedName);
        } catch {
            // Guest play is available when storage is blocked.
        }
    }, []);

    const controlType = chosenControls ?? detectedControls;
    useNativeBack(playing, () => setPlaying(false));
    if (playing) {
        return (
            <div className="h-dvh w-full overflow-hidden bg-slate-900 text-sm">
                <ArcadeGame id={id} playerName={playerName} controlType={controlType} onBack={() => setPlaying(false)} />
            </div>
        );
    }

    return (
        <main className="grid min-h-dvh place-items-center bg-[radial-gradient(ellipse_at_top_left,#12394a,transparent_55%),#0d1424] px-4 py-8 font-sans text-slate-100">
            <article className="grid w-full max-w-4xl overflow-hidden rounded-3xl border border-cyan-200/20 bg-slate-950 shadow-2xl sm:grid-cols-2">
                <img src={poster} alt="" className="aspect-video h-full w-full object-cover sm:aspect-auto" />
                <div className="p-5 sm:p-8">
                    <Link href="/" className="inline-flex min-h-11 items-center gap-2 text-sm text-cyan-300 hover:text-white">
                        <ArrowLeft aria-hidden size={16} /> Arcade
                    </Link>
                    <h1 className="text-3xl font-bold sm:text-4xl">{title}</h1>
                    <p className="mt-3 text-sm leading-relaxed text-slate-300">{description}</p>
                    {!unifiedControls && (
                        <label className="mt-5 grid gap-2 text-sm font-semibold">
                            Controls
                            <select value={controlType} onChange={event => {
                                setChosenControls(event.target.value === 'on-screen' ? 'on-screen' : 'keyboard');
                            }} className="min-h-11 rounded-lg border border-slate-600 bg-slate-900 px-3">
                                <option value="keyboard">Desktop / Keyboard</option>
                                <option value="on-screen">Mobile / On-screen buttons</option>
                            </select>
                        </label>
                    )}
                    <div className="mt-5 flex flex-wrap gap-2">
                        <button type="button" onClick={() => setPlaying(true)}
                            className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-cyan-300 px-4 font-bold text-slate-950 hover:bg-cyan-200">
                            <Play aria-hidden size={16} /> Play
                        </button>
                        <FullscreenButton className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-cyan-200/25 px-3 text-sm hover:bg-slate-800" />
                    </div>
                </div>
            </article>
        </main>
    );
}
