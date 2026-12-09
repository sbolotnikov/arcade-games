'use client';

import { mobileCapabilities, nativeBundle } from '@/features/platform/runtime';
import { useEffect } from 'react';

export default function PwaRegistration() {
  useEffect(() => {
    if (nativeBundle || mobileCapabilities().isNative || process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) {
      return;
    }

    const register = () => {
      navigator.serviceWorker.register('/sw.js').catch((error) => {
        console.error('Service worker registration failed:', error);
      });
    };

    if (document.readyState === 'complete') {
      register();
      return;
    }

    window.addEventListener('load', register, { once: true });
    return () => window.removeEventListener('load', register);
  }, []);

  return null;
}
