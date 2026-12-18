export function money(v: number, dp = 0): string {
  const sign = v < 0 ? "−" : v > 0 ? "+" : "";
  return sign + "$" + Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: dp, maximumFractionDigits: dp });
}
export const pnlClass = (v: number) => (v > 0 ? "pos" : v < 0 ? "neg" : "");
export const pct = (v: number) => `${Math.round(v * 100)}%`;
export const pf = (v: number) => (v === Infinity ? "∞" : v.toFixed(2));
export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const monthLabel = (ym: string) => `${MONTHS[+ym.slice(5, 7) - 1]} ${ym.slice(0, 4)}`;
export const shortDate = (iso: string) => `${MONTHS[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}`;
export const dateTime = (iso: string) => iso.replace("T", " ").slice(0, 16);
export function rangeLabel(first?: string, last?: string) {
  if (!first || !last) return "";
  return `${shortDate(first)} to ${shortDate(last)}, ${last.slice(0, 4)}`;
}

/** How the dashboard shows P&L: dollars, R-multiples, or percent of account size. */
export type Unit = "usd" | "r" | "pct";

/** A signed P&L value in the given unit, like +$120, −1.25R or +0.48%. */
export function val(v: number, unit: Unit = "usd"): string {
  if (unit === "usd") return money(v);
  const sign = v < 0 ? "−" : v > 0 ? "+" : "";
  return sign + Math.abs(v).toFixed(unit === "r" && Math.abs(v) >= 100 ? 0 : 2) + (unit === "r" ? "R" : "%");
}

/** An axis tick in the given unit, like −$200, 1.5R or 0.5%. */
export function axisTick(v: number, unit: Unit = "usd"): string {
  const n = Math.abs(v).toLocaleString("en-US", { maximumFractionDigits: 2 });
  return (v < 0 ? "−" : "") + (unit === "usd" ? `$${n}` : unit === "r" ? `${n}R` : `${n}%`);
}

/** A short signed value for tight spaces, like +$1.2K, −$273, +1.2R or +0.5%. */
export function valShort(v: number, unit: Unit = "usd"): string {
  const sign = v < 0 ? "−" : v > 0 ? "+" : "";
  const a = Math.abs(v);
  if (unit === "r") return `${sign}${a.toFixed(1)}R`;
  if (unit === "pct") return `${sign}${a.toFixed(1)}%`;
  if (a >= 1e6) return `${sign}$${(a / 1e6).toFixed(a >= 1e7 ? 0 : 1)}M`;
  if (a >= 1000) return `${sign}$${(a / 1000).toFixed(a >= 1e4 ? 0 : 1)}K`;
  return `${sign}$${Math.round(a)}`;
}
