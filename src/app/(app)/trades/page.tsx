import type { Metadata } from "next";
import Link from "next/link";
import { TradesTable } from "@/components/TradesTable";
import { applyFilters, getAllTrades, readFilters } from "@/lib/data";
import { money, pct, pnlClass } from "@/lib/format";
import { byClose, computeStats } from "@/lib/trading/stats";
import { TitleRow } from "../Toolbar";

export const metadata: Metadata = { title: "Trades" };

export default async function TradesPage({ searchParams }: PageProps<"/trades">) {
  const all = await getAllTrades();
  const sp = await searchParams;
  const f = readFilters(sp);
  const list = byClose(applyFilters(all, f)).reverse();
  const s = computeStats(list);
  const clearDay = new URLSearchParams(Object.entries(sp).flatMap(([k, v]) => (k === "day" || v == null ? [] : [[k, String(v)]])));
  return (
    <>
      <TitleRow all={all}>
        <h1>Trades</h1>
        <p className="sub">
          {s.n} trades, net <span className={pnlClass(s.net)}>{money(s.net, 2)}</span>, win rate {pct(s.winRate)}. Open a trade to add its setup,
          grade, mistakes and notes.
        </p>
      </TitleRow>
      <form style={{ display: "flex", flexWrap: "wrap", gap: 8, margin: "16px 0" }} action="/trades">
        {Object.entries(sp).map(([k, v]) => (k === "q" || v == null ? null : <input key={k} type="hidden" name={k} value={String(v)} />))}
        <input className="input" style={{ flex: "1 1 240px" }} name="q" type="search" defaultValue={f.q ?? ""} placeholder="Search symbol, setup, tag, mistake or note" aria-label="Search trades" />
        <button className="btn ghost" type="submit">Search</button>
        {f.day && <Link className="btn ghost" href={`/trades${clearDay.size ? `?${clearDay}` : ""}`}>Showing {f.day} ✕</Link>}
      </form>
      <TradesTable trades={list} />
    </>
  );
}
