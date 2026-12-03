import Link from "next/link";
import { dateTime, money, pnlClass } from "@/lib/format";
import type { Trade } from "@/lib/trading/types";

export function TradesTable({ trades }: { trades: Trade[] }) {
  if (!trades.length) return <p className="empty">No trades match.</p>;
  return (
    <div className="scroll">
      <table className="ledger stack">
        <thead>
          <tr>
            <th>Closed</th>
            <th>Symbol</th>
            <th>Side</th>
            <th className="n">Qty</th>
            <th className="n">Entry</th>
            <th className="n">Exit</th>
            <th className="n">Net P&amp;L</th>
            <th>Setup</th>
            <th>Mistakes</th>
          </tr>
        </thead>
        <tbody>
          {trades.map((t) => (
            <tr key={t.id}>
              <td data-l="Closed" style={{ whiteSpace: "nowrap" }}>
                <Link className="rowlink" href={`/trades/${t.id}`}>{dateTime(t.closedAt)}</Link>
              </td>
              <td data-l="Symbol"><Link className="rowlink" href={`/trades/${t.id}`}>{t.symbol}</Link></td>
              <td data-l="Side" style={{ textTransform: "capitalize" }}>{t.side}</td>
              <td className="n" data-l="Qty">{t.qty}</td>
              <td className="n" data-l="Entry">{t.entryPrice ?? "–"}</td>
              <td className="n" data-l="Exit">{t.exitPrice ?? "–"}</td>
              <td className={`n ${pnlClass(t.pnl)}`} data-l="Net P&L">{money(t.pnl, 2)}</td>
              <td data-l="Setup">
                {t.setup || "–"}
                {t.notes ? <span className="chip" style={{ marginLeft: 6 }}>note</span> : null}
              </td>
              <td data-l="Mistakes">
                {t.mistakes.length ? t.mistakes.map((m) => <span key={m} className="chip mistake">{m}</span>) : "–"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
