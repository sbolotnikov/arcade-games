import React from 'react';
import { Monitor, Smartphone } from 'lucide-react';
import ArcadeEntrance from './ArcadeEntrance';
import FullscreenButton from './FullscreenButton';

interface ControlSelectionProps {
    onSelect: (type: 'keyboard' | 'on-screen') => void;
    onLogout: () => void;
    playerName: string;
}

const choices = [
    { type: 'keyboard', title: 'Desktop / Big Screen', description: 'Keyboard controls', Icon: Monitor },
    { type: 'on-screen', title: 'Mobile / Touch', description: 'On-screen buttons', Icon: Smartphone },
] as const;

const ControlSelection: React.FC<ControlSelectionProps> = ({ onSelect, onLogout, playerName }) => {
    return (
        <ArcadeEntrance>
            <p className="mt-4 text-sm text-slate-300">Welcome, <strong className="text-cyan-300">{playerName}</strong></p>
            <h2 className="mt-6 text-lg font-bold">Choose your controls</h2>
            <div className="mt-3 grid gap-2 font-sans">
                {choices.map(({ type, title, description, Icon }) => (
                    <button key={type} type="button" onClick={() => onSelect(type)}
                        className="flex min-h-16 items-center gap-3 rounded-xl border border-cyan-200/20 bg-slate-900/70 p-3 text-left hover:border-cyan-300/60 hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-cyan-300">
                        <Icon aria-hidden size={23} className="shrink-0 text-cyan-300" />
                        <span>
                            <span className="block font-bold">{title}</span>
                            <span className="block text-xs text-slate-300">{description}</span>
                        </span>
                    </button>
                ))}
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-4 font-sans text-sm">
                <FullscreenButton className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-cyan-200/25 px-3 hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-cyan-300" />
                <button type="button" onClick={onLogout} className="min-h-11 text-slate-300 underline hover:text-white">Logout</button>
            </div>
        </ArcadeEntrance>
    );
};

export default ControlSelection;
