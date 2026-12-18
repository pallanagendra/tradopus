import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isDemo } from "@/lib/supabase/env";
import { sampleBars, wallClockToEpoch } from "@/lib/market/bars";
import { excursionFromBars } from "@/lib/trading/excursion";
import { rootSymbol } from "@/lib/trading/instruments";
import { SAMPLE_ACCOUNT, SAMPLE_PLAYBOOKS, sampleTrades } from "@/lib/trading/sample";
import type { Account, Grade, Playbook, Trade } from "@/lib/trading/types";

export interface Viewer {
  id: string;
  email: string | null;
  demo: boolean;
}

/** The signed-in user, or the demo viewer when Supabase isn't configured. Redirects to sign in otherwise. */
export const requireViewer = cache(async (): Promise<Viewer> => {
  if (isDemo) return { id: "demo", email: null, demo: true };
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) redirect("/login");
  return { id: claims.sub, email: (claims.email as string) ?? null, demo: false };
});

interface TradeRow {
  id: string;
  account_id: string | null;
  symbol: string;
  side: "long" | "short";
  qty: number | string;
  entry_price: number | string | null;
  exit_price: number | string | null;
  opened_at: string;
  closed_at: string;
  fees: number | string;
  pnl: number | string;
  setup: string | null;
  tags: string[] | null;
  mistakes: string[] | null;
  notes: string | null;
  grade: Grade | null;
  source: string | null;
  stop_price: number | string | null;
  planned_risk: number | string | null;
  rules_followed: string[] | null;
  reviewed_at?: string | null;
  emotions?: string[] | null;
  confidence?: number | null;
  followed_plan?: boolean | null;
  mae_points?: number | string | null;
  mfe_points?: number | string | null;
}

const n = (v: number | string | null) => (v == null ? null : Number(v));
const ts = (v: string) => v.slice(0, 19);

export function rowToTrade(r: TradeRow): Trade {
  return {
    id: r.id,
    accountId: r.account_id,
    symbol: r.symbol,
    side: r.side,
    qty: Number(r.qty),
    entryPrice: n(r.entry_price),
    exitPrice: n(r.exit_price),
    openedAt: ts(r.opened_at),
    closedAt: ts(r.closed_at),
    fees: Number(r.fees),
    pnl: Number(r.pnl),
    setup: r.setup,
    tags: r.tags ?? [],
    mistakes: r.mistakes ?? [],
    notes: r.notes,
    grade: r.grade,
    source: r.source,
    stopPrice: n(r.stop_price),
    plannedRisk: n(r.planned_risk),
    rulesFollowed: r.rules_followed ?? [],
    reviewed: Boolean(r.reviewed_at),
    emotions: r.emotions ?? [],
    confidence: r.confidence ?? null,
    followedPlan: r.followed_plan ?? null,
    maePoints: n(r.mae_points ?? null),
    mfePoints: n(r.mfe_points ?? null),
  };
}

/** MAE/MFE for the demo's trades, from the same invented bars their charts show. */
function withSampleExcursion(list: Trade[]): Trade[] {
  const tz = "America/New_York";
  return list.map((t, i) => {
    if (i >= list.length - 4) return t;
    const open = wallClockToEpoch(t.openedAt, tz),
      close = wallClockToEpoch(t.closedAt, tz);
    const ex = excursionFromBars(t, sampleBars(t, open, close), open, close, 60);
    return ex ? { ...t, ...ex } : t;
  });
}

/** All of the viewer's trades, oldest first. */
export const getAllTrades = cache(async (): Promise<Trade[]> => {
  const viewer = await requireViewer();
  if (viewer.demo) return withSampleExcursion(sampleTrades());
  const supabase = await createClient();
  const out: Trade[] = [];
  const page = 1000;
  for (let from = 0; ; from += page) {
    const { data, error } = await supabase
      .from("trades")
      .select("*")
      .order("closed_at", { ascending: true })
      .order("id", { ascending: true })
      .range(from, from + page - 1);
    if (error) throw new Error(error.message);
    out.push(...(data as TradeRow[]).map(rowToTrade));
    if (!data || data.length < page) break;
  }
  return out;
});

interface AccountRow {
  id: string;
  name: string;
  broker: string | null;
  daily_loss_limit: number | string | null;
  max_risk_per_trade: number | string | null;
  max_contracts: number | string | null;
}

export const getAccounts = cache(async (): Promise<Account[]> => {
  const viewer = await requireViewer();
  if (viewer.demo) return [SAMPLE_ACCOUNT];
  const supabase = await createClient();
  const { data, error } = await supabase.from("accounts").select("*").order("name");
  if (error) throw new Error(error.message);
  return (data as AccountRow[]).map((a) => ({
    id: a.id,
    name: a.name,
    broker: a.broker,
    dailyLossLimit: n(a.daily_loss_limit),
    maxRiskPerTrade: n(a.max_risk_per_trade),
    maxContracts: n(a.max_contracts),
  }));
});

