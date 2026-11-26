import type { Metadata, Viewport } from 'next';
import { Toaster } from '@/components/client';
import './globals.css';

export const metadata: Metadata = { title: { default: 'Vecho dashboard', template: '%s · Vecho' }, robots: { index: false, follow: false } };
export const viewport: Viewport = { themeColor: '#0f766e', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
      </head>
      <body>{children}<Toaster /></body>
    </html>
  );
}
