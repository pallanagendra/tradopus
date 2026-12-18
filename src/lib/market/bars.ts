import { rootSymbol } from "../trading/instruments";
import type { Trade } from "../trading/types";

/** One price bar. `time` is the bar's open, in Unix seconds (UTC). */
export interface Bar {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

/** Bar sizes the chart can load, in seconds. */
export const INTERVALS = { "1m": 60, "2m": 120, "5m": 300, "15m": 900, "30m": 1800, "1h": 3600, "1d": 86400 } as const;
export type Interval = keyof typeof INTERVALS;

/** Where a trade's bars came from: the free market data feed, a file the trader uploaded, or invented demo bars. */
export type BarSource = "yahoo" | "upload" | "sample";

const DAY = 86400;

/** Offset of a time zone from UTC at a moment, in seconds (New York in winter: -18000). */
export function tzOffset(epochSec: number, tz: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(epochSec * 1000));
  const g = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(g("year"), g("month") - 1, g("day"), g("hour"), g("minute"), g("second")) / 1000;
  return Math.round(asUtc - epochSec);
}

/** A wall-clock time like "2026-11-18T10:44:53", read in a time zone, as Unix seconds. */
export function wallClockToEpoch(local: string, tz: string): number {
  const naive = Date.parse(local.slice(0, 19) + "Z") / 1000;
  // Two passes settle the offset across a daylight saving change.
  let t = naive - tzOffset(naive, tz);
  t = naive - tzOffset(t, tz);
  return t;
}

const FX = new Set(["USD", "EUR", "GBP", "JPY", "CHF", "CAD", "AUD", "NZD", "SEK", "NOK", "DKK", "MXN", "SGD", "HKD", "ZAR", "TRY", "PLN", "CNH"]);
const CRYPTO = new Set(["BTC", "ETH", "SOL", "XRP", "ADA", "DOGE", "LTC", "BCH", "DOT", "AVAX", "LINK", "MATIC", "BNB", "SHIB", "TRX", "XLM", "ATOM", "UNI"]);

/** Micro and mini contracts chart on their full-size contract: the prices are the same. */
const CHART_ROOT: Record<string, string> = {
  MES: "ES", MNQ: "NQ", MYM: "YM", M2K: "RTY", MGC: "GC", SIL: "SI", MHG: "HG", MCL: "CL", QM: "CL", QG: "NG", M6E: "6E", MBT: "BTC", MET: "ETH",
};
const EXCHANGE: Record<string, string> = {
  ES: "CME", NQ: "CME", RTY: "CME", "6E": "CME", "6J": "CME", "6B": "CME", "6A": "CME", "6C": "CME", BTC: "CME", ETH: "CME", HE: "CME", LE: "CME",
  YM: "CBT", ZB: "CBT", UB: "CBT", ZN: "CBT", ZF: "CBT", ZT: "CBT", ZC: "CBT", ZS: "CBT", ZW: "CBT", ZL: "CBT", ZM: "CBT",
  GC: "CMX", SI: "CMX", HG: "CMX",
  CL: "NYM", NG: "NYM", RB: "NYM", HO: "NYM",
};

/**
 * Symbols to ask the market data feed for, best first. A future gets its exact contract month
 * (MESZ6 → ESZ26.CME) and then the continuous front month (ES=F) in case the contract isn't listed.
 */
