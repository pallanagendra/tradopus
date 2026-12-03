import type { Metadata } from "next";
import { getAllTrades, getPlaybooks, requireViewer } from "@/lib/data";
import { money, pct, pnlClass } from "@/lib/format";
import { followedPlan, rStats } from "@/lib/trading/risk";
import { computeStats } from "@/lib/trading/stats";
import type { Trade } from "@/lib/trading/types";
import { PlaybookEditor } from "./PlaybookEditor";

export const metadata: Metadata = { title: "Playbooks" };

const r2 = (v: number) => `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(2)}R`;

export default async function PlaybooksPage() {
  const [all, playbooks, viewer] = await Promise.all([getAllTrades(), getPlaybooks(), requireViewer()]);
  const map = new Map(playbooks.map((p) => [p.name, p]));
  const untracked = [...new Set(all.map((t) => t.setup).filter((s): s is string => !!s && !map.has(s)))].sort();

  const rows = playbooks.map((pb) => {
    const ts = all.filter((t) => t.setup === pb.name);
    const s = computeStats(ts);
    const r = rStats(ts);
    const judged = ts.map((t) => [t, followedPlan(t, map)] as [Trade, boolean | null]).filter(([, f]) => f != null);
    const kept = judged.filter(([, f]) => f).map(([t]) => t);
    const broke = judged.filter(([, f]) => !f).map(([t]) => t);
    const ruleHits = pb.rules.map((rule) => ({ rule, share: ts.length ? ts.filter((t) => t.rulesFollowed.includes(rule)).length / ts.length : 0 }));
    return { pb, s, r, kept: computeStats(kept), broke: computeStats(broke), judged: judged.length, ruleHits };
  });
  const keptAll = rows.reduce((a, x) => a + x.kept.net, 0);
  const brokeAll = rows.reduce((a, x) => a + x.broke.net, 0);

  return (
    <>
      <h1>Playbooks</h1>
      <p className="sub">
        A playbook is a setup you trade on purpose, with the rules that make it valid. Tick the rules you followed on each trade and Tradopus shows
        what following the plan is worth.
        {rows.some((x) => x.judged) && (
          <> Trades that followed every rule netted <span className={pnlClass(keptAll)}>{money(keptAll)}</span>; trades that skipped one netted{" "}
            <span className={pnlClass(brokeAll)}>{money(brokeAll)}</span>.</>
        )}
      </p>

      <div className="grid2b">
        {rows.map(({ pb, s, r, kept, broke, judged, ruleHits }) => (
          <section className="panel" key={pb.id}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "baseline", flexWrap: "wrap" }}>
              <h2 style={{ margin: 0 }}>{pb.name}</h2>
              <span className={`fig ${pnlClass(s.net)}`} style={{ fontSize: 24 }}>{money(s.net)}</span>
            </div>
            {pb.description && <p className="sub" style={{ marginTop: 4 }}>{pb.description}</p>}
            <div className="kpis" style={{ marginTop: 12, gridTemplateColumns: "repeat(4, minmax(0, 1fr))" }}>
              <div className="kpi"><div className="l">Trades</div><div className="fig" style={{ fontSize: 22 }}>{s.n}</div></div>
              <div className="kpi"><div className="l">Win rate</div><div className="fig" style={{ fontSize: 22 }}>{pct(s.winRate)}</div></div>
              <div className="kpi"><div className="l">Avg R</div><div className={`fig ${pnlClass(r.avgR)}`} style={{ fontSize: 22 }}>{r.counted ? r2(r.avgR) : "–"}</div></div>
              <div className="kpi"><div className="l">Followed plan</div><div className="fig" style={{ fontSize: 22 }}>{judged ? pct(kept.n / judged) : "–"}</div></div>
            </div>
            {judged > 0 && (
              <p style={{ fontSize: 14, margin: "10px 0" }}>
                Followed every rule: {kept.n} trades, <span className={pnlClass(kept.net)}>{money(kept.net)}</span>, {pct(kept.winRate)} won. Skipped a rule: {broke.n} trades,{" "}
                <span className={pnlClass(broke.net)}>{money(broke.net)}</span>, {pct(broke.winRate)} won.
              </p>
            )}
            <div className="rows" style={{ marginTop: 8 }}>
              {ruleHits.map(({ rule, share }) => (
                <div key={rule} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 7em 3em", gap: 10, alignItems: "center", fontSize: 14, padding: "6px 0", borderBottom: "1px solid var(--line)" }}>
                  <span>{rule}</span>
                  <span style={{ height: 8, background: "var(--mist)", borderRadius: 4, position: "relative" }}>
                    <i style={{ position: "absolute", inset: 0, width: `${share * 100}%`, background: "var(--ink)", borderRadius: 4 }} />
                  </span>
                  <span style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{pct(share)}</span>
                </div>
              ))}
            </div>
            <PlaybookEditor playbook={pb} demo={viewer.demo} />
          </section>
        ))}
        <section className="panel">
          <h2>New playbook</h2>
          {untracked.length > 0 && (
            <p className="sub" style={{ fontSize: 14 }}>Setups in your trades without a playbook: {untracked.join(", ")}. Use the same name to link them.</p>
          )}
          <PlaybookEditor demo={viewer.demo} startOpen />
        </section>
      </div>
    </>
  );
}
