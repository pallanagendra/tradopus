import type { Trade } from "./types";

export interface Stats {
  n: number;
  wins: number;
  losses: number;
  net: number;
  grossWin: number;
  grossLoss: number;
  winRate: number;
  profitFactor: number;
  expectancy: number;
  avgWin: number;
  avgLoss: number;
  largestWin: number;
  largestLoss: number;
  maxDrawdown: number;
  days: number;
  greenDays: number;
  fees: number;
}

export const byClose = <T extends Pick<Trade, "closedAt">>(list: T[]) =>
  [...list].sort((a, b) => (a.closedAt < b.closedAt ? -1 : a.closedAt > b.closedAt ? 1 : 0));

export const dayOf = (iso: string) => iso.slice(0, 10);

export function computeStats(list: Trade[]): Stats {
  let wins = 0,
    losses = 0,
    gw = 0,
    gl = 0,
    net = 0,
    lw = 0,
    ll = 0,
    fees = 0;
  for (const t of list) {
    net += t.pnl;
    fees += t.fees;
    if (t.pnl > 0) {
      wins++;
      gw += t.pnl;
      lw = Math.max(lw, t.pnl);
    } else if (t.pnl < 0) {
      losses++;
      gl -= t.pnl;
      ll = Math.min(ll, t.pnl);
    }
  }
  let peak = 0,
    cum = 0,
    dd = 0;
  for (const t of byClose(list)) {
    cum += t.pnl;
    peak = Math.max(peak, cum);
    dd = Math.min(dd, cum - peak);
  }
  const daily = dailyPnl(list);
  const dv = [...daily.values()].map((d) => d.pnl);
  return {
    n: list.length,
    wins,
    losses,
    net,
    grossWin: gw,
    grossLoss: gl,
    winRate: wins + losses ? wins / (wins + losses) : 0,
    profitFactor: gl ? gw / gl : gw ? Infinity : 0,
    expectancy: list.length ? net / list.length : 0,
    avgWin: wins ? gw / wins : 0,
    avgLoss: losses ? gl / losses : 0,
    largestWin: lw,
    largestLoss: ll,
    maxDrawdown: dd,
    days: dv.length,
    greenDays: dv.filter((v) => v > 0).length,
    fees,
  };
}

export function dailyPnl(list: Trade[]): Map<string, { pnl: number; n: number }> {
  const m = new Map<string, { pnl: number; n: number }>();
  for (const t of list) {
    const k = dayOf(t.closedAt);
    const d = m.get(k) ?? { pnl: 0, n: 0 };
    d.pnl += t.pnl;
    d.n++;
    m.set(k, d);
  }
  return m;
}

/** Groups trades by one or more keys per trade (a trade with two mistakes counts in both) and computes stats per group. */
export function groupStats(list: Trade[], key: (t: Trade) => string | string[] | null | undefined): [string, Stats][] {
  const m = new Map<string, Trade[]>();
  for (const t of list) {
    const ks = ([] as (string | null | undefined)[]).concat(key(t));
    for (const k of ks) {
      if (k == null || k === "") continue;
      if (!m.has(k)) m.set(k, []);
      m.get(k)!.push(t);
    }
  }
  return [...m].map(([k, ts]) => [k, computeStats(ts)]);
}

/** Cumulative net P&L after each trade, starting at 0. */
export function equityCurve(list: Trade[]): { at: string; value: number }[] {
  let c = 0;
  return byClose(list).map((t) => ({ at: t.closedAt, value: (c += t.pnl) }));
}

export function minutesHeld(t: Pick<Trade, "openedAt" | "closedAt">): number {
  return Math.max(0, Math.round((Date.parse(t.closedAt + "Z") - Date.parse(t.openedAt + "Z")) / 60000));
}
