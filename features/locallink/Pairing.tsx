'use client';

import { mobileCapabilities } from '@/features/platform/runtime';
import { onNativeActivity } from '@/features/platform/NativeRuntime';
import { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import jsQR from 'jsqr';
import { FrameCollector, qrFrames } from './signaling';
import { displayError } from './connection';

const control = 'rounded-lg border border-slate-600 px-3 py-2 min-h-11 hover:bg-slate-800';

export function OutgoingSignal({ value }: { value: string }) {
    const [mode, setMode] = useState<'easy' | 'compact'>('easy');
    const frames = useMemo(() => qrFrames(value, mode), [value, mode]);
    const [index, setIndex] = useState(0);
    const [rendered, setRendered] = useState<{ frame: string; url: string }>();
    const [note, setNote] = useState('');
    const field = useRef<HTMLTextAreaElement>(null);
    const enlarged = useRef<HTMLDialogElement>(null);
    const frame = frames[index];
    useEffect(() => {
        let active = true;
        QRCode.toDataURL(frame, { errorCorrectionLevel: 'M', margin: 5, scale: 8 })
            .then(url => { if (active) setRendered({ frame, url }); })
            .catch(() => { if (active) setNote('Could not render this code. Use the manual pairing data.'); });
        return () => { active = false; };
    }, [frame]);

    function image(className: string) {
        return <div className={`aspect-square bg-white ${className}`}>
            {rendered?.frame === frame &&
                /* eslint-disable-next-line @next/next/no-img-element */
                <img className="size-full [image-rendering:pixelated]" src={rendered.url}
                    alt={`Pairing QR frame ${index + 1} of ${frames.length}`} />}
        </div>;
    }

    function frameControls() {
        return frames.length > 1 && <div className="flex flex-wrap items-center justify-center gap-2">
            <button type="button" className={control} onClick={() => setIndex((index + frames.length - 1) % frames.length)}>Previous frame</button>
            <span aria-live="polite">{index + 1} / {frames.length}</span>
            <button type="button" className={control} onClick={() => setIndex((index + 1) % frames.length)}>Next frame</button>
        </div>;
    }

    return <section className="grid gap-3">
        <label className="flex flex-wrap items-center gap-2 text-sm">QR format
            <select className="min-h-11 rounded bg-slate-800 px-2"
                value={mode} onChange={event => {
                    setIndex(0);
                    setMode(event.target.value === 'compact' ? 'compact' : 'easy');
                }}>
                <option value="easy">Easy scan</option><option value="compact">Fewer frames</option>
            </select>
        </label>
        <p className="text-sm text-slate-300">Easy scan uses larger QR squares. If you switch formats, restart the other device?s scanner.</p>
        <div className="grid w-full max-w-96 gap-2">
            {image('w-full overflow-hidden rounded-lg')}
            {frameControls()}
            <button type="button" className={control} onClick={() => enlarged.current?.showModal()}>Enlarge QR code</button>
        </div>
        <dialog ref={enlarged} aria-label="Enlarged pairing QR code"
            className="fixed inset-0 m-auto max-h-[calc(100dvh-1rem)] max-w-[calc(100%-1rem)] overflow-y-auto rounded-xl border border-slate-600 bg-slate-950 p-2 text-slate-100 backdrop:bg-black/85">
            <div className="grid justify-items-center gap-2">
                {image('w-[min(88vw,72svh,40rem)] overflow-hidden rounded-lg')}
                {frameControls()}
                <button type="button" className={control} onClick={() => enlarged.current?.close()}>Close enlarged QR</button>
            </div>
        </dialog>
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
    const [nativeScanner, setNativeScanner] = useState(false);
    const [nativeBusy, setNativeBusy] = useState(false);
    const nativeCollector = useRef<FrameCollector>(undefined);
    const mounted = useRef(false);
    const video = useRef<HTMLVideoElement>(null);
    const latestSubmit = useRef(submit);
    useEffect(() => { latestSubmit.current = submit; }, [submit]);
    useEffect(() => {
        mounted.current = true;
        setNativeScanner(mobileCapabilities().nativeScanner);
        const unsubscribe = onNativeActivity(active => { if (!active) setScanning(false); });
        return () => {
            mounted.current = false;
            unsubscribe();
        };
    }, []);
    async function scanNative() {
        if (!nativeCollector.current) nativeCollector.current = new FrameCollector();
        setNativeBusy(true);
        setError('');
        try {
            const {
                CapacitorBarcodeScanner, CapacitorBarcodeScannerTypeHint, CapacitorBarcodeScannerCameraDirection,
                CapacitorBarcodeScannerAndroidScanningLibrary,
            } = await import('@capacitor/barcode-scanner');
            const response = await CapacitorBarcodeScanner.scanBarcode({
                hint: CapacitorBarcodeScannerTypeHint.QR_CODE,
                cameraDirection: CapacitorBarcodeScannerCameraDirection.BACK,
                cancelButtonAccessibilityLabel: 'Cancel native QR scan',
                scanInstructions: 'Center the entire LocalLink QR frame.',
                android: { scanningLibrary: CapacitorBarcodeScannerAndroidScanningLibrary.ZXING },
            });
            if (!mounted.current) return;
            if (!response?.ScanResult) return;
            const result = nativeCollector.current.add(response.ScanResult);
            if (!result) {
                setError('Wrong QR frame. Show the next frame for this pairing or reset scanned frames.');
                return;
            }
            setProgress(`Scanned ${result.count} of ${result.total} frames${result.missing ? `. Show frame ${result.missing} next.` : ''}`);
            if (result.value) {
                nativeCollector.current = undefined;
                await latestSubmit.current(result.value);
            }
        } catch (error) {
            if (mounted.current) {
                const message = error instanceof Error ? error.message : '';
                if (!/cancel/i.test(message)) setError('Could not scan this frame. Check camera permission or use manual pairing.');
            }
        } finally {
            if (mounted.current) setNativeBusy(false);
        }
    }
    useEffect(() => {
        if (!scanning) return;
        let active = true;
        let stream: MediaStream | undefined;
        let timer: ReturnType<typeof setTimeout>;
        const collector = new FrameCollector();
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d', { willReadFrequently: true });
        let inspectCenter = false;
        const inspect = () => {
            if (!active) return;
            const element = video.current;
            try {
                if (element && context && element.readyState >= 2 && element.videoWidth) {
                    const { videoWidth, videoHeight } = element;
                    const crop = inspectCenter ? Math.floor(Math.min(videoWidth, videoHeight) * 0.72) : 0;
                    inspectCenter = !inspectCenter;
                    const width = crop || videoWidth;
                    const height = crop || videoHeight;
                    const scale = Math.min(1, 720 / Math.max(width, height));
                    const outputWidth = Math.round(width * scale);
                    const outputHeight = Math.round(height * scale);
                    if (canvas.width !== outputWidth) canvas.width = outputWidth;
                    if (canvas.height !== outputHeight) canvas.height = outputHeight;
                    context.drawImage(element, (videoWidth - width) / 2, (videoHeight - height) / 2,
                        width, height, 0, 0, outputWidth, outputHeight);
                    const frame = context.getImageData(0, 0, canvas.width, canvas.height);
                    const code = jsQR(frame.data, frame.width, frame.height, { inversionAttempts: 'dontInvert' });
                    const result = code && collector.add(code.data);
                    if (result) {
                        setProgress(`Scanned ${result.count} of ${result.total} frames${result.missing ? `. Show frame ${result.missing} next.` : ''}`);
                        if (result.value) {
                            setScanning(false);
                            latestSubmit.current(result.value).catch(error => setError(displayError(error)));
                            return;
                        }
                    }
                }
                timer = setTimeout(inspect, 240);
            } catch (error) {
                setError(displayError(error));
                setScanning(false);
            }
        };
        (async () => {
            try {
                stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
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
        {nativeScanner && <div className="flex flex-wrap gap-2">
            <button type="button" disabled={nativeBusy || scanning} className={control} onClick={() => void scanNative()}>
                {nativeBusy ? 'Native scanner open' : 'Scan one frame with native camera'}
            </button>
            {progress && <button type="button" disabled={nativeBusy || scanning} className={control} onClick={() => {
                nativeCollector.current = undefined;
                setProgress('');
            }}>Reset scanned frames</button>}
        </div>}
        <button disabled={nativeBusy} className={control} onClick={() => { setError(''); setProgress(''); setScanning(!scanning); }}>
            {scanning ? 'Stop camera' : 'Scan QR code'}
        </button>
        {scanning && <div className="grid gap-2">
            <div className="relative grid place-items-center rounded-lg bg-black">
                <video ref={video} className="max-h-[45svh] w-auto max-w-full" muted playsInline aria-label="Pairing camera" />
                <span aria-hidden className="pointer-events-none absolute size-[min(40vw,9rem)] rounded-lg border-2 border-white/85" />
            </div>
            <p className="text-sm text-slate-300">Center the entire code in the guide. Move the phone back slightly if the code looks blurry.</p>
        </div>}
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
