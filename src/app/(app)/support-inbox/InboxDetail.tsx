"use client";

import { useState, useTransition } from "react";
import { markSupportAnswered, redraftSupportReply, sendSupportReply, setSupportStatus } from "@/app/support-actions";

export interface SupportRequest {
  id: string;
  name: string | null;
  email: string;
  subject: string;
  question: string;
  page: string | null;
  transcript: { role: "user" | "assistant"; content: string }[];
  category: string | null;
  priority: "low" | "normal" | "high" | null;
  ai_draft: string | null;
  status: "open" | "answered" | "closed";
  reply: string | null;
  replied_at: string | null;
  created_at: string;
}

/** One question: what they asked, their chat with the assistant, and the reply to send. */
export function InboxDetail({ req, canSend, demo }: { req: SupportRequest; canSend: boolean; demo: boolean }) {
  const [text, setText] = useState(req.reply ?? req.ai_draft ?? "");
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, start] = useTransition();

  const run = (fn: () => Promise<{ ok?: true; error?: string }>, done: string) =>
    start(async () => {
      const res = await fn();
      setNote(res.error ? { ok: false, text: res.error } : { ok: true, text: done });
    });

  const mailto = `mailto:${encodeURIComponent(req.email)}?subject=${encodeURIComponent(`Re: ${req.subject}`)}&body=${encodeURIComponent(text)}`;
  const when = new Date(req.created_at).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" });

  return (
    <section className="inbox-detail" aria-label="Question">
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
        {req.category && <span className="chip setup">{req.category}</span>}
        {req.priority && <span className={`inbox-pri ${req.priority}`}>{req.priority}</span>}
        <span className="chip">{req.status}</span>
      </div>
      <h2 style={{ marginTop: 10 }}>{req.subject}</h2>
      <p className="sub" style={{ fontSize: 14 }}>
        {req.name ? `${req.name} · ` : ""}
        <a href={`mailto:${req.email}`}>{req.email}</a> · {when}
        {req.page ? ` · from ${req.page}` : ""}
      </p>
      <div className="inbox-q">{req.question}</div>
      {req.transcript.length > 0 && (
        <details>
          <summary className="sub" style={{ cursor: "pointer", fontSize: 14 }}>Their chat with the assistant ({req.transcript.length} messages)</summary>
          <div className="inbox-chat">
            {req.transcript.map((m, i) => (
              <div key={i} style={{ marginBottom: 6 }}>
                <b>{m.role === "user" ? "User" : "Assistant"}:</b> {m.content}
              </div>
            ))}
          </div>
        </details>
      )}

      <label className="label" htmlFor="reply" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span>{req.status === "answered" && req.reply ? "Reply sent" : "Reply"}</span>
        {!req.reply && req.ai_draft && (
          <span className="inbox-ai">
            <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l2.2 6.3L20 10l-5.8 1.7L12 18l-2.2-6.3L4 10l5.8-1.7z" fill="currentColor" /></svg>
            Drafted by the support agent. Check it before sending.
          </span>
        )}
      </label>
      <textarea id="reply" className="input inbox-draft" value={text} onChange={(e) => setText(e.target.value)} />

      <div className="inbox-actions">
        {canSend && (
          <button className="btn" disabled={busy || !text.trim()} onClick={() => run(() => sendSupportReply(req.id, text), `Sent to ${req.email}.`)}>
            {busy ? "Working…" : "Send reply"}
          </button>
        )}
        <a className={canSend ? "btn ghost" : "btn"} href={mailto}>Open in my email app</a>
        {req.status === "open" && (
          <button className="btn ghost" disabled={busy} onClick={() => run(() => markSupportAnswered(req.id, text), "Marked answered.")}>
            Mark answered
          </button>
        )}
        <button
          className="btn ghost"
          disabled={busy}
          onClick={() =>
            start(async () => {
              const res = await redraftSupportReply(req.id);
              if (res.draft) setText(res.draft);
              setNote(res.error ? { ok: false, text: res.error } : { ok: true, text: "New draft ready." });
            })
          }
        >
          Redraft with AI
        </button>
        {req.status !== "closed" ? (
          <button className="btn ghost" disabled={busy} onClick={() => run(() => setSupportStatus(req.id, "closed"), "Closed.")}>Close</button>
        ) : (
          <button className="btn ghost" disabled={busy} onClick={() => run(() => setSupportStatus(req.id, "open"), "Reopened.")}>Reopen</button>
        )}
      </div>
      {!canSend && !demo && (
        <p className="sub" style={{ fontSize: 13, marginTop: 8 }}>
          Sending from here needs a Resend key (free). Until then, open the reply in your email app, send it, then Mark answered.
        </p>
      )}
      {note && (
        <p role="status" style={{ marginTop: 10, fontSize: 14 }} className={note.ok ? "pos" : "neg"}>{note.text}</p>
      )}
    </section>
  );
}
