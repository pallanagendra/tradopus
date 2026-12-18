import { answerQuestion, type ChatMessage } from "@/lib/support/ai";
import { createClient } from "@/lib/supabase/server";
import { isDemo } from "@/lib/supabase/env";

// A rough per-visitor limit, per Worker instance, so one visitor can't use up the free daily AI allowance.
const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_WINDOW = 30;
const hits = new Map<string, number[]>();

function limited(key: string): boolean {
  const now = Date.now();
  const list = (hits.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  list.push(now);
  hits.set(key, list);
  if (hits.size > 5000) hits.clear();
  return list.length > MAX_PER_WINDOW;
}

function clean(raw: unknown): ChatMessage[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((m): m is ChatMessage => !!m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
    .slice(-8)
    .map((m) => ({ role: m.role, content: m.content.slice(0, 1000) }));
}

/** Answers a help question. Body: { messages: [{ role, content }], page }. */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { messages?: unknown; page?: unknown } | null;
  const messages = clean(body?.messages);
  if (!messages.length || messages[messages.length - 1].role !== "user") {
    return Response.json({ error: "Ask a question first." }, { status: 400 });
  }
  const ip = req.headers.get("cf-connecting-ip") ?? req.headers.get("x-forwarded-for") ?? "local";
  if (limited(ip)) {
    return Response.json(
      { answer: "You've asked a lot of questions in a short time. Wait a few minutes, or send your question with the contact form.", handoff: true, sources: [], ai: false },
      { status: 429 },
    );
  }
  const page = typeof body?.page === "string" ? body.page.slice(0, 200) : "";
  const result = await answerQuestion(messages, page);
  return Response.json(result, { headers: { "Cache-Control": "no-store" } });
}

/** Who is asking, to fill in the contact form. */
export async function GET() {
  if (isDemo) return Response.json({ email: "", name: "" });
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) return Response.json({ email: "", name: "" }, { headers: { "Cache-Control": "no-store" } });
  const { data: profile } = await supabase.from("profiles").select("display_name").eq("id", claims.sub).maybeSingle();
  return Response.json({ email: (claims.email as string) ?? "", name: profile?.display_name ?? "" }, { headers: { "Cache-Control": "no-store" } });
}
