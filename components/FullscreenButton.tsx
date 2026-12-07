'use client';

import { useEffect, useState } from 'react';
import { Maximize, Minimize } from 'lucide-react';

export default function FullscreenButton({ className }: { className?: string }) {
    const [supported, setSupported] = useState(false);
    const [active, setActive] = useState(false);
    const [error, setError] = useState(false);

    useEffect(() => {
        const update = () => setActive(Boolean(document.fullscreenElement));
        setSupported(Boolean(document.fullscreenEnabled));
        update();
        document.addEventListener('fullscreenchange', update);
        return () => document.removeEventListener('fullscreenchange', update);
    }, []);

    async function toggle() {
        setError(false);
        try {
            if (document.fullscreenElement) await document.exitFullscreen();
            else await document.documentElement.requestFullscreen();
        } catch {
            setError(true);
        }
    }

    if (!supported) return null;

    const label = active ? 'Exit full screen' : 'Full screen';
    return (
        <>
            <button type="button" className={className} onClick={toggle} aria-label={label} title={label}>
                {active ? <Minimize aria-hidden size={16} /> : <Maximize aria-hidden size={16} />}
                <span>{label}</span>
            </button>
            {error && <span role="status" className="sr-only">The browser could not change full-screen mode.</span>}
        </>
    );
}
