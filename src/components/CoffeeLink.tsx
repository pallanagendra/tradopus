import { COFFEE_URL } from "@/lib/coffee";

/** Small "Buy me a coffee" button. Renders nothing until COFFEE_URL is set. */
export function CoffeeLink({ label = "Buy me a coffee", compact = false }: { label?: string; compact?: boolean }) {
  if (!COFFEE_URL) return null;
  return (
    <a
      className={compact ? "coffee compact" : "coffee"}
      href={COFFEE_URL}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`${label} (opens in a new tab)`}
      title="Tradopus is free during early access. If it helps your trading, you can buy me a coffee."
    >
      <span aria-hidden="true">☕</span>
      <span className="coffee-label">{label}</span>
    </a>
  );
}

/** Settings panel: says the app is free for now, with the coffee button when a link is set. */
export function EarlyAccessPanel() {
  return (
    <section className="panel">
      <h2>Plan <span className="soon-badge">Free</span></h2>
      <p className="sub" style={{ fontSize: 14 }}>
        Tradopus is free to use during early access, as an introductory offer. Paid plans come later, and you&apos;ll hear about them before anything changes.
      </p>
      {COFFEE_URL && (
        <>
          <p className="sub" style={{ fontSize: 14, marginTop: 10 }}>
            If Tradopus helps your trading, you can support it with a coffee. It&apos;s optional and keeps the lights on while it&apos;s free.
          </p>
          <div style={{ marginTop: 14 }}><CoffeeLink /></div>
        </>
      )}
    </section>
  );
}
