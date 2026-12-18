"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isDemo } from "@/lib/supabase/env";
import type { Grade, ImportedTrade, RiskRules } from "@/lib/trading/types";

export type ActionState = { error?: string; message?: string } | undefined;

const DEMO = "This is the demo. Connect a Supabase project to save changes (see the README).";

const MAX_IMPORT = 5000;

function cleanTrade(t: ImportedTrade) {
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

export async function importTrades(input: {
  accountName: string;
  broker: string;
  trades: ImportedTrade[];
}): Promise<{ error?: string; added?: number; duplicates?: number; invalid?: number }> {
  if (isDemo) return { error: DEMO };
  if (!Array.isArray(input.trades) || input.trades.length === 0) return { error: "There are no trades to import." };
  if (input.trades.length > MAX_IMPORT) return { error: `Import up to ${MAX_IMPORT} trades at a time.` };
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) return { error: "Please sign in again." };

  const name = input.accountName.trim().slice(0, 80) || "Main";
  const { data: acct, error: aErr } = await supabase
    .from("accounts")
    .upsert({ name, broker: input.broker.slice(0, 80) || null }, { onConflict: "user_id,name" })
    .select("id")
    .single();
  if (aErr) return { error: aErr.message };

  const rows = input.trades.map(cleanTrade);
  const valid = rows.filter((r): r is NonNullable<typeof r> => r != null);
  const invalid = rows.length - valid.length;
  let added = 0;
  for (let i = 0; i < valid.length; i += 500) {
    const chunk = valid.slice(i, i + 500).map((r) => ({ ...r, account_id: acct.id, source: input.broker.slice(0, 80) || null }));
    const { data, error } = await supabase
      .from("trades")
      .upsert(chunk, { onConflict: "user_id,import_key", ignoreDuplicates: true })
      .select("id");
    if (error) return { error: error.message, added };
    added += data?.length ?? 0;
  }
  revalidatePath("/", "layout");
  return { added, duplicates: valid.length - added, invalid };
}

const GRADES = new Set(["A", "B", "C", "D"]);
const cleanList = (v: unknown, max = 60) =>
  Array.isArray(v) ? [...new Set(v.filter((x) => typeof x === "string").map((x) => x.trim().slice(0, max)).filter(Boolean))].slice(0, 30) : [];
const finiteOrNull = (v: unknown) => (typeof v === "number" && isFinite(v) ? v : null);
const positiveOrNull = (v: unknown) => (typeof v === "number" && isFinite(v) && v > 0 ? v : null);
const nonNegativeOrNull = (v: unknown) => (typeof v === "number" && isFinite(v) && v >= 0 ? v : null);

export async function updateJournal(
  id: string,
  patch: {
    setup?: string | null;
    tags?: string[];
    mistakes?: string[];
    notes?: string | null;
    grade?: Grade | null;
    stopPrice?: number | null;
    plannedRisk?: number | null;
    rulesFollowed?: string[];
    emotions?: string[];
    confidence?: number | null;
    followedPlan?: boolean | null;
    maePoints?: number | null;
    mfePoints?: number | null;
  },
): Promise<{ error?: string }> {
  if (isDemo) return { error: DEMO };
  const row: Record<string, unknown> = {};
  if ("setup" in patch) row.setup = patch.setup?.trim().slice(0, 80) || null;
  if ("tags" in patch) row.tags = cleanList(patch.tags);
  if ("mistakes" in patch) row.mistakes = cleanList(patch.mistakes);
  if ("notes" in patch) row.notes = patch.notes?.slice(0, 20000) || null;
  if ("grade" in patch) row.grade = patch.grade && GRADES.has(patch.grade) ? patch.grade : null;
  if ("stopPrice" in patch) row.stop_price = finiteOrNull(patch.stopPrice);
  if ("plannedRisk" in patch) row.planned_risk = positiveOrNull(patch.plannedRisk);
  if ("rulesFollowed" in patch) row.rules_followed = cleanList(patch.rulesFollowed, 200);
  if ("emotions" in patch) row.emotions = cleanList(patch.emotions).slice(0, 12);
  if ("confidence" in patch) row.confidence = Number.isInteger(patch.confidence) && patch.confidence! >= 1 && patch.confidence! <= 5 ? patch.confidence : null;
  if ("followedPlan" in patch) row.followed_plan = typeof patch.followedPlan === "boolean" ? patch.followedPlan : null;
  if ("maePoints" in patch) row.mae_points = nonNegativeOrNull(patch.maePoints);
  if ("mfePoints" in patch) row.mfe_points = nonNegativeOrNull(patch.mfePoints);
  const supabase = await createClient();
  const { error } = await supabase.from("trades").update(row).eq("id", id);
  if (error) return { error: error.message };
  revalidatePath("/", "layout");
  return {};
}

export async function deleteTrade(id: string): Promise<{ error?: string }> {
  if (isDemo) return { error: DEMO };
  const supabase = await createClient();
  const { error } = await supabase.from("trades").delete().eq("id", id);
  if (error) return { error: error.message };
  revalidatePath("/", "layout");
  redirect("/trades");
}

