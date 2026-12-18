"use client";

import { motion, useReducedMotion } from "motion/react";
import { useId } from "react";
import { valShort } from "@/lib/format";

const W = 300,
  H = 120,
  PAD = 6;

/**
 * Cumulative net P&L through one trading day: from flat at the first entry to each trade's close.
 * Green above zero, red below. Drawn in a stretchy viewBox so it fills whatever box it sits in.
 */
export function IntradayCurve({ start, points }: { start: string; points: { at: string; value: number }[] }) {
  const id = useId().replace(/:/g, "");
  const still = useReducedMotion();
  const t0 = Date.parse(start + "Z");
  const pts = [{ t: t0, v: 0 }, ...points.map((p) => ({ t: Date.parse(p.at + "Z"), v: p.value }))];
  const t1 = Math.max(...pts.map((p) => p.t));
  const lo = Math.min(0, ...pts.map((p) => p.v)),
    hi = Math.max(0, ...pts.map((p) => p.v));
  const span = hi - lo || 1;
  // With one trade or trades closing at the same minute, spread points evenly instead of by time.
  const byTime = t1 - t0 > 0;
  const X = (p: { t: number }, i: number) => (byTime ? ((p.t - t0) / (t1 - t0)) * W : (i / (pts.length - 1 || 1)) * W);
  const Y = (v: number) => PAD + ((hi - v) / span) * (H - 2 * PAD);
  const xy = pts.map((p, i) => [X(p, i), Y(p.v)] as const);
  const line = xy.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const zero = Y(0);
  const area = `0,${zero} ${line} ${xy[xy.length - 1][0].toFixed(1)},${zero}`;
  const last = pts[pts.length - 1].v;
  const draw = still ? {} : { initial: { pathLength: 0 }, animate: { pathLength: 1 }, transition: { duration: 0.9, ease: [0.16, 1, 0.3, 1] as const } };
  const fade = still ? {} : { initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { duration: 0.6, delay: 0.35 } };
  return (
    <div className="iday" role="img" aria-label={`Intraday P&L, ending at ${valShort(last)}`}>
      <div className="iday-axis" aria-hidden="true">
        {hi > 0 && <span className="hi">{valShort(hi)}</span>}
        <span className={hi > 0 ? (lo < 0 ? "" : "lo") : "hi"} style={hi > 0 && lo < 0 ? { top: `${(zero / H) * 100}%` } : undefined}>$0</span>
        {lo < 0 && <span className="lo">{valShort(lo)}</span>}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <clipPath id={`up${id}`}><rect x={0} y={0} width={W} height={zero} /></clipPath>
          <clipPath id={`dn${id}`}><rect x={0} y={zero} width={W} height={H - zero} /></clipPath>
          <linearGradient id={`gu${id}`} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="var(--up)" stopOpacity="0.34" />
            <stop offset="1" stopColor="var(--up)" stopOpacity="0.04" />
          </linearGradient>
          <linearGradient id={`gd${id}`} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="var(--down)" stopOpacity="0.04" />
            <stop offset="1" stopColor="var(--down)" stopOpacity="0.34" />
          </linearGradient>
        </defs>
        <line x1={0} x2={W} y1={zero} y2={zero} className="zero" vectorEffect="non-scaling-stroke" />
        <motion.g {...fade}>
          <polygon points={area} fill={`url(#gu${id})`} clipPath={`url(#up${id})`} />
          <polygon points={area} fill={`url(#gd${id})`} clipPath={`url(#dn${id})`} />
        </motion.g>
        <motion.polyline points={line} fill="none" stroke="var(--up)" strokeWidth={2} strokeLinejoin="round" vectorEffect="non-scaling-stroke" clipPath={`url(#up${id})`} {...draw} />
        <motion.polyline points={line} fill="none" stroke="var(--down)" strokeWidth={2} strokeLinejoin="round" vectorEffect="non-scaling-stroke" clipPath={`url(#dn${id})`} {...draw} />
      </svg>
    </div>
  );
}
