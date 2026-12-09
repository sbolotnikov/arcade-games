'use client';

import NativeSettings from './NativeSettings';
import { nearbyPath } from '@/features/platform/runtime';
import { useState } from 'react';
import { Share2 } from 'lucide-react';
import { arcadeBrand } from '@/data/arcadeBrand';
import ShareLinkDialog from './ShareLinkDialog';

export default function ArcadeEntrance({ children }: { children: React.ReactNode }) {
    const [sharing, setSharing] = useState(false);

    return (
        <main className="grid min-h-dvh place-items-center bg-[radial-gradient(ellipse_at_top_left,#12394a,transparent_55%),radial-gradient(ellipse_at_bottom_right,#332039,transparent_55%),#0d1424] px-4 py-8 text-slate-100 sm:px-8">
            <div className="w-full max-w-md rounded-3xl border border-cyan-200/15 bg-slate-950/45 p-5 shadow-xl sm:p-8">
                <h1 className="text-3xl font-bold tracking-widest text-cyan-300 drop-shadow-[0_0_14px_#0891b2] sm:text-5xl">ARCADE</h1>
                {children}
                <NativeSettings />
                <button type="button" onClick={() => setSharing(true)}
                    className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-lg border border-cyan-200/25 px-3 font-sans text-sm font-semibold text-cyan-100 hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-cyan-300">
                    <img src={arcadeBrand.icon} alt="" width={24} height={24} className="rounded-md" />
                    Share Arcade
                    <Share2 aria-hidden size={15} className="text-cyan-300" />
                </button>
                <a href={nearbyPath()} className="mt-4 block w-fit rounded-lg py-2 font-sans text-sm font-semibold text-cyan-200 underline">Nearby Multiplayer</a>
                {sharing && <ShareLinkDialog path="/" title={arcadeBrand.title} description={arcadeBrand.description}
                    image={arcadeBrand.preview} onClose={() => setSharing(false)} />}
            </div>
        </main>
    );
}
