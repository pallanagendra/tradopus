import { describe, expect, it } from "vitest";
import { aggregate, barSeconds, feedSymbols, parseBarsCsv, parseYahooChart, pickWindow, sampleBars, tzOffset, wallClockToEpoch } from "./bars";
import { sampleTrades } from "../trading/sample";

const NY = "America/New_York";

describe("time zones", () => {
  it("reads wall-clock times in the trader's zone, across daylight saving", () => {
    expect(wallClockToEpoch("2026-11-18T10:44:53", NY)).toBe(Date.UTC(2026, 10, 18, 15, 44, 53) / 1000);
    expect(wallClockToEpoch("2026-06-25T09:30:00", NY)).toBe(Date.UTC(2026, 5, 25, 13, 30) / 1000);
    expect(tzOffset(Date.UTC(2026, 0, 5) / 1000, NY)).toBe(-5 * 3600);
    expect(wallClockToEpoch("2026-06-25T09:30:00", "UTC")).toBe(Date.UTC(2026, 5, 25, 9, 30) / 1000);
  });
});

describe("feed symbols", () => {
  it("charts micros on the full-size contract month, then the front month", () => {
    expect(feedSymbols("MESZ6", 2026)).toEqual(["ESZ26.CME", "ES=F"]);
    expect(feedSymbols("MNQH27", 2026)).toEqual(["NQH27.CME", "NQ=F"]);
    expect(feedSymbols("/MGCG7", 2027)).toEqual(["GCG27.CMX", "GC=F"]);
    expect(feedSymbols("MES", 2026)).toEqual(["ES=F"]);
    expect(feedSymbols("YM", 2026)).toEqual(["YM=F"]);
  });
  it("maps stocks, crypto and forex", () => {
    expect(feedSymbols("AAPL", 2026)).toEqual(["AAPL"]);
    expect(feedSymbols("BTCUSDT", 2026)).toEqual(["BTC-USD"]);
    expect(feedSymbols("ETH/USD", 2026)).toEqual(["ETH-USD"]);
    expect(feedSymbols("EUR/USD", 2026)).toEqual(["EURUSD=X"]);
    expect(feedSymbols("BRK.B", 2026)).toEqual(["BRK.B"]);
  });
});

describe("pickWindow", () => {
  const now = Date.UTC(2026, 11, 18) / 1000;
  it("uses 1-minute bars for recent trades and coarser ones as the feed drops detail", () => {
    const o = now - 3 * 86400;
    expect(pickWindow(o, o + 600, now).interval).toBe("1m");
    expect(pickWindow(now - 40 * 86400, now - 40 * 86400 + 600, now).interval).toBe("5m");
    expect(pickWindow(now - 200 * 86400, now - 200 * 86400 + 600, now).interval).toBe("1h");
    expect(pickWindow(now - 900 * 86400, now - 900 * 86400 + 600, now).interval).toBe("1d");
  });
  it("leaves room around the trade", () => {
    const o = now - 86400;
    const w = pickWindow(o, o + 600, now);
    expect(w.from).toBeLessThanOrEqual(o - 90 * 60);
    expect(w.to).toBeGreaterThanOrEqual(o + 600 + 90 * 60);
  });
});

describe("parsing", () => {
  it("reads a Yahoo chart response and skips empty minutes", () => {
    const json = { chart: { result: [{ timestamp: [120, 60, 180], indicators: { quote: [{ open: [2, 1, null], high: [3, 2, null], low: [1, 0.5, null], close: [2.5, 1.5, null], volume: [10, 5, null] }] } }] } };
    expect(parseYahooChart(json)).toEqual([
      { time: 60, open: 1, high: 2, low: 0.5, close: 1.5, volume: 5 },
      { time: 120, open: 2, high: 3, low: 1, close: 2.5, volume: 10 },
    ]);
    expect(parseYahooChart({ chart: { result: null, error: { description: "No data" } } })).toEqual([]);
  });
  it("reads TradingView exports (Unix time)", () => {
    const csv = "time,open,high,low,close,Volume\n1795103100,6880,6882.25,6879.5,6881,1200\n1795103160,6881,6883,6880.75,6882.5,900\n";
    const bars = parseBarsCsv(csv, NY);
    expect(bars).toHaveLength(2);
    expect(bars[0]).toEqual({ time: 1795103100, open: 6880, high: 6882.25, low: 6879.5, close: 6881, volume: 1200 });
  });
  it("reads separate date and time columns in the trader's zone", () => {
    const csv = "Date,Time,Open,High,Low,Close,Volume\n11/18/2026,10:44:00,6880,6882,6879,6881,10\n11/18/2026,10:45 AM,6881,6883,6880,6882,12\n";
    const bars = parseBarsCsv(csv, NY);
    expect(bars.map((b) => b.time)).toEqual([wallClockToEpoch("2026-11-18T10:44:00", NY), wallClockToEpoch("2026-11-18T10:45:00", NY)]);
  });
  it("reads semicolon files, NinjaTrader style compact stamps and ISO with offsets", () => {
    expect(parseBarsCsv("Date Time;Open;High;Low;Close;Volume\n20261118 104400;1;2;0.5;1.5;3\n", NY)[0].time).toBe(wallClockToEpoch("2026-11-18T10:44:00", NY));
    expect(parseBarsCsv("datetime,open,high,low,close\n2026-11-18T15:44:00Z,1,2,0.5,1.5\n", NY)[0].time).toBe(Date.UTC(2026, 10, 18, 15, 44) / 1000);
  });
  it("gives nothing for a file without prices", () => {
    expect(parseBarsCsv("a,b\n1,2\n", NY)).toEqual([]);
  });
});

describe("aggregate", () => {
  it("merges 1-minute bars into 5-minute bars", () => {
    const one = Array.from({ length: 10 }, (_, i) => ({ time: 300 * 10 + i * 60, open: i, high: i + 1, low: i - 1, close: i + 0.5, volume: 1 }));
    const five = aggregate(one, 300);
    expect(five).toEqual([
      { time: 3000, open: 0, high: 5, low: -1, close: 4.5, volume: 5 },
      { time: 3300, open: 5, high: 10, low: 4, close: 9.5, volume: 5 },
    ]);
    expect(barSeconds(one)).toBe(60);
  });
});

describe("sampleBars", () => {
  it("passes through the demo trade's entry and exit", () => {
    const t = sampleTrades()[5];
    const o = wallClockToEpoch(t.openedAt, NY), c = wallClockToEpoch(t.closedAt, NY);
    const bars = sampleBars(t, o, c);
    const at = (s: number) => bars.find((b) => b.time === Math.floor(s / 60) * 60)!;
    expect(at(o).low).toBeLessThanOrEqual(t.entryPrice!);
    expect(at(o).high).toBeGreaterThanOrEqual(t.entryPrice!);
    expect(at(c).low).toBeLessThanOrEqual(t.exitPrice!);
    expect(at(c).high).toBeGreaterThanOrEqual(t.exitPrice!);
    expect(sampleBars(t, o, c)).toEqual(bars);
  });
});