export function feedSymbols(symbol: string, tradeYear: number): string[] {
  const raw = String(symbol ?? "").trim().toUpperCase();
  const root = rootSymbol(raw);
  const chart = CHART_ROOT[root] ?? root;
  if (EXCHANGE[chart]) {
    const first = raw.replace(/^\//, "").replace(/^F\.US\./, "").split(/[\s:]+/)[0];
    const code = first.slice(root.length).match(/^([FGHJKMNQUVXZ])(\d{1,4})$/);
    const out: string[] = [];
    if (code) {
      const y = code[2];
      const decade = Math.floor(tradeYear / 10) * 10;
      let year = y.length >= 2 ? Number(y.slice(-2)) + 2000 : decade + Number(y);
      if (y.length === 1 && year < tradeYear - 1) year += 10;
      out.push(`${chart}${code[1]}${String(year).slice(-2)}.${EXCHANGE[chart]}`);
    }
    out.push(`${chart}=F`);
    return out;
  }
  const s = raw.replace(/[\s_]/g, "");
  const pair = s.match(/^([A-Z]{2,6})[-/]?(USDT|USDC|USD|EUR|GBP|JPY|CHF|CAD|AUD|NZD)$/);
  if (pair && CRYPTO.has(pair[1])) return [`${pair[1]}-${pair[2] === "USDT" || pair[2] === "USDC" ? "USD" : pair[2]}`];
  const fx = s.match(/^([A-Z]{3})[/]?([A-Z]{3})$/);
  if (fx && FX.has(fx[1]) && FX.has(fx[2])) return [`${fx[1]}${fx[2]}=X`];
  return [s.replace("/", "-")];
}

/**
 * The finest bars the free feed still keeps for a trade, and the window to load around it.
 * The feed keeps 1-minute bars for about 30 days, 5-minute bars for 60 days and hourly bars for 2 years.
 */
export function pickWindow(openSec: number, closeSec: number, nowSec: number): { interval: Interval; from: number; to: number } {
  const age = nowSec - openSec;
  const held = Math.max(0, closeSec - openSec);
  let interval: Interval;
  if (age < 29 * DAY && held < 2 * DAY) interval = "1m";
  else if (age < 58 * DAY && held < 10 * DAY) interval = "5m";
  else if (age < 720 * DAY) interval = "1h";
  else interval = "1d";
  const step = INTERVALS[interval];
  // Show the trade with room either side: at least 90 bars of context, more for long holds.
  const pad = Math.max(step * 90, held * 0.6);
  return { interval, from: Math.floor(openSec - pad), to: Math.min(nowSec, Math.ceil(closeSec + pad)) };
}

interface YahooChart {
  chart?: {
    result?: {
      timestamp?: number[];
      indicators?: { quote?: { open?: (number | null)[]; high?: (number | null)[]; low?: (number | null)[]; close?: (number | null)[]; volume?: (number | null)[] }[] };
    }[] | null;
    error?: { description?: string } | null;
  };
}

/** Bars from a Yahoo Finance chart response, skipping empty minutes. */
export function parseYahooChart(json: unknown): Bar[] {
  const res = (json as YahooChart)?.chart?.result?.[0];
  const ts = res?.timestamp ?? [];
  const q = res?.indicators?.quote?.[0] ?? {};
  const out: Bar[] = [];
  ts.forEach((t, i) => {
    const o = q.open?.[i], h = q.high?.[i], l = q.low?.[i], c = q.close?.[i];
    if (o == null || h == null || l == null || c == null || !isFinite(o + h + l + c)) return;
    out.push({ time: t, open: o, high: h, low: l, close: c, volume: q.volume?.[i] ?? 0 });
  });
  return tidy(out);
}

/** Sorted by time, one bar per time. */
export function tidy(bars: Bar[]): Bar[] {
  const by = new Map<number, Bar>();
  for (const b of bars) by.set(b.time, b);
  return [...by.values()].sort((a, b) => a.time - b.time);
}

/** Bars of a smaller size merged into bars of `seconds` each. Buckets line up with whole intervals of UTC time. */
export function aggregate(bars: Bar[], seconds: number): Bar[] {
  const out: Bar[] = [];
  let cur: Bar | null = null;
  for (const b of bars) {
    const t = Math.floor(b.time / seconds) * seconds;
    if (cur && cur.time === t) {
      cur.high = Math.max(cur.high, b.high);
      cur.low = Math.min(cur.low, b.low);
      cur.close = b.close;
      cur.volume += b.volume;
    } else {
      cur = { time: t, open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume };
      out.push(cur);
    }
  }
  return out;
}

/** The bar size of a series: the most common gap between bars. */
export function barSeconds(bars: Bar[]): number {
  const counts = new Map<number, number>();
  for (let i = 1; i < bars.length; i++) {
    const g = bars[i].time - bars[i - 1].time;
    if (g > 0) counts.set(g, (counts.get(g) ?? 0) + 1);
  }
  let best = 60, n = 0;
  for (const [g, c] of counts) if (c > n || (c === n && g < best)) [best, n] = [g, c];
  return best;
}

const num = (v: string | undefined) => {
  if (v == null) return NaN;
  const s = v.trim().replace(/^"|"$/g, "").replace(/,/g, "");
  return s === "" ? NaN : Number(s);
};

/**
 * Bars from a CSV file exported from a charting platform (TradingView, NinjaTrader, Sierra Chart, thinkorswim and others).
 * Needs open, high, low and close columns and a time: Unix seconds or milliseconds, or a date and time (read in `tz`),
 * in one column or in separate Date and Time columns. Volume is optional.
 */
export function parseBarsCsv(text: string, tz: string): Bar[] {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return [];
  const delim = [",", ";", "\t"].sort((a, b) => lines[0].split(b).length - lines[0].split(a).length)[0];
  const head = lines[0].split(delim).map((h) => h.trim().replace(/^"|"$/g, "").toLowerCase());
  const find = (...names: string[]) => head.findIndex((h) => names.some((n) => h === n || h.replace(/[^a-z]/g, "") === n));
  const iO = find("open", "o"), iH = find("high", "h"), iL = find("low", "l"), iC = find("close", "last", "c");
  const iV = find("volume", "vol", "v");
  const iT = find("time", "timestamp", "datetime", "date time", "datetime", "bar time", "gmt time", "local time");
  const iD = find("date", "day");
  if ([iO, iH, iL, iC].some((i) => i < 0) || (iT < 0 && iD < 0)) return [];
  const out: Bar[] = [];
  for (const line of lines.slice(1)) {
    const c = line.split(delim);
    const o = num(c[iO]), h = num(c[iH]), l = num(c[iL]), cl = num(c[iC]);
    if (![o, h, l, cl].every(isFinite)) continue;
    const t = csvTime(iT >= 0 ? c[iT] : undefined, iD >= 0 && iD !== iT ? c[iD] : undefined, tz);
    if (t == null) continue;
    out.push({ time: t, open: o, high: Math.max(h, o, cl), low: Math.min(l, o, cl), close: cl, volume: iV >= 0 && isFinite(num(c[iV])) ? num(c[iV]) : 0 });
  }
  return tidy(out);
}

function csvTime(time: string | undefined, date: string | undefined, tz: string): number | null {
  const clean = (s?: string) => (s ?? "").trim().replace(/^"|"$/g, "");
  const t = clean(time), d = clean(date);
  if (/^\d{9,13}(\.\d+)?$/.test(t)) {
    const n = Number(t);
    return Math.floor(n > 1e11 ? n / 1000 : n);
  }
  const both = d && t && !/\d{4}|\d+[/.-]\d+[/.-]\d+/.test(t) ? `${d} ${t}` : t || d;
  // ISO with an offset or Z: an exact moment.
  if (/\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/.test(both)) {
    const ms = Date.parse(both.replace(" ", "T"));
    return isNaN(ms) ? null : Math.floor(ms / 1000);
  }
  // Wall-clock date and time: 2026-11-18 10:44, 2026/11/18 10:44:00, 11/18/2026 10:44 AM, 20261118 104400.
  let m = both.match(/^(\d{4})[-/.]?(\d{2})[-/.]?(\d{2})[T ]+(\d{1,2}):?(\d{2}):?(\d{2})?(?:\.\d+)?\s*(AM|PM)?$/i);
  let y: number, mo: number, da: number;
  if (m) [y, mo, da] = [+m[1], +m[2], +m[3]];
  else {
    m = both.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})[T ]+(\d{1,2}):(\d{2}):?(\d{2})?(?:\.\d+)?\s*(AM|PM)?$/i);
    if (!m) return null;
    [mo, da, y] = [+m[1], +m[2], +m[3] < 100 ? 2000 + +m[3] : +m[3]];
  }
  let hh = +m[4];
  const ap = m[7]?.toUpperCase();
  if (ap === "PM" && hh < 12) hh += 12;
  if (ap === "AM" && hh === 12) hh = 0;
  const p = (n: number) => String(n).padStart(2, "0");
  const local = `${y}-${p(mo)}-${p(da)}T${p(hh)}:${m[5]}:${m[6] ?? "00"}`;
  return isNaN(Date.parse(local + "Z")) ? null : wallClockToEpoch(local, tz);
}

