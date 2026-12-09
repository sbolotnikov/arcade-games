'use client';

import { Share } from '@capacitor/share';
import { mobileCapabilities, shareOrigin } from '@/features/platform/runtime';
import { useEffect, useRef, useState } from 'react';
import { Copy, Share2, X } from 'lucide-react';

interface ShareLinkDialogProps {
    path: string;
    title: string;
    description: string;
    image: string;
    onClose: () => void;
}

export default function ShareLinkDialog({ path, title, description, image, onClose }: ShareLinkDialogProps) {
    const dialog = useRef<HTMLDialogElement>(null);
    const linkField = useRef<HTMLInputElement>(null);
    const [message, setMessage] = useState('');
    const url = new URL(path, shareOrigin()).href;

    useEffect(() => {
        dialog.current?.showModal();
    }, []);

    async function copyLink() {
        try {
            await navigator.clipboard.writeText(url);
            setMessage('Link copied');
        } catch {
            linkField.current?.focus();
            linkField.current?.select();
            setMessage('Copy the selected link');
        }
    }

    async function share() {
        try {
            if (mobileCapabilities().isNative) await Share.share({ title, text: description, url });
            else await navigator.share({ title, text: description, url });
        } catch (error) {
            if (error instanceof DOMException && error.name === 'AbortError') return;
            await copyLink();
        }
    }

    const button = 'inline-flex min-h-11 items-center gap-2 rounded-lg px-4 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300';

    return (
        <dialog ref={dialog} onClose={onClose} aria-labelledby="share-link-title"
            className="fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl border border-slate-600 bg-slate-950 font-sans text-slate-100 shadow-2xl backdrop:bg-slate-950/80">
            <div className="flex items-center justify-between px-5 py-2">
                <h2 id="share-link-title" className="text-lg font-bold">Share {title}</h2>
                <button type="button" onClick={() => dialog.current?.close()} aria-label="Close share dialog"
                    className="grid size-11 place-items-center rounded-lg hover:bg-slate-800">
                    <X aria-hidden size={19} />
                </button>
            </div>
            <img src={image} alt="" className="aspect-video w-full object-cover" />
            <div className="space-y-3 p-5">
                <p className="text-sm leading-relaxed text-slate-300">{description}</p>
                <input ref={linkField} aria-label="Share link" value={url} readOnly onFocus={event => event.target.select()}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm" />
                <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={copyLink} className={button + ' bg-cyan-300 text-slate-950 hover:bg-cyan-200'}>
                        <Copy aria-hidden size={16} /> Copy link
                    </button>
                    {(mobileCapabilities().isNative || typeof navigator.share === 'function') &&
                        <button type="button" onClick={share} className={button + ' border border-slate-600 hover:bg-slate-800'}>
                            <Share2 aria-hidden size={16} /> Share
                        </button>}
                </div>
                <p role="status" className={message ? 'text-sm text-cyan-200' : 'sr-only'}>{message}</p>
            </div>
        </dialog>
    );
}
