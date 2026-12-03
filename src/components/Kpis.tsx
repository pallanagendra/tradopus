import { money, pct, pf, pnlClass } from "@/lib/format";
import type { Stats } from "@/lib/trading/stats";

export function Kpis({ s }: { s: Stats }) {
  return (
    <div className="kpis">
      <div className={`kpi hero${s.net < 0 ? " loss" : ""}`}>
        <div className="l">Net P&amp;L</div>
        <div className="fig">{money(s.net)}</div>
        <div className="s">after ${Math.round(s.fees).toLocaleString("en-US")} fees</div>
      </div>
      <div className="kpi">
        <div className="l">Win rate</div>
        <div className="fig">{pct(s.winRate)}</div>
        <div className="s">{s.wins} won, {s.losses} lost</div>
      </div>
      <div className="kpi">
        <div className="l">Profit factor</div>
        <div className="fig">{pf(s.profitFactor)}</div>
        <div className="s">gross won ÷ gross lost</div>
      </div>
      <div className="kpi">
        <div className="l">Expectancy</div>
        <div className={`fig ${pnlClass(s.expectancy)}`}>{money(s.expectancy)}</div>
        <div className="s">per trade</div>
      </div>
      <div className="kpi">
        <div className="l">Avg win / loss</div>
        <div className="fig">${Math.round(s.avgWin)} / ${Math.round(s.avgLoss)}</div>
        <div className="s">ratio {s.avgLoss ? (s.avgWin / s.avgLoss).toFixed(2) : "–"}</div>
      </div>
      <div className="kpi">
        <div className="l">Max drawdown</div>
        <div className="fig neg">{money(s.maxDrawdown)}</div>
        <div className="s">{s.greenDays} of {s.days} days green</div>
      </div>
    </div>
  );
}
