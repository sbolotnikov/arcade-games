'use client';
import React, { useState, useEffect } from 'react';
import Login from '@/components/Login';
import ControlSelection from '@/components/ControlSelection';
import GameSelection from '@/components/GameSelection';
import { useNativeBack } from '@/features/platform/NativeRuntime';
import ArcadeGame, { type ArcadeControls } from '@/components/ArcadeGame';

const App: React.FC = () => {
    const [playerName, setPlayerName] = useState<string | null>(null);
    const [controlType, setControlType] = useState<ArcadeControls | null>(null);
    const [selectedGame, setSelectedGame] = useState<string | null>(null);

    useEffect(() => {
        const storedPlayerName = localStorage.getItem('arcade_player');
        if (storedPlayerName) {
            setPlayerName(storedPlayerName);
        }
    }, []);

    const handleLogin = (name: string) => {
        setPlayerName(name);
        localStorage.setItem('arcade_player', name);
    };
    
    const handleControlSelect = (type: ArcadeControls) => {
        setControlType(type);
    };

    const handleGameSelect = (game: string) => {
        setSelectedGame(game);
    };

    const handleBackToControls = () => {
        setControlType(null);
        setSelectedGame(null);
    };

    const handleBackToGames = () => {
        setSelectedGame(null);
    };
    
    const handleLogout = () => {
        setPlayerName(null);
        setControlType(null);
        setSelectedGame(null);
        localStorage.removeItem('arcade_player');
    };

    useNativeBack(Boolean(controlType), selectedGame ? handleBackToGames : handleBackToControls);

    if (!playerName) {
        return <Login onLogin={handleLogin} />;
    }

    if (!controlType) {
        return <ControlSelection onSelect={handleControlSelect} onLogout={handleLogout} playerName={playerName} />;
    }

    if (!selectedGame) {
        return <div className="h-dvh"><GameSelection onSelect={handleGameSelect} onBack={handleBackToControls} /></div>;
    }

    return (
        <div className="h-dvh w-full bg-slate-900 text-sm overflow-hidden">
            <ArcadeGame id={selectedGame} playerName={playerName} controlType={controlType} onBack={handleBackToGames} />
        </div>
    );
};

export default App;
