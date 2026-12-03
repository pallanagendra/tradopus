import type { Metadata } from "next";
import Link from "next/link";
import { Breakdown } from "@/components/Breakdown";
import { EquityCurve } from "@/components/EquityCurve";
import { Kpis } from "@/components/Kpis";
import { MonthCalendar } from "@/components/MonthCalendar";
import { applyFilters, getAllTrades, readFilters } from "@/lib/data";
import { money, rangeLabel } from "@/lib/format";
import { byClose, computeStats, dailyPnl, equityCurve, groupStats } from "@/lib/trading/stats";
import { TitleRow } from "../Toolbar";

export const metadata: Metadata = { title: "Dashboard" };

export default async function Dashboard({ searchParams }: PageProps<"/dashboard">) {
  const all = await getAllTrades();
  const filters = readFilters(await searchParams);
  const list = applyFilters(all, { ...filters, day: undefined, q: undefined });

  if (!all.length) {
    return (
      <div>
        <h1>Welcome to Tradopus</h1>
        <p className="sub">Import a CSV from your platform to see your P&amp;L, win rate, calendar and what each setup and mistake is worth.</p>
        <p style={{ marginTop: 20 }}><Link className="btn green" href="/import">Import trades</Link></p>
      </div>
    );
  }
  if (!list.length) {
    return (
      <TitleRow all={all}>
        <h1>No trades in this view</h1>
        <p className="sub">Change the filters to see more.</p>
      </TitleRow>
    );
  }

  const s = computeStats(list);
  const sorted = byClose(list);
  const setups = groupStats(list, (t) => t.setup).sort((a, b) => b[1].net - a[1].net);
  const mistakes = groupStats(list, (t) => t.mistakes).sort((a, b) => a[1].net - b[1].net);
  const mistakeNet = list.filter((t) => t.mistakes.length).reduce((a, t) => a + t.pnl, 0);
  const best = setups[0];
  const days = Object.fromEntries(dailyPnl(list));
  const title = `${s.net >= 0 ? "Up" : "Down"} ${money(Math.abs(s.net)).replace(/^[+−]/, "")} across ${s.n} trade${s.n === 1 ? "" : "s"}`;

  return (
    <>
      <TitleRow all={all}>
        <h1>{title}</h1>
        <p className="sub">
          {rangeLabel(sorted[0].closedAt, sorted[sorted.length - 1].closedAt)}.
          {best ? ` Best setup: ${best[0]} at ${money(best[1].net)}.` : ""}
          {mistakeNet < 0 ? ` Trades tagged with a mistake netted ${money(mistakeNet)}.` : ""}
        </p>
      </TitleRow>
      <Kpis s={s} />
      <div className="grid2">
        <section className="panel">
          <h2>Equity curve, cumulative net P&amp;L by trade</h2>
          <EquityCurve points={equityCurve(list)} />
        </section>
        <section className="panel">
          <MonthCalendar days={days} initialMonth={sorted[sorted.length - 1].closedAt.slice(0, 7)} />
        </section>
      </div>
      <div className="grid2b">
        <section className="panel">
          <h2>P&amp;L by setup</h2>
          <Breakdown groups={setups} empty="Tag trades with a setup to compare them here." />
        </section>
        <section className="panel">
          <h2>What mistakes cost</h2>
          <Breakdown groups={mistakes} empty="No mistakes tagged in this view." />
        </section>
      </div>
    </>
  );
}
