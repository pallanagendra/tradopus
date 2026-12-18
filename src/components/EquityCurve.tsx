"use client";

import { motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { axisTick, shortDate, val, type Unit } from "@/lib/format";

/** Cumulative net P&L after each trade, drawn at the box's real pixel size. */
export function EquityCurve({ points, unit = "usd" }: { points: { at: string; value: number }[]; unit?: Unit }) {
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
  const pts = [0, ...points.map((p) => p.value)];
  const last = pts[pts.length - 1];
  let body = null;
  if (W > 0 && points.length) {
    const lo = Math.min(0, ...pts),
      hi = Math.max(0, ...pts);
    const raw = (hi - lo || 1) / 4;
    const mag = 10 ** Math.floor(Math.log10(raw));
    const step = [1, 2, 2.5, 5, 10].map((x) => x * mag).find((x) => x >= raw)!;
    const y0 = Math.floor(lo / step) * step,
      y1 = Math.ceil(hi / step) * step;
    const ml = 62,
      mr = W < 520 ? 16 : 88,
      mt = 14,
      mb = 28;
    const X = (i: number) => ml + (i / (pts.length - 1 || 1)) * (W - ml - mr);
    const Y = (v: number) => mt + ((y1 - v) / (y1 - y0 || 1)) * (H - mt - mb);
    const ticks: number[] = [];
    for (let v = y0; v <= y1 + 1e-9; v += step) ticks.push(v);
    const line = pts.map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(" ");
    const col = last >= 0 ? "var(--up)" : "var(--down)";
    const xt = [...new Set(W < 520 ? [0, points.length - 1] : [0, Math.floor((points.length - 1) / 2), points.length - 1])];
    body = (
      <svg role="img" aria-label={`Equity curve ending at ${val(last, unit)}`}>
        {ticks.map((v) => (
          <g key={v}>
            <line x1={ml} x2={W - mr} y1={Y(v)} y2={Y(v)} stroke={v === 0 ? "var(--mute)" : "var(--line)"} strokeWidth={v === 0 ? 1.5 : 1} />
            <text x={ml - 8} y={Y(v) + 4} textAnchor="end">
              {axisTick(v, unit)}
            </text>
          </g>
        ))}
        <motion.polygon points={`${X(0)},${Y(0)} ${line} ${X(pts.length - 1)},${Y(0)}`} fill={col} initial={{ fillOpacity: 0 }} animate={{ fillOpacity: 0.16 }} transition={{ duration: 0.8, delay: 0.6 }} />
        <motion.polyline points={line} fill="none" stroke={col} strokeWidth={2.2} strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.2, ease: [0.16, 1, 0.3, 1] }} />
        {xt.map((i) => (
          <text key={i} x={X(i + 1)} y={H - 8} textAnchor={i === 0 ? "start" : i === points.length - 1 ? "end" : "middle"}>
            {shortDate(points[i].at)}
          </text>
        ))}
        <motion.circle cx={X(pts.length - 1)} cy={Y(last)} r={4} fill={col} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 1.1, type: "spring", stiffness: 400, damping: 18 }} style={{ transformBox: "fill-box", transformOrigin: "center" }} />
        {W >= 520 && (
          <text x={X(pts.length - 1) + 8} y={Y(last) + 5} style={{ fill: "var(--ink)", fontWeight: 600 }}>
            {val(last, unit)}
          </text>
        )}
      </svg>
    );
  }
  return (
    <div className="chart" ref={box}>
      {body}
    </div>
  );
}
