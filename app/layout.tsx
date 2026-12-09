
import type { Metadata, Viewport } from 'next';
// @ts-ignore: side-effect import of global CSS
import './global.css';
import localFont from 'next/font/local'; 
import NativeRuntime from '@/features/platform/NativeRuntime';
import PwaRegistration from '@/components/PwaRegistration';
import { arcadeBrand } from '@/data/arcadeBrand';

const arcadeClassic = localFont({
  src: [
    {
      path: './fonts/pixeloid_sans_bold.ttf',
      weight: '700',
    },
    
  ],
  variable: '--font-ArcadeClassic',
});
 
const metadataBase = new URL(process.env.NEXTAUTH_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL && 'https://' + process.env.VERCEL_PROJECT_PRODUCTION_URL) ||
  'https://arcade-games-rho.vercel.app');
const arcadeImage = { url: arcadeBrand.preview, alt: arcadeBrand.title };

export const metadata: Metadata = {
   metadataBase,
   manifest: '/site.webmanifest',
   applicationName: arcadeBrand.title,
   title: arcadeBrand.title,
   appleWebApp: {
     capable: true,
     statusBarStyle: 'black-translucent',
     title: 'Arcade Games',
   },
   icons: {
     icon: [
       { url: '/favicon-32x32.png?v=3', sizes: '32x32', type: 'image/png' },
       { url: arcadeBrand.icon, sizes: '192x192', type: 'image/png' },
     ],
     apple: [{ url: '/apple-touch-icon.png?v=3', sizes: '180x180', type: 'image/png' }],
   },
   description: arcadeBrand.description,
   openGraph: {
     title: arcadeBrand.title,
     description: arcadeBrand.description,
     url: '/',
     type: 'website',
     images: [arcadeImage],
   },
   twitter: {
     card: 'summary_large_image',
     title: arcadeBrand.title,
     description: arcadeBrand.description,
     images: [arcadeImage],
   },
};

export const viewport: Viewport = {
  themeColor: '#0f172a',
  viewportFit: process.env.NEXT_PUBLIC_ARCADE_NATIVE_BUILD === '1' ? 'cover' : undefined,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body suppressHydrationWarning={true}
        className={`${arcadeClassic.variable} antialiased`}
      >
        {children}
        <PwaRegistration />
        <NativeRuntime />
      </body>
    </html>
  );
}
