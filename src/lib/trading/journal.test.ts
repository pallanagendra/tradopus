import { describe, expect, it } from "vitest";
import { holdTime, journalDays, longDay } from "./journal";
import type { Trade } from "./types";

const t = (id: string, openedAt: string, closedAt: string, pnl: number, fees = 2, qty = 1): Trade => ({
  id, accountId: null, symbol: "MES", side: "long", qty, entryPrice: null, exitPrice: null, openedAt, closedAt, fees, pnl,
  setup: null, tags: [], mistakes: [], notes: null, grade: null, source: null, stopPrice: null, plannedRisk: null, rulesFollowed: [], reviewed: false,
});

describe("journalDays", () => {
  const days = journalDays([
    t("a", "2026-12-14T09:40:00", "2026-12-14T09:55:00", 120, 2, 2),
    t("b", "2026-12-15T10:05:00", "2026-12-15T10:30:00", -50),
    t("c", "2026-12-15T09:31:00", "2026-12-15T11:00:00", 80, 2, 3),
  ]);
  it("groups by close day, newest first", () => {
    expect(days.map((d) => d.day)).toEqual(["2026-12-15", "2026-12-14"]);
  });
  it("adds up the day", () => {
    const d = days[0];
    expect(d.stats.n).toBe(2);
    expect(d.stats.net).toBe(30);
    expect(d.gross).toBe(34);
    expect(d.volume).toBe(4);
    expect(d.stats.fees).toBe(4);
  });
  it("draws the curve in close order and lists trades in open order", () => {
    expect(days[0].curve.map((p) => p.value)).toEqual([-50, 30]);
    expect(days[0].trades.map((x) => x.id)).toEqual(["c", "b"]);
  });
});

describe("holdTime", () => {
  it("formats seconds, minutes, hours and days", () => {
    expect(holdTime({ openedAt: "2026-12-15T09:30:00", closedAt: "2026-12-15T09:30:45" })).toBe("45s");
    expect(holdTime({ openedAt: "2026-12-15T09:30:00", closedAt: "2026-12-15T09:53:20" })).toBe("23m");
    expect(holdTime({ openedAt: "2026-12-15T09:30:00", closedAt: "2026-12-15T11:14:00" })).toBe("1h 44m");
    expect(holdTime({ openedAt: "2026-12-12T09:30:00", closedAt: "2026-12-15T23:30:00" })).toBe("3d 14h");
  });
});

it("longDay", () => expect(longDay("2026-12-15")).toBe("Tue, Dec 15, 2026"));
