"use client";

import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import { bulkEditTrades, deleteTrades, setReviewed } from "@/app/actions";
import { MONTHS, money } from "@/lib/format";

/** One trade as the trade view shows it, with its derived numbers worked out on the server. */
export interface TradeRow {
  id: string;
  symbol: string;
  side: "long" | "short";
  qty: number;
  entry: number | null;
  exit: number | null;
  openedAt: string;
  closedAt: string;
  pnl: number;
  fees: number;
  status: "win" | "loss" | "be";
  /** Dollars at risk from the stop or planned risk. */
  risk: number | null;
  /** Net P&L as a fraction of the position's notional value. */
  roi: number | null;
  r: number | null;
  /** Seconds held. */
  held: number;
  setup: string | null;
  mistakes: string[];
  tags: string[];
  grade: string | null;
  note: boolean;
  reviewed: boolean;
}

type Key =
  | "date" | "time" | "symbol" | "side" | "qty" | "pnl" | "status" | "risk" | "roi" | "r"
  | "entry" | "exit" | "setup" | "mistakes" | "tags" | "grade" | "held" | "fees" | "closed";

interface Col {
  key: Key;
  label: string;
  num?: boolean;
  on: boolean;
  sort?: (t: TradeRow) => number | string;
  cell: (t: TradeRow) => ReactNode;
}

const COLS_KEY = "tp_trade_cols";
const PER_PAGE_KEY = "tp_trade_per_page";
const PER_PAGE = [25, 50, 100];

const dash = <span className="nil">–</span>;
const usd = (v: number) => money(v, 2).replace(/^\+/, "");
const date = (iso: string) => `${MONTHS[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}, ${iso.slice(0, 4)}`;
const sign = (v: number) => (v > 0 ? "pos" : v < 0 ? "neg" : "");
function held(sec: number) {
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60),
    s = sec % 60;
  if (m < 60) return s ? `${m}m ${s}s` : `${m}m`;
  const h = Math.floor(m / 60);
  return m % 60 ? `${h}h ${m % 60}m` : `${h}h`;
}
const nullsLast = (v: number | null) => v ?? -Infinity;

function Tags({ list, kind }: { list: string[]; kind: "mistake" | "tag" }) {
  if (!list.length) return dash;
  return (
    <span className="tv-tags" title={list.join(", ")}>
      <span className={`chip ${kind}`}>{list[0]}</span>
      {list.length > 1 && <span className={`chip more ${kind}`}>+{list.length - 1}</span>}
    </span>
  );
}

