import Link from "next/link";
import { money, pnlClass, shortDate } from "@/lib/format";
import { rMultiple } from "@/lib/trading/risk";
import type { Trade } from "@/lib/trading/types";

/** The latest closed trades, newest first. */
export function RecentTrades({ trades }: { trades: Trade[] }) {
  return (
    <div className="recent">
      {trades.map((t) => {
        const r = rMultiple(t);
        return (
          <Link key={t.id} href={`/trades/${t.id}`} className="rt">
            <span className="d">{shortDate(t.closedAt)}</span>
            <span>
              <b>{t.symbol}</b> <span className={`side ${t.side}`}>{t.side}</span>
              {t.setup && <span className="d"> · {t.setup}</span>}
            </span>
            <span className={`n ${pnlClass(t.pnl)}`}>
              {money(t.pnl)}
              {r != null && <span className="d"> {r >= 0 ? "+" : "−"}{Math.abs(r).toFixed(1)}R</span>}
            </span>
          </Link>
        );
      })}
    </div>
  );
}
