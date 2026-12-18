import type { Bar } from "../market/bars";
import { pointValue } from "./instruments";
import { riskOf } from "./risk";
import type { Trade } from "./types";

export interface Excursion {
  /** Furthest price went against the trade while open, in points (0 or more). */
  maePoints: number;
  /** Furthest price went in the trade's favour while open, in points (0 or more). */
  mfePoints: number;
}

/** Bars coarser than this make the highs and lows too rough to read excursion from. */
export const MAX_EXCURSION_STEP = 300;

/**
 * MAE and MFE of a trade from the bars that overlap its holding time. The bars must contain the entry and exit
 * prices (with a little slack): bars from another contract month, or another market, are refused with null.
 */
export function excursionFromBars(
  trade: Pick<Trade, "side" | "entryPrice" | "exitPrice">,
  bars: Bar[],
  openSec: number,
  closeSec: number,
  step: number,
): Excursion | null {
  const { entryPrice: entry, exitPrice: exit } = trade;
  if (entry == null || exit == null || step > MAX_EXCURSION_STEP || closeSec < openSec) return null;
  const inside = bars.filter((b) => b.time + step > openSec && b.time <= closeSec);
  if (!inside.length) return null;
  const hi = Math.max(...inside.map((b) => b.high));
  const lo = Math.min(...inside.map((b) => b.low));
  const slack = Math.max((hi - lo) * 0.25, entry * 0.0005);
  const within = (p: number) => p >= lo - slack && p <= hi + slack;
  if (!within(entry) || !within(exit)) return null;
  const long = trade.side === "long";
  const done = (exit - entry) * (long ? 1 : -1);
  const against = long ? entry - lo : hi - entry;
  const forward = long ? hi - entry : entry - lo;
  // The trade's own result bounds both: it went at least as far as where it was closed.
  return { maePoints: round4(Math.max(0, against, -done)), mfePoints: round4(Math.max(0, forward, done)) };
}

const round4 = (v: number) => Math.round(v * 10000) / 10000;

export interface ExcursionView {
  maePoints: number;
  mfePoints: number;
  maeUsd: number;
  mfeUsd: number;
  /** In multiples of the risk taken, when the trade has a stop or planned risk. */
  maeR: number | null;
  mfeR: number | null;
  /** Share of the best open profit that was kept at the exit (can be negative). Null when MFE is 0. */
  captured: number | null;
}

/** MAE/MFE of a trade in points, dollars and R, or null when the trade has none recorded. */
export function excursionView(t: Trade): ExcursionView | null {
  if (t.maePoints == null || t.mfePoints == null) return null;
  const per = t.qty * pointValue(t.symbol);
  const risk = riskOf(t);
  const done = t.entryPrice != null && t.exitPrice != null ? (t.exitPrice - t.entryPrice) * (t.side === "long" ? 1 : -1) : null;
  return {
    maePoints: t.maePoints,
    mfePoints: t.mfePoints,
    maeUsd: t.maePoints * per,
    mfeUsd: t.mfePoints * per,
    maeR: risk ? (t.maePoints * per) / risk : null,
    mfeR: risk ? (t.mfePoints * per) / risk : null,
    captured: done != null && t.mfePoints > 0 ? done / t.mfePoints : null,
  };
}

export interface ExcursionSummary {
  /** Trades with MAE/MFE recorded. */
  counted: number;
  /** Average share of the best open profit that winners kept. */
  winnerCapture: number | null;
  /** Average MAE of winners in R: how much heat good trades needed. */
  winnerHeatR: number | null;
  /** Largest MAE of a winner in R; a stop tighter than this would have cut that winner. */
  maxWinnerHeatR: number | null;
  /** Average MFE of losers in R: how far losing trades were in profit before turning. */
  loserMfeR: number | null;
  /** Losers that were at least 1R in profit at some point. */
  losersOnceUp1R: number;
  /** Dollars left on the table: MFE minus what winners kept, summed. */
  leftOnTable: number;
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

export function excursionSummary(list: Trade[]): ExcursionSummary {
  const rows = list.map((t) => [t, excursionView(t)] as const).filter((x): x is readonly [Trade, ExcursionView] => x[1] != null);
  const winners = rows.filter(([t]) => t.pnl > 0);
  const losers = rows.filter(([t]) => t.pnl < 0);
  const heat = winners.map(([, v]) => v.maeR).filter((x): x is number => x != null);
  return {
    counted: rows.length,
    winnerCapture: avg(winners.map(([, v]) => v.captured).filter((x): x is number => x != null)),
    winnerHeatR: avg(heat),
    maxWinnerHeatR: heat.length ? Math.max(...heat) : null,
    loserMfeR: avg(losers.map(([, v]) => v.mfeR).filter((x): x is number => x != null)),
    losersOnceUp1R: losers.filter(([, v]) => v.mfeR != null && v.mfeR >= 1).length,
    leftOnTable: winners.reduce((a, [t, v]) => a + Math.max(0, v.mfeUsd - (t.pnl + t.fees)), 0),
  };
}
