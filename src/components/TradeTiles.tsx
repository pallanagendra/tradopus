import { money } from "@/lib/format";
import { byClose, type Stats } from "@/lib/trading/stats";
import type { Trade } from "@/lib/trading/types";
import { PfRing, WinGauge } from "./Kpis";
import { Ticker } from "./Ticker";

/** Area sparkline of cumulative net P&L, one point per trade. Drawn in a 100 x 40 box that stretches to fit. */
function Spark({ list }: { list: Trade[] }) {
  const pts = [0];
  for (const t of byClose(list)) pts.push(pts[pts.length - 1] + t.pnl);
  const lo = Math.min(...pts),
    hi = Math.max(...pts);
  const X = (i: number) => (i / (pts.length - 1 || 1)) * 100;
  const Y = (v: number) => 38 - ((v - lo) / (hi - lo || 1)) * 34;
  const line = pts.map((v, i) => `${X(i).toFixed(2)},${Y(v).toFixed(2)}`).join(" L");
  const up = pts[pts.length - 1] >= 0;
  const id = up ? "spark-up" : "spark-down";
  return (
    <svg className="tspark" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={up ? "var(--up)" : "var(--down)"} stopOpacity="0.32" />
          <stop offset="1" stopColor={up ? "var(--up)" : "var(--down)"} stopOpacity="0" />
        </linearGradient>
      </defs>
      {lo < 0 && hi > 0 && <line x1="0" x2="100" y1={Y(0)} y2={Y(0)} className="zero" />}
      <path d={`M0,40 L${line} L100,40 Z`} fill={`url(#${id})`} />
      <path className="ln" d={`M${line}`} stroke={up ? "var(--up)" : "var(--down)"} vectorEffect="non-scaling-stroke" pathLength={1} />
    </svg>
  );
}

/** The four headline tiles above the trade table. */
export function TradeTiles({ s, list }: { s: Stats; list: Trade[] }) {
  const flat = s.n - s.wins - s.losses;
  const big = Math.max(s.avgWin, s.avgLoss, 1);
  return (
    <div className="ttiles">
      <div className="ttile spark">
        <div className="l">
          Net cumulative P&amp;L <span className="cnt">{s.n}</span>
        </div>
        <div className={`fig ${s.net > 0 ? "pos" : s.net < 0 ? "neg" : ""}`}><Ticker value={s.net} /></div>
        <Spark list={list} />
      </div>
      <div className="ttile">
        <div>
          <div className="l">Profit factor</div>
          <div className="fig"><Ticker value={s.profitFactor} format="pf" /></div>
          <div className="s">{money(s.grossWin)} won, {money(-s.grossLoss)} lost</div>
        </div>
        <PfRing won={s.grossWin} lost={s.grossLoss} />
      </div>
      <div className="ttile">
        <div>
          <div className="l">Trade win %</div>
          <div className="fig"><Ticker value={s.winRate} format="pct" /></div>
          <div className="s">of {s.n} trade{s.n === 1 ? "" : "s"}</div>
        </div>
        <div className="tgauge">
          <WinGauge wins={s.wins} flat={flat} losses={s.losses} />
          <div className="wlc">
            <span className="w" title="Wins">{s.wins}</span>
            <span className="f" title="Breakeven">{flat}</span>
            <span className="x" title="Losses">{s.losses}</span>
          </div>
        </div>
      </div>
      <div className="ttile col">
        <div className="l">Avg win / loss trade</div>
        <div className="fig">{s.avgLoss ? <Ticker value={s.avgWin / s.avgLoss} format="ratio" /> : "–"}</div>
        <div className="wlbar" aria-hidden="true">
          <i className="grow-x" style={{ flexGrow: s.avgWin / big, background: "var(--up)" }} />
          <i className="grow-x" style={{ flexGrow: s.avgLoss / big, background: "var(--down)", transformOrigin: "right" }} />
        </div>
        <div className="wl">
          <span className="pos">{money(s.avgWin)}</span>
          <span className="neg">{money(-s.avgLoss)}</span>
        </div>
      </div>
    </div>
  );
}
