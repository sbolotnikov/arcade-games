import { Capacitor } from '@capacitor/core';

export const nativeBundle = process.env.NEXT_PUBLIC_ARCADE_NATIVE_BUILD === '1';

export function mobileCapabilities() {
    const platform = Capacitor.getPlatform();
    const isNative = Capacitor.isNativePlatform();
    return {
        platform,
        isNative,
        secureContext: globalThis.isSecureContext === true,
        webRTC: typeof globalThis.RTCPeerConnection === 'function',
        browserCamera: Boolean(globalThis.navigator?.mediaDevices?.getUserMedia),
        nativeScanner: isNative && Capacitor.isPluginAvailable('CapacitorBarcodeScanner'),
        haptics: isNative && Capacitor.isPluginAvailable('Haptics'),
        keepAwake: isNative && Capacitor.isPluginAvailable('KeepAwake'),
        orientation: isNative && Capacitor.isPluginAvailable('ScreenOrientation'),
    };
}

// Explicit packaged HTML names work for full document navigation in the WebView.
export function nearbyPath(game?: string) {
    return (nativeBundle ? '/locallink/index.html' : '/locallink') + (game ? '#' + game : '');
}

export function shareOrigin() {
    return Capacitor.isNativePlatform() || nativeBundle
        ? process.env.NEXT_PUBLIC_ARCADE_SHARE_ORIGIN || 'https://arcade-games-rho.vercel.app'
        : window.location.origin;
}
