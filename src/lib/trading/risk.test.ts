import { describe, expect, it } from "vitest";
import { followedPlan, rMultiple, rStats, riskOf, riskReport } from "./risk";
import type { Playbook, Trade } from "./types";

const base: Trade = {
  id: "t",
  accountId: "a",
  symbol: "MESZ6",
  side: "long",
  qty: 2,
  entryPrice: 6900,
  exitPrice: 6910,
  openedAt: "2026-11-02T09:30:00",
  closedAt: "2026-11-02T09:40:00",
  fees: 0,
  pnl: 100,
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
const t = (over: Partial<Trade>): Trade => ({ ...base, ...over });

describe("R-multiples", () => {
  it("works out risk from the stop, size and point value", () => {
    // 5 points × 2 contracts × $5 = $50 at risk, $100 won = +2R
    const tr = t({ stopPrice: 6895 });
    expect(riskOf(tr)).toBe(50);
    expect(rMultiple(tr)).toBe(2);
  });
  it("prefers planned risk over the stop", () => {
    expect(rMultiple(t({ stopPrice: 6895, plannedRisk: 200 }))).toBe(0.5);
  });
  it("leaves trades without a stop out", () => {
    expect(rMultiple(t({}))).toBeNull();
    const s = rStats([t({ stopPrice: 6895 }), t({}), t({ stopPrice: 6895, pnl: -80 })]);
    expect(s.counted).toBe(2);
    expect(s.totalR).toBeCloseTo(0.4);
    expect(s.oversizedLosses).toBe(1);
  });
});

describe("playbook rules", () => {
  const pb: Playbook = { id: "p", name: "ORB", description: null, rules: ["a", "b"] };
  const map = new Map([[pb.name, pb]]);
  it("is followed only when every rule is ticked", () => {
    expect(followedPlan(t({ setup: "ORB", rulesFollowed: ["a", "b"] }), map)).toBe(true);
    expect(followedPlan(t({ setup: "ORB", rulesFollowed: ["a"] }), map)).toBe(false);
    expect(followedPlan(t({ setup: "Other" }), map)).toBeNull();
  });
});

describe("risk rules", () => {
  const rules = { dailyLossLimit: 500, maxRiskPerTrade: 100, maxContracts: 3 };
  const tr = (d: string, hhmm: string, pnl: number, over: Partial<Trade> = {}) =>
    t({ closedAt: `2026-11-${d}T${hhmm}:00`, openedAt: `2026-11-${d}T09:00:00`, pnl, ...over });

  it("flags the day the running loss reaches the limit and counts trades after it", () => {
    const rep = riskReport([tr("02", "09:30", -300), tr("02", "09:45", -250), tr("02", "10:15", 100), tr("03", "09:30", -400)], rules);
    expect(rep.daysOverLimit).toBe(1);
    expect(rep.tradesAfterLimit).toBe(1);
    expect(rep.days[0]).toMatchObject({ pnl: -450, worst: -550, overDailyLimit: true });
    expect(rep.days[1].overDailyLimit).toBe(false);
  });

  it("counts trades over max risk and days over max size", () => {
    // 5 points × 2 contracts × $5 = $50 risk (fine); 15 points × 2 × $5 = $150 (over)
    const rep = riskReport([tr("04", "09:30", 10, { stopPrice: 6895 }), tr("04", "10:00", 10, { stopPrice: 6885 }), tr("05", "09:30", 10, { qty: 4 })], rules);
    expect(rep.tradesOverRisk).toBe(1);
    expect(rep.daysOverSize).toBe(1);
  });

  it("does nothing without rules", () => {
    const rep = riskReport([tr("02", "09:30", -5000, { qty: 50 })], { dailyLossLimit: null, maxRiskPerTrade: null, maxContracts: null });
    expect(rep.daysOverLimit + rep.daysOverSize + rep.tradesOverRisk).toBe(0);
  });
});
