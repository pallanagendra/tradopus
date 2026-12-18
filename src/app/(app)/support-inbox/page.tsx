import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { isSupportStaff } from "@/app/support-actions";
import { canEmail } from "@/lib/support/email";
import { createClient } from "@/lib/supabase/server";
import { isDemo } from "@/lib/supabase/env";
import { requireViewer } from "@/lib/data";
import { InboxDetail, type SupportRequest } from "./InboxDetail";
import "@/components/support/support.css";

export const metadata: Metadata = { title: "Support inbox" };

const TABS = [
  ["open", "Open"],
  ["answered", "Answered"],
  ["closed", "Closed"],
  ["all", "All"],
] as const;

const SAMPLE: SupportRequest[] = [
  {
    id: "demo-1",
    name: "Sam Rivera",
    email: "sam@example.com",
    subject: "Tradovate fills file not recognised",
    question: "I exported Fills from Tradovate but the import says it doesn't recognise the file. What export should I use?",
    page: "/import",
    transcript: [
      { role: "user", content: "Why won't my Tradovate file import?" },
      { role: "assistant", content: "I couldn't find that in the help. Our support team can help through the contact form." },
    ],
    category: "import",
    priority: "high",
    ai_draft: "Hi Sam,\n\nThanks for getting in touch. Tradopus reads Tradovate's Performance, Fills and Orders exports. Could you send a sample of the file with account numbers removed? We'll check the columns and get it importing.\n\nThe Tradopus team",
    status: "open",
    reply: null,
    replied_at: null,
    created_at: new Date(Date.now() - 50 * 60 * 1000).toISOString(),
  },
  {
    id: "demo-2",
    name: null,
    email: "lee@example.com",
    subject: "Can I see results in R instead of dollars?",
    question: "Can I see results in R instead of dollars?",
    page: "/dashboard",
    transcript: [],
    category: "analytics",
    priority: "low",
    ai_draft: "Hi,\n\nYes. On the Dashboard, switch figures between $, R and % at the top. R needs the initial stop on each trade.\n\nThe Tradopus team",
    status: "open",
    reply: null,
    replied_at: null,
    created_at: new Date(Date.now() - 5 * 3600 * 1000).toISOString(),
  },
];

function ago(iso: string): string {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 60) return `${Math.max(m, 1)}m ago`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h}h ago`;
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

/** Questions sent through the help bubble's contact form, with the support agent's draft replies. Staff only. */
export default async function SupportInboxPage({ searchParams }: PageProps<"/support-inbox">) {
  await requireViewer();
  if (!(await isSupportStaff())) notFound();
  const sp = await searchParams;
  const status = typeof sp.status === "string" && TABS.some(([k]) => k === sp.status) ? sp.status : "open";
  const selected = typeof sp.id === "string" ? sp.id : "";

  let rows: SupportRequest[] = [];
  let counts: Record<string, number> = {};
  if (isDemo) {
    rows = SAMPLE.filter((r) => status === "all" || r.status === status);
    counts = { open: 2 };
  } else {
    const supabase = await createClient();
    let q = supabase
      .from("support_requests")
      .select("id, name, email, subject, question, page, transcript, category, priority, ai_draft, status, reply, replied_at, created_at")
      .order("created_at", { ascending: false })
      .limit(200);
    if (status !== "all") q = q.eq("status", status);
    const [{ data }, { count }] = await Promise.all([
      q,
      supabase.from("support_requests").select("id", { count: "exact", head: true }).eq("status", "open"),
    ]);
    rows = (data ?? []) as SupportRequest[];
    counts = { open: count ?? 0 };
  }
  // High priority first among open questions, newest first otherwise.
  if (status === "open") rows.sort((a, b) => Number(b.priority === "high") - Number(a.priority === "high"));
  const current = rows.find((r) => r.id === selected) ?? rows[0];

  return (
    <>
      <h1>Support inbox</h1>
      <p className="sub">
        Questions sent from the help bubble. The support agent sorts each one and drafts a reply from the help text; check it, edit it and send.
      </p>
      <nav className="inbox-tabs" aria-label="Filter by status">
        {TABS.map(([k, label]) => (
          <Link key={k} href={`/support-inbox?status=${k}`} className="toggle" aria-current={status === k ? "page" : undefined} aria-pressed={status === k} style={{ textDecoration: "none", display: "inline-flex", alignItems: "center" }}>
            {label}
            {k === "open" && counts.open ? ` · ${counts.open}` : ""}
          </Link>
        ))}
      </nav>
      {rows.length === 0 ? (
        <p className="empty">{status === "open" ? "Nothing waiting. Every question has an answer." : "No questions here."}</p>
      ) : (
        <div className="inbox">
          <div className="inbox-list">
            {rows.map((r) => (
              <Link key={r.id} href={`/support-inbox?status=${status}&id=${r.id}`} className="inbox-row" aria-current={current?.id === r.id ? "true" : undefined}>
                <div className="top">
                  <span>{r.name || r.email}</span>
                  <span>{ago(r.created_at)}</span>
                </div>
                <div className="subj">{r.subject}</div>
                <div className="top" style={{ alignItems: "center" }}>
                  <span className="snip">{r.question}</span>
                  {r.priority && <span className={`inbox-pri ${r.priority}`}>{r.priority}</span>}
                </div>
              </Link>
            ))}
          </div>
          {current && <InboxDetail key={current.id} req={current} canSend={canEmail()} demo={isDemo} />}
        </div>
      )}
    </>
  );
}
