import "server-only";
import { feedSymbols, INTERVALS, parseYahooChart, pickWindow, type Bar, type Interval } from "./bars";

const COARSER: Interval[] = ["1m", "5m", "1h", "1d"];

/**
 * Price bars around a trade from Yahoo Finance's free chart feed (no key, delayed, unofficial).
 * Tries the exact futures contract, then the continuous front month, then coarser bars if the finer ones are gone.
 */
export async function fetchFeedBars(symbol: string, openSec: number, closeSec: number, nowSec = Math.floor(Date.now() / 1000)) {
  const first = pickWindow(openSec, closeSec, nowSec);
  const year = new Date(openSec * 1000).getUTCFullYear();
  const errors: string[] = [];
  for (const interval of COARSER.slice(COARSER.indexOf(first.interval))) {
    const pad = Math.max(INTERVALS[interval] * 90, (closeSec - openSec) * 0.6);
    const from = Math.floor(openSec - pad), to = Math.min(nowSec, Math.ceil(closeSec + pad));
    for (const sym of feedSymbols(symbol, year)) {
      try {
        const bars = await yahoo(sym, interval, from, to);
        // Good enough when the feed has bars around the trade itself, not just the edges of the window.
        const step = INTERVALS[interval];
        const near = bars.filter((b) => b.time >= openSec - step * 5 && b.time <= closeSec + step * 5);
        if (near.length) return { bars, interval, feedSymbol: sym };
        errors.push(`${sym} ${interval}: no bars`);
      } catch (e) {
        errors.push(`${sym} ${interval}: ${(e as Error).message}`);
      }
    }
  }
  return { bars: [] as Bar[], interval: first.interval, feedSymbol: null, error: errors.join("; ") };
}

async function yahoo(sym: string, interval: Interval, from: number, to: number): Promise<Bar[]> {
  const qs = new URLSearchParams({ period1: String(from), period2: String(to), interval, includePrePost: "true", events: "" });
  let last = "";
  for (const host of ["query1", "query2"]) {
    const res = await fetch(`https://${host}.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?${qs}`, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; Tradopus/1.0)", Accept: "application/json" },
      signal: AbortSignal.timeout(8000),
    });
    if (res.ok) return parseYahooChart(await res.json());
    last = `HTTP ${res.status}`;
    if (res.status === 404) break;
  }
  throw new Error(last);
}
