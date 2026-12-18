import { pointValue } from "./instruments";
import { byClose, dayOf } from "./stats";
import type { Playbook, RiskRules, Trade } from "./types";

/** Dollars at risk on a trade: the planned risk if given, else the distance to the stop times size and point value. */
export function riskOf(t: Pick<Trade, "plannedRisk" | "stopPrice" | "entryPrice" | "qty" | "symbol">): number | null {
  if (t.plannedRisk != null && t.plannedRisk > 0) return t.plannedRisk;
  if (t.stopPrice == null || t.entryPrice == null) return null;
  const r = Math.abs(t.entryPrice - t.stopPrice) * t.qty * pointValue(t.symbol);
  return r > 0 ? r : null;
}

/** Net P&L in multiples of the risk taken, or null when the trade has no stop or planned risk. */
export function rMultiple(t: Trade): number | null {
  const r = riskOf(t);
  return r ? t.pnl / r : null;
}

export interface RStats {
  /** Trades with a known risk. */
  counted: number;
  totalR: number;
  avgR: number;
  /** Losses bigger than the risk planned (stop slipped, moved or never placed). */
  oversizedLosses: number;
}

export function rStats(list: Trade[]): RStats {
  let counted = 0,
    total = 0,
    over = 0;
  for (const t of list) {
    const r = rMultiple(t);
    if (r == null) continue;
    counted++;
    total += r;
    if (r < -1.1) over++;
  }
  return { counted, totalR: total, avgR: counted ? total / counted : 0, oversizedLosses: over };
}

/**
 * Whether a trade followed every rule of its setup's playbook. Null when the setup has no playbook or no rules, or
 * when no rule is ticked yet: an imported trade nobody has gone through hasn't broken its plan.
 */
export function followedPlan(t: Trade, playbooks: Map<string, Playbook>): boolean | null {
  const pb = t.setup ? playbooks.get(t.setup) : undefined;
  if (!pb || !pb.rules.length || !t.rulesFollowed.length) return null;
  return pb.rules.every((r) => t.rulesFollowed.includes(r));
}

export interface DayRisk {
  day: string;
  pnl: number;
  /** Lowest point of the day's running P&L, by trade close. */
  worst: number;
  trades: number;
  maxContracts: number;
  overDailyLimit: boolean;
  overSize: boolean;
  /** Trades that day that risked more than the per-trade limit. */
  overRisk: number;
  /** Trades taken after the day had already passed its loss limit. */
  afterLimit: number;
}

export interface RiskReport {
  days: DayRisk[];
  daysOverLimit: number;
  daysOverSize: number;
  tradesOverRisk: number;
  tradesAfterLimit: number;
}

/** Checks trades day by day against the trader's own risk rules. */
export function riskReport(trades: Trade[], rules: RiskRules): RiskReport {
  const byDay = new Map<string, Trade[]>();
  for (const t of byClose(trades)) {
    const k = dayOf(t.closedAt);
    if (!byDay.has(k)) byDay.set(k, []);
    byDay.get(k)!.push(t);
  }
  const days: DayRisk[] = [];
  for (const [day, ts] of byDay) {
    let run = 0,
      worst = 0,
      maxC = 0,
      overRisk = 0,
      afterLimit = 0,
      hit = false;
    for (const t of ts) {
      if (hit) afterLimit++;
      run += t.pnl;
      worst = Math.min(worst, run);
      maxC = Math.max(maxC, t.qty);
      const risk = riskOf(t);
      if (rules.maxRiskPerTrade != null && risk != null && risk > rules.maxRiskPerTrade) overRisk++;
      if (rules.dailyLossLimit != null && run <= -rules.dailyLossLimit) hit = true;
    }
    days.push({
      day,
      pnl: run,
      worst,
      trades: ts.length,
      maxContracts: maxC,
      overDailyLimit: hit,
      overSize: rules.maxContracts != null && maxC > rules.maxContracts,
      overRisk,
      afterLimit,
    });
  }
  return {
    days,
    daysOverLimit: days.filter((d) => d.overDailyLimit).length,
    daysOverSize: days.filter((d) => d.overSize).length,
    tradesOverRisk: days.reduce((a, d) => a + d.overRisk, 0),
    tradesAfterLimit: days.reduce((a, d) => a + d.afterLimit, 0),
  };
}

export const hasRules = (r: RiskRules) => r.dailyLossLimit != null || r.maxRiskPerTrade != null || r.maxContracts != null;
