/** Dollar value of a one-point move for one contract, by futures root symbol. */
export const POINT_VALUE: Record<string, number> = {
  // Equity index
  ES: 50, MES: 5, NQ: 20, MNQ: 2, YM: 5, MYM: 0.5, RTY: 50, M2K: 5,
  // Metals
  GC: 100, MGC: 10, SI: 5000, SIL: 1000, HG: 25000, MHG: 2500,
  // Energy
  CL: 1000, MCL: 100, QM: 500, NG: 10000, QG: 2500, RB: 42000, HO: 42000,
  // Crypto
  BTC: 5, MBT: 0.1, ETH: 50, MET: 0.1,
  // FX
  "6E": 125000, M6E: 12500, "6J": 12500000, "6B": 62500, "6A": 100000, "6C": 100000,
  // Rates
  ZB: 1000, UB: 1000, ZN: 1000, ZF: 1000, ZT: 2000,
  // Ags and livestock
  ZC: 50, ZS: 50, ZW: 50, ZL: 600, ZM: 100, HE: 400, LE: 400,
};

const ROOTS = Object.keys(POINT_VALUE).sort((a, b) => b.length - a.length);
const CONTRACT_CODE = /^[FGHJKMNQUVXZ]\d{1,4}$/;

/**
 * Futures root for a symbol as platforms write it: "MESZ6", "MESZ26", "/MESZ26", "MES 12-26",
 * "MES DEC26", "F.US.MESZ26", "@MESZ26" (TradeStation). Returns the symbol itself (upper-cased) when it is not a known future.
 */
export function rootSymbol(raw: string): string {
  let s = String(raw ?? "").trim().toUpperCase();
  s = s.replace(/^[/@]/, "").replace(/^F\.US\./, "");
  const first = s.split(/[\s:]+/)[0] ?? s;
  if (POINT_VALUE[first] != null) return first;
  for (const r of ROOTS) {
    if (first.startsWith(r) && CONTRACT_CODE.test(first.slice(r.length))) return r;
  }
  return first;
}

/** Point value for a symbol; anything that isn't a known future is treated as shares ($1 per point). */
export function pointValue(symbol: string): number {
  return POINT_VALUE[rootSymbol(symbol)] ?? 1;
}

export function isFuture(symbol: string): boolean {
  return POINT_VALUE[rootSymbol(symbol)] != null;
}
