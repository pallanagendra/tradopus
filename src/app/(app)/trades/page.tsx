import type { Metadata } from "next";
import Link from "next/link";
import { TradeTiles } from "@/components/TradeTiles";
import { TradeView, type TradeRow } from "@/components/TradeView";
import { applyFilters, getAllTrades, getPlaybooks, readFilters, requireViewer } from "@/lib/data";
import { pointValue } from "@/lib/trading/instruments";
import { rMultiple, riskOf } from "@/lib/trading/risk";
import { byClose, computeStats } from "@/lib/trading/stats";
import type { Trade } from "@/lib/trading/types";
import { TitleRow } from "../Toolbar";

export const metadata: Metadata = { title: "Trade view" };

const DEFAULT_MISTAKES = ["Moved stop", "Chased entry", "Oversized", "Early exit", "Revenge trade", "Traded into news", "No stop"];
const secs = (iso: string) => Date.parse(`${iso}Z`) / 1000;

function toRow(t: Trade): TradeRow {
  const notional = t.entryPrice ? Math.abs(t.entryPrice) * t.qty * pointValue(t.symbol) : 0;
  return {
    id: t.id,
    symbol: t.symbol,
    side: t.side,
    qty: t.qty,
    entry: t.entryPrice,
    exit: t.exitPrice,
    openedAt: t.openedAt,
    closedAt: t.closedAt,
    pnl: t.pnl,
    fees: t.fees,
    status: t.pnl > 0 ? "win" : t.pnl < 0 ? "loss" : "be",
    risk: riskOf(t),
    roi: notional ? t.pnl / notional : null,
    r: rMultiple(t),
    held: Math.max(0, Math.round(secs(t.closedAt) - secs(t.openedAt))),
    setup: t.setup,
    mistakes: t.mistakes,
    tags: t.tags,
    grade: t.grade,
    note: Boolean(t.notes),
    reviewed: t.reviewed,
  };
}

export default async function TradesPage({ searchParams }: PageProps<"/trades">) {
  const [all, viewer, playbooks] = await Promise.all([getAllTrades(), requireViewer(), getPlaybooks()]);
  const sp = await searchParams;
  const f = readFilters(sp);
  const list = byClose(applyFilters(all, { ...f, q: undefined })).reverse();
  const s = computeStats(list);
  const clearDay = new URLSearchParams(Object.entries(sp).flatMap(([k, v]) => (k === "day" || v == null ? [] : [[k, String(v)]])));
  const setups = [...new Set([...playbooks.map((p) => p.name), ...all.map((t) => t.setup).filter((x): x is string => !!x)])].sort();
  const mistakes = [...new Set([...DEFAULT_MISTAKES, ...all.flatMap((t) => t.mistakes)])];
  const todo = list.filter((t) => !t.reviewed).length;

  if (!all.length) {
    return (
      <div>
        <h1>Trade view</h1>
        <p className="sub">Import your trades to see every one here with its P&amp;L, risk, R-multiple, setup and mistakes.</p>
        <p style={{ marginTop: 20 }}><Link className="btn green" href="/import">Import trades</Link></p>
      </div>
    );
  }

  return (
    <>
      <TitleRow all={all}>
        <h1>Trade view</h1>
        <p className="sub">
          {todo ? `${todo} trade${todo === 1 ? "" : "s"} still to review. ` : "Every trade here is reviewed. "}
          Tick a trade once you have looked at it, or open it to add its setup, grade, mistakes and notes.
          {f.day && (
            <>
              {" "}
              <Link className="chip" href={`/trades${clearDay.size ? `?${clearDay}` : ""}`}>Showing {f.day} ✕</Link>
            </>
          )}
        </p>
      </TitleRow>
      {list.length ? (
        <>
          <TradeTiles s={s} list={list} />
          <TradeView key={JSON.stringify(f)} rows={list.map(toRow)} setups={setups} mistakes={mistakes} demo={viewer.demo} initialQuery={f.q ?? ""} />
        </>
      ) : (
        <p className="empty">No trades in this view. Change the filters to see more.</p>
      )}
    </>
  );
}
