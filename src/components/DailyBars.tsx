"use client";

import { motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { axisTick, shortDate, val, type Unit } from "@/lib/format";

/** Net P&L per trading day as up and down bars, drawn at the box's real pixel size. */
export function DailyBars({ days, unit = "usd" }: { days: { day: string; pnl: number }[]; unit?: Unit }) {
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
    const lo = Math.min(0, ...days.map((d) => d.pnl)),
      hi = Math.max(0, ...days.map((d) => d.pnl));
    const raw = (hi - lo || 1) / 4;
    const mag = 10 ** Math.floor(Math.log10(raw));
    const step = [1, 2, 2.5, 5, 10].map((x) => x * mag).find((x) => x >= raw)!;
    const y0 = Math.floor(lo / step) * step,
      y1 = Math.ceil(hi / step) * step;
    const ml = 56,
      mr = 8,
      mt = 10,
      mb = 26;
    const slot = (W - ml - mr) / days.length;
    const bw = Math.max(1, Math.min(22, slot * 0.7));
    const Y = (v: number) => mt + ((y1 - v) / (y1 - y0 || 1)) * (H - mt - mb);
    const ticks: number[] = [];
    for (let v = y0; v <= y1 + 1e-9; v += step) ticks.push(v);
    const xt = [...new Set([0, Math.floor((days.length - 1) / 2), days.length - 1])];
    body = (
      <svg role="img" aria-label={`Net P&L for each of ${days.length} trading days`}>
        {ticks.map((v) => (
          <g key={v}>
            <line x1={ml} x2={W - mr} y1={Y(v)} y2={Y(v)} stroke={v === 0 ? "var(--mute)" : "var(--line)"} />
            <text x={ml - 8} y={Y(v) + 4} textAnchor="end">
              {axisTick(v, unit)}
            </text>
          </g>
        ))}
        {days.map((d, i) => {
          const x = ml + slot * i + (slot - bw) / 2;
          const top = Y(Math.max(0, d.pnl)),
            bot = Y(Math.min(0, d.pnl));
          return (
            <motion.rect
              key={d.day}
              x={x}
              y={top}
              width={bw}
              height={Math.max(1, bot - top)}
              rx={Math.min(3, bw / 3)}
              fill={d.pnl >= 0 ? "var(--up)" : "var(--down)"}
              className="bar-rect"
              style={{ transformBox: "fill-box", transformOrigin: d.pnl >= 0 ? "bottom" : "top" }}
              initial={{ scaleY: 0 }}
              animate={{ scaleY: 1 }}
              transition={{ duration: 0.5, delay: Math.min(0.6, i * 0.015), ease: [0.16, 1, 0.3, 1] }}
            >
              <title>{`${shortDate(d.day)}: ${val(d.pnl, unit)}`}</title>
            </motion.rect>
          );
        })}
        {xt.map((i) => (
          <text key={i} x={ml + slot * (i + 0.5)} y={H - 6} textAnchor={i === 0 ? "start" : i === days.length - 1 ? "end" : "middle"}>
            {shortDate(days[i].day)}
          </text>
        ))}
      </svg>
    );
  }
  return (
    <div className="chart short" ref={box}>
      {body}
    </div>
  );
}
