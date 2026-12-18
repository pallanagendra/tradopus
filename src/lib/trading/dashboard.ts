import type { Unit } from "../format";
import { rMultiple, riskOf } from "./risk";
import { byClose, dayOf, type Stats } from "./stats";
import type { Trade } from "./types";

export interface DayDetail {
  pnl: number;
  n: number;
  wins: number;
  losses: number;
  /** Sum of R over the day's trades that have a known risk, or null when none do. */
  r: number | null;
}

/** Net P&L, trade count, wins, losses and total R for each day a trade closed. */
export function dailyDetail(list: Trade[]): Record<string, DayDetail> {
  const out: Record<string, DayDetail> = {};
  for (const t of list) {
    const d = (out[dayOf(t.closedAt)] ??= { pnl: 0, n: 0, wins: 0, losses: 0, r: null });
    d.pnl += t.pnl;
    d.n++;
    if (t.pnl > 0) d.wins++;
    else if (t.pnl < 0) d.losses++;
    const r = rMultiple(t);
    if (r != null) d.r = (d.r ?? 0) + r;
  }
  return out;
}

export interface Streak {
  /** "win", "loss", or null when the latest one was flat. */
  kind: "win" | "loss" | null;
  length: number;
}

export interface Streaks {
  dayNow: Streak;
  tradeNow: Streak;
  bestDays: number;
  worstDays: number;
  bestTrades: number;
  worstTrades: number;
}

function runs(values: number[]) {
  let best = 0,
    worst = 0,
    run = 0;
  for (const v of values) {
    if (v > 0) run = run > 0 ? run + 1 : 1;
    else if (v < 0) run = run < 0 ? run - 1 : -1;
    else run = 0;
    best = Math.max(best, run);
    worst = Math.min(worst, run);
  }
  const now: Streak = run > 0 ? { kind: "win", length: run } : run < 0 ? { kind: "loss", length: -run } : { kind: null, length: 0 };
  return { now, best, worst: -worst };
}

/** Current and longest winning and losing runs, by trading day and by trade. A flat day or trade ends a run. */
export function streaks(list: Trade[]): Streaks {
  const sorted = byClose(list);
  const byDay = new Map<string, number>();
  for (const t of sorted) byDay.set(dayOf(t.closedAt), (byDay.get(dayOf(t.closedAt)) ?? 0) + t.pnl);
  const d = runs([...byDay.values()]);
  const tr = runs(sorted.map((t) => t.pnl));
  return { dayNow: d.now, tradeNow: tr.now, bestDays: d.best, worstDays: d.worst, bestTrades: tr.best, worstTrades: tr.worst };
}

export interface EdgeAxis {
  label: string;
  /** 0 to 100. */
  score: number;
  /** The raw value, formatted for display. */
  value: string;
}

const clamp = (v: number) => Math.max(0, Math.min(100, Math.round(v * 100)));

/**
 * The Tradopus edge score: six measures, each scaled to 0-100 against a level a consistently profitable
 * day trader tends to reach, then averaged. Targets: 60% win rate, profit factor 2.5, average win 2.5x the
 * average loss, 70% green days, net P&L 3x the max drawdown, drawdown under 10% of gross profit.
 */
export function edgeScore(s: Stats): { score: number; axes: EdgeAxis[] } {
  const ratio = s.avgLoss ? s.avgWin / s.avgLoss : s.avgWin ? Infinity : 0;
  const recovery = s.maxDrawdown ? s.net / -s.maxDrawdown : s.net > 0 ? Infinity : 0;
  const ddShare = s.grossWin ? -s.maxDrawdown / s.grossWin : s.maxDrawdown ? Infinity : 0;
  const fmt = (v: number, dp = 2) => (v === Infinity ? "∞" : v.toFixed(dp));
  const axes: EdgeAxis[] = [
    { label: "Win %", score: clamp(s.winRate / 0.6), value: `${Math.round(s.winRate * 100)}%` },
    { label: "Profit factor", score: clamp(s.profitFactor / 2.5), value: fmt(s.profitFactor) },
    { label: "Win/loss size", score: clamp(ratio / 2.5), value: fmt(ratio) },
    { label: "Green days", score: clamp(s.days ? s.greenDays / s.days / 0.7 : 0), value: `${s.greenDays}/${s.days}` },
    { label: "Recovery", score: clamp(Math.max(0, recovery) / 3), value: fmt(recovery, 1) },
    { label: "Low drawdown", score: clamp(s.n ? (1 - Math.min(1, ddShare)) / 0.9 : 0), value: `${Math.round(Math.min(ddShare, 9.99) * 100)}%` },
  ];
  return { score: Math.round(axes.reduce((a, x) => a + x.score, 0) / axes.length), axes };
}

export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** Day of the week a trade was opened, by the platform's wall-clock time. */
export const weekdayOf = (t: Pick<Trade, "openedAt">) => WEEKDAYS[new Date(t.openedAt.slice(0, 10) + "T00:00:00Z").getUTCDay()];

/** Hour a trade was opened, as a label like "09:00". */
export const hourOf = (t: Pick<Trade, "openedAt">) => `${t.openedAt.slice(11, 13)}:00`;

/**
 * The trades with P&L restated in another unit, so every stat and chart can show it unchanged.
 * R: P&L in R, and trades without a known risk are left out. Percent: P&L as a percent of the account size.
 * Planned risk is restated the same way, so a restated trade's R-multiple stays the same.
 */
export function inUnit(list: Trade[], unit: Unit, accountSize: number | null): Trade[] {
  if (unit === "usd") return list;
  if (unit === "pct") {
    if (!accountSize) return list;
    const k = 100 / accountSize;
    return list.map((t) => {
      const risk = riskOf(t);
      return { ...t, pnl: t.pnl * k, fees: t.fees * k, plannedRisk: risk == null ? null : risk * k };
    });
  }
  const out: Trade[] = [];
  for (const t of list) {
    const risk = riskOf(t);
    if (risk) out.push({ ...t, pnl: t.pnl / risk, fees: t.fees / risk, plannedRisk: 1 });
  }
  return out;
}
