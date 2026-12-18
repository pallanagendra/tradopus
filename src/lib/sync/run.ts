import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { saveTrades } from "../saveTrades";
import { fillsToTrades } from "../trading/importers";
import { fetchFlex, parseFlexFills, type SyncFill } from "./ibkrFlex";
import { fetchSnapFills, type SnapTradeKey } from "./snaptrade";

export type Provider = "ibkr_flex" | "snaptrade";

export interface Connection {
  id: string;
  provider: Provider;
  label: string;
  accountName: string;
  settings: Record<string, string>;
  enabled: boolean;
  hasSecret: boolean;
  lastSyncAt: string | null;
  lastStatus: "ok" | "error" | null;
  lastMessage: string | null;
  lastAdded: number | null;
}

export const PROVIDER_NAME: Record<Provider, string> = { ibkr_flex: "Interactive Brokers", snaptrade: "SnapTrade" };

/** How often a connection syncs on its own while the trader uses Tradopus. */
export const AUTO_SYNC_MINUTES: Record<Provider, number> = { ibkr_flex: 30, snaptrade: 6 * 60 };

interface Row {
  id: string;
  provider: Provider;
  label: string;
  account_name: string;
  settings: Record<string, string> | null;
  enabled: boolean;
  secret_id: string | null;
  last_sync_at: string | null;
  last_status: "ok" | "error" | null;
  last_message: string | null;
  last_added: number | null;
}

export const toConnection = (r: Row): Connection => ({
  id: r.id,
  provider: r.provider,
  label: r.label,
  accountName: r.account_name,
  settings: r.settings ?? {},
  enabled: r.enabled,
  hasSecret: Boolean(r.secret_id),
  lastSyncAt: r.last_sync_at,
  lastStatus: r.last_status,
  lastMessage: r.last_message,
  lastAdded: r.last_added,
});

export async function listConnections(supabase: SupabaseClient): Promise<Connection[]> {
  const { data, error } = await supabase.from("broker_connections").select("*").order("created_at");
  if (error) throw new Error(error.message);
  return (data as Row[]).map(toConnection);
}

/** Every fill a connection has seen, oldest first. */
async function storedFills(supabase: SupabaseClient, connectionId: string): Promise<SyncFill[]> {
  const out: SyncFill[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from("broker_fills")
      .select("exec_id, account, symbol, side, qty, price, time, fees")
      .eq("connection_id", connectionId)
      .order("time")
      .order("exec_id")
      .range(from, from + 999);
    if (error) throw new Error(error.message);
    for (const r of data as { exec_id: string; account: string | null; symbol: string; side: "buy" | "sell"; qty: number | string; price: number | string; time: string; fees: number | string }[])
      out.push({ id: r.exec_id, account: r.account, symbol: r.symbol, side: r.side, qty: Number(r.qty), price: Number(r.price), time: r.time, fees: Number(r.fees) });
    if (!data || data.length < 1000) break;
  }
  return out;
}

export interface SyncResult {
  ok: boolean;
  message: string;
  added: number;
}

/**
 * Pulls new fills for one connection, keeps them, rebuilds round trips from every fill the connection has seen
 * (so a trade whose first fill fell out of the broker's window still pairs the same way) and saves new trades.
 */
export async function syncConnection(supabase: SupabaseClient, c: Connection, fetcher: typeof fetch = fetch): Promise<SyncResult> {
  let result: SyncResult;
  try {
    const { data: secret, error: sErr } = await supabase.rpc("get_broker_secret", { p_connection: c.id });
    if (sErr) throw new Error(sErr.message);
    if (!secret) throw new Error("The connection's key is missing. Add it again.");

    let got: { fills: SyncFill[]; skipped: number };
    if (c.provider === "ibkr_flex") {
      if (!c.settings.queryId) throw new Error("Add the Flex query ID.");
      got = parseFlexFills(await fetchFlex(String(secret), c.settings.queryId, fetcher));
    } else {
      let key: SnapTradeKey;
      try {
        key = JSON.parse(String(secret));
      } catch {
        throw new Error("The SnapTrade key is damaged. Add it again.");
      }
      // A week of overlap catches fills the broker reported late. The first sync, and any sync after a failed one
      // (whose time says nothing about what was fetched), reaches back two years; stored fills drop the repeats.
      const fromOk = c.lastSyncAt && c.lastStatus === "ok";
      const since = new Date(fromOk ? Date.parse(c.lastSyncAt!) - 7 * 86400000 : Date.now() - 730 * 86400000).toISOString().slice(0, 10);
      got = await fetchSnapFills(key, since, fetcher);
    }

    for (let i = 0; i < got.fills.length; i += 500) {
      const rows = got.fills.slice(i, i + 500).map((f) => ({ connection_id: c.id, exec_id: f.id.slice(0, 200), account: f.account, symbol: f.symbol.slice(0, 40), side: f.side, qty: f.qty, price: f.price, time: f.time, fees: f.fees }));
      const { error } = await supabase.from("broker_fills").upsert(rows, { onConflict: "connection_id,exec_id", ignoreDuplicates: true });
      if (error) throw new Error(error.message);
    }
    const all = await storedFills(supabase, c.id);
    const { trades, openPositions } = fillsToTrades(all, c.provider === "ibkr_flex" ? "ibkr-sync" : "snaptrade-sync");
    const saved = await saveTrades(supabase, c.accountName, PROVIDER_NAME[c.provider], trades);
    if (saved.error) throw new Error(saved.error);
    const parts = [
      saved.added ? `${saved.added} new trade${saved.added === 1 ? "" : "s"}` : "No new trades",
      `from ${got.fills.length} fill${got.fills.length === 1 ? "" : "s"}`,
      openPositions ? `${openPositions} position${openPositions === 1 ? "" : "s"} still open` : "",
      got.skipped ? `${got.skipped} skipped (options or unreadable rows)` : "",
    ].filter(Boolean);
    result = { ok: true, message: parts.join(", ") + ".", added: saved.added };
  } catch (e) {
    result = { ok: false, message: (e instanceof Error ? e.message : String(e)).slice(0, 300), added: 0 };
  }
  await supabase
    .from("broker_connections")
    .update({ last_sync_at: new Date().toISOString(), last_status: result.ok ? "ok" : "error", last_message: result.message, last_added: result.added })
    .eq("id", c.id);
  return result;
}

/** Whether a connection is due for an automatic sync. Errors wait the full interval too, so a bad key isn't retried on every page. */
export function isDue(c: Connection, now = Date.now()): boolean {
  if (!c.enabled || !c.hasSecret) return false;
  if (!c.lastSyncAt) return true;
  return now - Date.parse(c.lastSyncAt) >= AUTO_SYNC_MINUTES[c.provider] * 60000;
}
