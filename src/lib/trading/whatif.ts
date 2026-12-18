import { riskOf } from "./risk";
import { byClose, dayOf } from "./stats";
import type { Grade, Trade } from "./types";

/** Rules to replay a trading history with. Every field left empty means "no rule". */
export interface WhatIfRules {
  /** Leave out trades tagged with any mistake. */
  noMistakes?: boolean;
  /** Keep only these setups. */
  setups?: string[];
  /** Keep only these grades (ungraded trades are left out when set). */
  grades?: Grade[];
  /** Keep only one side. */
  side?: "long" | "short";
  /** Leave out trades opened in these hours (0-23, as exported). */
  skipHours?: number[];
  /** Leave out trades closed on these weekdays (0 = Sunday). */
  skipWeekdays?: number[];
  /** Leave out trades opened within this many minutes of a losing trade's close, the same day. */
  skipAfterLossMinutes?: number;
  /** Stop for the day after this many trades. */
  maxTradesPerDay?: number;
  /** Stop for the day after this many losses in a row. */
  stopAfterLosses?: number;
  /** Stop for the day once the day's net P&L reaches this loss (dollars, positive number). */
  dailyLossLimit?: number;
  /** Stop for the day once the day's net P&L reaches this profit (dollars). */
  dailyProfitStop?: number;
  /** Cap every loss at this many R (needs a stop or planned risk on the trade). */
  capLossR?: number;
  /** Cap every loss at this many dollars. */
  capLossUsd?: number;
}

export type SkipReason = "mistake" | "setup" | "grade" | "side" | "hour" | "weekday" | "revenge" | "maxTrades" | "lossStreak" | "dailyLoss" | "dailyProfit";

export interface WhatIfResult {
  /** Trades kept, with P&L changed where a loss cap applied. */
  kept: Trade[];
  skipped: number;
  /** Trades left out, by the first rule that left each one out. */
  reasons: Partial<Record<SkipReason, number>>;
  /** Losses made smaller by a cap. */
  capped: number;
}

const hourOf = (t: Trade) => +t.openedAt.slice(11, 13);
const weekdayOf = (t: Trade) => new Date(dayOf(t.closedAt) + "T12:00:00Z").getUTCDay();
const epoch = (s: string) => Date.parse(s + "Z");

/** Replays trades in the order they closed, applying the rules day by day. */
export function simulate(trades: Trade[], rules: WhatIfRules): WhatIfResult {
  const kept: Trade[] = [];
  const reasons: Partial<Record<SkipReason, number>> = {};
  let capped = 0;
  const skip = (r: SkipReason) => (reasons[r] = (reasons[r] ?? 0) + 1);

  let day = "";
  let dayPnl = 0,
    dayTrades = 0,
    streak = 0,
    stopped: SkipReason | null = null,
    lastLossClose = -Infinity;

  for (const t of byClose(trades)) {
    const d = dayOf(t.closedAt);
    if (d !== day) {
      day = d;
      dayPnl = 0;
      dayTrades = 0;
      streak = 0;
      stopped = null;
      lastLossClose = -Infinity;
    }
    // The real trade still happened, so a loss sets off the revenge window even when the trade is skipped.
    const realLoss = t.pnl < 0;
    const realClose = epoch(t.closedAt);
    const reason: SkipReason | null =
      stopped ??
      (rules.noMistakes && t.mistakes.length ? "mistake"
      : rules.setups?.length && !rules.setups.includes(t.setup ?? "") ? "setup"
      : rules.grades?.length && !(t.grade && rules.grades.includes(t.grade)) ? "grade"
      : rules.side && t.side !== rules.side ? "side"
      : rules.skipHours?.includes(hourOf(t)) ? "hour"
      : rules.skipWeekdays?.includes(weekdayOf(t)) ? "weekday"
      : rules.skipAfterLossMinutes != null && epoch(t.openedAt) - lastLossClose < rules.skipAfterLossMinutes * 60000 && epoch(t.openedAt) >= lastLossClose ? "revenge"
      : null);
    if (realLoss) lastLossClose = Math.max(lastLossClose, realClose);
    if (reason) {
      skip(reason);
      continue;
    }
    let pnl = t.pnl;
    if (pnl < 0) {
      let floor = -Infinity;
      const risk = riskOf(t);
      if (rules.capLossR != null && risk) floor = Math.max(floor, -rules.capLossR * risk - t.fees);
      if (rules.capLossUsd != null) floor = Math.max(floor, -rules.capLossUsd);
      if (pnl < floor) {
        pnl = floor;
        capped++;
      }
    }
    kept.push(pnl === t.pnl ? t : { ...t, pnl });
    dayPnl += pnl;
    dayTrades++;
    streak = pnl < 0 ? streak + 1 : 0;
    if (rules.maxTradesPerDay != null && dayTrades >= rules.maxTradesPerDay) stopped = "maxTrades";
    if (rules.stopAfterLosses != null && streak >= rules.stopAfterLosses) stopped = "lossStreak";
    if (rules.dailyLossLimit != null && dayPnl <= -rules.dailyLossLimit) stopped = "dailyLoss";
    if (rules.dailyProfitStop != null && dayPnl >= rules.dailyProfitStop) stopped = "dailyProfit";
  }
  return { kept, skipped: trades.length - kept.length, reasons, capped };
}

/**
 * Two running totals over the real trades in close order: the real one, and the what-if one, which moves only on
 * trades the rules kept. Both start at 0, so they share one x-axis.
 */
export function compareCurves(trades: Trade[], kept: Trade[]): { at: string; real: number; sim: number }[] {
  const sim = new Map(kept.map((t) => [t.id, t.pnl]));
  let a = 0,
    b = 0;
  return byClose(trades).map((t) => ({ at: t.closedAt, real: (a += t.pnl), sim: (b += sim.get(t.id) ?? 0) }));
}

export const isEmptyRules = (r: WhatIfRules) =>
  !Object.values(r).some((v) => (Array.isArray(v) ? v.length > 0 : v != null && v !== false));
