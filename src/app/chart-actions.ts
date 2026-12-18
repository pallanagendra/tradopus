"use server";

import { getAllTrades, getProfile, getTrade, requireViewer } from "@/lib/data";
import { INTERVALS, barSeconds, sampleBars, tidy, wallClockToEpoch, type Bar, type BarSource, type Interval } from "@/lib/market/bars";
import { fetchFeedBars } from "@/lib/market/feed";
import { storeExcursion } from "@/lib/market/excursionStore";
import { createClient } from "@/lib/supabase/server";
import type { Excursion } from "@/lib/trading/excursion";
import { revalidatePath } from "next/cache";

export interface TradeBars {
  bars: Bar[];
  /** Bar size in seconds. */
  step: number;
  source: BarSource | null;
  /** The market data symbol the bars are for, like ESZ26.CME. */
  feedSymbol: string | null;
  /** The time zone the trade's times are read in. */
  tz: string;
  /** MAE/MFE read from these bars, when they're fine enough to tell. */
  excursion?: Excursion | null;
  error?: string;
}

const DEFAULT_TZ = "America/New_York";
const MAX_BARS = 6000;

async function tradeAndZone(id: string) {
  const [trade, profile] = await Promise.all([getTrade(id), getProfile()]);
  return { trade, tz: profile.timezone || DEFAULT_TZ };
}

/**
 * Price bars around one trade. Saved bars come first (an upload, or the feed's bars saved the first time the trade
 * was opened, which keeps 1-minute detail after the free feed drops it). Otherwise the free feed is asked and,
 * for a trade that is over, its answer is saved.
 */
export async function loadTradeBars(id: string): Promise<TradeBars> {
  const viewer = await requireViewer();
  if (typeof id !== "string" || id.length > 64) return { bars: [], step: 60, source: null, feedSymbol: null, tz: DEFAULT_TZ, error: "That trade isn't valid." };
  const { trade, tz } = await tradeAndZone(id);
  if (!trade) return { bars: [], step: 60, source: null, feedSymbol: null, tz, error: "Trade not found." };
  const open = wallClockToEpoch(trade.openedAt, tz), close = wallClockToEpoch(trade.closedAt, tz);
  if (viewer.demo) return { bars: sampleBars(trade, open, close), step: 60, source: "sample", feedSymbol: null, tz };

  const supabase = await createClient();
  const { data: saved } = await supabase.from("trade_bars").select("source, feed_symbol, step, bars").eq("trade_id", id).maybeSingle();
  if (saved?.bars?.length) {
    const excursion = trade.maePoints == null ? await storeExcursion(supabase, trade, saved.bars as Bar[], saved.step, tz) : null;
    return { bars: saved.bars as Bar[], step: saved.step, source: saved.source as BarSource, feedSymbol: saved.feed_symbol, tz, excursion };
  }

  const got = await fetchFeedBars(trade.symbol, open, close);
  if (!got.bars.length) {
    console.warn("trade chart: no feed bars", trade.symbol, got.error);
    return { bars: [], step: INTERVALS[got.interval], source: null, feedSymbol: null, tz, error: "The free market data feed has no bars for this trade." };
  }
  const step = INTERVALS[got.interval as Interval];
  const bars = got.bars.slice(-MAX_BARS);
  // Save once the trade is well over, so the bars are final.
  let excursion: Excursion | null = null;
  if (Date.now() / 1000 - close > 2 * 3600) {
    const { error } = await supabase.from("trade_bars").upsert({ trade_id: id, source: "yahoo", feed_symbol: got.feedSymbol, step, bars }, { onConflict: "trade_id" });
    if (error) console.warn("trade chart: save bars failed", error.message);
    excursion = await storeExcursion(supabase, trade, bars, step, tz);
  }
  return { bars, step, source: "yahoo", feedSymbol: got.feedSymbol, tz, excursion };
}

