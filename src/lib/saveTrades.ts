import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ImportedTrade } from "@/lib/trading/types";

/** Checks one imported trade and turns it into a database row, or null when it isn't usable. */
export function cleanTrade(t: ImportedTrade) {
  const num = (v: unknown) => (typeof v === "number" && isFinite(v) ? v : null);
  const time = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(v) ? v : null);
  const qty = num(t.qty);
  const pnl = num(t.pnl);
  const opened = time(t.openedAt);
  const closed = time(t.closedAt);
  if (!t.symbol || typeof t.symbol !== "string" || !qty || qty <= 0 || pnl == null || !opened || !closed) return null;
  if (t.side !== "long" && t.side !== "short") return null;
  return {
    symbol: t.symbol.slice(0, 40),
    side: t.side,
    qty,
    entry_price: num(t.entryPrice),
    exit_price: num(t.exitPrice),
    opened_at: opened,
    closed_at: closed,
    fees: num(t.fees) ?? 0,
    pnl,
    import_key: String(t.importKey ?? "").slice(0, 500) || null,
  };
}

/**
 * Saves trades into the named account (made if it doesn't exist), skipping any already saved with the same
 * import key. Used by the CSV import and by broker sync.
 */
export async function saveTrades(
  supabase: SupabaseClient,
  accountName: string,
  broker: string,
  trades: ImportedTrade[],
): Promise<{ error?: string; added: number; duplicates: number; invalid: number }> {
  const name = accountName.trim().slice(0, 80) || "Main";
  const { data: acct, error: aErr } = await supabase
    .from("accounts")
    .upsert({ name, broker: broker.slice(0, 80) || null }, { onConflict: "user_id,name" })
    .select("id")
    .single();
  if (aErr) return { error: aErr.message, added: 0, duplicates: 0, invalid: 0 };

  const rows = trades.map(cleanTrade);
  const valid = rows.filter((r): r is NonNullable<typeof r> => r != null);
  const invalid = rows.length - valid.length;
  let added = 0;
  for (let i = 0; i < valid.length; i += 500) {
    const chunk = valid.slice(i, i + 500).map((r) => ({ ...r, account_id: acct.id, source: broker.slice(0, 80) || null }));
    const { data, error } = await supabase.from("trades").upsert(chunk, { onConflict: "user_id,import_key", ignoreDuplicates: true }).select("id");
    if (error) return { error: error.message, added, duplicates: 0, invalid };
    added += data?.length ?? 0;
  }
  return { added, duplicates: valid.length - added, invalid };
}
