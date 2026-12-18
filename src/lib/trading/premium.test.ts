import { describe, expect, it } from "vitest";
import { excursionFromBars, excursionSummary, excursionView } from "./excursion";
import { buildInsights, disciplineByDay, revengeTrades, tradeNumberInDay } from "./insights";
import { SAMPLE_PLAYBOOKS, sampleTrades } from "./sample";
import type { Trade } from "./types";
import { compareCurves, isEmptyRules, simulate } from "./whatif";

const base: Trade = {
  id: "t",
  accountId: null,
  symbol: "MESZ6",
  side: "long",
  qty: 1,
  entryPrice: 100,
  exitPrice: 102,
  openedAt: "2026-12-01T09:30:00",
  closedAt: "2026-12-01T09:40:00",
  fees: 0,
  pnl: 10,
  setup: null,
  tags: [],
  mistakes: [],
  notes: null,
  grade: null,
  source: null,
  stopPrice: 98,
  plannedRisk: null,
  rulesFollowed: [],
  reviewed: false,
};
const T = (o: Partial<Trade>): Trade => ({ ...base, ...o });

describe("what-if simulator", () => {
  const day = [
    T({ id: "a", pnl: -50, openedAt: "2026-12-01T09:30:00", closedAt: "2026-12-01T09:35:00", mistakes: ["Chased entry"] }),
    T({ id: "b", pnl: -20, openedAt: "2026-12-01T09:38:00", closedAt: "2026-12-01T09:45:00" }),
    T({ id: "c", pnl: 40, openedAt: "2026-12-01T10:30:00", closedAt: "2026-12-01T10:45:00" }),
    T({ id: "d", pnl: 30, openedAt: "2026-12-02T09:30:00", closedAt: "2026-12-02T09:45:00" }),
  ];
  it("keeps everything with no rules", () => {
    const r = simulate(day, {});
    expect(r.kept.length).toBe(4);
    expect(isEmptyRules({})).toBe(true);
    expect(isEmptyRules({ noMistakes: false, setups: [] })).toBe(true);
    expect(isEmptyRules({ maxTradesPerDay: 2 })).toBe(false);
  });
  it("drops mistakes, revenge trades and trades after the day's limits", () => {
    expect(simulate(day, { noMistakes: true }).kept.map((t) => t.id)).toEqual(["b", "c", "d"]);
    // b opened 3 minutes after a's loss closed, even though a itself is dropped.
    expect(simulate(day, { noMistakes: true, skipAfterLossMinutes: 10 }).kept.map((t) => t.id)).toEqual(["c", "d"]);
    expect(simulate(day, { maxTradesPerDay: 1 }).kept.map((t) => t.id)).toEqual(["a", "d"]);
    expect(simulate(day, { stopAfterLosses: 2 }).reasons).toEqual({ lossStreak: 1 });
    expect(simulate(day, { dailyLossLimit: 60 }).kept.map((t) => t.id)).toEqual(["a", "b", "d"]);
  });
  it("caps losses at 1R using the stop", () => {
    // Risk = 2 points x $5 = $10.
    const r = simulate(day, { capLossR: 1 });
    expect(r.kept.map((t) => t.pnl)).toEqual([-10, -10, 40, 30]);
    expect(r.capped).toBe(2);
    expect(simulate(day, { capLossUsd: 25 }).kept[0].pnl).toBe(-25);
  });
  it("lines up the real and what-if curves", () => {
    const r = simulate(day, { noMistakes: true });
    expect(compareCurves(day, r.kept).map((p) => [p.real, p.sim])).toEqual([[-50, 0], [-70, -20], [-30, 20], [0, 50]]);
  });
});

describe("excursion", () => {
  const bars = [
    { time: 1000, open: 100, high: 100.5, low: 99, close: 100, volume: 1 },
    { time: 1060, open: 100, high: 103, low: 99.5, close: 102, volume: 1 },
    { time: 1120, open: 102, high: 110, low: 90, close: 102, volume: 1 }, // after the exit: ignored
  ];
  it("reads MAE and MFE from the bars the trade was open in", () => {
    expect(excursionFromBars(base, bars, 1010, 1100, 60)).toEqual({ maePoints: 1, mfePoints: 3 });
    expect(excursionFromBars({ ...base, side: "short", exitPrice: 99.5 }, bars, 1010, 1100, 60)).toEqual({ maePoints: 3, mfePoints: 1 });
  });
  it("refuses bars that don't contain the trade's prices, or are too coarse", () => {
    expect(excursionFromBars({ ...base, entryPrice: 150, exitPrice: 151 }, bars, 1010, 1100, 60)).toBeNull();
    expect(excursionFromBars(base, bars, 1010, 1100, 3600)).toBeNull();
  });
  it("works out dollars, R and how much of the move was kept", () => {
    const v = excursionView(T({ maePoints: 1, mfePoints: 4 }))!;
    expect(v).toMatchObject({ maeUsd: 5, mfeUsd: 20, maeR: 0.5, mfeR: 2, captured: 0.5 });
    const s = excursionSummary([T({ maePoints: 1, mfePoints: 4 }), T({ id: "l", pnl: -10, exitPrice: 98, maePoints: 2, mfePoints: 2 })]);
    expect(s).toMatchObject({ counted: 2, winnerCapture: 0.5, losersOnceUp1R: 1, leftOnTable: 10 });
  });
});

describe("insights", () => {
  const trades = sampleTrades();
  it("finds revenge trades and numbers trades within each day", () => {
    const day = [
      T({ id: "a", pnl: -5, openedAt: "2026-12-01T09:30:00", closedAt: "2026-12-01T09:35:00" }),
      T({ id: "b", openedAt: "2026-12-01T09:40:00", closedAt: "2026-12-01T09:50:00" }),
      T({ id: "c", openedAt: "2026-12-01T11:40:00", closedAt: "2026-12-01T11:50:00" }),
    ];
    expect([...revengeTrades(day)]).toEqual(["b"]);
    expect([...tradeNumberInDay(day)]).toEqual([["a", 1], ["b", 2], ["c", 3]]);
  });
  it("turns the demo account into ranked, money-backed findings", () => {
    const list = buildInsights(trades, SAMPLE_PLAYBOOKS);
    expect(list.length).toBeGreaterThan(4);
    expect(list.find((i) => i.id === "mistakes")?.tone).toBe("bad");
    for (let i = 1; i < list.length; i++) expect(Math.abs(list[i - 1].impact)).toBeGreaterThanOrEqual(Math.abs(list[i].impact));
  });
  it("scores each day's discipline", () => {
    const d = disciplineByDay(trades, new Map(SAMPLE_PLAYBOOKS.map((p) => [p.name, p])));
    expect(d.length).toBeGreaterThan(20);
    expect(d.every((x) => x.clean <= x.trades)).toBe(true);
  });
  it("needs a few trades before saying anything", () => {
    expect(buildInsights(trades.slice(0, 3), [])).toEqual([]);
  });
});
