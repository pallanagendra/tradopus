import "server-only";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { findSections, sectionsAsContext, type HelpSection } from "./knowledge";

/**
 * Cloudflare Workers AI, through the "AI" binding in wrangler.jsonc. Free up to 10,000 neurons a day per Cloudflare
 * account; on the Workers Free plan it stops (errors) past that rather than charging. This small model costs roughly
 * 20 to 30 neurons a question, so a few hundred questions a day stay free. Without the binding (local `next dev`
 * without Cloudflare login, demo) answers fall back to the help text itself.
 */
export const SUPPORT_MODEL = "@cf/meta/llama-3.1-8b-instruct-fp8-fast";

interface AiBinding {
  run(model: string, input: Record<string, unknown>): Promise<unknown>;
}

/** A Worker setting (secret or variable), or the same name from process.env when running outside Workers. */
export function serverSetting(name: string): string {
  try {
    const v = (getCloudflareContext().env as unknown as Record<string, unknown>)[name];
    if (typeof v === "string" && v) return v;
  } catch {
    // Not on Workers (tests, plain `next start`).
  }
  return process.env[name] ?? "";
}

function aiBinding(): AiBinding | null {
  try {
    const ai = (getCloudflareContext().env as unknown as { AI?: AiBinding }).AI;
    return ai && typeof ai.run === "function" ? ai : null;
  } catch {
    return null;
  }
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

async function complete(system: string, messages: ChatMessage[], maxTokens: number): Promise<string | null> {
  const ai = aiBinding();
  if (!ai) return null;
  try {
    const out = (await ai.run(SUPPORT_MODEL, {
      messages: [{ role: "system", content: system }, ...messages],
      max_tokens: maxTokens,
      temperature: 0.2,
    })) as { response?: unknown };
    const text = typeof out?.response === "string" ? out.response.trim() : "";
    return text || null;
  } catch (e) {
    console.error("support ai failed", e instanceof Error ? e.message : e);
    return null;
  }
}

/** The assistant says this, alone or at the start, when the help text doesn't cover the question. */
export const HANDOFF = "[handoff]";

export interface HelpAnswer {
  answer: string;
  /** True when the assistant couldn't answer from what it knows: the widget then offers the contact form first. */
  handoff: boolean;
  sources: { title: string; href?: string }[];
  ai: boolean;
}

/** Answers a question about Tradopus from the help text. */
export async function answerQuestion(history: ChatMessage[], page: string): Promise<HelpAnswer> {
  const last = [...history].reverse().find((m) => m.role === "user")?.content ?? "";
  // Match on the last two user turns, so a follow-up like "and for NinjaTrader?" still finds its topic.
  const recentUser = history.filter((m) => m.role === "user").slice(-2).map((m) => m.content).join(" ");
  const sections = findSections(recentUser || last);
  const sources = sections.filter((s) => s.id !== "about").map((s) => ({ title: s.title, href: s.href }));
  const system = [
    "You are the help assistant inside Tradopus, a trading journal web app. Answer the user's question about using Tradopus,",
    "using ONLY the help text below. Be brief and practical: two to five short sentences or a short numbered list of steps.",
    "Name pages as they appear in the app (for example Import, Trades, Settings). Plain text only, no markdown headings or tables.",
    "Never invent features, prices, settings or dates that the help text doesn't state. Do not give trading or financial advice.",
    `If the help text doesn't answer the question, or the user reports a bug, asks about billing, wants their account or data changed, or asks for a person, reply with exactly "${HANDOFF}" followed by one sentence saying they can send it through the feedback form and the team will reply by email.`,
    `The user is on the page ${page || "unknown"}.`,
    "",
    "Help text:",
    sectionsAsContext(sections),
  ].join("\n");

  const text = await complete(system, history.slice(-8), 400);
  if (text === null) return fallbackAnswer(last, sections, sources);
  const handoff = text.toLowerCase().includes(HANDOFF);
  const answer = text.replace(/\[handoff\]/gi, "").trim() || "I couldn't find that in the help. Send it through the feedback form and the team will reply by email.";
  return { answer, handoff, sources: handoff ? [] : sources, ai: true };
}

function fallbackAnswer(question: string, sections: HelpSection[], sources: HelpAnswer["sources"]): HelpAnswer {
  const best = sections[0];
  if (!question.trim() || !best || best.id === "about") {
    return {
      answer: "I couldn't find that in the help. Send it through the feedback form and the team will reply by email.",
      handoff: true,
      sources: [],
      ai: false,
    };
  }
  return { answer: `${best.title}: ${best.body}`, handoff: false, sources, ai: false };
}

export const CATEGORIES = ["import", "sync", "account", "billing", "bug", "feature", "analytics", "other"] as const;
export type Category = (typeof CATEGORIES)[number];
export type Priority = "low" | "normal" | "high";

export interface Triage {
  category: Category;
  priority: Priority;
  draft: string;
}

/**
 * The support agent: reads a question sent through the contact form, sorts it, and drafts a reply grounded in the
 * help text, for a person to check and send from the support inbox.
 */
export async function triageRequest(input: { name?: string; subject: string; question: string; transcript?: ChatMessage[] }): Promise<Triage> {
  const sections = findSections(`${input.subject} ${input.question}`);
  const guess = guessCategory(`${input.subject} ${input.question}`);
  const system = [
    "You are the support agent for Tradopus, a trading journal web app. A user sent the message below through the feedback form (subject starts with its type: Idea, Bug, Question or Praise).",
    "Reply in this exact format, three parts:",
    "CATEGORY: one of import, sync, account, billing, bug, feature, analytics, other",
    "PRIORITY: high if they can't sign in, lost data or something is broken for them; low for ideas and general questions; else normal",
    "DRAFT:",
    "a friendly email reply to the user, signed 'The Tradopus team'. Use only facts in the help text. If the help text doesn't",
    "cover it, thank them, restate the issue in one line, say what you'll look into, and ask for any detail that would help",
    "(for an import problem: the platform, the export type and a sample file with account numbers removed). Never promise dates,",
    "refunds or features. Plain text, under 160 words.",
    "",
    "Help text:",
    sectionsAsContext(sections),
  ].join("\n");
  const chat = (input.transcript ?? []).slice(-6).map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${m.content}`).join("\n");
  const user = [
    input.name ? `From: ${input.name}` : "",
    `Subject: ${input.subject}`,
    `Question: ${input.question}`,
    chat ? `\nTheir chat with the help assistant before writing:\n${chat}` : "",
  ].filter(Boolean).join("\n");

  const text = await complete(system, [{ role: "user", content: user }], 500);
  if (!text) return { category: guess, priority: "normal", draft: fallbackDraft(input.name, sections) };
  const cat = /CATEGORY:\s*([a-z]+)/i.exec(text)?.[1]?.toLowerCase();
  const pri = /PRIORITY:\s*([a-z]+)/i.exec(text)?.[1]?.toLowerCase();
  const draft = (/DRAFT:\s*([\s\S]*)$/i.exec(text)?.[1] ?? text).trim();
  return {
    category: (CATEGORIES as readonly string[]).includes(cat ?? "") ? (cat as Category) : guess,
    priority: pri === "high" || pri === "low" ? pri : "normal",
    draft: draft || fallbackDraft(input.name, sections),
  };
}

function guessCategory(text: string): Category {
  const t = text.toLowerCase();
  if (/\b(csv|import|export|file|upload)\b/.test(t)) return "import";
  if (/\b(sync|flex|snaptrade|connect)\b/.test(t)) return "sync";
  if (/\b(login|log in|sign in|password|email|account|verify)\b/.test(t)) return "account";
  if (/\b(price|pricing|pay|billing|refund|subscription|charge)\b/.test(t)) return "billing";
  if (/\b(bug|error|broken|crash|wrong|doesn.t work|not working)\b/.test(t)) return "bug";
  if (/\b(feature|could you add|would be nice|request|suggest)\b/.test(t)) return "feature";
  if (/\b(stat|report|dashboard|win rate|p&l|chart|insight)\b/.test(t)) return "analytics";
  return "other";
}

function fallbackDraft(name: string | undefined, sections: HelpSection[]): string {
  const hi = name ? `Hi ${name.split(" ")[0]},` : "Hi,";
  const best = sections.find((s) => s.id !== "about");
  return [
    hi,
    "",
    "Thanks for getting in touch with Tradopus support.",
    best ? `\n${best.body}\n` : "",
    "If that doesn't solve it, reply to this email with a little more detail and we'll take it from there.",
    "",
    "The Tradopus team",
  ].join("\n");
}