export const getPlaybooks = cache(async (): Promise<Playbook[]> => {
  const viewer = await requireViewer();
  if (viewer.demo) return SAMPLE_PLAYBOOKS;
  const supabase = await createClient();
  const { data, error } = await supabase.from("playbooks").select("id,name,description,rules").order("name");
  if (error) throw new Error(error.message);
  return (data as Playbook[]).map((p) => ({ ...p, rules: p.rules ?? [] }));
});

export async function getTrade(id: string): Promise<Trade | null> {
  const all = await getAllTrades();
  return all.find((t) => t.id === id) ?? null;
}

export interface Filters {
  account?: string;
  symbol?: string;
  month?: string;
  day?: string;
  q?: string;
}

export function readFilters(sp: Record<string, string | string[] | undefined>): Filters {
  const one = (k: string) => {
    const v = sp[k];
    return (Array.isArray(v) ? v[0] : v) || undefined;
  };
  return { account: one("account"), symbol: one("symbol"), month: one("month"), day: one("day"), q: one("q") };
}

export function applyFilters(list: Trade[], f: Filters): Trade[] {
  const q = f.q?.trim().toLowerCase();
  return list.filter(
    (t) =>
      (!f.account || t.accountId === f.account) &&
      (!f.symbol || rootSymbol(t.symbol) === f.symbol) &&
      (!f.month || t.closedAt.startsWith(f.month)) &&
      (!f.day || t.closedAt.startsWith(f.day)) &&
      (!q || [t.symbol, t.side, t.setup, t.notes, ...t.tags, ...t.mistakes].join(" ").toLowerCase().includes(q)),
  );
}

/** Values for the filter menus, from all of the viewer's trades. */
export function filterOptions(list: Trade[]) {
  return {
    symbols: [...new Set(list.map((t) => rootSymbol(t.symbol)))].sort(),
    months: [...new Set(list.map((t) => t.closedAt.slice(0, 7)))].sort().reverse(),
  };
}

export interface Profile {
  displayName: string | null;
  experience: string | null;
  markets: string[];
  platforms: string[];
  timezone: string | null;
  onboarded: boolean;
}

const DEMO_PROFILE: Profile = { displayName: "Demo trader", experience: "1 to 3 years", markets: ["Futures"], platforms: ["NinjaTrader"], timezone: "America/New_York", onboarded: true };

/** The viewer's profile. A missing row counts as not onboarded yet. */
export const getProfile = cache(async (): Promise<Profile> => {
  const viewer = await requireViewer();
  if (viewer.demo) return DEMO_PROFILE;
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("display_name, experience, markets, platforms, timezone, onboarded_at").eq("id", viewer.id).maybeSingle();
  return {
    displayName: data?.display_name ?? null,
    experience: data?.experience ?? null,
    markets: data?.markets ?? [],
    platforms: data?.platforms ?? [],
    timezone: data?.timezone ?? null,
    onboarded: Boolean(data?.onboarded_at),
  };
});

/** Demo notes on the sample account's last trading days. */
function sampleDayNotes(trades: Trade[]): Record<string, string> {
  const days = [...new Set(trades.map((t) => t.closedAt.slice(0, 10)))].sort().reverse();
  const notes = [
    "Plan for the day:\nOnly A setups at the open, flat by 11:00.\n\nWhat went well:\nWaited for the reclaim to hold before getting in.\n\nWhat to improve:\nTook a fourth trade out of boredom after lunch.\n\nFocus for tomorrow:\nTwo trades max before 10:30.",
    "Choppy open, sat on my hands for the first 15 minutes. Good discipline on stops today.",
    "Felt rushed after the first loss. Walked away for 20 minutes, which helped.",
  ];
  const out: Record<string, string> = {};
  [0, 1, 3].forEach((i, k) => {
    if (days[i]) out[days[i]] = notes[k];
  });
  return out;
}

/** The viewer's daily journal notes, by "YYYY-MM-DD". */
export const getDayNotes = cache(async (): Promise<Record<string, string>> => {
  const viewer = await requireViewer();
  if (viewer.demo) return sampleDayNotes(await getAllTrades());
  const supabase = await createClient();
  const out: Record<string, string> = {};
  const page = 1000;
  for (let from = 0; ; from += page) {
    const { data, error } = await supabase.from("journal_days").select("day, notes").order("day", { ascending: false }).range(from, from + page - 1);
    if (error) throw new Error(error.message);
    for (const r of data as { day: string; notes: string }[]) if (r.notes) out[r.day] = r.notes;
    if (!data || data.length < page) break;
  }
  return out;
});
