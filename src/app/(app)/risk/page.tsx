import type { Metadata } from "next";
import Link from "next/link";
import { DailyRiskChart } from "@/components/DailyRiskChart";
import { getAccounts, getAllTrades, requireViewer } from "@/lib/data";
import { money, pnlClass, shortDate } from "@/lib/format";
import { hasRules, rMultiple, rStats, riskReport } from "@/lib/trading/risk";
import { RulesForm } from "./RulesForm";

export const metadata: Metadata = { title: "Risk" };

const r2 = (v: number) => `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(2)}R`;

export default async function RiskPage({ searchParams }: PageProps<"/risk">) {
  const [all, accounts, viewer] = await Promise.all([getAllTrades(), getAccounts(), requireViewer()]);
  const sp = await searchParams;
  if (!accounts.length) {
    return (
      <>
        <h1>Risk</h1>
        <p className="sub">Import trades into an account first. Then set your own risk rules here and Tradopus checks every day against them.</p>
      </>
    );
  }
  // Without a pick, open the account with the most trades: onboarding makes an empty "Main account" that sorts first.
  const count = (id: string) => all.filter((t) => t.accountId === id).length;
  const busiest = accounts.reduce((best, a) => (count(a.id) > count(best.id) ? a : best), accounts[0]);
  const acct = accounts.find((a) => a.id === sp.account) ?? busiest;
  const trades = all.filter((t) => t.accountId === acct.id);
  const rep = riskReport(trades, acct);
  const r = rStats(trades);
  const worstR = trades
    .map((t) => [t, rMultiple(t)] as const)
    .filter(([, x]) => x != null && x < -1.1)
    .sort((a, b) => a[1]! - b[1]!)
    .slice(0, 8);
  const ruled = hasRules(acct);
  const flagged = rep.days.filter((d) => d.overDailyLimit || d.overSize || d.overRisk > 0).reverse();
  const limitLoss = rep.days.filter((d) => d.overDailyLimit).reduce((a, d) => a + d.pnl, 0);

  let headline = r.counted ? `Average ${r2(r.avgR)} per trade` : "Add stops to see risk in R";
  if (ruled && rep.daysOverLimit) headline = `${rep.daysOverLimit} day${rep.daysOverLimit === 1 ? "" : "s"} past your daily loss limit`;
  else if (ruled && trades.length && !flagged.length) headline = "Every day stayed inside your rules";

  return (
    <>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 16, justifyContent: "space-between", alignItems: "flex-start" }}>
        <div style={{ flex: "1 1 420px" }}>
          <h1>{headline}</h1>
          <p className="sub">
            {acct.name}, {trades.length} trades over {rep.days.length} days.
            {rep.daysOverLimit > 0 && <> Those days netted <span className={pnlClass(limitLoss)}>{money(limitLoss)}</span>.</>}
            {rep.tradesAfterLimit > 0 && <> {rep.tradesAfterLimit} trade{rep.tradesAfterLimit === 1 ? " was" : "s were"} taken after the limit was already hit.</>}
          </p>
        </div>
        {accounts.length > 1 && (
          <nav style={{ display: "flex", gap: 6, flexWrap: "wrap" }} aria-label="Accounts">
            {accounts.map((a) => (
              <Link key={a.id} href={`/risk?account=${a.id}`} className={a.id === acct.id ? "btn" : "btn ghost"}>{a.name}</Link>
            ))}
          </nav>
        )}
      </div>

      <div className="kpis">
        <div className={`kpi hero${r.totalR < 0 ? " loss" : ""}`}>
          <div className="l">Total R</div>
          <div className="fig">{r.counted ? r2(r.totalR) : "–"}</div>
          <div className="s">{r.counted} of {trades.length} trades have a stop</div>
        </div>
        <div className="kpi"><div className="l">Average R</div><div className={`fig ${pnlClass(r.avgR)}`}>{r.counted ? r2(r.avgR) : "–"}</div><div className="s">per trade</div></div>
        <div className="kpi"><div className="l">Losses past 1R</div><div className={`fig ${r.oversizedLosses ? "neg" : ""}`}>{r.oversizedLosses}</div><div className="s">stop moved, slipped or missing</div></div>
        <div className="kpi"><div className="l">Days past loss limit</div><div className={`fig ${rep.daysOverLimit ? "neg" : ""}`}>{acct.dailyLossLimit ? rep.daysOverLimit : "–"}</div><div className="s">{acct.dailyLossLimit ? `limit $${acct.dailyLossLimit}` : "no limit set"}</div></div>
        <div className="kpi"><div className="l">Trades over max risk</div><div className={`fig ${rep.tradesOverRisk ? "neg" : ""}`}>{acct.maxRiskPerTrade ? rep.tradesOverRisk : "–"}</div><div className="s">{acct.maxRiskPerTrade ? `above $${acct.maxRiskPerTrade}` : "no limit set"}</div></div>
        <div className="kpi"><div className="l">Days over max size</div><div className={`fig ${rep.daysOverSize ? "neg" : ""}`}>{acct.maxContracts ? rep.daysOverSize : "–"}</div><div className="s">{acct.maxContracts ? `above ${acct.maxContracts} contracts` : "no limit set"}</div></div>
      </div>

      {rep.days.length > 0 && (
        <div className="grid2">
          <section className="panel">
            <h2>Daily P&amp;L against your loss limit</h2>
            <DailyRiskChart days={rep.days.map((d) => ({ day: d.day, pnl: d.pnl, worst: d.worst, over: d.overDailyLimit }))} limit={acct.dailyLossLimit} />
            <p className="sub" style={{ fontSize: 13 }}>Bars are each day&apos;s net P&amp;L; the dark tick is the day&apos;s lowest point after a closed trade. Days past the limit are solid red.</p>
          </section>
          <section className="panel">
            <h2>Days that broke a rule</h2>
            {!ruled ? (
              <p className="sub">Set your rules below to check each day against them.</p>
            ) : flagged.length === 0 ? (
              <p className="sub">None. Every day stayed inside your rules.</p>
            ) : (
              <div className="rows">
                {flagged.map((d) => (
                  <Link key={d.day} href={`/trades?day=${d.day}`} className="row" style={{ gridTemplateColumns: "4.5em minmax(0,1fr) 5.6em", textDecoration: "none" }}>
                    <span>{shortDate(d.day)}</span>
                    <span>{[d.overDailyLimit && (d.afterLimit ? `loss limit, ${d.afterLimit} more after` : "loss limit"), d.overRisk && `${d.overRisk} over max risk`, d.overSize && `${d.maxContracts} contracts`].filter(Boolean).join(", ")}</span>
                    <span className={`n ${pnlClass(d.pnl)}`}>{money(d.pnl)}</span>
                  </Link>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      <div className="grid2b">
        <section className="panel">
          <h2>Your risk rules</h2>
          <RulesForm account={acct} demo={viewer.demo} />
        </section>
        <section className="panel">
          <h2>Losses bigger than the risk planned</h2>
          {r.counted === 0 ? (
            <p className="sub">Add the initial stop on your trades to see R-multiples here.</p>
          ) : worstR.length === 0 ? (
            <p className="sub">No loss went past 1R. Stops were respected.</p>
          ) : (
            <div className="rows">
              {worstR.map(([t, x]) => (
                <Link key={t.id} href={`/trades/${t.id}`} className="row" style={{ gridTemplateColumns: "4.5em minmax(0,1fr) 5em 5.6em", textDecoration: "none" }}>
                  <span>{shortDate(t.closedAt)}</span>
                  <span>{t.symbol}{t.setup ? `, ${t.setup}` : ""}</span>
                  <span className="n neg">{r2(x!)}</span>
                  <span className="n neg">{money(t.pnl)}</span>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>
    </>
  );
}
