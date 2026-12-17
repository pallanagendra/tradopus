import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { Breakdown } from "@/components/Breakdown";
import { DailyBars } from "@/components/DailyBars";
import { DashboardGrid, type Widget } from "@/components/DashboardGrid";
import { EdgeRadar } from "@/components/EdgeRadar";
import { EquityCurve } from "@/components/EquityCurve";
import { Kpis } from "@/components/Kpis";
import { MonthCalendar } from "@/components/MonthCalendar";
import { RecentTrades } from "@/components/RecentTrades";
import { HIDDEN_COOKIE } from "@/lib/dashboardPrefs";
import { applyFilters, getAllTrades, getPlaybooks, readFilters } from "@/lib/data";
import { money, rangeLabel } from "@/lib/format";
import { WEEKDAYS, dailyDetail, edgeScore, hourOf, streaks, weekdayOf } from "@/lib/trading/dashboard";
import { followedPlan, rStats } from "@/lib/trading/risk";
import { byClose, computeStats, equityCurve, groupStats } from "@/lib/trading/stats";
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
  const days = dailyDetail(list);
  const playbooks = new Map((await getPlaybooks()).map((p) => [p.name, p]));
  const judged = list.filter((t) => followedPlan(t, playbooks) != null);
  const keptNet = judged.filter((t) => followedPlan(t, playbooks)).reduce((a, t) => a + t.pnl, 0);
  const brokeNet = judged.filter((t) => !followedPlan(t, playbooks)).reduce((a, t) => a + t.pnl, 0);
  const rs = rStats(list);
  const title = `${s.net >= 0 ? "Up" : "Down"} ${money(Math.abs(s.net)).replace(/^[+−]/, "")} across ${s.n} trade${s.n === 1 ? "" : "s"}`;

  const edge = edgeScore(s);
  const weekdays = groupStats(list, weekdayOf).sort((a, b) => WEEKDAYS.indexOf(a[0]) - WEEKDAYS.indexOf(b[0]));
  const hours = groupStats(list, hourOf).sort((a, b) => (a[0] < b[0] ? -1 : 1));
  const hidden = ((await cookies()).get(HIDDEN_COOKIE)?.value ?? "").split(",").filter(Boolean);

  const widgets: Widget[] = [
    { id: "stats", title: "Key stats", span: 12, node: <Kpis s={s} st={streaks(list)} rs={rs} /> },
    {
      id: "calendar",
      pair: "edge",
      title: "P&L calendar",
      span: 8,
      node: (
        <section className="panel">
          <MonthCalendar days={days} initialMonth={sorted[sorted.length - 1].closedAt.slice(0, 7)} />
        </section>
      ),
    },
    {
      id: "edge",
      pair: "calendar",
      title: "Edge score",
      span: 4,
      node: (
        <section className="panel">
          <h2>Edge score</h2>
          <EdgeRadar {...edge} />
        </section>
      ),
    },
    {
      id: "equity",
      pair: "daily",
      title: "Equity curve",
      span: 7,
      node: (
        <section className="panel">
          <h2>Equity curve, cumulative net P&amp;L by trade</h2>
          <EquityCurve points={equityCurve(list)} />
        </section>
      ),
    },
    {
      id: "daily",
      pair: "equity",
      title: "Daily net P&L",
      span: 5,
      node: (
        <section className="panel">
          <h2>Net P&amp;L by day</h2>
          <DailyBars days={Object.entries(days).sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([day, v]) => ({ day, pnl: v.pnl }))} />
        </section>
      ),
    },
    {
      id: "weekday",
      pair: "hour",
      title: "P&L by weekday",
      span: 6,
      node: (
        <section className="panel">
          <h2>P&amp;L by weekday</h2>
          <Breakdown groups={weekdays} />
        </section>
      ),
    },
    {
      id: "hour",
      pair: "weekday",
      title: "P&L by entry hour",
      span: 6,
      node: (
        <section className="panel">
          <h2>P&amp;L by entry hour</h2>
          <Breakdown groups={hours} />
        </section>
      ),
    },
    {
      id: "setups",
      pair: "mistakes",
      title: "P&L by setup",
      span: 6,
      node: (
        <section className="panel">
          <h2>P&amp;L by setup</h2>
          <Breakdown groups={setups} empty="Tag trades with a setup to compare them here." />
        </section>
      ),
    },
    {
      id: "mistakes",
      pair: "setups",
      title: "What mistakes cost",
      span: 6,
      node: (
        <section className="panel">
          <h2>What mistakes cost</h2>
          <Breakdown groups={mistakes} empty="No mistakes tagged in this view." />
        </section>
      ),
    },
    {
      id: "recent",
      title: "Recent trades",
      span: 12,
      node: (
        <section className="panel">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
            <h2>Recent trades</h2>
            <Link href="/trades" className="sub" style={{ fontSize: 14 }}>All trades</Link>
          </div>
          <RecentTrades trades={sorted.slice(-9).reverse()} />
        </section>
      ),
    },
  ];

  return (
    <>
      <TitleRow all={all}>
        <h1>{title}</h1>
        <p className="sub">
          {rangeLabel(sorted[0].closedAt, sorted[sorted.length - 1].closedAt)}.
          {best ? ` Best setup: ${best[0]} at ${money(best[1].net)}.` : ""}
          {mistakeNet < 0 ? ` Trades tagged with a mistake netted ${money(mistakeNet)}.` : ""}
          {judged.length ? ` Following your playbook rules: ${money(keptNet)}; breaking one: ${money(brokeNet)}.` : ""}
          {rs.counted ? ` Average ${rs.avgR >= 0 ? "+" : "−"}${Math.abs(rs.avgR).toFixed(2)}R per trade with a stop.` : ""}
        </p>
      </TitleRow>
      <DashboardGrid widgets={widgets} initialHidden={hidden} />
    </>
  );
}
