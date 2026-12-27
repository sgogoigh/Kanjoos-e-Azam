import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Kanjoos-e-Azam — Smart Multilingual Indian Money Buddy",
  description:
    "Track daily UPI expenses by voice in 22 Indian languages, split Blinkit/Zepto bills, compare Auto vs Metro, and find cheaper Zomato/Swiggy deals & recipes powered by Sarvam AI.",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Kanjoos-e-Azam",
  },
};

export const viewport: Viewport = {
  themeColor: "#122620",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@500;700&family=Noto+Sans+Devanagari:wght@400;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen bg-[#FAF7F2] text-[#1C1917] antialiased">
        {children}
      </body>
    </html>
  );
}
