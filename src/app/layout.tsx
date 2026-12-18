import type { Metadata } from "next";
import { Inter, Sora } from "next/font/google";
import { EnvBadge } from "@/components/EnvBadge";
import { SupportWidget } from "@/components/support/SupportWidget";
import { isOffline, isProduction, SITE_URL } from "@/lib/appEnv";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const display = Sora({ variable: "--font-display-face", subsets: ["latin"], weight: ["500", "600", "700"] });

export const metadata: Metadata = {
  title: { default: "Tradopus: see your edge, master your trades", template: "%s · Tradopus" },
  applicationName: "Tradopus",
  metadataBase: new URL(SITE_URL),
  robots: isProduction ? undefined : { index: false, follow: false },
  description: "See your edge. Master your trades. Tradopus is a trading journal and performance analytics platform for futures and stock traders.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} ${display.variable}`}>
      <body>
        {children}
        <EnvBadge />
        {!isOffline && <SupportWidget />}
      </body>
    </html>
  );
}
