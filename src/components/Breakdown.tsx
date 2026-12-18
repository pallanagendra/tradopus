import { pnlClass, val, type Unit } from "@/lib/format";
import type { Stats } from "@/lib/trading/stats";

/** Rows of name, trade count, win rate and a diverging net P&L bar. */
export function Breakdown({ groups, empty = "Nothing to show yet.", unit = "usd" }: { groups: [string, Stats][]; empty?: string; unit?: Unit }) {
  if (!groups.length) return <p className="sub">{empty}</p>;
  const max = Math.max(1, ...groups.map(([, s]) => Math.abs(s.net)));
  return (
    <div className="rows">
      <div className="row head">
        <span>Name</span>
        <span className="n">Trades</span>
        <span className="n wr">Win</span>
        <span className="hb" />
        <span className="n">Net</span>
      </div>
      {groups.map(([k, s]) => {
        const w = (Math.abs(s.net) / max) * 50;
        return (
          <div className="row" key={k}>
            <span>{k}</span>
            <span className="n">{s.n}</span>
            <span className="n wr">{Math.round(s.winRate * 100)}%</span>
            <span className="bar hb">
              <i style={s.net >= 0 ? { left: "50%", width: `${w}%`, background: "var(--up)" } : { right: "50%", width: `${w}%`, background: "var(--down)" }} />
            </span>
            <span className={`n ${pnlClass(s.net)}`}>{val(s.net, unit)}</span>
          </div>
        );
      })}
    </div>
  );
}
