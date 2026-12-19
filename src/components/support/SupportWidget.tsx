"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState, useTransition } from "react";
import { sendSupportRequest } from "@/app/support-actions";
import { OctoMark } from "@/components/Logo";
import { emailSupport } from "@/lib/support/notify";
import "./support.css";

interface Msg {
  role: "user" | "assistant";
  content: string;
  sources?: { title: string; href?: string }[];
  handoff?: boolean;
}

type View = "chat" | "contact" | "sent";

/** While Tradopus is free (early access), the person-to-person option is framed as feedback rather than "contact us". */
const KINDS = ["Idea", "Bug", "Question", "Praise"] as const;
type Kind = (typeof KINDS)[number];

const STARTERS = [
  "How do I import my trades?",
  "Can my broker sync automatically?",
  "How do R-multiples work?",
  "How do I reset my password?",
];

const GREETING: Msg = {
  role: "assistant",
  content: "Hi! I'm the Tradopus assistant. Ask me anything about the app: importing trades, the dashboard, journaling, risk rules and more.",
};

/** The help bubble at the bottom right: an AI assistant for questions about Tradopus, and a feedback form for reaching a person. */
export function SupportWidget() {
  const path = usePathname();
  const reduce = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<View>("chat");
  const [msgs, setMsgs] = useState<Msg[]>([GREETING]);
  const [draft, setDraft] = useState("");
  const [thinking, setThinking] = useState(false);
  const [who, setWho] = useState<{ name: string; email: string } | null>(null);
  const [form, setForm] = useState({ name: "", email: "", subject: "", question: "" });
  const [kind, setKind] = useState<Kind>("Idea");
  const [formError, setFormError] = useState("");
  const [sending, startSending] = useTransition();
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: reduce ? "auto" : "smooth" });
  }, [msgs, thinking, reduce]);

  useEffect(() => {
    if (open && view === "chat") inputRef.current?.focus();
  }, [open, view]);

  // Fill in the contact form for signed-in users, once.
  useEffect(() => {
    if (!open || who) return;
    fetch("/api/support/chat")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { name?: string; email?: string } | null) => {
        const w = { name: d?.name ?? "", email: d?.email ?? "" };
        setWho(w);
        setForm((f) => ({ ...f, name: f.name || w.name, email: f.email || w.email }));
      })
      .catch(() => setWho({ name: "", email: "" }));
  }, [open, who]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  async function ask(text: string) {
    const q = text.trim();
    if (!q || thinking) return;
    const next = [...msgs, { role: "user" as const, content: q }];
    setMsgs(next);
    setDraft("");
    setThinking(true);
    try {
      const res = await fetch("/api/support/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ page: path, messages: next.filter((m) => m !== GREETING).map(({ role, content }) => ({ role, content })) }),
      });
      const data = (await res.json()) as { answer?: string; handoff?: boolean; sources?: Msg["sources"] };
      setMsgs((m) => [...m, { role: "assistant", content: data.answer || "Sorry, I couldn't answer that.", handoff: data.handoff, sources: data.sources }]);
    } catch {
      setMsgs((m) => [...m, { role: "assistant", content: "I couldn't reach the help service. Send it as feedback instead and we'll reply by email.", handoff: true }]);
    } finally {
      setThinking(false);
    }
  }

  function toContact() {
    const lastQ = [...msgs].reverse().find((m) => m.role === "user")?.content ?? "";
    if (lastQ) setKind("Question");
    setForm((f) => ({
      ...f,
      subject: f.subject || lastQ.slice(0, 80),
      question: f.question || lastQ,
    }));
    setFormError("");
    setView("contact");
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setFormError("");
    startSending(async () => {
      const subject = `[${kind}] ${form.subject || form.question.slice(0, 80)}`.slice(0, 200);
      const res = await sendSupportRequest({
        ...form,
        subject,
        page: path,
        transcript: msgs.filter((m) => m !== GREETING).map(({ role, content }) => ({ role, content })),
      });
      if (res.error) {
        setFormError(res.error);
        return;
      }
      // Saved. Email support too; the question is in the support inbox even if this fails.
      if (res.id && res.id !== "demo") {
        await emailSupport({ id: res.id, name: form.name, email: form.email, subject, question: form.question, page: path, priority: res.priority, category: res.category });
      }
      setView("sent");
    });
  }

  function restart() {
    setMsgs([GREETING]);
    setForm((f) => ({ ...f, subject: "", question: "" }));
    setView("chat");
  }

  const asked = msgs.length > 1;

  return (
    <div className="sup">
      <AnimatePresence>
        {open && (
          <motion.section
            className="sup-panel"
            role="dialog"
            aria-label="Tradopus help"
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.97 }}
            transition={{ type: "spring", stiffness: 420, damping: 34 }}
          >
            <header className="sup-head">
              <span className="sup-avatar"><OctoMark size={22} color="#fff" eyes="var(--brand-solid)" /></span>
              <div style={{ flex: 1 }}>
                <div className="sup-title">Tradopus help</div>
                <div className="sup-status">{view === "chat" ? "AI assistant · answers right away" : "Feedback · we read every message"}</div>
              </div>
              {view !== "chat" && (
                <button type="button" className="sup-x" onClick={() => setView("chat")} aria-label="Back to the assistant">
                  <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                </button>
              )}
              <button type="button" className="sup-x" onClick={() => { setOpen(false); buttonRef.current?.focus(); }} aria-label="Close help">
                <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
              </button>
            </header>

            {view === "chat" && (
              <>
                <div className="sup-list" ref={listRef} aria-live="polite">
                  {msgs.map((m, i) => (
                    <div key={i} className={`sup-msg ${m.role}`}>
                      <div className="sup-bubble">{m.content}</div>
                      {m.sources && m.sources.some((s) => s.href) && (
                        <div className="sup-sources">
                          {m.sources.filter((s) => s.href).map((s) => (
                            <Link key={s.title} href={s.href!} className="sup-src" onClick={() => setOpen(false)}>{s.title} →</Link>
                          ))}
                        </div>
                      )}
                      {m.handoff && (
                        <button type="button" className="btn sm sup-handoff" onClick={toContact}>Send as feedback</button>
                      )}
                    </div>
                  ))}
                  {thinking && (
                    <div className="sup-msg assistant">
                      <div className="sup-bubble sup-typing" aria-label="Thinking"><span /><span /><span /></div>
                    </div>
                  )}
                  {!asked && (
                    <div className="sup-starters">
                      {STARTERS.map((s) => (
                        <button key={s} type="button" className="sup-chip" onClick={() => ask(s)}>{s}</button>
                      ))}
                    </div>
                  )}
                </div>
                <form className="sup-compose" onSubmit={(e) => { e.preventDefault(); ask(draft); }}>
                  <textarea
                    ref={inputRef}
                    className="sup-input"
                    rows={1}
                    maxLength={1000}
                    placeholder="Ask about Tradopus…"
                    aria-label="Your question"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        ask(draft);
                      }
                    }}
                  />
                  <button type="submit" className="sup-send" disabled={!draft.trim() || thinking} aria-label="Send">
                    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12l16-8-6 16-2-7-8-1z" fill="currentColor" /></svg>
                  </button>
                </form>
                <div className="sup-foot">
                  {asked ? "Didn't find what you need?" : "Tradopus is free while we build it."}{" "}
                  <button type="button" className="sup-link" onClick={toContact}>Send feedback</button>
                </div>
              </>
            )}

            {view === "contact" && (
              <form className="sup-form" onSubmit={submit}>
                <p className="sup-lead">Tradopus is free during early access, and your feedback shapes what comes next. Tell us what works, what&apos;s broken or what you&apos;d like. We reply by email.</p>
                <div className="sup-kinds" role="group" aria-label="Type of feedback">
                  {KINDS.map((k) => (
                    <button key={k} type="button" className="sup-chip" aria-pressed={kind === k} onClick={() => setKind(k)}>{k}</button>
                  ))}
                </div>
                <div className="sup-row">
                  <label>
                    <span>Name</span>
                    <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoComplete="name" maxLength={120} />
                  </label>
                  <label>
                    <span>Email</span>
                    <input className="input" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} autoComplete="email" maxLength={320} />
                  </label>
                </div>
                <label>
                  <span>Subject</span>
                  <input className="input" value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} maxLength={200} placeholder="In a few words" />
                </label>
                <label>
                  <span>Your feedback</span>
                  <textarea className="input" required rows={5} value={form.question} onChange={(e) => setForm({ ...form, question: e.target.value })} maxLength={5000} placeholder="The more detail the better. For an import problem, name your platform and the export you used." />
                </label>
                {formError && <p className="sup-error" role="alert">{formError}</p>}
                <button className="btn" type="submit" disabled={sending}>{sending ? "Sending…" : "Send feedback"}</button>
                {asked && <p className="sup-note">Your chat with the assistant is included so you don&apos;t have to repeat yourself.</p>}
              </form>
            )}

            {view === "sent" && (
              <div className="sup-sent">
                <div className="sup-check" aria-hidden="true">
                  <svg width="28" height="28" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
                </div>
                <h3>Thanks for the feedback</h3>
                <p>We read every message and reply to <strong>{form.email}</strong> when there&apos;s something to answer. Keep an eye on your spam folder just in case.</p>
                <button type="button" className="btn ghost" onClick={restart}>Ask something else</button>
              </div>
            )}
          </motion.section>
        )}
      </AnimatePresence>

      <motion.button
        ref={buttonRef}
        type="button"
        className="sup-fab"
        aria-label={open ? "Close help" : "Help and support"}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        whileHover={reduce ? undefined : { scale: 1.06 }}
        whileTap={reduce ? undefined : { scale: 0.94 }}
      >
        <AnimatePresence mode="wait" initial={false}>
          {open ? (
            <motion.svg key="x" width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" initial={{ rotate: -90, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }} exit={{ rotate: 90, opacity: 0 }}>
              <path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
            </motion.svg>
          ) : (
            <motion.svg key="q" width="26" height="26" viewBox="0 0 24 24" aria-hidden="true" initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.6, opacity: 0 }}>
              <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.2 3.6c-.5.4-1.3.1-1.3-.6V16A2.5 2.5 0 0 1 4 13.5z" fill="currentColor" />
              <path d="M10 8.2a2 2 0 1 1 2.6 1.9c-.4.1-.6.5-.6.9v.4" fill="none" stroke="var(--brand-solid)" strokeWidth="1.7" strokeLinecap="round" />
              <circle cx="12" cy="13.2" r="1" fill="var(--brand-solid)" />
            </motion.svg>
          )}
        </AnimatePresence>
      </motion.button>
    </div>
  );
}
