import type { SyncFill } from "./ibkrFlex";

export const SNAPTRADE_BASE = "https://api.snaptrade.com";

/** A SnapTrade personal API key: made for free at snaptrade.com/personal. */
export interface SnapTradeKey {
  clientId: string;
  consumerKey: string;
}

/** JSON with the top-level keys sorted, the way SnapTrade signs requests. */
const sortedJson = (o: Record<string, unknown>) => JSON.stringify(o, Object.keys(o).sort());

async function hmac(message: string, key: string): Promise<string> {
  const enc = new TextEncoder();
  const k = await crypto.subtle.importKey("raw", enc.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", k, enc.encode(message)));
  let bin = "";
  for (const b of sig) bin += String.fromCharCode(b);
  return btoa(bin);
}

/** The Signature header for a GET request: HMAC-SHA256 of {content, path, query} with the consumer key. */
export function snapSignature(path: string, query: string, consumerKey: string): Promise<string> {
  return hmac(sortedJson({ content: null, path, query }), encodeURI(consumerKey));
}

export class SnapError extends Error {}

async function snapGet<T>(key: SnapTradeKey, path: string, params: Record<string, string>, fetcher: typeof fetch): Promise<T> {
  const query = new URLSearchParams({ clientId: key.clientId, ...params, timestamp: String(Math.round(Date.now() / 1000)) }).toString();
  const res = await fetcher(`${SNAPTRADE_BASE}${path}?${query}`, {
    headers: { Signature: await snapSignature(path, query, key.consumerKey), Accept: "application/json", "User-Agent": "Tradopus/1.0" },
    cache: "no-store",
  });
  if (res.status === 401 || res.status === 403) throw new SnapError("SnapTrade didn't accept the key. Check the client ID and consumer key.");
  if (!res.ok) throw new SnapError(`SnapTrade answered ${res.status}.`);
  return (await res.json()) as T;
}

interface SnapAccount {
  id: string;
  name?: string | null;
  number?: string | null;
  institution_name?: string | null;
}

export interface SnapActivity {
  id?: string | null;
  transaction_id?: string | null;
  type?: string | null;
  date?: string | null;
  trade_date?: string | null;
  units?: string | number | null;
  price?: string | number | null;
  fee?: string | number | null;
  instrument?: { symbol?: string | null; raw_symbol?: string | null; kind?: string | null } | null;
  symbol?: { symbol?: string | null; raw_symbol?: string | null } | null;
}

const OPTION_KINDS = new Set(["option", "options", "opt"]);

/** Buy and sell activities as fills. SnapTrade often has only the trade date, in which case the time is midnight. */
export function activitiesToFills(list: SnapActivity[], account: string): { fills: SyncFill[]; skipped: number } {
  const fills: SyncFill[] = [];
  let skipped = 0;
  for (const a of list) {
    const type = (a.type || "").toUpperCase();
    if (type !== "BUY" && type !== "SELL") continue;
    const ins = a.instrument ?? a.symbol ?? null;
    const symbol = (ins?.symbol || ins?.raw_symbol || "").trim();
    const qty = Math.abs(Number(a.units));
    const price = Number(a.price);
    const when = (a.date || a.trade_date || "").slice(0, 19);
    const time = /^\d{4}-\d{2}-\d{2}$/.test(when) ? `${when}T00:00:00` : /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(when) ? when : null;
    const id = a.transaction_id || a.id;
    if (!symbol || !(qty > 0) || !isFinite(price) || !time || !id || OPTION_KINDS.has((a.instrument?.kind || "").toLowerCase())) {
      skipped++;
      continue;
    }
    fills.push({ id: `snap:${id}`, symbol, side: type === "BUY" ? "buy" : "sell", qty, price, time, fees: Math.abs(Number(a.fee) || 0), account });
  }
  return { fills, skipped };
}

/** Buy and sell fills from every account on a SnapTrade personal key, since a date ("YYYY-MM-DD"). */
export async function fetchSnapFills(key: SnapTradeKey, since: string, fetcher: typeof fetch = fetch): Promise<{ fills: SyncFill[]; skipped: number; accounts: number }> {
  const accounts = await snapGet<SnapAccount[]>(key, "/accounts", {}, fetcher);
  const fills: SyncFill[] = [];
  let skipped = 0;
  for (const acct of accounts) {
    const label = [acct.institution_name, acct.name || acct.number].filter(Boolean).join(" ") || acct.id;
    const rows: SnapActivity[] = [];
    for (let offset = 0; offset < 20000; offset += 1000) {
      const page = await snapGet<{ data?: SnapActivity[] } | SnapActivity[]>(key, `/accounts/${encodeURIComponent(acct.id)}/transactions`, { startDate: since, type: "BUY,SELL", offset: String(offset), limit: "1000" }, fetcher);
      const got = Array.isArray(page) ? page : (page.data ?? []);
      rows.push(...got);
      if (got.length < 1000) break;
    }
    // SnapTrade lists newest first; fills are paired oldest first, and same-day fills keep their order.
    const got = activitiesToFills(rows.reverse(), label);
    fills.push(...got.fills);
    skipped += got.skipped;
  }
  return { fills, skipped, accounts: accounts.length };
}
