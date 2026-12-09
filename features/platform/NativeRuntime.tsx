'use client';

import { useEffect } from 'react';
import { App } from '@capacitor/app';
import { KeepAwake } from '@capacitor-community/keep-awake';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { ScreenOrientation } from '@capacitor/screen-orientation';
import { Preferences } from '@capacitor/preferences';
import { StatusBar, Style } from '@capacitor/status-bar';
import { mobileCapabilities } from './runtime';

export interface MobilePreferences {
    haptics: boolean;
    keepAwake: boolean;
    orientation: 'auto' | 'portrait' | 'landscape';
}
const defaults: MobilePreferences = { haptics: true, keepAwake: false, orientation: 'auto' };
const key = 'arcade_native_preferences_v1';
let preferences = defaults;
let reading: Promise<MobilePreferences> | undefined;
const games = new Set<symbol>();
const updateEvent = 'arcade-native-preferences';
const gameEvent = 'arcade-native-game';
const backEvent = 'arcade-native-back';
const lifecycleEvent = 'arcade-native-active';

export function loadMobilePreferences() {
    return reading ??= (async () => {
        if (!mobileCapabilities().isNative) return defaults;
        try {
            const { value } = await Preferences.get({ key });
            const saved = JSON.parse(value ?? '{}') ?? {};
            preferences = {
                haptics: saved.haptics !== false,
                keepAwake: saved.keepAwake === true,
                orientation: saved.orientation === 'portrait' || saved.orientation === 'landscape' ? saved.orientation : 'auto',
            };
        } catch (error) {
            console.warn('Could not load native arcade settings.', error);
        }
        return preferences;
    })();
}
export async function saveMobilePreferences(next: MobilePreferences) {
    await Preferences.set({ key, value: JSON.stringify(next) });
    preferences = next;
    reading = Promise.resolve(next);
    window.dispatchEvent(new Event(updateEvent));
}

export function nativeHaptic() {
    if (preferences.haptics && mobileCapabilities().haptics) {
        void Haptics.impact({ style: ImpactStyle.Light }).catch(() => {});
    }
}

export function useNativeGameplay(active: boolean) {
    useEffect(() => {
        if (!active || !mobileCapabilities().isNative) return;
        const game = Symbol();
        games.add(game);
        window.dispatchEvent(new Event(gameEvent));
        return () => {
            games.delete(game);
            window.dispatchEvent(new Event(gameEvent));
        };
    }, [active]);
}

export function useNativeBack(enabled: boolean, back: () => void) {
    useEffect(() => {
        if (!enabled || !mobileCapabilities().isNative) return;
        const handle = (event: Event) => {
            if (event.defaultPrevented) return;
            event.preventDefault();
            back();
        };
        window.addEventListener(backEvent, handle);
        return () => window.removeEventListener(backEvent, handle);
    }, [back, enabled]);
}

export function onNativeActivity(listener: (active: boolean) => void) {
    const receive = (event: Event) => listener((event as CustomEvent<boolean>).detail);
    window.addEventListener(lifecycleEvent, receive);
    return () => window.removeEventListener(lifecycleEvent, receive);
}

export default function NativeRuntime() {
    useEffect(() => {
        const capabilities = mobileCapabilities();
        if (!capabilities.isNative) return;
        document.documentElement.dataset.native = capabilities.platform;
        let mounted = true;
        let foreground = !document.hidden;
        let awake = false;
        let queue = Promise.resolve();
        let orientation: MobilePreferences['orientation'] | undefined;
        const sync = () => {
            queue = queue.then(async () => {
                const requested = mounted && foreground && games.size > 0 && preferences.keepAwake;
                if (capabilities.keepAwake && awake !== requested) {
                    if (requested) await KeepAwake.keepAwake();
                    else await KeepAwake.allowSleep();
                    awake = requested;
                }
                const next = mounted && foreground && games.size ? preferences.orientation : 'auto';
                if (capabilities.orientation && orientation !== next) {
                    if (next === 'auto') await ScreenOrientation.unlock();
                    else await ScreenOrientation.lock({ orientation: next });
                    orientation = next;
                }
            }).catch(error => console.warn('Native display preference unavailable.', error));
        };
        const updateActivity = (active: boolean) => {
            if (!mounted || foreground === active) return;
            foreground = active;
            window.dispatchEvent(new CustomEvent(lifecycleEvent, { detail: active }));
            sync();
        };
        const visibility = () => updateActivity(!document.hidden);
        document.addEventListener('visibilitychange', visibility);
        window.addEventListener(updateEvent, sync);
        window.addEventListener(gameEvent, sync);
        void loadMobilePreferences().then(sync);
        void StatusBar.setStyle({ style: Style.Dark }).catch(() => {});
        const activity = App.addListener('appStateChange', ({ isActive }) => updateActivity(isActive));
        const back = capabilities.platform === 'android' ? App.addListener('backButton', ({ canGoBack }) => {
            if (!window.dispatchEvent(new Event(backEvent, { cancelable: true }))) return;
            if (canGoBack) window.history.back();
            else void App.minimizeApp().catch(() => {});
        }) : undefined;
        return () => {
            mounted = false;
            document.removeEventListener('visibilitychange', visibility);
            window.removeEventListener(updateEvent, sync);
            window.removeEventListener(gameEvent, sync);
            void activity.then(handle => handle.remove()).catch(() => {});
            if (back) void back.then(handle => handle.remove()).catch(() => {});
            delete document.documentElement.dataset.native;
            sync();
        };
    }, []);
    return null;
}
