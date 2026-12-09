'use client';

import { mobileCapabilities, nativeBundle } from '@/features/platform/runtime';
import { nativeHaptic, onNativeActivity, useNativeGameplay } from '@/features/platform/NativeRuntime';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { connection, displayError } from './connection';
import { download, IncomingSignal, OutgoingSignal } from './Pairing';
import { setTrust, trustedPeers } from './identity';
import Lobby, { useLocalMatch } from './Lobby';

const button = 'min-h-11 rounded-lg border border-cyan-300/35 px-4 py-2 font-semibold hover:bg-cyan-300/15 disabled:opacity-50';
const panel = 'grid gap-3 rounded-2xl border border-slate-700 bg-slate-900 p-4';

export default function Dashboard() {
    const view = useSyncExternalStore(connection.subscribe, connection.getSnapshot, connection.getServerSnapshot);
    const match = useLocalMatch();
    useNativeGameplay(Boolean(match.match && !match.match.state.result && !match.match.record.outcome));
    const [platform, setPlatform] = useState<ReturnType<typeof mobileCapabilities>>();
    const [offline, setOffline] = useState('Checking cached assets…');
    const [text, setText] = useState('');
    const [notice, setNotice] = useState('');
    const [diagnosticNote, setDiagnosticNote] = useState('');
    const [mute, setMute] = useState(false);
    const [trusted, setTrusted] = useState<ReturnType<typeof trustedPeers>>([]);
    const [secure, setSecure] = useState(false);

    function verifyOffline() {
        if (nativeBundle || mobileCapabilities().isNative) {
            setOffline('Using bundled arcade assets');
            return;
        }
        setOffline('Offline readiness has not been verified.');
        if (!navigator.serviceWorker?.controller) return;
        const channel = new MessageChannel();
        const timeout = setTimeout(() => channel.port1.close(), 6000);
        channel.port1.onmessage = event => {
            clearTimeout(timeout);
            channel.port1.close();
            setOffline(event.data?.ready ? 'Offline Ready' : 'Offline assets are incomplete. Open the arcade online and reload.');
        };
        navigator.serviceWorker.controller.postMessage({ type: 'LOCALLINK_OFFLINE_CHECK' }, [channel.port2]);
    }

    useEffect(() => {
        connection.loadProfile();
        const runtime = mobileCapabilities();
        setPlatform(runtime);
        setSecure(runtime.secureContext && runtime.webRTC && Boolean(globalThis.crypto?.subtle));
        setTrusted(trustedPeers());
        verifyOffline();
        const worker = navigator.serviceWorker;
        worker?.addEventListener('controllerchange', verifyOffline);
        return () => worker?.removeEventListener('controllerchange', verifyOffline);
    }, []);

    useEffect(() => onNativeActivity(active => {
        if (active) {
            try { connection.testPeer(); } catch { /* Existing heartbeat detects a lost channel. */ }
        }
    }), []);
    useEffect(() => {
        if (view.phase === 'Connected') nativeHaptic();
    }, [view.phase]);
    const connected = view.phase === 'Connected';
    const idle = ['Idle', 'Closed', 'Failed', 'Disconnected'].includes(view.phase);
    const diagnostics = JSON.stringify({
        ...view.diagnostics, platform, candidatePair: view.candidatePair, app: 'LocalLink 1', workerControlled: offline === 'Offline Ready', secure, phase: view.phase, latencyMs: view.latency,
        uptimeSeconds: view.connectedAt ? Math.floor((Date.now() - view.connectedAt) / 1000) : undefined,
        offline, error: view.error, match: match.match?.record.header.id, committed: match.match?.record.log.length, paused: match.paused,
    }, null, 2);

    function send(message: string) {
        try {
            connection.chat(message);
            setNotice('');
            setText('');
        } catch (error) { setNotice(displayError(error)); }
    }

    return <main className="min-h-dvh bg-slate-950 px-4 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] font-sans text-slate-100">
        <div className="mx-auto grid max-w-3xl gap-4">
            <header>
                {/* Use a cached document navigation when offline. */}
                {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
                <a className="inline-flex min-h-11 items-center text-cyan-300 underline" href="/">Return to arcade</a>
                <h1 className="text-3xl font-bold">Nearby Multiplayer</h1>
                <p className="mt-2 text-slate-300">Play with another device over Wi-Fi or hotspot. No internet required.</p>
            </header>
            <section className={panel}>
                <div className="flex flex-wrap justify-between gap-2">
                    <p>You are <strong>{view.profile?.name ?? 'Guest'}</strong></p>
                    <p role="status" className="font-semibold text-cyan-200">{view.phase}{view.latency !== undefined && ` · ${view.latency} ms`}</p>
                </div>
                <p className="text-sm text-slate-300">{offline}</p>
                {view.error && <p role="alert" className="text-amber-200">{view.error}</p>}
                {idle ? <div className="flex flex-wrap gap-2">
                    <button className={button} disabled={!secure} onClick={() => connection.createOffer()}>Create Local Game</button>
                    <button className={button} disabled={!secure} onClick={() => connection.prepareGuest()}>Join Local Game</button>
                    {!secure && <p className="w-full text-sm">This runtime needs a secure context with WebRTC and Web Crypto. Check Diagnostics for platform support.</p>}
                </div> : <button className={button + ' justify-self-start'} onClick={() => connection.close()}>
                    {connected ? 'Disconnect' : 'Cancel pairing'}
                </button>}
            </section>
            {view.signal && <section className={panel}>
                <h2 className="font-bold">{view.role === 'host' ? 'Show this offer to the guest' : 'Show this answer to the host'}</h2>
                <p className="text-sm text-slate-300">{view.role === 'guest'
                    ? 'Keep this screen open while the host scans the answer. Show every numbered frame.'
                    : 'Ask the guest to scan every frame, then scan the answer they show you.'}</p>
                <OutgoingSignal key={view.signal} value={view.signal} />
                {view.role === 'guest' && view.phase === 'Waiting for host' &&
                    <button className={button + ' justify-self-start'} onClick={() => connection.answerScanned()}>
                        Host finished scanning
                    </button>}
            </section>}
            {(view.phase === 'Scanning offer' || view.phase === 'Waiting for guest') && <section className={panel}>
                <h2 className="font-bold">{view.phase === 'Scanning offer' ? 'Receive the host offer' : 'Receive the guest answer'}</h2>
                <IncomingSignal label={view.phase === 'Scanning offer' ? 'Paste host offer' : 'Paste guest answer'}
                    submit={text => connection.submitSignal(text)} />
            </section>}
            {connected && view.peer && <>
                <section className={panel}>
                    <h2 className="font-bold">Connected to {view.peer.name}</h2>
                    <p className="text-sm text-slate-300">Compare this verification code on both screens before remembering a new opponent <strong className="font-mono">{view.verificationCode}</strong></p>
                    <button className={button + ' justify-self-start'} onClick={() => {
                        setTrust(view.peer!, !trusted.some(peer => peer.id === view.peer!.id));
                        setTrusted(trustedPeers());
                    }}>{trusted.some(peer => peer.id === view.peer!.id) ? 'Forget opponent' : 'Remember opponent'}</button>
                </section>
            </>}
            <Lobby />
            {connected && (!match.match || match.match.record.header.config.chat) && <>
                <section className={panel}>
                    <div className="flex items-center justify-between gap-2"><h2 className="font-bold">Peer chat</h2>
                        <button className={button} onClick={() => setMute(!mute)}>{mute ? 'Show messages' : 'Hide messages'}</button></div>
                    <div role="log" className="max-h-36 overflow-auto break-words">
                        {!mute && view.messages.map((message, index) => <p key={index}><strong>{message.owner}</strong> {message.text}</p>)}
                    </div>
                    <form className="flex flex-wrap gap-2" onSubmit={event => { event.preventDefault(); send(text); }}>
                        <input aria-label="Chat message" value={text} onChange={event => setText(event.target.value)} maxLength={240}
                            className="min-h-11 min-w-0 flex-1 rounded bg-slate-950 px-3" />
                        <button className={button} disabled={!text.trim()}>Send message</button>
                    </form>
                    <div className="flex flex-wrap gap-2">
                        {['Good luck!', 'Nice move!', 'Well played!', 'Give me a moment.', 'Rematch?', 'Thank you!', '??'].map(message =>
                            <button className={button + ' text-xs'} key={message} onClick={() => send(message)}>{message}</button>)}
                    </div>
                    <p role="status" className="text-amber-200">{notice}</p>
                </section>
            </>}
            {trusted.length > 0 && <section className={panel}>
                <h2 className="font-bold">Remembered opponents</h2>
                {trusted.map(peer => <div className="flex items-center justify-between" key={peer.id}>{peer.name}
                    <button className={button} onClick={() => { setTrust(peer, false); setTrusted(trustedPeers()); }}>Remove</button>
                </div>)}
            </section>}
            <details className={panel}>
                <summary className="cursor-pointer font-bold">Diagnostics and network help</summary>
                <p className="my-3 text-sm text-slate-300">Both devices need to reach each other on the local network. Some hotspots and guest Wi-Fi networks isolate clients. If pairing fails, try shared Wi-Fi and regenerate both codes.</p>
                <pre className="overflow-auto whitespace-pre-wrap break-all text-xs">{diagnostics}</pre>
                <div className="mt-3 flex flex-wrap gap-2">
                    <button className={button} onClick={verifyOffline}>Verify offline assets</button>
                    <button className={button} disabled={!connected} onClick={() => connection.testPeer()}>Test peer communication</button>
                    <button className={button} onClick={() => download('locallink-diagnostics.json', diagnostics)}>Export diagnostics</button>
                    <button className={button} onClick={async () => {
                        try { await navigator.clipboard.writeText(diagnostics); setDiagnosticNote('Diagnostics copied.'); }
                        catch { setDiagnosticNote('Clipboard access failed. Use Export diagnostics.'); }
                    }}>Copy diagnostics</button>
                    <button className={button} onClick={async () => {
                        try {
                            const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
                            stream.getTracks().forEach(track => track.stop());
                            setDiagnosticNote('Camera access works.');
                        } catch {
                            setDiagnosticNote('Camera access is unavailable. Use manual pairing or check browser permissions.');
                        }
                    }}>Test camera access</button>
                    <p role="status" className="text-sm text-cyan-200">{diagnosticNote}</p>
                </div>
            </details>
        </div>
    </main>;
}
