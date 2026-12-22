// The outer frame of every page. It loads the global styles and wraps all pages in
// AppProvider (who is signed in, settings) and ToastProvider (pop-up messages).
// See docs/HOW-IT-WORKS.md for the big picture.

import {
  Alegreya_Sans,
  Figtree,
  Red_Hat_Display,
  Red_Hat_Text,
} from "next/font/google";
import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { UI_STYLES } from "@/lib/ui-style";
import { AppProvider } from "@/components/providers/app-provider";
import { AppToastBridge } from "@/components/providers/app-toast-bridge";
import { MailWorker } from "@/components/providers/mail-worker";
import { ToastProvider } from "@/components/ui/toast";
import "./globals.css";

// One font family per style. Downloaded at build time and served from our own origin.
const alegreyaSans = Alegreya_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  variable: "--font-alegreya-sans",
  display: "swap",
});
const figtree = Figtree({
  subsets: ["latin"],
  variable: "--font-figtree",
  display: "swap",
  preload: false,
});
const redHatText = Red_Hat_Text({
  subsets: ["latin"],
  variable: "--font-red-hat-text",
  display: "swap",
  preload: false,
});
const redHatDisplay = Red_Hat_Display({
  subsets: ["latin"],
  variable: "--font-red-hat-display",
  display: "swap",
  preload: false,
});
const fontVariables = [alegreyaSans, figtree, redHatText, redHatDisplay]
  .map((f) => f.variable)
  .join(" ");

export const metadata: Metadata = {
  title: "FrankiFlow Mail",
  applicationName: "FrankiFlow Mail",
  description: 'FrankiFlow team mailbox: read, answer and organise email.',
  manifest: "/manifest.webmanifest?v=1",
  icons: {
    icon: "/icon.svg",
    apple: [{ url: "/apple-touch-icon.png?v=1", sizes: "180x180", type: "image/png" }],
  },
  appleWebApp: { capable: true, title: "FrankiFlow Mail", statusBarStyle: "default" },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#edf1e8" },
    { media: "(prefers-color-scheme: dark)", color: "#18211c" },
  ],
};

// Runs before paint to apply saved style/theme/density/language (no theme flash).
// Built at build time from UI_STYLES; uses backticks only, so no HTML escaping can alter it.
const bootStyles = UI_STYLES.map((s) => `\`${s}\``).join(",");
const uiBootScript = `(function(){try{var u=JSON.parse(localStorage.getItem(\`ffmail.ui\`)||\`{}\`)||{},d=document.documentElement,s=[${bootStyles}].indexOf(u.style)+1?u.style:\`taunus\`;d.setAttribute(\`data-style\`,s);d.setAttribute(\`data-theme\`,s===\`evening\`?\`dark\`:[\`light\`,\`dark\`].indexOf(u.theme)+1?u.theme:\`system\`);d.setAttribute(\`data-density\`,u.density===\`compact\`?\`compact\`:\`comfortable\`);if(u.language===\`de\`)d.lang=\`de\`}catch(e){}})()`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={fontVariables} data-style="taunus"
      data-theme="system"
      data-density="comfortable"
      suppressHydrationWarning
    >
      <head>
        <script>{uiBootScript}</script>
      </head>
      <body>
        <MailWorker />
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
