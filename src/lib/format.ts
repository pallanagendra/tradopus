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
