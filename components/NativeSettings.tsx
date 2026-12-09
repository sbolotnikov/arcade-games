'use client';

import { useEffect, useState } from 'react';
import { loadMobilePreferences, saveMobilePreferences, type MobilePreferences } from '@/features/platform/NativeRuntime';
import { mobileCapabilities } from '@/features/platform/runtime';

export default function NativeSettings() {
    const [settings, setSettings] = useState<MobilePreferences>();
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    useEffect(() => {
        if (mobileCapabilities().isNative) void loadMobilePreferences().then(setSettings);
    }, []);
    if (!settings) return null;
    const capabilities = mobileCapabilities();
    async function save(next: MobilePreferences) {
        setSaving(true);
        setError('');
        try {
            await saveMobilePreferences(next);
            setSettings(next);
        } catch {
            setError('Could not save your mobile settings.');
        } finally { setSaving(false); }
    }
    return <details className="mt-4 font-sans text-sm">
        <summary className="cursor-pointer text-cyan-200">Mobile settings</summary>
        <fieldset disabled={saving} className="mt-2 grid gap-2">
            {capabilities.haptics && <label><input type="checkbox" checked={settings.haptics}
                onChange={event => void save({ ...settings, haptics: event.target.checked })} /> Haptic feedback</label>}
            {capabilities.keepAwake && <label><input type="checkbox" checked={settings.keepAwake}
                onChange={event => void save({ ...settings, keepAwake: event.target.checked })} /> Keep screen awake during play</label>}
            {capabilities.orientation && <label>Game orientation <select value={settings.orientation} className="rounded bg-slate-800 p-2"
                onChange={event => void save({ ...settings, orientation: event.target.value as MobilePreferences['orientation'] })}>
                <option value="auto">Follow device</option><option value="portrait">Portrait</option><option value="landscape">Landscape</option>
            </select></label>}
        </fieldset>
        {error && <p role="alert">{error}</p>}
    </details>;
}
