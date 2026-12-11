// The outer frame of every page. It loads the global styles and wraps all pages in
// AppProvider (who is signed in, settings) and ToastProvider (pop-up messages).
// See docs/HOW-IT-WORKS.md for the big picture.

import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { AppProvider } from '@/components/providers/app-provider';
import { AppToastBridge } from '@/components/providers/app-toast-bridge';
import { ToastProvider } from '@/components/ui/toast';
import './globals.css';

export const metadata: Metadata = {
  title: 'FrankiFlow Mail',
  applicationName: 'FrankiFlow Mail',
  description: 'FrankiFlow team mailbox: read, answer and organise email.',
  icons: { icon: '/icon.svg' },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  colorScheme: 'light dark',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f7f8fa' },
    { media: '(prefers-color-scheme: dark)', color: '#14181f' },
  ],
};

// Runs before paint to apply saved theme/density/language (no theme flash).
// Static string; uses backticks only, so no HTML escaping can alter it.
const uiBootScript = `(function(){try{var u=JSON.parse(localStorage.getItem(\`ffmail.ui\`)||\`{}\`)||{},d=document.documentElement;d.setAttribute(\`data-theme\`,[\`light\`,\`dark\`].indexOf(u.theme)+1?u.theme:\`system\`);d.setAttribute(\`data-density\`,u.density===\`compact\`?\`compact\`:\`comfortable\`);if(u.language===\`de\`)d.lang=\`de\`}catch(e){}})()`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-theme="system" data-density="comfortable" suppressHydrationWarning>
      <head>
        <script>{uiBootScript}</script>
      </head>
      <body>
        <AppProvider>
          <ToastProvider>
            <AppToastBridge />
            {children}
          </ToastProvider>
        </AppProvider>
      </body>
    </html>
  );
}
