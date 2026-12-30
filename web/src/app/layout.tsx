import type { Metadata, Viewport } from "next";
import {
  Fraunces,
  JetBrains_Mono,
  Noto_Sans_Bengali,
  Noto_Sans_Devanagari,
  Noto_Sans_Gujarati,
  Noto_Sans_Kannada,
  Noto_Sans_Malayalam,
  Noto_Sans_Tamil,
  Noto_Sans_Telugu,
  Plus_Jakarta_Sans,
} from "next/font/google";
import "./globals.css";

/*
 * Self-hosted fonts via next/font (downloaded at build time, served from /_next/static),
 * so the Capacitor/offline build renders the real typefaces. Weights stop at 500.
 * Only Latin + Devanagari are preloaded; the other Indic families are declared with
 * unicode-range, so the browser fetches them only when that script is on screen.
 */
const fraunces = Fraunces({
  subsets: ["latin"],
  weight: ["300", "400"],
  style: ["normal", "italic"],
  variable: "--font-fraunces",
  display: "swap",
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-jakarta",
  display: "swap",
});

const jbMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-jbmono",
  display: "swap",
});

const notoDeva = Noto_Sans_Devanagari({
  subsets: ["devanagari"],
  weight: ["400", "500"],
  variable: "--font-deva",
  display: "swap",
});

const notoTamil = Noto_Sans_Tamil({
  subsets: ["tamil"],
  weight: ["400", "500"],
  variable: "--font-tamil",
  display: "swap",
  preload: false,
});

const notoTelugu = Noto_Sans_Telugu({
  subsets: ["telugu"],
  weight: ["400", "500"],
  variable: "--font-telugu",
  display: "swap",
  preload: false,
});

const notoBengali = Noto_Sans_Bengali({
  subsets: ["bengali"],
  weight: ["400", "500"],
  variable: "--font-bengali",
  display: "swap",
  preload: false,
});

const notoKannada = Noto_Sans_Kannada({
  subsets: ["kannada"],
  weight: ["400", "500"],
  variable: "--font-kannada",
  display: "swap",
  preload: false,
});

const notoMalayalam = Noto_Sans_Malayalam({
  subsets: ["malayalam"],
  weight: ["400", "500"],
  variable: "--font-malayalam",
  display: "swap",
  preload: false,
});

const notoGujarati = Noto_Sans_Gujarati({
  subsets: ["gujarati"],
  weight: ["400", "500"],
  variable: "--font-gujarati",
  display: "swap",
  preload: false,
});

const FONT_VARIABLES = [
  fraunces,
  jakarta,
  jbMono,
  notoDeva,
  notoTamil,
  notoTelugu,
  notoBengali,
  notoKannada,
  notoMalayalam,
  notoGujarati,
]
  .map((f) => f.variable)
  .join(" ");

export const metadata: Metadata = {
  title: "Kanjoos-e-Azam — Modern Indian Personal Ledger",
  description:
    "Track daily UPI expenses by voice in 22 Indian languages, protect goals with a 24h Cool-Off Vault, split bills, compare Metro vs Auto, and save smarter — powered 100% by Sarvam AI.",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Kanjoos-e-Azam",
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F7F0E4" },
    { media: "(prefers-color-scheme: dark)", color: "#100E1C" },
  ],
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

const THEME_INIT_SCRIPT = `
(function(){
  try {
    var saved = localStorage.getItem('kanjoos_theme_v1');
    var theme = saved === 'dark' || saved === 'light'
      ? saved
      : (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    document.documentElement.setAttribute('data-theme', theme);
  } catch (e) {}
})();
`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={FONT_VARIABLES} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