/** Tick size by root, to round invented demo prices. */
const TICK: Record<string, number> = { MES: 0.25, ES: 0.25, MNQ: 0.25, NQ: 0.25 };

/**
 * Invented one-minute bars for the demo: a deterministic random walk that passes through the trade's
 * entry at the open and its exit at the close. Only used for sample trades, and labelled as such.
 */
export function sampleBars(trade: Trade, openSec: number, closeSec: number): Bar[] {
  const entry = trade.entryPrice ?? 100, exit = trade.exitPrice ?? entry;
  const tick = TICK[rootSymbol(trade.symbol)] ?? 0.01;
  const round = (v: number) => Math.round(v / tick) * tick;
  let s = [...trade.id].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) % 2147483647, 7) || 7;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const gauss = () => Math.sqrt(-2 * Math.log(r() || 1e-9)) * Math.cos(2 * Math.PI * r());
  const o = Math.floor(openSec / 60) * 60, c = Math.floor(closeSec / 60) * 60;
  const vol = Math.max(Math.abs(exit - entry) / Math.sqrt(Math.max(1, (c - o) / 60)), entry * 0.00025);
  const before = 75, after = 60;
  const path = new Map<number, number>();
  // Bridge from entry to exit while the trade is open.
  const n = Math.max(1, (c - o) / 60);
  let w = 0;
  const walk: number[] = [0];
  for (let i = 1; i <= n; i++) walk.push((w += gauss()));
  // A trade that didn't stop out never traded through its stop.
  const stop = trade.stopPrice, long = trade.side === "long";
  const keep = (v: number) => (stop == null ? v : long ? Math.max(v, stop + tick) : Math.min(v, stop - tick));
  for (let i = 0; i <= n; i++) path.set(o + i * 60, keep(entry + (exit - entry) * (i / n) + vol * (walk[i] - (i / n) * walk[n])));
  // Free walks before the entry and after the exit.
  let p = entry;
  for (let i = 1; i <= before; i++) path.set(o - i * 60, (p -= vol * gauss()));
  p = exit;
  for (let i = 1; i <= after; i++) path.set(c + i * 60, (p += vol * gauss()));
  const times = [...path.keys()].sort((a, b) => a - b);
  const bars: Bar[] = [];
  let prev = path.get(times[0])!;
  for (const t of times) {
    const close = path.get(t)!;
    const open = prev;
    const wig = () => Math.abs(gauss()) * vol * 0.5;
    const live = t >= o && t <= c;
    const hi = Math.max(open, close) + wig(), lo = Math.min(open, close) - wig();
    bars.push({ time: t, open: round(open), high: round(live && !long ? keep(hi) : hi), low: round(live && long ? keep(lo) : lo), close: round(close), volume: Math.round(300 + r() * 900 + (t >= o && t <= c ? 600 : 0)) });
    prev = close;
  }
  // Make sure the fills sit inside their bars.
  const at = (sec: number) => bars.find((b) => b.time === Math.floor(sec / 60) * 60);
  for (const [sec, px] of [[openSec, entry], [closeSec, exit]] as const) {
    const b = at(sec);
    if (b) {
      b.high = Math.max(b.high, px);
      b.low = Math.min(b.low, px);
    }
  }
  return bars;
}
