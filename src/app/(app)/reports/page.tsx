import type { Metadata } from "next";
import { Breakdown } from "@/components/Breakdown";
import { applyFilters, getAccounts, getAllTrades, readFilters } from "@/lib/data";
import { rangeLabel } from "@/lib/format";
import { rootSymbol } from "@/lib/trading/instruments";
import { byClose, computeStats, groupStats, minutesHeld } from "@/lib/trading/stats";
import type { Trade } from "@/lib/trading/types";
import { TitleRow } from "../Toolbar";

export const metadata: Metadata = { title: "Reports" };

const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const HOLD = ["Under 5 min", "5 to 15 min", "15 to 30 min", "30 to 60 min", "Over an hour"];
const hold = (t: Trade) => {
  const m = minutesHeld(t);
  return HOLD[m < 5 ? 0 : m < 15 ? 1 : m < 30 ? 2 : m < 60 ? 3 : 4];
};
const hourLabel = (h: number) => `${h % 12 || 12}:00 ${h < 12 ? "am" : "pm"}`;

export default async function Reports({ searchParams }: PageProps<"/reports">) {
  const all = await getAllTrades();
  const accounts = await getAccounts();
  const list = applyFilters(all, readFilters(await searchParams));
  if (!list.length) {
    return (
      <TitleRow all={all}>
        <h1>Reports</h1>
        <p className="empty">No trades in this view.</p>
      </TitleRow>
    );
  }
  const sorted = byClose(list);
  const s = computeStats(list);
  const net = (a: [string, { net: number }], b: [string, { net: number }]) => b[1].net - a[1].net;
  const order = (keys: string[]) => (a: [string, unknown], b: [string, unknown]) => keys.indexOf(a[0]) - keys.indexOf(b[0]);
  const hours = groupStats(list, (t) => String(+t.openedAt.slice(11, 13)))
    .sort((a, b) => +a[0] - +b[0])
    .map(([k, v]) => [hourLabel(+k), v] as [string, typeof v]);
  const acctName = new Map(accounts.map((a) => [a.id, a.name]));

  const sections: [string, ReturnType<typeof groupStats>, string?][] = [
    ["By setup", groupStats(list, (t) => t.setup).sort(net), "Tag trades with a setup to compare them."],
    ["By mistake", groupStats(list, (t) => t.mistakes).sort((a, b) => a[1].net - b[1].net), "No mistakes tagged."],
    ["By hour opened", hours],
    ["By weekday", groupStats(list, (t) => DOW[new Date(t.closedAt.slice(0, 10) + "T12:00:00Z").getUTCDay()]).sort(order(DOW))],
    ["By instrument", groupStats(list, (t) => rootSymbol(t.symbol)).sort(net)],
    ["By side", groupStats(list, (t) => (t.side === "long" ? "Long" : "Short")).sort(net)],
    ["By time in trade", groupStats(list, hold).sort(order(HOLD))],
    ["By grade", groupStats(list, (t) => (t.grade ? `Grade ${t.grade}` : null)).sort((a, b) => (a[0] < b[0] ? -1 : 1)), "Grade trades A to D to see this."],
    ["By tag", groupStats(list, (t) => t.tags).sort(net), "No tags yet."],
  ];
  if (accounts.length > 1) sections.push(["By account", groupStats(list, (t) => (t.accountId ? acctName.get(t.accountId) ?? null : null)).sort(net)]);

  return (
    <>
      <TitleRow all={all}>
        <h1>Reports</h1>
        <p className="sub">
          {s.n} trades, {rangeLabel(sorted[0].closedAt, sorted[sorted.length - 1].closedAt)}. Bars show net P&amp;L, green to the right and red to the left.
          Times are as your platform exported them.
        </p>
      </TitleRow>
      <div className="grid2b">
        {sections.map(([title, groups, empty]) => (
          <section className="panel" key={title}>
            <h2>{title}</h2>
            <Breakdown groups={groups} empty={empty} />
          </section>
        ))}
      </div>
    </>
  );
}
