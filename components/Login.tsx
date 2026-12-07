import React, { useState } from 'react';
import ArcadeEntrance from './ArcadeEntrance';

interface LoginProps {
    onLogin: (name: string) => void;
}

const Login: React.FC<LoginProps> = ({ onLogin }) => {
    const [name, setName] = useState('');

    const handleSubmit = (event: React.FormEvent) => {
        event.preventDefault();
        if (name.trim()) onLogin(name.trim());
    };

    return (
        <ArcadeEntrance>
            <form onSubmit={handleSubmit} className="mt-6 flex flex-col items-start gap-3 font-sans">
                <label htmlFor="playerName" className="text-lg font-bold">Enter your name</label>
                <input
                    id="playerName"
                    type="text"
                    value={name}
                    onChange={event => setName(event.target.value)}
                    maxLength={10}
                    className="min-h-11 w-full rounded-lg border border-slate-600 bg-slate-900 px-3 text-lg text-white focus-visible:outline-2 focus-visible:outline-cyan-300"
                    autoComplete="off"
                />
                <button type="submit" disabled={!name.trim()}
                    className="min-h-11 rounded-lg bg-cyan-300 px-5 font-bold text-slate-950 hover:bg-cyan-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300 disabled:opacity-50">
                    Continue
                </button>
            </form>
        </ArcadeEntrance>
    );
};

export default Login;
