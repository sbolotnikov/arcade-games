'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import jsQR from 'jsqr';
import { FrameCollector, qrFrames } from './signaling';
import { displayError } from './connection';

const control = 'rounded-lg border border-slate-600 px-3 py-2 min-h-11 hover:bg-slate-800';

export function OutgoingSignal({ value }: { value: string }) {
    const frames = useMemo(() => qrFrames(value), [value]);
    const [index, setIndex] = useState(0);
    const [level, setLevel] = useState<'L' | 'M'>('M');
    const [url, setUrl] = useState('');
    const [note, setNote] = useState('');
    const field = useRef<HTMLTextAreaElement>(null);
    useEffect(() => {
        let active = true;
        QRCode.toDataURL(frames[index] ?? frames[0], { errorCorrectionLevel: level, scale: 8 })
            .then(image => { if (active) setUrl(image); })
            .catch(() => { if (active) setNote('Could not render this code. Use the manual pairing data.'); });
        return () => { active = false; };
    }, [frames, index, level]);

    return <section className="grid gap-3">
        {url && /* eslint-disable-next-line @next/next/no-img-element */
            <img className="w-full max-w-80 rounded-lg bg-white [image-rendering:pixelated]" src={url} alt={`Pairing QR frame ${index + 1} of ${frames.length}`} />}
        {frames.length > 1 && <div className="flex items-center gap-2">
            <button className={control} onClick={() => setIndex((index + frames.length - 1) % frames.length)}>Previous frame</button>
            <span aria-live="polite">{index + 1} / {frames.length}</span>
            <button className={control} onClick={() => setIndex((index + 1) % frames.length)}>Next frame</button>
        </div>}
        <label className="text-sm">QR error correction <select className="ml-2 rounded bg-slate-800 p-2"
            value={level} onChange={event => setLevel(event.target.value === 'L' ? 'L' : 'M')}>
            <option value="M">Standard</option><option value="L">Higher capacity</option>
        </select></label>
        <label className="grid gap-1 text-sm">Outgoing pairing data
            <textarea ref={field} className="w-full rounded bg-slate-950 p-2 font-mono" readOnly value={value} rows={2} />
        </label>
        <div className="flex flex-wrap gap-2">
            <button className={control} onClick={async () => {
                try { await navigator.clipboard.writeText(value); setNote('Pairing data copied.'); }
                catch { field.current?.focus(); field.current?.select(); setNote('Copy the selected pairing data.'); }
            }}>Copy pairing data</button>
            <button className={control} onClick={() => download('locallink-pairing.txt', value)}>Export pairing file</button>
        </div>
        <p role="status" className="text-sm text-cyan-200">{note}</p>
    </section>;
}

export function download(filename: string, text: string) {
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function IncomingSignal({ label, submit }: { label: string; submit(value: string): Promise<void> }) {
    const [value, setValue] = useState('');
    const [scanning, setScanning] = useState(false);
    const [error, setError] = useState('');
    const [progress, setProgress] = useState('');
    const [busy, setBusy] = useState(false);
    const video = useRef<HTMLVideoElement>(null);
    const latestSubmit = useRef(submit);
    useEffect(() => { latestSubmit.current = submit; }, [submit]);
    useEffect(() => {
        if (!scanning) return;
        let active = true;
        let stream: MediaStream | undefined;
        let timer: ReturnType<typeof setTimeout>;
        const collector = new FrameCollector();
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d', { willReadFrequently: true });
        const inspect = () => {
            if (!active) return;
            const element = video.current;
            try {
                if (element && context && element.readyState >= 2 && element.videoWidth) {
                    canvas.width = Math.min(element.videoWidth, 960);
                    canvas.height = Math.round(canvas.width * element.videoHeight / element.videoWidth);
                    context.drawImage(element, 0, 0, canvas.width, canvas.height);
                    const frame = context.getImageData(0, 0, canvas.width, canvas.height);
                    const code = jsQR(frame.data, frame.width, frame.height, { inversionAttempts: 'dontInvert' });
                    const result = code && collector.add(code.data);
                    if (result) {
                        setProgress(`Scanned ${result.count} of ${result.total} frames`);
                        if (result.value) {
                            setScanning(false);
                            latestSubmit.current(result.value).catch(error => setError(displayError(error)));
                            return;
                        }
                    }
                }
                timer = setTimeout(inspect, 180);
            } catch (error) {
                setError(displayError(error));
                setScanning(false);
            }
        };
        (async () => {
            try {
                stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
                if (!active) { stream.getTracks().forEach(track => track.stop()); return; }
                video.current!.srcObject = stream;
                await video.current!.play();
                inspect();
            } catch {
                if (active) {
                    setError('Camera unavailable. Allow camera access or paste or import the pairing data.');
                    setScanning(false);
                }
            }
        })();
        return () => {
            active = false;
            clearTimeout(timer);
            stream?.getTracks().forEach(track => track.stop());
        };
    }, [scanning]);

    async function apply(text: string) {
        setBusy(true);
        setError('');
        try { await submit(text); } catch (error) { setError(displayError(error)); }
        finally { setBusy(false); }
    }
    return <section className="grid gap-2">
        <button className={control} onClick={() => { setError(''); setProgress(''); setScanning(!scanning); }}>
            {scanning ? 'Stop camera' : 'Scan QR code'}
        </button>
        {scanning && <video ref={video} className="max-h-64 w-full rounded bg-black" muted playsInline aria-label="Pairing camera" />}
        <p role="status" className="text-sm text-cyan-200">{progress}</p>
        <label className="grid gap-1 text-sm">{label}
            <textarea className="w-full rounded bg-slate-950 p-2 font-mono" value={value} rows={3}
                maxLength={32000} onChange={event => setValue(event.target.value)} />
        </label>
        <div className="flex flex-wrap gap-2">
            <button className={control} disabled={!value.trim() || busy} onClick={() => apply(value)}>Apply pairing data</button>
            <label className={control}>Import pairing file <input type="file" accept=".txt,text/plain" className="ml-2 max-w-full"
                onChange={async event => {
                    const file = event.target.files?.[0];
                    if (!file) return;
                    if (file.size > 32000) { setError('Pairing file is too large.'); return; }
                    try { await apply(await file.text()); } catch { setError('Could not read the pairing file.'); }
                }} /></label>
        </div>
        {error && <p role="alert" className="text-amber-200">{error}</p>}
    </section>;
}
