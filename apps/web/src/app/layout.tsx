import type { Metadata, Viewport } from 'next';
import { cookies } from 'next/headers';
import localFont from 'next/font/local';
import './globals.css';
import { AppProviders } from '@/components/providers';
import { normalizeLocale } from '@/lib/i18n';

const notoSans = localFont({
  src: '../../public/fonts/noto-sans-latin.woff2',
  weight: '400 800',
  style: 'normal',
  variable: '--font-noto-sans',
  display: 'swap',
  fallback: ['Segoe UI', 'system-ui', '-apple-system', 'sans-serif'],
});

const notoGujarati = localFont({
  src: '../../public/fonts/noto-sans-gujarati.woff2',
  weight: '400 700',
  style: 'normal',
  variable: '--font-noto-gujarati',
  display: 'swap',
  fallback: ['sans-serif'],
});

const notoDevanagari = localFont({
  src: '../../public/fonts/noto-sans-devanagari.woff2',
  weight: '400 700',
  style: 'normal',
  variable: '--font-noto-devanagari',
  display: 'swap',
  fallback: ['sans-serif'],
});

export const viewport: Viewport = {
  themeColor: '#101E38',
  viewportFit: 'cover',
};

const APP_BASE_URL =
  process.env.NEXT_PUBLIC_APP_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : process.env.VERCEL_URL
      ? `https://${process.env.VERCEL_URL}`
      : 'http://localhost:3000');

export const metadata: Metadata = {
  metadataBase: new URL(APP_BASE_URL),
  title: {
    default: 'Babar Community — One Community. One Family. One Digital Platform.',
    template: '%s | Babar Community',
  },
  description:
    'Official Babar Community digital platform for verified members, families, matrimonial services, students convention, scholarships, careers, social welfare, blood donors, events, and transparent donations.',
  alternates: {
    canonical: '/',
  },
  manifest: '/manifest.webmanifest',
  robots: {
    index: true,
    follow: true,
  },
  openGraph: {
    title: 'Babar Community',
    description: 'One Community. One Family. One Digital Platform.',
    type: 'website',
    siteName: 'Babar Community',
    images: ['/images/babar-community-logo.jpg'],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Babar Community',
    description: 'One Community. One Family. One Digital Platform.',
    images: ['/images/babar-community-logo.jpg'],
  },
  icons: {
    icon: [
      { url: '/icons/icon-192x192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512x512.png', sizes: '512x512', type: 'image/png' },
    ],
    shortcut: ['/icons/icon-192x192.png'],
    apple: [{ url: '/icons/icon-192x192.png', sizes: '192x192', type: 'image/png' }],
  },
  appleWebApp: {
    capable: true,
    title: 'Babar Community',
    statusBarStyle: 'black-translucent',
  },
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const cookieStore = await cookies();
  const initialLocale = normalizeLocale(cookieStore.get('bc_locale')?.value);

  return (
    <html
      lang={initialLocale}
      className={`${notoSans.variable} ${notoGujarati.variable} ${notoDevanagari.variable}`}
    >
      <body className="min-h-screen flex flex-col bg-[#F7F6F1] text-[#17243A] font-sans">
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{if(window.location.pathname==='/'&&window.sessionStorage.getItem('bc_welcome_tab_shown')!=='1'){document.documentElement.dataset.bcWelcomePending='1';}}catch(e){}",
          }}
        />
        <AppProviders initialLocale={initialLocale}>{children}</AppProviders>
      </body>
    </html>
  );
}
