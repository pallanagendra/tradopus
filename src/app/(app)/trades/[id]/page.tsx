import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getAllTrades, getPlaybooks, getTrade, requireViewer } from "@/lib/data";
import { dateTime, money, pnlClass } from "@/lib/format";
import { pointValue } from "@/lib/trading/instruments";
import { excursionView } from "@/lib/trading/excursion";
import { rMultiple, riskOf } from "@/lib/trading/risk";
import { minutesHeld } from "@/lib/trading/stats";
import { TradeChart } from "@/components/TradeChart";
import { JournalForm } from "./JournalForm";

export const metadata: Metadata = { title: "Trade" };

const DEFAULT_MISTAKES = ["Moved stop", "Chased entry", "Oversized", "Early exit", "Revenge trade", "Traded into news", "No stop"];

export default async function TradePage({ params }: PageProps<"/trades/[id]">) {
  const { id } = await params;
  const [trade, all, viewer, playbooks] = await Promise.all([getTrade(id), getAllTrades(), requireViewer(), getPlaybooks()]);
  if (!trade) notFound();
  const pts = trade.entryPrice != null && trade.exitPrice != null ? (trade.exitPrice - trade.entryPrice) * (trade.side === "long" ? 1 : -1) : null;
  const setups = [...new Set([...playbooks.map((p) => p.name), ...all.map((t) => t.setup).filter((s): s is string => !!s)])].sort();
  const risk = riskOf(trade);
  const r = rMultiple(trade);
  const mistakes = [...new Set([...DEFAULT_MISTAKES, ...all.flatMap((t) => t.mistakes)])];
  const facts: [string, string][] = [
    ["Entry", trade.entryPrice?.toString() ?? "–"],
    ["Exit", trade.exitPrice?.toString() ?? "–"],
    ["Points", pts == null ? "–" : `${pts > 0 ? "+" : ""}${+pts.toFixed(2)}`],
    ["Fees", `$${trade.fees.toFixed(2)}`],
    ["Point value", `$${pointValue(trade.symbol)}`],
    ["Held", `${minutesHeld(trade)} min`],
    ["Risk", risk == null ? "add a stop" : `$${risk.toFixed(0)}`],
    ["Result", r == null ? "–" : `${r >= 0 ? "+" : "−"}${Math.abs(r).toFixed(2)}R`],
  ];
  const ex = excursionView(trade);
  if (ex) {
    const inR = (v: number | null) => (v == null ? "" : `, ${v.toFixed(1)}R`);
    facts.push(
      ["MAE", `−${+ex.maePoints.toFixed(2)} pts${inR(ex.maeR)}`],
      ["MFE", `+${+ex.mfePoints.toFixed(2)} pts${inR(ex.mfeR)}`],
      ["Kept of MFE", ex.captured == null || trade.pnl <= 0 ? "–" : `${Math.round(ex.captured * 100)}%`],
    );
  }
  return (
    <div style={{ maxWidth: 1180 }}>
      <p><Link href="/trades" className="sub">← All trades</Link></p>
      <h1 style={{ textTransform: "capitalize" }}>{trade.side} {trade.qty} {trade.symbol}</h1>
      <div className={`fig ${pnlClass(trade.pnl)}`}>{money(trade.pnl, 2)}</div>
      <p className="sub">{dateTime(trade.openedAt)} to {dateTime(trade.closedAt).slice(11)}{trade.source ? `, imported from ${trade.source}` : ""}</p>
      <TradeChart trade={trade} demo={viewer.demo} />
      <div style={{ maxWidth: 820 }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(7em, 1fr))", gap: 10, margin: "18px 0 8px" }}>
        {facts.map(([k, v]) => (
          <div key={k} style={{ borderTop: "1px solid var(--line)", paddingTop: 6 }}>
            <span className="sub" style={{ display: "block", fontSize: 13 }}>{k}</span>
            {v}
          </div>
        ))}
      </div>
      <JournalForm trade={trade} setups={setups} mistakeOptions={mistakes} playbooks={playbooks} demo={viewer.demo} />
      </div>
    </div>
  );
}
