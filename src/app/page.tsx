import Link from "next/link";
import { Logo } from "@/components/Logo";
import { FORMATS } from "@/lib/trading/importers";
import { isDemo } from "@/lib/supabase/env";
import { money, pct, pf } from "@/lib/format";
import { sampleTrades } from "@/lib/trading/sample";
import { computeStats } from "@/lib/trading/stats";

const FEATURES: [string, string][] = [
  ["Import from your platform", "Drop in a CSV from Tradovate, NinjaTrader, Rithmic, TopstepX, Interactive Brokers, thinkorswim, Webull or TradeStation. Fills are rebuilt into round trips, and re-imports skip what is already there."],
  ["See the numbers that matter", "Net P&L after fees, win rate, profit factor, expectancy, drawdown, and a calendar of every trading day."],
  ["Find your edge, and your leaks", "Tag each trade with its setup, a grade and any mistakes. Tradopus shows what each setup earns and what each mistake costs."],
];

export default function Home() {
  const sample = sampleTrades();
  const ss = computeStats(sample);
  const mistakeCost = sample.filter((t) => t.mistakes.length).reduce((a, t) => a + t.pnl, 0);
  const platforms = [...new Set(FORMATS.filter((f) => !f.id.startsWith("generic")).map((f) => f.name.replace(/ (Performance|Fills \/ Orders|Trades|Executions)$/, "").replace(/ 8$/, "")))];
  return (
    <>
      <header className="band" style={{ paddingBlock: 16 }}>
        <div className="wrap topbar">
          <Logo />
          <nav style={{ display: "flex", gap: 10 }}>
            <Link className="btn ghost" href={isDemo ? "/dashboard" : "/login"}>Sign in</Link>
            <Link className="btn" href={isDemo ? "/dashboard" : "/login?mode=signup"}>Start your journal</Link>
          </nav>
        </div>
      </header>
      <main>
        <section className="band" style={{ background: "radial-gradient(120% 90% at 100% 0%, #3d82ff 0%, var(--brand-solid) 38%, var(--brand-deep) 100%)", color: "#fff", paddingBlock: "clamp(48px, 8vw, 110px)" }}>
          <div className="wrap" style={{ display: "grid", gap: 24, gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 420px), 1fr))", alignItems: "end" }}>
            <div>
              <h1 style={{ fontSize: "clamp(40px, 6vw, 72px)", margin: 0 }}>See your edge. Master your trades.</h1>
              <p style={{ fontSize: 19, maxWidth: "34ch", marginTop: 18 }}>
                Tradopus turns your broker exports into a trading journal and performance analytics that show which setups pay and which habits cost you.
              </p>
              <p style={{ marginTop: 26, display: "flex", gap: 10, flexWrap: "wrap" }}>
                <Link className="btn" href={isDemo ? "/dashboard" : "/login?mode=signup"} style={{ background: "#fff", color: "var(--brand-deep)" }}>Start your journal</Link>
                <Link className="btn" href="/dashboard" style={{ background: "transparent", color: "#fff", border: "1px solid rgba(255,255,255,.6)" }}>See the dashboard</Link>
              </p>
            </div>
            <dl style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0,1fr))", gap: 0, margin: 0, borderTop: "1px solid rgba(255,255,255,.6)" }}>
              {[["Profit factor", pf(ss.profitFactor)], ["Win rate", pct(ss.winRate)], ["Mistakes cost", money(mistakeCost)]].map(([k, v]) => (
                <div key={k} style={{ padding: "12px 12px 0 0" }}>
                  <dt style={{ fontSize: 13, opacity: 0.88 }}>{k}</dt>
                  <dd className="fig" style={{ margin: 0, color: "#fff" }}>{v}</dd>
                </div>
              ))}
              <p style={{ gridColumn: "1 / -1", fontSize: 13, opacity: 0.88, margin: "8px 0 0" }}>From the sample journal.</p>
            </dl>
          </div>
        </section>
        <section className="band">
          <div className="wrap" style={{ display: "grid", gap: 28, gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 260px), 1fr))" }}>
            {FEATURES.map(([t, d]) => (
              <div key={t} className="panel">
                <h2>{t}</h2>
                <p className="sub">{d}</p>
              </div>
            ))}
          </div>
        </section>
        <section className="band" style={{ background: "var(--mist)" }}>
          <div className="wrap">
            <h2>Works with the platforms you trade on</h2>
            <p style={{ display: "flex", flexWrap: "wrap", gap: 8, margin: 0 }}>
              {platforms.map((p) => <span key={p} className="chip" style={{ background: "var(--bg)", fontSize: 15, padding: "6px 12px" }}>{p}</span>)}
              <span className="chip" style={{ background: "var(--bg)", fontSize: 15, padding: "6px 12px" }}>Any CSV with entries and exits</span>
            </p>
          </div>
        </section>
      </main>
      <footer className="band" style={{ borderTop: "1px solid var(--line)" }}>
        <div className="wrap topbar sub" style={{ fontSize: 14 }}>
          <span>© 2026 Tradopus</span>
          <span>Trading involves risk. Tradopus is a journal, not financial advice.</span>
        </div>
      </footer>
    </>
  );
}
