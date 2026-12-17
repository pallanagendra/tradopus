import type { Metadata } from "next";
import Link from "next/link";
import { DayCard } from "@/components/journal/DayCard";
import { applyFilters, getAllTrades, getDayNotes, readFilters } from "@/lib/data";
import { money, pnlClass } from "@/lib/format";
import { journalDays } from "@/lib/trading/journal";
import { TitleRow } from "../Toolbar";

export const metadata: Metadata = { title: "Daily journal" };

const SHOW = [
  ["", "All days"],
  ["green", "Green"],
  ["red", "Red"],
  ["notes", "With notes"],
  ["nonotes", "Needs a note"],
] as const;
const PAGE = 10;

export default async function JournalPage({ searchParams }: PageProps<"/journal">) {
  const sp = await searchParams;
  const one = (k: string) => {
    const v = sp[k];
    return (Array.isArray(v) ? v[0] : v) || "";
  };
  const [all, notes] = await Promise.all([getAllTrades(), getDayNotes()]);
  const list = applyFilters(all, { ...readFilters(sp), day: undefined, q: undefined });
  const every = journalDays(list);
  const show = SHOW.some(([k]) => k === one("show")) ? one("show") : "";
  const days = every.filter((d) =>
    show === "green" ? d.stats.net > 0 : show === "red" ? d.stats.net < 0 : show === "notes" ? Boolean(notes[d.day]) : show === "nonotes" ? !notes[d.day] : true,
  );
  const limit = Math.max(PAGE, Math.min(1000, Number(one("days")) || PAGE));
  const shown = days.slice(0, limit);
  const green = every.filter((d) => d.stats.net > 0).length;
  const withNotes = every.filter((d) => notes[d.day]).length;
  const net = every.reduce((a, d) => a + d.stats.net, 0);

  const href = (patch: Record<string, string>) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) if (typeof v === "string" && v) q.set(k, v);
    for (const [k, v] of Object.entries(patch)) {
      if (v) q.set(k, v);
      else q.delete(k);
    }
    return `/journal${q.size ? `?${q}` : ""}`;
  };

  if (!all.length) {
    return (
      <div>
        <h1>Daily journal</h1>
        <p className="sub">Import your trades and every trading day shows up here with its P&amp;L curve, stats and a place for your notes.</p>
        <p style={{ marginTop: 20 }}><Link className="btn green" href="/import">Import trades</Link></p>
      </div>
    );
  }

  return (
    <>
      <TitleRow all={all}>
        <h1>Daily journal</h1>
        <p className="sub">
          {every.length} trading day{every.length === 1 ? "" : "s"}, {green} green, net <span className={pnlClass(net)}>{money(net, 2)}</span>.{" "}
          {withNotes ? `${withNotes} with notes.` : "Add a note to each day to remember what you saw and how you traded it."}
        </p>
      </TitleRow>

      <nav className="jfilter" aria-label="Which days">
        {SHOW.map(([k, label]) => (
          <Link key={k} href={href({ show: k, days: "" })} className="toggle" aria-current={show === k ? "page" : undefined}>
            {label}
          </Link>
        ))}
      </nav>

      {shown.length ? (
        <div className="jdays">
          {shown.map((d, i) => (
            <DayCard key={d.day} d={d} note={notes[d.day] ?? ""} open={i === 0} index={i} />
          ))}
        </div>
      ) : (
        <p className="empty">No days match. Try another filter.</p>
      )}

      {days.length > shown.length && (
        <p style={{ textAlign: "center", marginTop: 24 }}>
          <Link className="btn ghost" href={href({ days: String(limit + PAGE) })} scroll={false}>
            Show {Math.min(PAGE, days.length - shown.length)} more days
          </Link>
          <span className="sub" style={{ display: "block", marginTop: 8, marginInline: "auto" }}>Showing {shown.length} of {days.length}</span>
        </p>
      )}
    </>
  );
}
