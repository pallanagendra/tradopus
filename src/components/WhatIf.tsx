"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { axisTick, money, pct, pf, pnlClass, shortDate } from "@/lib/format";
import { computeStats, type Stats } from "@/lib/trading/stats";
import type { Grade, Trade } from "@/lib/trading/types";
import { compareCurves, isEmptyRules, simulate, type SkipReason, type WhatIfRules } from "@/lib/trading/whatif";

const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const GRADES: Grade[] = ["A", "B", "C", "D"];
const hourLabel = (h: number) => `${h % 12 || 12}${h < 12 ? "am" : "pm"}`;
const REASON: Record<SkipReason, string> = {
  mistake: "had a mistake",
  setup: "other setups",
  grade: "other grades",
  side: "other side",
  hour: "skipped hours",
  weekday: "skipped weekdays",
  revenge: "right after a loss",
  maxTrades: "past the trade limit",
  lossStreak: "after a losing streak",
  dailyLoss: "after the daily loss limit",
  dailyProfit: "after the profit stop",
};

export interface Suggestion {
  label: string;
  rules: WhatIfRules;
  delta: number;
}

/** Replays the trader's history under rules they pick, next to what really happened. */
export function WhatIf({ trades, setups, initial, suggestions }: { trades: Trade[]; setups: string[]; initial: WhatIfRules; suggestions: Suggestion[] }) {
  const [rules, setRules] = useState<WhatIfRules>(initial);
  const set = <K extends keyof WhatIfRules>(k: K, v: WhatIfRules[K] | undefined) =>
    setRules((r) => {
      const next = { ...r };
      if (v == null || v === false || (Array.isArray(v) && !v.length)) delete next[k];
      else next[k] = v;
      return next;
    });
  const toggleIn = <T,>(list: T[] | undefined, v: T) => ((list ?? []).includes(v) ? (list ?? []).filter((x) => x !== v) : [...(list ?? []), v]);

  // Keep the rules in the address so a scenario can be bookmarked or shared.
  useEffect(() => {
    const u = new URL(window.location.href);
    if (isEmptyRules(rules)) u.searchParams.delete("rules");
    else u.searchParams.set("rules", JSON.stringify(rules));
    window.history.replaceState(null, "", u);
  }, [rules]);

  const res = useMemo(() => simulate(trades, rules), [trades, rules]);
  const real = useMemo(() => computeStats(trades), [trades]);
  const sim = useMemo(() => computeStats(res.kept), [res]);
  const curve = useMemo(() => compareCurves(trades, res.kept), [trades, res]);
  const hours = useMemo(() => [...new Set(trades.map((t) => +t.openedAt.slice(11, 13)))].sort((a, b) => a - b), [trades]);
  const weekdays = useMemo(() => [...new Set(trades.map((t) => new Date(t.closedAt.slice(0, 10) + "T12:00:00Z").getUTCDay()))].sort(), [trades]);
  const delta = sim.net - real.net;
  const reasons = Object.entries(res.reasons) as [SkipReason, number][];

  return (
    <>
      <div className="kpis">
        <div className={`kpi hero${sim.net < 0 ? " loss" : ""}`}>
          <div className="l">What-if net P&amp;L</div>
          <div className="fig">{money(sim.net)}</div>
          <div className="s">{isEmptyRules(rules) ? "pick rules below" : `${money(delta)} against real`}</div>
        </div>
        <Cmp label="Real net P&L" a={real.net} b={real.net} fmt={money} plain />
        <Cmp label="Win rate" a={real.winRate} b={sim.winRate} fmt={pct} />
        <Cmp label="Profit factor" a={capPf(real)} b={capPf(sim)} fmt={(v) => pf(v)} />
        <Cmp label="Average trade" a={real.expectancy} b={sim.expectancy} fmt={money} />
        <Cmp label="Max drawdown" a={real.maxDrawdown} b={sim.maxDrawdown} fmt={money} />
        <Cmp label="Trades" a={real.n} b={sim.n} fmt={(v) => String(v)} neutral />
      </div>

      <section className="panel" style={{ marginTop: 28 }}>
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 8, alignItems: "baseline" }}>
          <h2>Equity: real against what-if</h2>
          <div className="wi-legend">
            <span><i style={{ background: "var(--mute)" }} /> Real</span>
            <span><i style={{ background: "var(--brand)" }} /> What-if</span>
          </div>
        </div>
        <CompareCurve points={curve} />
        <p className="sub" style={{ fontSize: 13 }}>
          {res.skipped ? `${res.skipped} of ${trades.length} trades left out` : "No trades left out"}
          {reasons.length > 0 && <> ({reasons.map(([k, n]) => `${n} ${REASON[k]}`).join(", ")})</>}
          {res.capped > 0 && <>, {res.capped} losses capped</>}.
          The replay goes trade by trade in the order they closed, and day limits reset each day.
        </p>
      </section>

      <div className="grid2" style={{ alignItems: "start" }}>
        <section className="panel wi-rules">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
            <h2>Your rules</h2>
            <button type="button" className="linkish" onClick={() => setRules({})} disabled={isEmptyRules(rules)}>Reset</button>
          </div>

          <h3>Which trades to keep</h3>
          <div>
            <button type="button" className="toggle" aria-pressed={!!rules.noMistakes} onClick={() => set("noMistakes", !rules.noMistakes)}>No trades with mistakes</button>
            <button type="button" className="toggle" aria-pressed={rules.side === "long"} onClick={() => set("side", rules.side === "long" ? undefined : "long")}>Longs only</button>
            <button type="button" className="toggle" aria-pressed={rules.side === "short"} onClick={() => set("side", rules.side === "short" ? undefined : "short")}>Shorts only</button>
          </div>
          {setups.length > 0 && (
            <>
              <span className="label">Only these setups</span>
              <div>{setups.map((s) => <button key={s} type="button" className="toggle" aria-pressed={!!rules.setups?.includes(s)} onClick={() => set("setups", toggleIn(rules.setups, s))}>{s}</button>)}</div>
            </>
          )}
          <span className="label">Only these grades</span>
          <div>{GRADES.map((g) => <button key={g} type="button" className="toggle" aria-pressed={!!rules.grades?.includes(g)} onClick={() => set("grades", toggleIn(rules.grades, g))}>{g}</button>)}</div>
          <span className="label">Skip trades opened in these hours</span>
          <div>{hours.map((h) => <button key={h} type="button" className="toggle mistake" aria-pressed={!!rules.skipHours?.includes(h)} onClick={() => set("skipHours", toggleIn(rules.skipHours, h))}>{hourLabel(h)}</button>)}</div>
          <span className="label">Skip these weekdays</span>
          <div>{weekdays.map((d) => <button key={d} type="button" className="toggle mistake" aria-pressed={!!rules.skipWeekdays?.includes(d)} onClick={() => set("skipWeekdays", toggleIn(rules.skipWeekdays, d))}>{DOW[d]}</button>)}</div>

          <h3>When to stop for the day</h3>
          <div className="wi-grid">
            <Pick label="Max trades a day" value={rules.maxTradesPerDay} options={[1, 2, 3, 4, 5]} onChange={(v) => set("maxTradesPerDay", v)} />
            <Pick label="Stop after losses in a row" value={rules.stopAfterLosses} options={[1, 2, 3]} onChange={(v) => set("stopAfterLosses", v)} />
            <Pick label="Wait after a loss (minutes)" value={rules.skipAfterLossMinutes} options={[5, 10, 15, 30]} onChange={(v) => set("skipAfterLossMinutes", v)} />
            <Num label="Daily loss limit ($)" value={rules.dailyLossLimit} onChange={(v) => set("dailyLossLimit", v)} />
            <Num label="Stop once up for the day ($)" value={rules.dailyProfitStop} onChange={(v) => set("dailyProfitStop", v)} />
          </div>

          <h3>Cap every loss</h3>
          <div className="wi-grid">
            <Pick label="At this many R" value={rules.capLossR} options={[0.5, 1, 1.5, 2]} onChange={(v) => set("capLossR", v)} suffix="R" />
            <Num label="At this many dollars" value={rules.capLossUsd} onChange={(v) => set("capLossUsd", v)} />
          </div>
          <p className="sub" style={{ fontSize: 13, marginTop: 6 }}>R caps need a stop or planned risk on the trade.</p>
        </section>

        <section className="panel">
          <h2>What each rule is worth</h2>
          <p className="sub" style={{ fontSize: 13, marginBottom: 8 }}>Each rule on its own, applied to the trades in this view. Tap one to try it.</p>
          {suggestions.length === 0 ? (
            <p className="sub">Add a few more trades to see this.</p>
          ) : (
            <div className="rows">
              {suggestions.map((s) => (
                <button key={s.label} type="button" className="row wi-sug" onClick={() => setRules(s.rules)}>
                  <span>{s.label}</span>
                  <span className={`n ${pnlClass(s.delta)}`}>{money(s.delta)}</span>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>
    </>
  );
}

const capPf = (s: Stats) => (s.profitFactor === Infinity ? 99 : s.profitFactor);

function Cmp({ label, a, b, fmt, plain, neutral }: { label: string; a: number; b: number; fmt: (v: number) => string; plain?: boolean; neutral?: boolean }) {
  const d = b - a;
  const same = Math.abs(d) < 1e-9;
  return (
    <div className="kpi">
      <div className="l">{label}</div>
      <div className="fig">{fmt(b)}</div>
      <div className="s">{plain ? "what really happened" : same ? "no change" : <span className={neutral ? "" : pnlClass(d)}>was {fmt(a)}</span>}</div>
    </div>
  );
}

function Pick({ label, value, options, onChange, suffix = "" }: { label: string; value: number | undefined; options: number[]; onChange: (v: number | undefined) => void; suffix?: string }) {
  return (
    <label className="label">
      {label}
      <select className="input" value={value ?? ""} onChange={(e) => onChange(e.target.value === "" ? undefined : Number(e.target.value))}>
        <option value="">Off</option>
        {options.map((o) => <option key={o} value={o}>{o}{suffix}</option>)}
      </select>
    </label>
  );
}

function Num({ label, value, onChange }: { label: string; value: number | undefined; onChange: (v: number | undefined) => void }) {
  const [text, setText] = useState(value?.toString() ?? "");
  const parse = (t: string) => (t.trim() === "" || !isFinite(Number(t)) || Number(t) <= 0 ? undefined : Number(t));
  // Follow the rules when they change from outside (Reset, or a suggestion), keep the typed text otherwise.
  const shown = parse(text) === value ? text : (value?.toString() ?? "");
  return (
    <label className="label">
      {label}
      <input
        className="input"
        inputMode="decimal"
        placeholder="Off"
        value={shown}
        onChange={(e) => {
          setText(e.target.value);
          onChange(parse(e.target.value));
        }}
      />
    </label>
  );
}

/** Real and what-if running totals on one axis. */
function CompareCurve({ points }: { points: { at: string; real: number; sim: number }[] }) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const { w: W, h: H } = size;
  let body = null;
  if (W > 0 && points.length) {
    const real = [0, ...points.map((p) => p.real)],
      sim = [0, ...points.map((p) => p.sim)];
    const lo = Math.min(0, ...real, ...sim),
      hi = Math.max(0, ...real, ...sim);
    const raw = (hi - lo || 1) / 4;
    const mag = 10 ** Math.floor(Math.log10(raw));
    const step = [1, 2, 2.5, 5, 10].map((x) => x * mag).find((x) => x >= raw)!;
    const y0 = Math.floor(lo / step) * step,
      y1 = Math.ceil(hi / step) * step;
    const ml = 62,
      mr = W < 520 ? 12 : 96,
      mt = 14,
      mb = 28;
    const X = (i: number) => ml + (i / (real.length - 1 || 1)) * (W - ml - mr);
    const Y = (v: number) => mt + ((y1 - v) / (y1 - y0 || 1)) * (H - mt - mb);
    const ticks: number[] = [];
    for (let v = y0; v <= y1 + 1e-9; v += step) ticks.push(v);
    const line = (vs: number[]) => vs.map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(" ");
    const last = real.length - 1;
    const labels = [
      { v: sim[last], col: "var(--brand)" },
      { v: real[last], col: "var(--mute)" },
    ];
    // Keep the two end labels from overlapping.
    let [ya, yb] = [Y(labels[0].v), Y(labels[1].v)];
    if (Math.abs(ya - yb) < 16) {
      const mid = (ya + yb) / 2;
      [ya, yb] = ya <= yb ? [mid - 8, mid + 8] : [mid + 8, mid - 8];
    }
    body = (
      <svg role="img" aria-label={`Real equity ends at ${money(real[last])}, what-if at ${money(sim[last])}`}>
        {ticks.map((v) => (
          <g key={v}>
            <line x1={ml} x2={W - mr} y1={Y(v)} y2={Y(v)} stroke={v === 0 ? "var(--mute)" : "var(--line)"} strokeWidth={v === 0 ? 1.5 : 1} />
            <text x={ml - 8} y={Y(v) + 4} textAnchor="end">{axisTick(v)}</text>
          </g>
        ))}
        <polyline points={line(real)} fill="none" stroke="var(--mute)" strokeWidth={1.8} strokeDasharray="5 4" strokeLinejoin="round" />
        <polygon points={`${X(0)},${Y(0)} ${line(sim)} ${X(last)},${Y(0)}`} fill="var(--brand)" fillOpacity={0.1} />
        <polyline points={line(sim)} fill="none" stroke="var(--brand)" strokeWidth={2.4} strokeLinejoin="round" />
        <circle cx={X(last)} cy={Y(sim[last])} r={4} fill="var(--brand)" />
        {W >= 520 && (
          <>
            <text x={X(last) + 8} y={ya + 5} style={{ fill: "var(--brand)", fontWeight: 600 }}>{money(sim[last])}</text>
            <text x={X(last) + 8} y={yb + 5}>{money(real[last])}</text>
          </>
        )}
        <text x={X(1)} y={H - 8} textAnchor="start">{shortDate(points[0].at)}</text>
        <text x={X(last)} y={H - 8} textAnchor="end">{shortDate(points[points.length - 1].at)}</text>
      </svg>
    );
  }
  return <div className="chart" ref={box}>{body}</div>;
}
