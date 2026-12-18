import Link from "next/link";
import { excursionView } from "@/lib/trading/excursion";
import { rMultiple } from "@/lib/trading/risk";
import type { Trade } from "@/lib/trading/types";

/**
 * Each trade as a dot: how far it went against you (MAE, across) and how it ended (up and down). Winners that
 * needed little heat sit at the left; a column of losers past a line shows where a tighter stop would have helped.
 */
export function ExcursionScatter({ trades }: { trades: Trade[] }) {
  return (
    <>
      <Plot trades={trades} W={1100} H={340} cls="xs xs-wide" />
      <Plot trades={trades} W={420} H={340} cls="xs xs-narrow" />
    </>
  );
}

function Plot({ trades, W, H, cls }: { trades: Trade[]; W: number; H: number; cls: string }) {
  const rows = trades.map((t) => ({ t, v: excursionView(t), r: rMultiple(t) })).filter((x) => x.v != null);
  const inR = rows.filter((x) => x.v!.maeR != null && x.r != null).length >= rows.length * 0.6;
  const pts = rows
    .map(({ t, v, r }) => ({ t, x: inR ? v!.maeR : v!.maeUsd, y: inR ? r : t.pnl }))
    .filter((p): p is { t: Trade; x: number; y: number } => p.x != null && p.y != null);
  if (pts.length < 3) return null;
  const ml = 54,
    mr = 14,
    mt = 12,
    mb = 50;
  const xmax = Math.max(...pts.map((p) => p.x)) * 1.05 || 1;
  const ylo = Math.min(0, ...pts.map((p) => p.y)),
    yhi = Math.max(0, ...pts.map((p) => p.y));
  const pad = (yhi - ylo) * 0.06 || 1;
  const X = (v: number) => ml + (v / xmax) * (W - ml - mr);
  const Y = (v: number) => mt + ((yhi + pad - v) / (yhi - ylo + 2 * pad)) * (H - mt - mb);
  const fmt = (v: number) => (inR ? `${+v.toFixed(1)}R` : `$${Math.round(v)}`);
  const xt = [0, xmax / 2, xmax / 1.05];
  return (
    <svg className={cls} viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Trades by how far they went against you and how they ended">
      <line x1={ml} x2={W - mr} y1={Y(0)} y2={Y(0)} stroke="var(--mute)" />
      {inR && xmax > 1 && <line x1={X(1)} x2={X(1)} y1={mt} y2={H - mb} stroke="var(--line)" strokeDasharray="4 4" />}
      {[ylo, 0, yhi].filter((v, i, a) => a.indexOf(v) === i).map((v) => (
        <text key={v} x={ml - 8} y={Y(v) + 4} textAnchor="end">{fmt(v)}</text>
      ))}
      {xt.map((v, i) => (
        <text key={i} x={X(v)} y={H - mb + 18} textAnchor={i === 0 ? "start" : i === 2 ? "end" : "middle"}>{fmt(v)}</text>
      ))}
      <text x={(ml + W - mr) / 2} y={H - 4} textAnchor="middle">How far it went against you (MAE) →</text>
      {pts.map(({ t, x, y }) => (
        <Link key={t.id} href={`/trades/${t.id}`}>
          <circle cx={X(x)} cy={Y(y)} r={6} fill={y > 0 ? "var(--up)" : y < 0 ? "var(--down)" : "var(--mute)"} fillOpacity={0.7}>
            <title>{`${t.symbol} ${t.side}, ${t.closedAt.slice(0, 10)}: MAE ${fmt(x)}, result ${fmt(y)}`}</title>
          </circle>
        </Link>
      ))}
    </svg>
  );
}
