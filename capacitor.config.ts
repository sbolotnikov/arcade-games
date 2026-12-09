import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
    // Temporary development identifier. Select an owned identifier before signing a release.
    appId: 'com.example.oldfashionedarcade',
    appName: 'Oldfashioned Arcade Games',
    webDir: 'out',
    backgroundColor: '#0f172a',
    android: { backgroundColor: '#0f172a' },
    ios: { backgroundColor: '#0f172a', contentInset: 'never' },
    plugins: { SplashScreen: { launchAutoHide: true, launchShowDuration: 200 } },
};

export default config;
