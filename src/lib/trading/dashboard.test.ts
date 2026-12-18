import { describe, expect, it } from "vitest";
import { dailyDetail, edgeScore, hourOf, inUnit, streaks, weekdayOf } from "./dashboard";
import { rMultiple } from "./risk";
import { computeStats } from "./stats";
import type { Trade } from "./types";

const base: Trade = {
  id: "t",
  accountId: "a",
  symbol: "MESZ6",
  side: "long",
  qty: 1,
  entryPrice: 6900,
  exitPrice: 6910,
  openedAt: "2026-11-02T09:30:00",
  closedAt: "2026-11-02T09:40:00",
  fees: 0,
  pnl: 50,
  setup: null,
  tags: [],
  mistakes: [],
  notes: null,
  grade: null,
  source: null,
  stopPrice: null,
  plannedRisk: null,
  rulesFollowed: [],
  reviewed: false,
};
let id = 0;
const t = (day: string, pnl: number, over: Partial<Trade> = {}): Trade => ({
  ...base,
  id: `t${id++}`,
  openedAt: `${day}T09:30:00`,
  closedAt: `${day}T09:40:00`,
  pnl,
  ...over,
});

describe("dashboard stats", () => {
  it("adds up each day's P&L, wins, losses and R", () => {
    const d = dailyDetail([t("2026-11-02", 100, { plannedRisk: 50 }), t("2026-11-02", -50, { plannedRisk: 50 }), t("2026-11-03", 0)]);
    expect(d["2026-11-02"]).toEqual({ pnl: 50, n: 2, wins: 1, losses: 1, r: 1 });
    expect(d["2026-11-03"]).toEqual({ pnl: 0, n: 1, wins: 0, losses: 0, r: null });
  });

  it("finds current and longest streaks by day and by trade", () => {
    const s = streaks([
      t("2026-11-02", 10),
      t("2026-11-03", 10),
      t("2026-11-04", 10),
      t("2026-11-05", -10),
      t("2026-11-06", -10),
      t("2026-11-06", 5),
    ]);
    expect(s.dayNow).toEqual({ kind: "loss", length: 2 });
    expect(s.tradeNow).toEqual({ kind: "win", length: 1 });
    expect(s.bestDays).toBe(3);
    expect(s.worstTrades).toBe(2);
  });

  it("scores a strong record near 100 and a losing one low", () => {
    const strong = [t("2026-11-02", 300), t("2026-11-03", 300), t("2026-11-04", -100), t("2026-11-05", 300), t("2026-11-06", 300)];
    const weak = [t("2026-11-02", -300), t("2026-11-03", 50), t("2026-11-04", -300)];
    const a = edgeScore(computeStats(strong));
    const b = edgeScore(computeStats(weak));
    expect(a.axes).toHaveLength(6);
    expect(a.score).toBeGreaterThan(90);
    expect(b.score).toBeLessThan(25);
    for (const x of [...a.axes, ...b.axes]) expect(x.score).toBeGreaterThanOrEqual(0);
  });

  it("labels weekday and entry hour from the platform's time", () => {
    expect(weekdayOf(t("2026-11-02", 1))).toBe("Monday");
    expect(hourOf({ openedAt: "2026-11-02T14:05:00" })).toBe("14:00");
  });
});

describe("P&L units", () => {
  it("restates P&L in R and percent, keeping each trade's R", () => {
    const list = [t("2026-11-02", 100, { plannedRisk: 50 }), t("2026-11-02", -20)];
    const r = inUnit(list, "r", null);
    expect(r.map((x) => x.pnl)).toEqual([2]);
    expect(rMultiple(r[0])).toBe(2);
    const p = inUnit(list, "pct", 10000);
    expect(p.map((x) => x.pnl)).toEqual([1, -0.2]);
    expect(rMultiple(p[0])).toBeCloseTo(2);
    expect(inUnit(list, "pct", null)).toBe(list);
  });
});
