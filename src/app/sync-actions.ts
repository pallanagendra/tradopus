"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { isDemo } from "@/lib/supabase/env";
import { isDue, listConnections, syncConnection, type Provider } from "@/lib/sync/run";

const DEMO = "This is the demo. Connect a Supabase project to connect a broker (see the README).";
const PROVIDERS = new Set<Provider>(["ibkr_flex", "snaptrade"]);
const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export interface ConnectionInput {
  id?: string;
  provider: Provider;
  label: string;
  accountName: string;
  /** IBKR: the Flex query ID. */
  queryId?: string;
  /** IBKR: the Flex token. SnapTrade: not used. Blank keeps the saved one. */
  token?: string;
  /** SnapTrade personal key. Blank keeps the saved one. */
  clientId?: string;
  consumerKey?: string;
}

/** Adds a broker connection or changes one, then syncs it once so the trader sees it work. */
export async function saveConnection(input: ConnectionInput): Promise<{ error?: string; id?: string; message?: string }> {
  if (isDemo) return { error: DEMO };
  const provider = input.provider;
  if (!PROVIDERS.has(provider)) return { error: "Pick a broker." };
  const label = str(input.label, 80) || (provider === "ibkr_flex" ? "Interactive Brokers" : "SnapTrade");
  const accountName = str(input.accountName, 80);
  if (!accountName) return { error: "Name the Tradopus account the trades go into." };
  const queryId = str(input.queryId, 40);
  const token = str(input.token, 200);
  const clientId = str(input.clientId, 200);
  const consumerKey = str(input.consumerKey, 400);
  if (provider === "ibkr_flex" && !/^\d{3,20}$/.test(queryId)) return { error: "The Flex query ID is a number, shown in IBKR under Performance & Reports, Flex Queries." };
  if (provider === "ibkr_flex" && token && !/^\d{10,40}$/.test(token)) return { error: "The Flex token is a long number, from IBKR Settings, Flex Web Service." };
  if (provider === "snaptrade" && Boolean(clientId) !== Boolean(consumerKey)) return { error: "Paste both the SnapTrade client ID and the consumer key." };

  const supabase = await createClient();
  const settings = provider === "ibkr_flex" ? { queryId } : {};
  let id = typeof input.id === "string" ? input.id : undefined;
  if (id) {
    const { error } = await supabase.from("broker_connections").update({ label, account_name: accountName, settings }).eq("id", id);
    if (error) return { error: error.message };
  } else {
    if (provider === "ibkr_flex" && !token) return { error: "Paste the Flex token." };
    if (provider === "snaptrade" && !clientId) return { error: "Paste the SnapTrade client ID and consumer key." };
    const { data, error } = await supabase.from("broker_connections").insert({ provider, label, account_name: accountName, settings }).select("id").single();
    if (error) return { error: error.message };
    id = data.id as string;
  }
  const secret = provider === "ibkr_flex" ? token : clientId ? JSON.stringify({ clientId, consumerKey }) : "";
  if (secret) {
    const { error } = await supabase.rpc("set_broker_secret", { p_connection: id, p_secret: secret });
    if (error) return { error: error.message, id };
  }
  const conn = (await listConnections(supabase)).find((c) => c.id === id);
  const res = conn ? await syncConnection(supabase, conn) : null;
  revalidatePath("/", "layout");
  return res && !res.ok ? { id, error: `Saved, but the first sync failed: ${res.message}` } : { id, message: res?.message ?? "Saved." };
}

export async function deleteConnection(id: string): Promise<{ error?: string }> {
  if (isDemo) return { error: DEMO };
  const supabase = await createClient();
  const { error } = await supabase.from("broker_connections").delete().eq("id", id);
  if (error) return { error: error.message };
  revalidatePath("/import");
  return {};
}

export async function setConnectionEnabled(id: string, enabled: boolean): Promise<{ error?: string }> {
  if (isDemo) return { error: DEMO };
  const supabase = await createClient();
  const { error } = await supabase.from("broker_connections").update({ enabled: Boolean(enabled) }).eq("id", id);
  if (error) return { error: error.message };
  revalidatePath("/import");
  return {};
}

/** Syncs one connection now, whenever it last ran. */
export async function syncNow(id: string): Promise<{ error?: string; message?: string }> {
  if (isDemo) return { error: DEMO };
  const supabase = await createClient();
  const conn = (await listConnections(supabase)).find((c) => c.id === id);
  if (!conn) return { error: "Connection not found." };
  const res = await syncConnection(supabase, conn);
  revalidatePath("/", "layout");
  return res.ok ? { message: res.message } : { error: res.message };
}

/** Syncs the connections that are due. Called quietly when the trader opens Tradopus. Returns how many trades arrived. */
export async function autoSync(): Promise<{ added: number }> {
  if (isDemo) return { added: 0 };
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims?.sub) return { added: 0 };
  let conns;
  try {
    conns = (await listConnections(supabase)).filter((c) => isDue(c));
  } catch {
    return { added: 0 };
  }
  let added = 0;
  for (const c of conns) added += (await syncConnection(supabase, c)).added;
  if (added) revalidatePath("/", "layout");
  return { added };
}