/** Saves bars the trader uploaded from their own charting platform for one trade, in place of the feed's. */
export async function saveTradeBars(id: string, input: Bar[]): Promise<{ error?: string }> {
  const viewer = await requireViewer();
  if (viewer.demo) return { error: "This is the demo. Connect a Supabase project to save changes (see the README)." };
  if (typeof id !== "string" || id.length > 64 || !Array.isArray(input)) return { error: "Those bars aren't valid." };
  const ok = (v: unknown): v is number => typeof v === "number" && isFinite(v);
  const bars = tidy(
    input
      .filter((b) => b && ok(b.time) && ok(b.open) && ok(b.high) && ok(b.low) && ok(b.close) && b.time > 0)
      .map((b) => ({ time: Math.floor(b.time), open: b.open, high: b.high, low: b.low, close: b.close, volume: ok(b.volume) ? b.volume : 0 })),
  ).slice(-MAX_BARS);
  if (bars.length < 2) return { error: "The file needs at least two bars with open, high, low, close and a time." };
  const { trade } = await tradeAndZone(id);
  if (!trade) return { error: "Trade not found." };
  const supabase = await createClient();
  const step = barSeconds(bars);
  const { error } = await supabase.from("trade_bars").upsert({ trade_id: id, source: "upload", feed_symbol: null, step, bars }, { onConflict: "trade_id" });
  if (error) return { error: error.message };
  // The trader's own bars are the better source, so they replace any MAE/MFE read before.
  await storeExcursion(supabase, { ...trade, maePoints: null, mfePoints: null }, bars, step, (await getProfile()).timezone || DEFAULT_TZ);
  return {};
}

/** Forgets a trade's saved bars, so the chart asks the feed again. */
export async function clearTradeBars(id: string): Promise<{ error?: string }> {
  const viewer = await requireViewer();
  if (viewer.demo) return {};
  if (typeof id !== "string" || id.length > 64) return { error: "That trade isn't valid." };
  const supabase = await createClient();
  const { error } = await supabase.from("trade_bars").delete().eq("trade_id", id);
  return error ? { error: error.message } : {};
}

/**
 * Works out MAE/MFE for trades that don't have it yet: first from bars already saved, then by asking the free feed
 * for a few more (it is slow and rate-limited, so a handful per click). Returns how many were filled and how many
 * are still missing.
 */
export async function fillExcursions(): Promise<{ filled: number; remaining: number; error?: string }> {
  const viewer = await requireViewer();
  if (viewer.demo) return { filled: 0, remaining: 0, error: "This is the demo. Connect a Supabase project to save changes (see the README)." };
  const [all, profile] = await Promise.all([getAllTrades(), getProfile()]);
  const tz = profile.timezone || DEFAULT_TZ;
  const supabase = await createClient();
  const todo = all.filter((t) => t.maePoints == null && t.entryPrice != null && t.exitPrice != null).reverse();
  let filled = 0;
  const tried = new Set<string>();
  // Saved bars, a page of trades at a time.
  for (let i = 0; i < todo.length && i < 400; i += 50) {
    const ids = todo.slice(i, i + 50).map((t) => t.id);
    const { data } = await supabase.from("trade_bars").select("trade_id, step, bars").in("trade_id", ids);
    for (const row of (data ?? []) as { trade_id: string; step: number; bars: Bar[] }[]) {
      const t = todo.find((x) => x.id === row.trade_id)!;
      tried.add(t.id);
      if (await storeExcursion(supabase, t, row.bars, row.step, tz)) filled++;
    }
  }
  // The feed keeps 1-minute bars for about 30 days and 5-minute bars for about 60, so only recent trades can work.
  const now = Date.now() / 1000;
  const recent = todo.filter((t) => !tried.has(t.id) && now - wallClockToEpoch(t.closedAt, tz) < 58 * 86400 && now - wallClockToEpoch(t.closedAt, tz) > 2 * 3600).slice(0, 8);
  for (const t of recent) {
    const open = wallClockToEpoch(t.openedAt, tz), close = wallClockToEpoch(t.closedAt, tz);
    const got = await fetchFeedBars(t.symbol, open, close);
    if (!got.bars.length) continue;
    const step = INTERVALS[got.interval as Interval];
    const bars = got.bars.slice(-MAX_BARS);
    await supabase.from("trade_bars").upsert({ trade_id: t.id, source: "yahoo", feed_symbol: got.feedSymbol, step, bars }, { onConflict: "trade_id" });
    if (await storeExcursion(supabase, t, bars, step, tz)) filled++;
  }
  const remainingRecent = todo.filter((t) => now - wallClockToEpoch(t.closedAt, tz) < 58 * 86400).length - filled;
  if (filled) revalidatePath("/", "layout");
  return { filled, remaining: Math.max(0, remainingRecent) };
}