const COLS: Col[] = [
  { key: "date", label: "Open date", on: true, sort: (t) => t.openedAt, cell: (t) => <Link className="rowlink" href={`/trades/${t.id}`}>{date(t.openedAt)}</Link> },
  { key: "symbol", label: "Symbol", on: true, sort: (t) => t.symbol, cell: (t) => <Link className="rowlink sym" href={`/trades/${t.id}`}>{t.symbol}</Link> },
  { key: "side", label: "Side", on: true, sort: (t) => t.side, cell: (t) => <span className={`chip side ${t.side}`}>{t.side === "long" ? "Long" : "Short"}</span> },
  { key: "pnl", label: "Net P&L", num: true, on: true, sort: (t) => t.pnl, cell: (t) => <b className={sign(t.pnl)}>{usd(t.pnl)}</b> },
  { key: "status", label: "Status", on: true, sort: (t) => t.pnl, cell: (t) => <span className={`status ${t.status}`}>{t.status === "be" ? "BE" : t.status}</span> },
  { key: "qty", label: "Qty", num: true, on: true, sort: (t) => t.qty, cell: (t) => t.qty },
  { key: "risk", label: "Initial risk", num: true, on: true, sort: (t) => nullsLast(t.risk), cell: (t) => (t.risk == null ? dash : usd(-t.risk)) },
  { key: "roi", label: "Net ROI", num: true, on: true, sort: (t) => nullsLast(t.roi), cell: (t) => (t.roi == null ? dash : <span className={sign(t.roi)}>{(t.roi * 100).toFixed(2)}%</span>) },
  { key: "time", label: "Open time", num: true, on: true, sort: (t) => t.openedAt.slice(11), cell: (t) => t.openedAt.slice(11, 19) },
  { key: "closed", label: "Close time", num: true, on: false, sort: (t) => t.closedAt.slice(11), cell: (t) => t.closedAt.slice(11, 19) },
  { key: "entry", label: "Entry", num: true, on: false, sort: (t) => nullsLast(t.entry), cell: (t) => t.entry ?? dash },
  { key: "exit", label: "Exit", num: true, on: false, sort: (t) => nullsLast(t.exit), cell: (t) => t.exit ?? dash },
  { key: "setup", label: "Setup", on: true, sort: (t) => t.setup ?? "~", cell: (t) => (t.setup ? <span className="chip setup">{t.setup}</span> : dash) },
  { key: "mistakes", label: "Mistakes", on: true, sort: (t) => t.mistakes.length, cell: (t) => <Tags list={t.mistakes} kind="mistake" /> },
  { key: "tags", label: "Tags", on: false, sort: (t) => t.tags.length, cell: (t) => <Tags list={t.tags} kind="tag" /> },
  { key: "grade", label: "Grade", on: false, sort: (t) => t.grade ?? "~", cell: (t) => (t.grade ? <span className="chip grade">{t.grade}</span> : dash) },
  { key: "held", label: "Duration", num: true, on: true, sort: (t) => t.held, cell: (t) => held(t.held) },
  { key: "r", label: "Realized R", num: true, on: true, sort: (t) => nullsLast(t.r), cell: (t) => (t.r == null ? dash : <span className={sign(t.r)}>{t.r >= 0 ? "" : "−"}{Math.abs(t.r).toFixed(2)}R</span>) },
  { key: "fees", label: "Fees", num: true, on: false, sort: (t) => t.fees, cell: (t) => `$${t.fees.toFixed(2)}` },
];
const DEFAULT_HIDDEN = COLS.filter((c) => !c.on).map((c) => c.key);

const VIEWS = [
  ["all", "All"],
  ["win", "Wins"],
  ["loss", "Losses"],
  ["be", "Breakeven"],
  ["todo", "Not reviewed"],
] as const;
type View = (typeof VIEWS)[number][0];

function Check({ on }: { on: boolean }) {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <circle cx="10" cy="10" r="9" />
      <motion.path d="M6 10.4l2.6 2.6L14.2 7.4" initial={false} animate={{ pathLength: on ? 1 : 0, opacity: on ? 1 : 0 }} transition={{ duration: 0.25 }} />
    </svg>
  );
}

function useClickAway(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) close();
    };
    document.addEventListener("mousedown", h);
    document.addEventListener("keydown", h);
    return () => {
      document.removeEventListener("mousedown", h);
      document.removeEventListener("keydown", h);
    };
  }, [open, close]);
  return ref;
}

const pop = {
  initial: { opacity: 0, scale: 0.96, y: -6 },
  animate: { opacity: 1, scale: 1, y: 0 },
  exit: { opacity: 0, scale: 0.96, y: -6 },
  transition: { duration: 0.15, ease: "easeOut" as const },
  style: { transformOrigin: "top right" },
};

