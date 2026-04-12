// ✅ Fix: removed duplicate Inter import from next/font (globals.css now handles
//         the Google Fonts import directly via @import, avoiding the double load)
// 🎨 Enhancement: richer metadata, theme-color for mobile browsers

import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Providers } from "@/components/ui/Providers";
import { PlayerProvider } from "@/components/ui/PlayerContext";
import { PlayerBar } from "@/components/ui/PlayerBar";
import { QueuePanel } from "@/components/ui/QueuePanel";

export const metadata: Metadata = {
  title: "Music Recommender — Multi-Mode",
  description: "Analytics + GenAI + Hybrid AI-powered music recommendations",
  // 🎨 Enhancement: proper icons meta
  icons: { icon: "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>🎵</text></svg>" },
};

// 🎨 Enhancement: theme-color for mobile status bar
export const viewport: Viewport = {
  themeColor: "#0a0a0f",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      {/*
        ✅ Fix: font class removed — DM Sans is loaded via @import in globals.css
                to avoid the next/font SSR hydration mismatch with our custom
                Google Fonts import.
      */}
      <body>
        <Providers>
          <PlayerProvider>
            {children}
            <PlayerBar />
            <QueuePanel />
          </PlayerProvider>
        </Providers>
      </body>
    </html>
  );
}