export async function savePlaybook(input: { id?: string; name: string; description: string; rules: string[] }): Promise<{ error?: string; id?: string }> {
  if (isDemo) return { error: DEMO };
  const name = input.name.trim().slice(0, 80);
  if (!name) return { error: "Give the playbook a name." };
  const row = { name, description: input.description.trim().slice(0, 2000) || null, rules: cleanList(input.rules, 200) };
  const supabase = await createClient();
  if (input.id) {
    const { data: old } = await supabase.from("playbooks").select("name").eq("id", input.id).single();
    const { error } = await supabase.from("playbooks").update(row).eq("id", input.id);
    if (error) return { error: error.code === "23505" ? "You already have a playbook with that name." : error.message };
    // Trades refer to a playbook by its name, so a rename carries over to them.
    if (old && old.name !== name) await supabase.from("trades").update({ setup: name }).eq("setup", old.name);
    revalidatePath("/", "layout");
    return { id: input.id };
  }
  const { data, error } = await supabase.from("playbooks").insert(row).select("id").single();
  if (error) return { error: error.code === "23505" ? "You already have a playbook with that name." : error.message };
  revalidatePath("/", "layout");
  return { id: data.id };
}

export async function deletePlaybook(id: string): Promise<{ error?: string }> {
  if (isDemo) return { error: DEMO };
  const supabase = await createClient();
  const { error } = await supabase.from("playbooks").delete().eq("id", id);
  if (error) return { error: error.message };
  revalidatePath("/", "layout");
  return {};
}

export async function saveAccountRules(id: string, rules: RiskRules): Promise<{ error?: string }> {
  if (isDemo) return { error: DEMO };
  const supabase = await createClient();
  const { error } = await supabase
    .from("accounts")
    .update({
      daily_loss_limit: positiveOrNull(rules.dailyLossLimit),
      max_risk_per_trade: positiveOrNull(rules.maxRiskPerTrade),
      max_contracts: positiveOrNull(rules.maxContracts),
    })
    .eq("id", id);
  if (error) return { error: error.message };
  revalidatePath("/", "layout");
  return {};
}

/** Saves the daily journal note for one day. An empty note removes it. */
export async function saveDayNote(day: string, notes: string): Promise<{ error?: string }> {
  if (isDemo) return { error: DEMO };
  if (typeof day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(day) || isNaN(Date.parse(day))) return { error: "That day isn't valid." };
  const text = typeof notes === "string" ? notes.slice(0, 20000) : "";
  const supabase = await createClient();
  const { error } = text.trim()
    ? await supabase.from("journal_days").upsert({ day, notes: text }, { onConflict: "user_id,day" })
    : await supabase.from("journal_days").delete().eq("day", day);
  if (error) return { error: error.message };
  revalidatePath("/journal");
  return {};
}

const MAX_BULK = 1000;
const cleanIds = (ids: unknown) =>
  Array.isArray(ids) ? [...new Set(ids.filter((x): x is string => typeof x === "string" && x.length > 0 && x.length <= 64))].slice(0, MAX_BULK) : [];

/** Marks trades as reviewed, or not reviewed. */
export async function setReviewed(ids: string[], reviewed: boolean): Promise<{ error?: string }> {
  if (isDemo) return { error: DEMO };
  const list = cleanIds(ids);
  if (!list.length) return { error: "Pick at least one trade." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("trades")
    .update({ reviewed_at: reviewed ? new Date().toISOString() : null })
    .in("id", list);
  if (error) return { error: error.message };
  revalidatePath("/", "layout");
  return {};
}

/** Changes several trades at once: sets their setup, or adds a mistake or tag to each. */
export async function bulkEditTrades(ids: string[], patch: { setup?: string | null; addMistake?: string; addTag?: string }): Promise<{ error?: string }> {
  if (isDemo) return { error: DEMO };
  const list = cleanIds(ids);
  if (!list.length) return { error: "Pick at least one trade." };
  const supabase = await createClient();
  if ("setup" in patch) {
    const { error } = await supabase
      .from("trades")
      .update({ setup: patch.setup?.trim().slice(0, 80) || null })
      .in("id", list);
    if (error) return { error: error.message };
  }
  const add = (patch.addMistake ?? patch.addTag)?.trim().slice(0, 60);
  if (add) {
    const col = patch.addMistake ? "mistakes" : "tags";
    const { data, error } = await supabase.from("trades").select(`id, ${col}`).in("id", list);
    if (error) return { error: error.message };
    for (const row of (data ?? []) as unknown as Record<string, string[] | null | string>[]) {
      const cur = (row[col] as string[] | null) ?? [];
      if (cur.includes(add) || cur.length >= 30) continue;
      const { error: e } = await supabase.from("trades").update({ [col]: [...cur, add] }).eq("id", row.id as string);
      if (e) return { error: e.message };
    }
  }
  revalidatePath("/", "layout");
  return {};
}

/** Deletes several trades. */
export async function deleteTrades(ids: string[]): Promise<{ error?: string }> {
  if (isDemo) return { error: DEMO };
  const list = cleanIds(ids);
  if (!list.length) return { error: "Pick at least one trade." };
  const supabase = await createClient();
  const { error } = await supabase.from("trades").delete().in("id", list);
  if (error) return { error: error.message };
  revalidatePath("/", "layout");
  return {};
}
