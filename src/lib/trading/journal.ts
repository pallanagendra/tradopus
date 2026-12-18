import { computeStats, dayOf, minutesHeld, type Stats } from "./stats";
import type { Trade } from "./types";

export interface JournalDay {
  /** "YYYY-MM-DD", the day the trades closed. */
  day: string;
  stats: Stats;
  /** Net P&L before fees. */
  gross: number;
  /** Contracts or shares traded, counting each round trip once. */
  volume: number;
  /** Cumulative net P&L after each trade of the day, in close order. */
  curve: { at: string; value: number }[];
  /** The day's trades, earliest opened first. */
  trades: Trade[];
}

/** Groups trades by the day they closed, newest day first, with that day's stats and intraday P&L curve. */
export function journalDays(list: Trade[]): JournalDay[] {
  const byDay = new Map<string, Trade[]>();
  for (const t of list) {
    const k = dayOf(t.closedAt);
    if (!byDay.has(k)) byDay.set(k, []);
    byDay.get(k)!.push(t);
  }
  return [...byDay.keys()]
    .sort()
    .reverse()
    .map((day) => {
      const ts = byDay.get(day)!;
      const byCloseTime = [...ts].sort((a, b) => (a.closedAt < b.closedAt ? -1 : a.closedAt > b.closedAt ? 1 : 0));
      let c = 0;
      return {
        day,
        stats: computeStats(ts),
        gross: ts.reduce((a, t) => a + t.pnl + t.fees, 0),
        volume: ts.reduce((a, t) => a + t.qty, 0),
        curve: byCloseTime.map((t) => ({ at: t.closedAt, value: (c += t.pnl) })),
        trades: [...ts].sort((a, b) => (a.openedAt < b.openedAt ? -1 : a.openedAt > b.openedAt ? 1 : 0)),
      };
    });
}

/** How long a trade was held, like "45s", "23m" or "1h 44m". */
export function holdTime(t: Pick<Trade, "openedAt" | "closedAt">): string {
  const secs = Math.max(0, Math.round((Date.parse(t.closedAt + "Z") - Date.parse(t.openedAt + "Z")) / 1000));
  if (secs < 60) return `${secs}s`;
  const m = minutesHeld(t);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ${m % 60}m`;
  return `${Math.floor(h / 24)}d ${h % 24}h`;
}

/** A long date for a "YYYY-MM-DD" day, like "Mon, Dec 15, 2026". */
export function longDay(day: string): string {
  return new Date(day + "T12:00:00Z").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

/** A starting point for a day's note. */
export const NOTE_TEMPLATE = "Plan for the day:\n\nWhat went well:\n\nWhat to improve:\n\nFocus for tomorrow:\n";
