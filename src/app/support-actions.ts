"use server";

import { revalidatePath } from "next/cache";
import { triageRequest, type ChatMessage } from "@/lib/support/ai";
import { createClient } from "@/lib/supabase/server";
import { isDemo } from "@/lib/supabase/env";

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface SupportInput {
  name?: string;
  email: string;
  subject?: string;
  question: string;
  page?: string;
  transcript?: ChatMessage[];
}

/** Sends a question from the contact form: saved for the support inbox, then sorted and given a draft reply by the support agent. */
export async function sendSupportRequest(input: SupportInput): Promise<{ ok?: true; id?: string; priority?: string; category?: string; error?: string }> {
  const name = str(input.name, 120);
  const email = str(input.email, 320).toLowerCase();
  const question = str(input.question, 5000);
  const subject = str(input.subject, 200) || question.split("\n")[0].slice(0, 80);
  const page = str(input.page, 300);
  if (!EMAIL.test(email)) return { error: "Enter the email address we should reply to." };
  if (question.length < 5) return { error: "Tell us a little more about your question." };
  const transcript = (Array.isArray(input.transcript) ? input.transcript : [])
    .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
    .slice(-10)
    .map((m) => ({ role: m.role, content: m.content.slice(0, 1500) }));
  if (isDemo) return { ok: true, id: "demo", priority: "normal", category: "other" };

  const triage = await triageRequest({ name, subject, question, transcript });
  const supabase = await createClient();
  const { data: id, error } = await supabase.rpc("submit_support_request", {
    p_name: name,
    p_email: email,
    p_subject: subject,
    p_question: question,
    p_page: page,
    p_transcript: transcript,
    p_category: triage.category,
    p_priority: triage.priority,
    p_ai_draft: triage.draft,
  });
  if (error) {
    if (error.message.includes("too many")) return { error: "You've sent several questions in the last hour. We'll answer those first; try again later if it's urgent." };
    console.error("support request failed", error.message);
    return { error: "Couldn't send your question just now. Please try again in a minute." };
  }

  // The browser then emails support through Web3Forms (its free plan only accepts submissions from a browser).
  return { ok: true, id: id as string, priority: triage.priority, category: triage.category };
}

/** Whether the signed-in user answers support questions. */
export async function isSupportStaff(): Promise<boolean> {
  if (isDemo) return true;
  const supabase = await createClient();
  const { data } = await supabase.rpc("is_support_staff");
  return data === true;
}

async function staffClient() {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const { data: staff } = await supabase.rpc("is_support_staff");
  if (!claims?.claims?.sub || staff !== true) return null;
  return { supabase, userId: claims.claims.sub as string };
}

const DEMO = "This is the demo, so nothing is saved or sent.";

/** Records the reply sent from your own email app and marks the question answered. */
export async function markSupportAnswered(id: string, reply: string): Promise<{ ok?: true; error?: string }> {
  if (isDemo) return { error: DEMO };
  const s = await staffClient();
  if (!s) return { error: "Only support staff can do this." };
  const { error } = await s.supabase
    .from("support_requests")
    .update({ reply: str(reply, 8000) || null, status: "answered", replied_at: new Date().toISOString(), replied_by: s.userId })
    .eq("id", id);
  if (error) return { error: "Couldn't update it." };
  revalidatePath("/support-inbox");
  return { ok: true };
}

export async function setSupportStatus(id: string, status: "open" | "answered" | "closed"): Promise<{ ok?: true; error?: string }> {
  if (!["open", "answered", "closed"].includes(status)) return { error: "Unknown status." };
  if (isDemo) return { error: DEMO };
  const s = await staffClient();
  if (!s) return { error: "Only support staff can do this." };
  const { error } = await s.supabase.from("support_requests").update({ status }).eq("id", id);
  if (error) return { error: "Couldn't update it." };
  revalidatePath("/support-inbox");
  return { ok: true };
}

/** Asks the support agent for a fresh draft, e.g. after the help text changed. */
export async function redraftSupportReply(id: string): Promise<{ draft?: string; error?: string }> {
  if (isDemo) return { error: DEMO };
  const s = await staffClient();
  if (!s) return { error: "Only support staff can do this." };
  const { data: req } = await s.supabase.from("support_requests").select("name, subject, question, transcript").eq("id", id).maybeSingle();
  if (!req) return { error: "That question is gone." };
  const t = await triageRequest({ name: req.name ?? undefined, subject: req.subject, question: req.question, transcript: Array.isArray(req.transcript) ? req.transcript : [] });
  await s.supabase.from("support_requests").update({ ai_draft: t.draft, category: t.category, priority: t.priority }).eq("id", id);
  revalidatePath("/support-inbox");
  return { draft: t.draft };
}
