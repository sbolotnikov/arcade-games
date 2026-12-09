import type { NextConfig } from "next";

const native = process.env.NEXT_PUBLIC_ARCADE_NATIVE_BUILD === '1';

const nextConfig: NextConfig = {
  // Existing arcade modules have outstanding lint errors. LocalLink is linted separately.
  eslint: { ignoreDuringBuilds: true },
  ...(native ? { output: 'export', trailingSlash: true, images: { unoptimized: true } } : {
    async headers() {
      return [
        {
          source: '/sw.js',
          headers: [
            { key: 'Cache-Control', value: 'public, max-age=0, must-revalidate' },
            { key: 'Service-Worker-Allowed', value: '/' },
          ],
        },
      ];
    },
  }),
};

export default nextConfig;
