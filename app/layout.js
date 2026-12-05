import { headers } from 'next/headers';
import './globals.css';

// Mavzu (kunduzgi/tungi) sahifa chizilishidan oldin qo'yiladi
const THEME = "(function(){var t='auto';try{t=localStorage.getItem('iz_theme')||'auto'}catch(e){}if(t==='auto')t=window.matchMedia&&matchMedia('(prefers-color-scheme: light)').matches?'light':'dark';document.documentElement.setAttribute('data-theme',t)})();";

export const metadata = {
  title: 'INTIZOM',
  description: 'Har kuni intizom: reja, odat, ustoz vazifalari va reyting',
  robots: { index: false, follow: false },
  icons: { icon: '/icon.svg' },
  manifest: '/manifest.webmanifest',
};
export const viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#0d1219' };

export default async function RootLayout({ children }) {
  const nonce = (await headers()).get('x-nonce') || undefined; // har so'rovda render: CSP nonce uchun
  return (
    <html lang="uz" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Manrope:wght@600;700;800&family=Inter:wght@400;500;600;700;800&display=swap" />
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: THEME }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
