import Link from "next/link";
import { money, shortDate } from "@/lib/format";
import type { DayDiscipline } from "@/lib/trading/insights";

/** One bar per trading day: the share of that day's trades with no slip. Tall and green is a disciplined day. */
export function DisciplineMeter({ days }: { days: DayDiscipline[] }) {
  const shown = days.slice(-30);
  const trades = shown.reduce((a, d) => a + d.trades, 0);
  const clean = shown.reduce((a, d) => a + d.clean, 0);
  const score = trades ? Math.round((clean / trades) * 100) : 0;
  const col = (f: number) => (f >= 0.8 ? "var(--up)" : f >= 0.5 ? "#f5a524" : "var(--down)");
  if (!trades) return <p className="sub">Mark trades reviewed, or tag their mistakes and mindset, to see how disciplined each day was.</p>;
  return (
    <div>
      <div className="dm-head">
        <b style={{ color: col(score / 100) }}>{score}%</b>
        <span className="sub">of your trades in the last {shown.length} trading days were clean: no mistake, no tilt feeling, plan followed.</span>
      </div>
      <div className="dm" role="img" aria-label={`Discipline ${score}% over the last ${shown.length} trading days`}>
        {shown.map((d) => {
          const f = d.trades ? d.clean / d.trades : 0;
          return (
            <Link key={d.day} href={`/trades?day=${d.day}`} prefetch={false} title={`${shortDate(d.day)}: ${d.clean} of ${d.trades} clean, ${money(d.pnl)}`} style={{ ["--h" as string]: `${Math.max(6, f * 100)}%`, ["--c" as string]: col(f) }}>
              <i />
            </Link>
          );
        })}
      </div>
      {shown.length > 0 && (
        <div className="dm-axis sub">
          <span>{shortDate(shown[0].day)}</span>
          <span>{shortDate(shown[shown.length - 1].day)}</span>
        </div>
      )}
    </div>
  );
}
