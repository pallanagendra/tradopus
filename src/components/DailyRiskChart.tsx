"use client";

import { useEffect, useRef, useState } from "react";
import { shortDate } from "@/lib/format";

export interface DayBar {
  day: string;
  pnl: number;
  worst: number;
  over: boolean;
}

const usd = (v: number) => `${v < 0 ? "−" : ""}$${Math.abs(Math.round(v)).toLocaleString("en-US")}`;

/** Each day's net P&L as a bar, its worst point as a tick, and the daily loss limit as a line. */
export function DailyRiskChart({ days, limit }: { days: DayBar[]; limit: number | null }) {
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
  if (W > 0 && days.length) {
    const vals = [0, ...days.map((d) => d.pnl), ...days.map((d) => d.worst)];
    if (limit) vals.push(-limit);
    const lo = Math.min(...vals),
      hi = Math.max(...vals);
    const raw = (hi - lo || 1) / 4;
    const mag = 10 ** Math.floor(Math.log10(raw));
    const step = [1, 2, 2.5, 5, 10].map((x) => x * mag).find((x) => x >= raw)!;
    const y0 = Math.floor(lo / step) * step,
      y1 = Math.ceil(hi / step) * step;
    const ml = 62,
      mr = W < 520 ? 16 : 96,
      mt = 14,
      mb = 28;
    const n = days.length;
    const slot = (W - ml - mr) / n;
    const bw = Math.max(2, Math.min(18, slot * 0.7));
    const X = (i: number) => ml + slot * (i + 0.5);
    const Y = (v: number) => mt + ((y1 - v) / (y1 - y0 || 1)) * (H - mt - mb);
    const ticks: number[] = [];
    for (let v = y0; v <= y1 + 1e-9; v += step) ticks.push(v);
    body = (
      <svg role="img" aria-label="Daily net P&L against the daily loss limit">
        {ticks.map((v) => (
          <g key={v}>
            <line x1={ml} x2={W - mr} y1={Y(v)} y2={Y(v)} stroke={v === 0 ? "var(--mute)" : "var(--line)"} />
            <text x={ml - 8} y={Y(v) + 4} textAnchor="end">{usd(v)}</text>
          </g>
        ))}
        {days.map((d, i) => (
          <g key={d.day}>
            <rect x={X(i) - bw / 2} y={Math.min(Y(0), Y(d.pnl))} width={bw} height={Math.max(1, Math.abs(Y(d.pnl) - Y(0)))} rx={1.5}
              fill={d.over ? "var(--down)" : d.pnl >= 0 ? "var(--up)" : "color-mix(in srgb, var(--down) 45%, var(--bg))"} />
            {d.worst < Math.min(0, d.pnl) && <line x1={X(i) - bw / 2} x2={X(i) + bw / 2} y1={Y(d.worst)} y2={Y(d.worst)} stroke="var(--ink)" strokeWidth={1.5} />}
          </g>
        ))}
        {limit ? <line x1={ml} x2={W - mr} y1={Y(-limit)} y2={Y(-limit)} stroke="var(--down)" strokeDasharray="6 4" strokeWidth={1.5} /> : null}
        {limit && W >= 520 ? <text x={W - mr + 8} y={Y(-limit) + 4} style={{ fill: "var(--downink)" }}>Loss limit</text> : null}
        <text x={ml} y={H - 8}>{shortDate(days[0].day)}</text>
        <text x={W - mr} y={H - 8} textAnchor="end">{shortDate(days[n - 1].day)}</text>
      </svg>
    );
  }
  return <div className="chart" ref={box} style={{ minHeight: 300 }}>{body}</div>;
}
