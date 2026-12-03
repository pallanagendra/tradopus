/**
 * Tradopus logo: the Octo mark (an octopus whose right arm curls up like a recovering chart)
 * next to the "tradopus" wordmark in Sora Bold. Source files live in public/brand/.
 */
export function OctoMark({ size = 28, color = "var(--brand)", eyes = "var(--bg)" }: { size?: number; color?: string; eyes?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" style={{ flex: "none" }}>
      <path d="M13 35C13 18 21 7 32 7S51 18 51 35Z" fill={color} />
      <g fill="none" stroke={color} strokeWidth="6.5" strokeLinecap="round">
        <path d="M18 33C18 45 14 50 8.5 52.5" />
        <path d="M27 33V55" />
        <path d="M37 33V50" />
        <path d="M46 33C46 46 53 49 56.5 39.5" />
      </g>
      <circle cx="56.5" cy="39.5" r="3.2" fill="var(--accent)" />
      <rect x="20" y="21" width="9.5" height="4.6" rx="2.3" fill={eyes} />
      <rect x="34.5" y="21" width="9.5" height="4.6" rx="2.3" fill={eyes} />
    </svg>
  );
}

/** Full logo. `tone="white"` is for blue or dark panels; `eyes` must match the background behind it. */
export function Logo({ size = 30, tone = "color", eyes }: { size?: number; tone?: "color" | "white"; eyes?: string }) {
  const white = tone === "white";
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: Math.round(size * 0.3), color: white ? "#fff" : "var(--ink)" }}>
      <OctoMark size={size} color={white ? "#fff" : "var(--brand)"} eyes={eyes ?? (white ? "var(--brand-solid)" : "var(--bg)")} />
      <span style={{ fontFamily: "var(--font-display-face), sans-serif", fontWeight: 700, fontSize: Math.round(size * 0.8), letterSpacing: "-0.035em", lineHeight: 1 }}>
        tradopus
      </span>
    </span>
  );
}
