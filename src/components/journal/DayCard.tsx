"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { saveDayNote } from "@/app/actions";
import { money, pct, pf, pnlClass } from "@/lib/format";
import { NOTE_TEMPLATE, holdTime, longDay, type JournalDay } from "@/lib/trading/journal";
import { rMultiple } from "@/lib/trading/risk";
import { IntradayCurve } from "./IntradayCurve";

const tm = (iso: string) => iso.slice(11, 19);
const price = (v: number | null) => (v == null ? "–" : v.toLocaleString("en-US", { maximumFractionDigits: 4 }));

export function DayCard({ d, note, open: openAtStart, index }: { d: JournalDay; note: string; open: boolean; index: number }) {
  const [open, setOpen] = useState(openAtStart);
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(note);
  const [saved, setSaved] = useState(note);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const still = useReducedMotion();
  const s = d.stats;
  const panelId = `day-${d.day}`;

  const save = () =>
    start(async () => {
      setError(null);
      const res = await saveDayNote(d.day, text);
      if (res.error) return setError(res.error);
      setSaved(text);
      setEditing(false);
      router.refresh();
    });

  const expand = still ? {} : { initial: { height: 0, opacity: 0 }, animate: { height: "auto", opacity: 1 }, exit: { height: 0, opacity: 0 }, transition: { duration: 0.28, ease: [0.16, 1, 0.3, 1] as const } };

  return (
    <motion.article
      className={`jday ${s.net > 0 ? "green" : s.net < 0 ? "red" : ""}`}
      initial={still ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: Math.min(index, 6) * 0.05, ease: [0.16, 1, 0.3, 1] }}
    >
      <header className="jday-head">
        <button className="jday-toggle" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen(!open)}>
          <motion.svg viewBox="0 0 16 16" width="16" height="16" animate={{ rotate: open ? 90 : 0 }} transition={{ duration: 0.2 }} aria-hidden="true">
            <path d="M6 3.5 10.5 8 6 12.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </motion.svg>
          <span className="jday-date">{longDay(d.day)}</span>
        </button>
        <span className={`jday-net ${pnlClass(s.net)}`}>
          <span className="l">Net P&amp;L</span> {money(s.net, 2)}
        </span>
        <span className="jday-actions">
          <button className={`btn ghost sm ${saved ? "has-note" : ""}`} onClick={() => setEditing(!editing)} aria-expanded={editing}>
            <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M3 13h2.5L12.8 5.7a1.4 1.4 0 0 0 0-2L12.3 3.2a1.4 1.4 0 0 0-2 0L3 10.5V13Z" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" /></svg>
            {saved ? "Edit note" : "Add note"}
          </button>
          <Link className="btn ghost sm" href={`/trades?day=${d.day}`} prefetch={false}>Trades</Link>
        </span>
      </header>

      <div className="jday-body">
        <IntradayCurve start={d.trades[0].openedAt < d.curve[0].at ? d.trades[0].openedAt : d.curve[0].at} points={d.curve} />
        <dl className="jstats">
          <div><dt>Trades</dt><dd>{s.n}</dd></div>
          <div><dt>Winners</dt><dd className={s.wins ? "pos" : ""}>{s.wins}</dd></div>
          <div><dt>Gross P&amp;L</dt><dd className={pnlClass(d.gross)}>{money(d.gross, 2)}</dd></div>
          <div><dt>Fees</dt><dd>{money(-s.fees, 2).replace("+", "")}</dd></div>
          <div><dt>Win rate</dt><dd>{pct(s.winRate)}</dd></div>
          <div><dt>Losers</dt><dd className={s.losses ? "neg" : ""}>{s.losses}</dd></div>
          <div><dt>Volume</dt><dd>{d.volume.toLocaleString("en-US")}</dd></div>
          <div><dt>Profit factor</dt><dd>{s.grossLoss || s.grossWin ? pf(s.profitFactor) : "–"}</dd></div>
        </dl>
      </div>

      <AnimatePresence initial={false}>
        {editing ? (
          <motion.div key="edit" className="jnote-wrap" {...expand}>
            <div className="jnote edit">
              <label className="label" htmlFor={`note-${d.day}`} style={{ marginTop: 0 }}>Notes for {longDay(d.day)}</label>
              <textarea
                id={`note-${d.day}`}
                className="input"
                rows={7}
                value={text}
                autoFocus
                placeholder="How did the day go? What was the plan, what did you stick to, what will you change tomorrow?"
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) save();
                  if (e.key === "Escape") { setText(saved); setEditing(false); }
                }}
              />
              <div className="jnote-bar">
                {!text.trim() && <button className="btn ghost sm" type="button" onClick={() => setText(NOTE_TEMPLATE)}>Use a template</button>}
                <span style={{ flex: 1 }} />
                <button className="btn ghost sm" type="button" onClick={() => { setText(saved); setEditing(false); setError(null); }}>Cancel</button>
                <button className="btn sm" type="button" onClick={save} disabled={pending || text === saved}>{pending ? "Saving…" : "Save note"}</button>
              </div>
              {error && <p className="note err" role="alert">{error}</p>}
            </div>
          </motion.div>
        ) : saved ? (
          <motion.div key="view" className="jnote-wrap" {...expand}>
            <button className="jnote view" onClick={() => setEditing(true)} title="Edit note">{saved}</button>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div key="trades" id={panelId} className="jtrades-wrap" {...expand}>
            <div className="scroll jtrades">
              <table className="ledger stack">
                <thead>
                  <tr>
                    <th>Opened</th>
                    <th>Symbol</th>
                    <th>Side</th>
                    <th className="n">Qty</th>
                    <th className="n">Entry</th>
                    <th className="n">Exit</th>
                    <th className="n">Net P&amp;L</th>
                    <th className="n">R</th>
                    <th>Held</th>
                    <th>Setup and tags</th>
                  </tr>
                </thead>
                <tbody>
                  {d.trades.map((t) => {
                    const r = rMultiple(t);
                    return (
                      <tr key={t.id}>
                        <td data-l="Opened"><Link className="rowlink" href={`/trades/${t.id}`}>{tm(t.openedAt)}</Link></td>
                        <td data-l="Symbol"><Link className="rowlink" href={`/trades/${t.id}`}><b>{t.symbol}</b></Link></td>
                        <td data-l="Side"><span className={`side ${t.side}`}>{t.side}</span></td>
                        <td className="n" data-l="Qty">{t.qty}</td>
                        <td className="n" data-l="Entry">{price(t.entryPrice)}</td>
                        <td className="n" data-l="Exit">{price(t.exitPrice)}</td>
                        <td className={`n ${pnlClass(t.pnl)}`} data-l="Net P&L">{money(t.pnl, 2)}</td>
                        <td className={`n ${r == null ? "" : pnlClass(r)}`} data-l="R">{r == null ? "–" : `${r >= 0 ? "+" : "−"}${Math.abs(r).toFixed(1)}R`}</td>
                        <td data-l="Held" style={{ whiteSpace: "nowrap" }}>{holdTime(t)}</td>
                        <td data-l="Setup and tags">
                          <span className="jtags">
                            {t.setup && <span className="chip setup">{t.setup}</span>}
                            {t.tags.map((x) => <span key={x} className="chip">{x}</span>)}
                            {t.mistakes.map((x) => <span key={x} className="chip mistake">{x}</span>)}
                            {t.grade && <span className="chip grade">{t.grade}</span>}
                            {!t.setup && !t.tags.length && !t.mistakes.length && !t.grade && <Link href={`/trades/${t.id}`} className="jtag-add">Tag it</Link>}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.article>
  );
}
