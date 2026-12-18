import { pnlClass, val, type Unit } from "@/lib/format";
import type { Streak, Streaks } from "@/lib/trading/dashboard";
import type { RStats } from "@/lib/trading/risk";
import type { Stats } from "@/lib/trading/stats";
import { Ticker } from "./Ticker";

/** Point on a half circle centred at (50, 50), radius 40; f=0 is the left end, f=1 the right. */
const arcPt = (f: number) => {
  const a = Math.PI * (1 - f);
  return `${(50 + 40 * Math.cos(a)).toFixed(2)} ${(50 - 40 * Math.sin(a)).toFixed(2)}`;
};
const arc = (from: number, to: number) => `M ${arcPt(from)} A 40 40 0 0 1 ${arcPt(to)}`;

/** Half-circle gauge split into wins, flat trades and losses. */
export function WinGauge({ wins, flat, losses }: { wins: number; flat: number; losses: number }) {
  const total = wins + flat + losses || 1;
  const a = wins / total,
    b = (wins + flat) / total;
  const gap = 0.012;
  return (
    <svg className="gauge" viewBox="0 0 100 56" aria-hidden="true">
      <path d={arc(0, 1)} stroke="var(--line)" />
      {a > 0 && <path className="draw" pathLength={1} d={arc(0, Math.max(0, a - (flat || losses ? gap : 0)))} stroke="var(--up)" />}
      {b > a && <path className="draw" pathLength={1} d={arc(a + gap, Math.max(a + gap, b - (losses ? gap : 0)))} stroke="var(--mute)" style={{ animationDelay: "0.25s" }} />}
      {b < 1 && <path className="draw" pathLength={1} d={arc(Math.min(1, b + gap), 1)} stroke="var(--down)" style={{ animationDelay: "0.4s" }} />}
    </svg>
  );
}

/** Ring split between gross won and gross lost. */
export function PfRing({ won, lost }: { won: number; lost: number }) {
  const f = won + lost ? won / (won + lost) : 0;
  return (
    <svg className="pf-ring" viewBox="0 0 40 40" aria-hidden="true">
      <circle cx="20" cy="20" r="15" stroke="var(--down)" />
      <circle className="grow-arc" cx="20" cy="20" r="15" stroke="var(--up)" pathLength={1} strokeDasharray={`${f.toFixed(4)} 1`} transform="rotate(-90 20 20)" style={{ ["--f" as string]: f }} />
    </svg>
  );
}

function StreakPill({ label, s }: { label: string; s: Streak }) {
  return (
    <div className="streak">
      <span className={`sb ${s.kind ?? "flat"}`}>{s.length}</span>
      <span>
        {s.length === 1 ? label.replace(/s$/, "") : label}
        <br />
        <span className="s">{s.kind === "win" ? "winning" : s.kind === "loss" ? "losing" : "flat"}</span>
      </span>
    </div>
  );
}

/** Headline stats, each with a small picture of what the number means. */
export function Kpis({ s, st, rs, unit = "usd", note }: { s: Stats; st: Streaks; rs: RStats; unit?: Unit; note?: string }) {
  const flat = s.n - s.wins - s.losses;
  const big = Math.max(s.avgWin, s.avgLoss, 1);
  return (
    <div className="kpis">
      <div className={`kpi hero${s.net < 0 ? " loss" : ""}`}>
        <div className="l">
          Net P&amp;L <span className="badge">{s.n}</span>
        </div>
        <div className="fig"><Ticker value={s.net} unit={unit} /></div>
        <div className="s">{note ?? `after $${Math.round(s.fees).toLocaleString("en-US")} fees`}</div>
      </div>
      <div className="kpi">
        <div className="l">Win rate</div>
        <div className="kv">
          <div className="fig"><Ticker value={s.winRate} format="pct" /></div>
          <WinGauge wins={s.wins} flat={flat} losses={s.losses} />
        </div>
        <div className="wl">
          <span className="pos">{s.wins} won</span>
          {flat > 0 && <span>{flat} flat</span>}
          <span className="neg">{s.losses} lost</span>
        </div>
      </div>
      <div className="kpi">
        <div className="l">Profit factor</div>
        <div className="kv">
          <div className="fig"><Ticker value={s.profitFactor} format="pf" /></div>
          <PfRing won={s.grossWin} lost={s.grossLoss} />
        </div>
        <div className="s">gross won ÷ gross lost</div>
      </div>
      <div className="kpi">
        <div className="l">Avg win / loss</div>
        <div className="fig">{s.avgLoss ? <Ticker value={s.avgWin / s.avgLoss} format="ratio" /> : "–"}</div>
        <div className="split" aria-hidden="true">
          <i className="grow-x" style={{ width: `${(s.avgWin / big) * 50}%`, background: "var(--up)", transformOrigin: "right" }} />
          <i className="grow-x" style={{ width: `${(s.avgLoss / big) * 50}%`, background: "var(--down)", transformOrigin: "left" }} />
        </div>
        <div className="wl">
          <span className="pos">{val(s.avgWin, unit)}</span>
          <span className="neg">{val(-s.avgLoss, unit)}</span>
        </div>
      </div>
      <div className="kpi">
        <div className="l">Current streak</div>
        <div className="streaks">
          <StreakPill label="days" s={st.dayNow} />
          <StreakPill label="trades" s={st.tradeNow} />
        </div>
        <div className="s">best {st.bestDays}d / {st.bestTrades}t, worst {st.worstDays}d / {st.worstTrades}t</div>
      </div>
      <div className="kpi">
        <div className="l">Expectancy</div>
        <div className={`fig ${pnlClass(s.expectancy)}`}><Ticker value={s.expectancy} unit={unit} /></div>
        <div className="s">per trade</div>
        {unit !== "r" && rs.counted > 0 && (
          <div className="s">
            {rs.avgR >= 0 ? "+" : "−"}
            {Math.abs(rs.avgR).toFixed(2)}R avg on {rs.counted}
          </div>
        )}
      </div>
      <div className="kpi">
        <div className="l">Max drawdown</div>
        <div className="fig neg"><Ticker value={s.maxDrawdown} unit={unit} /></div>
        <div className="s">{s.greenDays} of {s.days} days green</div>
        <div className="s">largest loss {val(s.largestLoss, unit)}</div>
      </div>
    </div>
  );
}
