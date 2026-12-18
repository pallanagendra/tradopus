"use client";

import { motion } from "motion/react";
import type { EdgeAxis } from "@/lib/trading/dashboard";
import { Ticker } from "./Ticker";

const W = 420,
  H = 270,
  CX = W / 2,
  CY = 132,
  R = 90;

const pt = (i: number, n: number, f: number) => {
  const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
  return [CX + R * f * Math.cos(a), CY + R * f * Math.sin(a)] as const;
};
const poly = (n: number, f: (i: number) => number) =>
  Array.from({ length: n }, (_, i) => pt(i, n, f(i)).map((v) => v.toFixed(1)).join(",")).join(" ");

/** Radar of the edge score's six measures, with the overall score under it. */
export function EdgeRadar({ score, axes }: { score: number; axes: EdgeAxis[] }) {
  const n = axes.length;
  const tone = score >= 67 ? "var(--up)" : score >= 40 ? "var(--brand)" : "var(--down)";
  return (
    <div className="edge">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Edge score ${score} out of 100. ${axes.map((a) => `${a.label} ${a.score}`).join(", ")}.`}>
        {[0.25, 0.5, 0.75, 1].map((f) => (
          <polygon key={f} points={poly(n, () => f)} fill={f === 1 ? "var(--mist)" : "none"} stroke="var(--line)" />
        ))}
        {axes.map((_, i) => {
          const [x, y] = pt(i, n, 1);
          return <line key={i} x1={CX} y1={CY} x2={x} y2={y} stroke="var(--line)" />;
        })}
        <motion.g
          style={{ transformOrigin: `${CX}px ${CY}px` }}
          initial={{ scale: 0, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: "spring", stiffness: 120, damping: 16, delay: 0.2 }}
        >
          <polygon points={poly(n, (i) => Math.max(0.03, axes[i].score / 100))} fill="var(--brand)" fillOpacity={0.22} stroke="var(--brand)" strokeWidth={2} strokeLinejoin="round" />
          {axes.map((a, i) => {
            const [x, y] = pt(i, n, Math.max(0.03, a.score / 100));
            return <circle key={a.label} cx={x} cy={y} r={3.2} fill="var(--brand)" />;
          })}
        </motion.g>
        {axes.map((a, i) => {
          const [x, y] = pt(i, n, 1.16);
          const anchor = Math.abs(x - CX) < 4 ? "middle" : x > CX ? "start" : "end";
          return (
            <text key={a.label} x={x} y={y + (y < CY - 40 ? -4 : y > CY + 40 ? 10 : 2)} textAnchor={anchor}>
              <tspan className="al">{a.label}</tspan>
              <tspan className="av" dx="5">{a.value}</tspan>
            </text>
          );
        })}
      </svg>
      <div className="edge-score">
        <span className="sub">Your edge score</span>
        <b style={{ color: tone }}><Ticker value={score} format="int" /></b>
        <span className="track" aria-hidden="true">
          <motion.i initial={{ width: 0 }} animate={{ width: `${score}%` }} transition={{ duration: 1, delay: 0.3, ease: [0.16, 1, 0.3, 1] }} style={{ background: tone }} />
        </span>
      </div>
      <p className="sub" style={{ fontSize: 12, marginTop: 6 }}>
        Each measure is scored 0 to 100 against a steady, profitable day trader: 60% wins, profit factor 2.5, wins 2.5× losses, 70% green days, net 3× the max drawdown, drawdown at most 10% of gross profit.
      </p>
    </div>
  );
}
