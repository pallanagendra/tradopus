import type { Metadata } from "next";
import Link from "next/link";
import { Breakdown } from "@/components/Breakdown";
import { DisciplineMeter } from "@/components/DisciplineMeter";
import { ExcursionFill } from "@/components/ExcursionFill";
import { ExcursionScatter } from "@/components/ExcursionScatter";
import { InsightCards } from "@/components/InsightCards";
import { applyFilters, getAllTrades, getPlaybooks, readFilters, requireViewer } from "@/lib/data";
import { money, pct, rangeLabel } from "@/lib/format";
import { excursionSummary } from "@/lib/trading/excursion";
import { buildInsights, disciplineByDay } from "@/lib/trading/insights";
import { followedPlan } from "@/lib/trading/risk";
import { byClose, groupStats } from "@/lib/trading/stats";
import { TitleRow } from "../Toolbar";

export const metadata: Metadata = { title: "Insights" };

const r2 = (v: number | null) => (v == null ? "–" : `${v.toFixed(2)}R`);
const CONF = ["", "1 · Unsure", "2 · Doubtful", "3 · Neutral", "4 · Confident", "5 · Very confident"];

export default async function InsightsPage({ searchParams }: PageProps<"/insights">) {
  const [all, playbooks, viewer] = await Promise.all([getAllTrades(), getPlaybooks(), requireViewer()]);
  const sp = await searchParams;
  const list = applyFilters(all, readFilters(sp));
  const qs = new URLSearchParams(Object.entries(sp).flatMap(([k, v]) => (["account", "symbol", "month"].includes(k) && typeof v === "string" ? [[k, v]] : []))).toString();
  if (!list.length) {
    return (
      <TitleRow all={all}>
        <h1>Insights</h1>
        <p className="sub">{all.length ? "No trades in this view." : "Import your trades and Tradopus will point out your leaks and strengths in plain words, with what each one is worth."}</p>
        {!all.length && <p style={{ marginTop: 20 }}><Link className="btn" href="/import">Import trades</Link></p>}
      </TitleRow>
    );
  }
  const pbs = new Map(playbooks.map((p) => [p.name, p]));
  const items = buildInsights(list, playbooks);
  const sorted = byClose(list);
  const leaks = items.filter((i) => i.tone === "bad").reduce((a, i) => a + Math.min(0, i.impact), 0);

  const felt = groupStats(list, (t) => t.emotions ?? []).sort((a, b) => b[1].net - a[1].net);
  const conf = groupStats(list, (t) => (t.confidence ? CONF[t.confidence] : null)).sort((a, b) => (a[0] < b[0] ? -1 : 1));
  const plan = groupStats(list, (t) => {
    const p = t.followedPlan ?? followedPlan(t, pbs);
    return p == null ? null : p ? "Followed the plan" : "Broke the plan";
  });
  const mindsetLogged = list.filter((t) => t.emotions?.length || t.confidence).length;

  const ex = excursionSummary(list);
  const missingEx = all.filter((t) => t.maePoints == null && t.entryPrice != null && t.exitPrice != null).length;

  return (
    <>
      <TitleRow all={all}>
        <h1>Insights</h1>
        <p className="sub">
          {items.length ? `${items.length} findings` : "No findings yet"} from {list.length} trades, {rangeLabel(sorted[0].closedAt, sorted[sorted.length - 1].closedAt)}, biggest money first.
          {leaks < 0 && <> Red cards are leaks costing you money, green cards are strengths to lean on.</>}
        </p>
      </TitleRow>

      {items.length ? (
        <InsightCards items={items} qs={qs} />
      ) : (
        <p className="sub" style={{ marginTop: 20 }}>Findings need at least five trades in a group to say anything. Add setups, mistakes and your mindset to trades to unlock more.</p>
      )}

      <section className="ins-sec">
        <h2>Mindset</h2>
        <p className="sub">How you felt going in, how sure you were, and whether you followed your plan. Log it on each trade&apos;s page, under Mindset.</p>
        <div className="grid2" style={{ marginTop: 18 }}>
          <section className="panel">
            <h2>Discipline meter</h2>
            <DisciplineMeter days={disciplineByDay(list, pbs)} />
          </section>
          <section className="panel">
            <h2>By feeling</h2>
            <Breakdown groups={felt} empty={mindsetLogged ? "No feelings logged in this view." : "Log how you felt on a few trades to see this."} />
          </section>
        </div>
        <div className="grid2b">
          <section className="panel">
            <h2>By confidence before entry</h2>
            <Breakdown groups={conf} empty="Rate your confidence 1 to 5 on trades to see this." />
          </section>
          <section className="panel">
            <h2>Plan followed or broken</h2>
            <Breakdown groups={plan} empty="Answer “Did you follow your plan?” on trades, or tick playbook rules, to see this." />
          </section>
        </div>
      </section>

      <section className="ins-sec">
        <h2>Exits: MAE and MFE</h2>
        <p className="sub">
          MAE is the furthest a trade went against you while open. MFE is the furthest it went in your favour. Together they show whether your stops are too tight or too
          loose, and how much of each move you keep. Read from 1- and 5-minute chart bars, so treat them as close, not exact.
        </p>
        {ex.counted < 3 ? (
          <p className="sub" style={{ marginTop: 14 }}>
            {ex.counted ? `Only ${ex.counted} trades have MAE/MFE so far.` : "No trades have MAE/MFE yet."} It is worked out when you open a trade&apos;s chart, or press the button below for recent trades.
            Older trades need their bars uploaded on the trade&apos;s chart.
          </p>
        ) : (
          <>
            <div className="kpis">
              <div className="kpi"><div className="l">Winners kept</div><div className="fig">{ex.winnerCapture == null ? "–" : pct(ex.winnerCapture)}</div><div className="s">of their best open profit</div></div>
              <div className="kpi"><div className="l">Left on the table</div><div className="fig neg">{money(-ex.leftOnTable)}</div><div className="s">winners&apos; MFE not kept</div></div>
              <div className="kpi"><div className="l">Heat on winners</div><div className="fig">{r2(ex.winnerHeatR)}</div><div className="s">average MAE; worst {r2(ex.maxWinnerHeatR)}</div></div>
              <div className="kpi"><div className="l">Losers&apos; best point</div><div className="fig">{r2(ex.loserMfeR)}</div><div className="s">average MFE before losing</div></div>
              <div className="kpi"><div className="l">Losers once up 1R</div><div className={`fig ${ex.losersOnceUp1R ? "neg" : ""}`}>{ex.losersOnceUp1R}</div><div className="s">a break-even stop saves these</div></div>
            </div>
            <section className="panel" style={{ marginTop: 28 }}>
              <h2>How far each trade went against you, and how it ended</h2>
              <ExcursionScatter trades={list} />
              <p className="sub" style={{ fontSize: 13 }}>
                Green dots are winners, red are losers; tap one to open the trade. If most winners sit left of a line and losers run past it, a stop at that line keeps the winners
                and cuts the losers sooner. {ex.counted} of {list.length} trades have MAE/MFE.
              </p>
            </section>
          </>
        )}
        <ExcursionFill missing={missingEx} demo={viewer.demo} />
      </section>
    </>
  );
}
