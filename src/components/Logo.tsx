/** Tradopus mark: a rising line in a rounded tile. Placeholder until a real logo is made. */
export function Logo({ size = 26 }: { size?: number }) {
  return (
    <span className="display" style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 21 }}>
      <svg width={size} height={size} viewBox="0 0 26 26" aria-hidden="true">
        <rect x="1" y="1" width="24" height="24" rx="6" fill="var(--ink)" />
        <path d="M5 18 L10 12 L14 15 L21 7" stroke="var(--up)" strokeWidth="2.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      Tradopus
    </span>
  );
}