/** The trade table: sortable columns you can show and hide, a reviewed tick per trade, bulk actions and pages. */
export function TradeView({ rows, setups, mistakes, demo, initialQuery = "" }: { rows: TradeRow[]; setups: string[]; mistakes: string[]; demo: boolean; initialQuery?: string }) {
  const [hidden, setHidden] = useState<Set<Key>>(new Set(DEFAULT_HIDDEN));
  const [perPage, setPerPage] = useState(50);
  useEffect(() => {
    try {
      const h = localStorage.getItem(COLS_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- saved choices live in this browser, so they load after the first render
      if (h != null) setHidden(new Set(h.split(",").filter((k) => COLS.some((c) => c.key === k)) as Key[]));
      const p = Number(localStorage.getItem(PER_PAGE_KEY));
      if (PER_PAGE.includes(p)) setPerPage(p);
    } catch {}
  }, []);
  const saveHidden = (next: Set<Key>) => {
    setHidden(next);
    try {
      localStorage.setItem(COLS_KEY, [...next].join(","));
    } catch {}
  };

  const [view, setView] = useState<View>("all");
  const [q, setQ] = useState(initialQuery);
  const [sort, setSort] = useState<{ key: Key; dir: 1 | -1 }>({ key: "date", dir: -1 });
  const [page, setPage] = useState(0);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [rev, setRev] = useState<Map<string, boolean>>(new Map());
  const [msg, setMsg] = useState<{ text: string; err?: boolean } | null>(null);
  const [pending, start] = useTransition();

  // Server data wins once it arrives; local overrides only bridge the wait (or stand in for saving in the demo).
  const [seen, setSeen] = useState(rows);
  if (seen !== rows) {
    setSeen(rows);
    if (!demo) setRev(new Map());
    setSel((s) => new Set([...s].filter((id) => rows.some((r) => r.id === id))));
  }
  const isRev = (t: TradeRow) => rev.get(t.id) ?? t.reviewed;

  const counts = useMemo(() => {
    const c: Record<View, number> = { all: rows.length, win: 0, loss: 0, be: 0, todo: 0 };
    for (const t of rows) {
      c[t.status]++;
      if (!(rev.get(t.id) ?? t.reviewed)) c.todo++;
    }
    return c;
  }, [rows, rev]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const col = COLS.find((c) => c.key === sort.key)!;
    return rows
      .filter((t) => (view === "all" ? true : view === "todo" ? !(rev.get(t.id) ?? t.reviewed) : t.status === view))
      .filter((t) => !needle || [t.symbol, t.side, t.setup, t.grade, ...t.tags, ...t.mistakes].join(" ").toLowerCase().includes(needle))
      .map((t, i) => [t, i] as const)
      .sort(([a, ai], [b, bi]) => {
        const x = col.sort!(a),
          y = col.sort!(b);
        return (x < y ? -1 : x > y ? 1 : ai - bi) * sort.dir;
      })
      .map(([t]) => t);
  }, [rows, view, q, sort, rev]);

  const pages = Math.max(1, Math.ceil(filtered.length / perPage));
  const pg = Math.min(page, pages - 1);
  const shown = filtered.slice(pg * perPage, pg * perPage + perPage);
  const cols = COLS.filter((c) => !hidden.has(c.key));
  const pageAll = shown.length > 0 && shown.every((t) => sel.has(t.id));
  const pageSome = shown.some((t) => sel.has(t.id));

  const run = (label: string, fn: () => Promise<{ error?: string }>, after?: () => void) =>
    start(async () => {
      setMsg(null);
      const res = await fn();
      if (res.error) setMsg({ text: res.error, err: true });
      else {
        setMsg({ text: label });
        after?.();
      }
    });

  const markReviewed = (ids: string[], on: boolean) => {
    setRev((m) => {
      const n = new Map(m);
      ids.forEach((id) => n.set(id, on));
      return n;
    });
    if (demo) {
      setMsg({ text: `${on ? "Marked" : "Unmarked"} ${ids.length} trade${ids.length === 1 ? "" : "s"} in this demo. Sign in to keep changes.` });
      return;
    }
    start(async () => {
      const res = await setReviewed(ids, on);
      if (res.error) {
        setRev((m) => {
          const n = new Map(m);
          ids.forEach((id) => n.delete(id));
          return n;
        });
        setMsg({ text: res.error, err: true });
      } else if (ids.length > 1) setMsg({ text: `Marked ${ids.length} trades ${on ? "reviewed" : "not reviewed"}.` });
    });
  };

  const sortBy = (key: Key) => {
    setSort((s) => (s.key === key ? { key, dir: s.dir === 1 ? -1 : 1 } : { key, dir: COLS.find((c) => c.key === key)!.num || key === "date" ? -1 : 1 }));
    setPage(0);
  };
  const togglePage = () =>
    setSel((s) => {
      const n = new Set(s);
      shown.forEach((t) => (pageAll ? n.delete(t.id) : n.add(t.id)));
      return n;
    });
  const toggleOne = (id: string) =>
    setSel((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  return (
    <section className="tv" aria-label="Trades">
      <div className="tv-bar">
        <nav className="tv-views" aria-label="Show">
          {VIEWS.map(([k, label]) => (
            <button
              key={k}
              className="tv-view"
              aria-pressed={view === k}
              onClick={() => {
                setView(k);
                setPage(0);
              }}
            >
              {view === k && <motion.span layoutId="tv-view-pill" className="pill" transition={{ type: "spring", stiffness: 500, damping: 38 }} />}
              <span className="lbl">
                {label} <span className="n">{counts[k]}</span>
              </span>
            </button>
          ))}
        </nav>
        <input
          className="input tv-search"
          type="search"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(0);
          }}
          placeholder="Search symbol, setup, tag or mistake"
          aria-label="Search trades"
        />
        <ColumnMenu hidden={hidden} save={saveHidden} />
        <BulkMenu
          sel={sel}
          setups={setups}
          mistakes={mistakes}
          busy={pending}
          onReviewed={(on) => markReviewed([...sel], on)}
          onSetup={(setup) => run(`Set the setup on ${sel.size} trade${sel.size === 1 ? "" : "s"}.`, () => bulkEditTrades([...sel], { setup }))}
          onMistake={(m) => run(`Added “${m}” to ${sel.size} trade${sel.size === 1 ? "" : "s"}.`, () => bulkEditTrades([...sel], { addMistake: m }))}
          onDelete={() => run(`Deleted ${sel.size} trade${sel.size === 1 ? "" : "s"}.`, () => deleteTrades([...sel]), () => setSel(new Set()))}
        />
      </div>

      <AnimatePresence>
        {(sel.size > 0 || msg) && (
          <motion.div className="tv-note" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}>
            <p className={msg?.err ? "err" : ""} aria-live="polite">
              {sel.size > 0 && (
                <>
                  <b>{sel.size} selected.</b>{" "}
                  {pageAll && sel.size < filtered.length && (
                    <button className="linkish" onClick={() => setSel(new Set(filtered.map((t) => t.id)))}>Select all {filtered.length} trades</button>
                  )}{" "}
                  <button className="linkish" onClick={() => setSel(new Set())}>Clear</button>{" "}
                </>
              )}
              {pending ? "Saving…" : msg?.text}
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      {filtered.length === 0 ? (
        <p className="empty">No trades match. Try another filter.</p>
      ) : (
        <>
          <div className="tv-scroll">
            <table className="tv-table">
              <thead>
                <tr>
                  <th className="sel">
                    <input
                      type="checkbox"
                      aria-label="Select all trades on this page"
                      checked={pageAll}
                      ref={(el) => {
                        if (el) el.indeterminate = pageSome && !pageAll;
                      }}
                      onChange={togglePage}
                    />
                  </th>
                  <th className="rv">Reviewed</th>
                  {cols.map((c) => (
                    <th key={c.key} className={c.num ? "n" : ""} aria-sort={sort.key === c.key ? (sort.dir === 1 ? "ascending" : "descending") : undefined}>
                      <button onClick={() => sortBy(c.key)}>
                        {c.label}
                        <span className="arr" aria-hidden="true">{sort.key === c.key ? (sort.dir === 1 ? "↑" : "↓") : "↕"}</span>
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shown.map((t) => (
                  <tr key={t.id} className={sel.has(t.id) ? "on" : undefined}>
                    <td className="sel">
                      <input type="checkbox" aria-label={`Select ${t.symbol} ${date(t.openedAt)} ${t.openedAt.slice(11, 16)}`} checked={sel.has(t.id)} onChange={() => toggleOne(t.id)} />
                    </td>
                    <td className="rv">
                      <button className={`tick${isRev(t) ? " on" : ""}`} aria-pressed={isRev(t)} aria-label={`Reviewed: ${t.symbol} ${date(t.openedAt)} ${t.openedAt.slice(11, 16)}`} onClick={() => markReviewed([t.id], !isRev(t))}>
                        <Check on={isRev(t)} />
                      </button>
                    </td>
                    {cols.map((c) => (
                      <td key={c.key} className={c.num ? "n" : undefined}>{c.cell(t)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="tv-cards">
            {shown.map((t) => (
              <li key={t.id} className={sel.has(t.id) ? "on" : undefined}>
                <input type="checkbox" aria-label={`Select ${t.symbol} ${date(t.openedAt)} ${t.openedAt.slice(11, 16)}`} checked={sel.has(t.id)} onChange={() => toggleOne(t.id)} />
                <Link href={`/trades/${t.id}`} className="tv-card">
                  <span className="top">
                    <b className="sym">{t.symbol}</b>
                    <span className={`chip side ${t.side}`}>{t.side === "long" ? "Long" : "Short"} {t.qty}</span>
                    <b className={`pnl ${sign(t.pnl)}`}>{usd(t.pnl)}</b>
                  </span>
                  <span className="sub2">
                    {date(t.openedAt)} · {t.openedAt.slice(11, 16)} · {held(t.held)}
                    {t.r != null && <> · <span className={sign(t.r)}>{t.r >= 0 ? "" : "−"}{Math.abs(t.r).toFixed(2)}R</span></>}
                  </span>
                  {(t.setup || t.mistakes.length > 0) && (
                    <span className="tags">
                      {t.setup && <span className="chip setup">{t.setup}</span>}
                      {t.mistakes.map((m) => <span key={m} className="chip mistake">{m}</span>)}
                    </span>
                  )}
                </Link>
                <button className={`tick${isRev(t) ? " on" : ""}`} aria-pressed={isRev(t)} aria-label={`Reviewed: ${t.symbol} ${date(t.openedAt)} ${t.openedAt.slice(11, 16)}`} onClick={() => markReviewed([t.id], !isRev(t))}>
                  <Check on={isRev(t)} />
                </button>
              </li>
            ))}
          </ul>

          <div className="tv-foot">
            <label>
              Trades per page
              <select
                className="select"
                value={perPage}
                onChange={(e) => {
                  const p = Number(e.target.value);
                  setPerPage(p);
                  setPage(0);
                  try {
                    localStorage.setItem(PER_PAGE_KEY, String(p));
                  } catch {}
                }}
              >
                {PER_PAGE.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </label>
            <span className="sub">
              {pg * perPage + 1}–{pg * perPage + shown.length} of {filtered.length} trade{filtered.length === 1 ? "" : "s"}
            </span>
            <span className="pager">
              <label>
                Page
                <select className="select" value={pg} onChange={(e) => setPage(Number(e.target.value))}>
                  {Array.from({ length: pages }, (_, i) => <option key={i} value={i}>{i + 1}</option>)}
                </select>
                of {pages}
              </label>
              <button className="btn ghost sm" aria-label="Previous page" disabled={pg === 0} onClick={() => setPage(pg - 1)}>‹</button>
              <button className="btn ghost sm" aria-label="Next page" disabled={pg >= pages - 1} onClick={() => setPage(pg + 1)}>›</button>
            </span>
          </div>
        </>
      )}
    </section>
  );
}

function ColumnMenu({ hidden, save }: { hidden: Set<Key>; save: (h: Set<Key>) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useClickAway(open, () => setOpen(false));
  return (
    <div className="menu" ref={ref}>
      <button className="btn ghost icon" aria-label="Columns" title="Columns" aria-expanded={open} aria-haspopup="true" onClick={() => setOpen((o) => !o)}>
        <svg viewBox="0 0 20 20" aria-hidden="true" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
          <path d="M4 5h12M4 10h12M4 15h12" />
          <circle cx="7" cy="5" r="1.8" fill="var(--panel)" />
          <circle cx="13" cy="10" r="1.8" fill="var(--panel)" />
          <circle cx="9" cy="15" r="1.8" fill="var(--panel)" />
        </svg>
        <span className="hide-sm">Columns</span>
      </button>
      <AnimatePresence>
        {open && (
          <motion.div className="menu-pop tv-cols" role="group" aria-label="Columns" {...pop}>
            <p className="sub" style={{ fontSize: 13, margin: "2px 8px 6px" }}>Choose the columns to show. Kept in this browser.</p>
            {COLS.map((c) => (
              <div key={c.key} className="menu-item">
                <label>
                  <input
                    type="checkbox"
                    checked={!hidden.has(c.key)}
                    onChange={() => {
                      const n = new Set(hidden);
                      if (n.has(c.key)) n.delete(c.key);
                      else n.add(c.key);
                      save(n);
                    }}
                  />
                  {c.label}
                </label>
              </div>
            ))}
            <button className="btn ghost" style={{ width: "100%", marginTop: 8 }} onClick={() => save(new Set(DEFAULT_HIDDEN))}>
              Reset columns
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function BulkMenu(props: {
  sel: Set<string>;
  setups: string[];
  mistakes: string[];
  busy: boolean;
  onReviewed: (on: boolean) => void;
  onSetup: (s: string | null) => void;
  onMistake: (m: string) => void;
  onDelete: () => void;
}) {
  const { sel, setups, mistakes, busy } = props;
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"root" | "setup" | "mistake" | "delete">("root");
  const [text, setText] = useState("");
  const close = () => {
    setOpen(false);
    setMode("root");
    setText("");
  };
  const ref = useClickAway(open, close);
  const n = sel.size;
  const done = (f: () => void) => () => {
    f();
    close();
  };
  return (
    <div className="menu" ref={ref}>
      <button className="btn ghost" aria-expanded={open} aria-haspopup="true" disabled={!n || busy} onClick={() => (open ? close() : setOpen(true))}>
        Bulk actions{n ? ` (${n})` : ""} <span aria-hidden="true">▾</span>
      </button>
      <AnimatePresence>
        {open && (
          <motion.div className="menu-pop tv-bulk" role="menu" aria-label="Bulk actions" {...pop}>
            {mode === "root" && (
              <>
                <button role="menuitem" onClick={done(() => props.onReviewed(true))}>Mark reviewed</button>
                <button role="menuitem" onClick={done(() => props.onReviewed(false))}>Mark not reviewed</button>
                <button role="menuitem" onClick={() => setMode("setup")}>Set setup…</button>
                <button role="menuitem" onClick={() => setMode("mistake")}>Add mistake…</button>
                <hr />
                <button role="menuitem" className="danger" onClick={() => setMode("delete")}>Delete {n} trade{n === 1 ? "" : "s"}…</button>
              </>
            )}
            {mode === "setup" && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  props.onSetup(text.trim() || null);
                  close();
                }}
              >
                <label className="label" style={{ marginTop: 4 }}>
                  Setup for {n} trade{n === 1 ? "" : "s"}
                  <input className="input" list="tv-setups" autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder="Leave empty to clear" />
                </label>
                <datalist id="tv-setups">{setups.map((s) => <option key={s} value={s} />)}</datalist>
                <div className="row2">
                  <button type="button" className="btn ghost sm" onClick={() => setMode("root")}>Back</button>
                  <button className="btn sm">Apply</button>
                </div>
              </form>
            )}
            {mode === "mistake" && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!text.trim()) return;
                  props.onMistake(text.trim());
                  close();
                }}
              >
                <label className="label" style={{ marginTop: 4 }}>
                  Add a mistake to {n} trade{n === 1 ? "" : "s"}
                  <input className="input" list="tv-mistakes" autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder="e.g. Chased entry" />
                </label>
                <datalist id="tv-mistakes">{mistakes.map((s) => <option key={s} value={s} />)}</datalist>
                <div className="row2">
                  <button type="button" className="btn ghost sm" onClick={() => setMode("root")}>Back</button>
                  <button className="btn sm" disabled={!text.trim()}>Add</button>
                </div>
              </form>
            )}
            {mode === "delete" && (
              <div>
                <p style={{ margin: "6px 8px 10px", fontSize: 14 }}>
                  Delete {n} trade{n === 1 ? "" : "s"} for good? Their notes and tags go too.
                </p>
                <div className="row2">
                  <button className="btn ghost sm" onClick={() => setMode("root")}>Cancel</button>
                  <button className="btn danger sm" onClick={done(props.onDelete)}>Delete</button>
                </div>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
