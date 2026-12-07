import type { Metadata } from "next";
import { Logo } from "@/components/Logo";

export const metadata: Metadata = { title: "Coming soon", robots: { index: false, follow: false } };

/** Shown for every address on production until launch (see isOffline in lib/appEnv). */
export default function ComingSoonPage() {
  return (
    <main className="soon">
      <div className="soon-card">
        <Logo size={40} tone="white" />
        <h1>See your edge.<br />Master your trades.</h1>
        <p>Tradopus is a trading journal and performance analytics platform for traders in every market. We&apos;re putting on the finishing touches.</p>
        <p className="soon-tag">Coming soon</p>
      </div>
    </main>
  );
}
