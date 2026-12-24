import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import './globals.css';
import './marketing.css';
import './game.css';
import ServiceWorker from '@/components/ServiceWorker';

export const metadata: Metadata = { title: 'Bro Play — Hey bro, let’s play', description: 'A new home for game night. Play Ludo together, locally or online.', manifest: '/manifest.webmanifest' };
export const viewport: Viewport = { themeColor: '#0b0c0e', width: 'device-width', initialScale: 1, interactiveWidget: 'resizes-content' };

const manrope = localFont({
  src: '../node_modules/@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2',
  variable: '--font-manrope',
  weight: '200 800',
  display: 'swap',
});
const spaceGrotesk = localFont({
  src: '../node_modules/@fontsource-variable/space-grotesk/files/space-grotesk-latin-wght-normal.woff2',
  variable: '--font-space-grotesk',
  weight: '300 700',
  display: 'swap',
});

export default function RootLayout({ children }: Readonly<{children: React.ReactNode}>) {
  return <html lang="en" className={`${manrope.variable} ${spaceGrotesk.variable}`}><body>{children}<ServiceWorker/></body></html>;
}
