import type { Fill } from "../trading/types";

/** A fill as the sync keeps it: a broker fill with an id that is stable across syncs. */
export type SyncFill = Fill & { id: string };

export const FLEX_BASE = "https://ndcdyn.interactivebrokers.com/AccountManagement/FlexWebService";

/** Errors that mean "not ready yet, ask again shortly". */
const RETRY_CODES = new Set(["1001", "1004", "1009", "1018", "1019", "1021"]);

const MESSAGES: Record<string, string> = {
  "1003": "The statement isn't available. Check the Flex query's period.",
  "1010": "This is a legacy Flex query. Make a new Activity or Trade Confirmation Flex query in IBKR.",
  "1012": "The Flex token has expired. Make a new one in IBKR and paste it here.",
  "1013": "The Flex token is limited to another IP address. Remove the IP limit on the token in IBKR.",
  "1014": "The query ID isn't valid. Check it in IBKR under Performance & Reports, Flex Queries.",
  "1015": "The Flex token isn't valid. Copy it again from IBKR.",
  "1018": "IBKR says too many requests. Sync again in a minute.",
};

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const decode = (s: string) => s.replace(/&(amp|lt|gt|quot|apos|#\d+);/g, (_, e: string) => (e[0] === "#" ? String.fromCharCode(+e.slice(1)) : ENTITIES[e]));

/** The text of the first <tag>…</tag> in a piece of XML. */
export function xmlText(xml: string, tag: string): string | null {
  const m = xml.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`));
  return m ? decode(m[1].trim()) : null;
}

/** Attributes of every <tag …/> or <tag …> element. */
export function xmlElements(xml: string, tag: string): Record<string, string>[] {
  const out: Record<string, string>[] = [];
  const re = new RegExp(`<${tag}\\s([^>]*?)/?>`, "g");
  for (const m of xml.matchAll(re)) {
    const attrs: Record<string, string> = {};
    for (const a of m[1].matchAll(/([A-Za-z_][\w.-]*)="([^"]*)"/g)) attrs[a[1]] = decode(a[2]);
    out.push(attrs);
  }
  return out;
}

/** IBKR writes times several ways depending on the query's settings: 20261117;101530, 2026-11-17;10:15:30, 2026-11-17 10:15:30. */
export function flexTime(dateTime: string | undefined, date?: string, time?: string): string | null {
  const raw = (dateTime || [date, time].filter(Boolean).join(";")).trim();
  const m = raw.match(/^(\d{4})-?(\d{2})-?(\d{2})(?:[;,T ]+(\d{2}):?(\d{2}):?(\d{2})?)?/);
  if (!m) return null;
  const [, y, mo, d, h = "00", mi = "00", s = "00"] = m;
  return `${y}-${mo}-${d}T${h}:${mi}:${s}`;
}

const SKIP_ASSETS = new Set(["OPT", "FOP", "FSFOP", "WAR", "BOND", "CASH", "CMDTY", "BILL"]);

/**
 * Fills from a Flex query response: the Trades section of an Activity query (<Trade>) or a Trade Confirmation
 * query (<TradeConfirm>). Orders, closed lots and cancellations are left out so each execution counts once.
 * Options are left out for now because their P&L needs the contract multiplier.
 */
export function parseFlexFills(xml: string): { fills: SyncFill[]; skipped: number } {
  const rows = [...xmlElements(xml, "Trade"), ...xmlElements(xml, "TradeConfirm")];
  const fills: SyncFill[] = [];
  let skipped = 0;
  const seen = new Set<string>();
  for (const r of rows) {
    const level = r.levelOfDetail;
    if (level && level.toUpperCase() !== "EXECUTION") continue;
    const bs = (r.buySell || "").toUpperCase();
    const side = bs.startsWith("BUY") ? "buy" : bs.startsWith("SELL") ? "sell" : null;
    const asset = (r.assetCategory || "").toUpperCase();
    const qty = Math.abs(Number(r.quantity));
    const price = Number(r.tradePrice ?? r.price);
    const time = flexTime(r.dateTime, r.tradeDate, r.tradeTime);
    const id = r.ibExecID || r.execID || r.tradeID || r.transactionID || "";
    if (!side || bs.includes("CA") || !(qty > 0) || !isFinite(price) || !time || !r.symbol || !id) {
      skipped++;
      continue;
    }
    if (SKIP_ASSETS.has(asset)) {
      skipped++;
      continue;
    }
    if (seen.has(id)) continue;
    seen.add(id);
    const fees = Math.abs(Number(r.ibCommission ?? r.commission ?? 0) || 0) + Math.abs(Number(r.taxes ?? 0) || 0);
    fills.push({ id: `ibkr:${id}`, symbol: r.symbol.trim(), side, qty, price, time, fees, account: r.accountId || null });
  }
  return { fills, skipped };
}

export class FlexError extends Error {
  constructor(
    message: string,
    public code: string | null,
  ) {
    super(message);
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function get(url: string, fetcher: typeof fetch): Promise<string> {
  const res = await fetcher(url, { headers: { "User-Agent": "Tradopus/1.0" }, cache: "no-store" });
  if (!res.ok) throw new FlexError(`IBKR answered ${res.status}.`, null);
  return res.text();
}

/** Runs a Flex query and returns its XML. Asks for the statement a few times while IBKR is still making it. */
export async function fetchFlex(token: string, queryId: string, fetcher: typeof fetch = fetch, waitMs = 2500): Promise<string> {
  const q = (p: Record<string, string>) => new URLSearchParams({ ...p, v: "3" }).toString();
  const sent = await get(`${FLEX_BASE}/SendRequest?${q({ t: token, q: queryId })}`, fetcher);
  if (xmlText(sent, "Status") !== "Success") {
    const code = xmlText(sent, "ErrorCode");
    throw new FlexError(MESSAGES[code ?? ""] ?? xmlText(sent, "ErrorMessage") ?? "IBKR didn't accept the request.", code);
  }
  const ref = xmlText(sent, "ReferenceCode");
  if (!ref) throw new FlexError("IBKR didn't return a reference code.", null);
  for (let i = 0; i < 6; i++) {
    await sleep(waitMs * (i === 0 ? 1 : 2));
    const body = await get(`${FLEX_BASE}/GetStatement?${q({ t: token, q: ref })}`, fetcher);
    if (body.includes("<FlexQueryResponse")) return body;
    const code = xmlText(body, "ErrorCode");
    if (code && RETRY_CODES.has(code)) continue;
    throw new FlexError(MESSAGES[code ?? ""] ?? xmlText(body, "ErrorMessage") ?? "IBKR couldn't make the statement.", code);
  }
  throw new FlexError("IBKR is still making the statement. Sync again in a few minutes.", "1019");
}
