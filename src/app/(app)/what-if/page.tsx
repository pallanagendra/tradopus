import type { Metadata } from "next";
import Link from "next/link";
import { WhatIf, type Suggestion } from "@/components/WhatIf";
import { applyFilters, getAllTrades, getPlaybooks, readFilters } from "@/lib/data";
import { MIN_GROUP, ruleValue } from "@/lib/trading/insights";
import { groupStats } from "@/lib/trading/stats";
import type { Grade, Trade } from "@/lib/trading/types";
import type { WhatIfRules } from "@/lib/trading/whatif";
import { TitleRow } from "../Toolbar";

export const metadata: Metadata = { title: "What-if" };

const DOW = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const hourLabel = (h: number) => `${h % 12 || 12} ${h < 12 ? "am" : "pm"}`;

/** Reads rules from the address, keeping only fields and values the simulator knows. */
function readRules(raw: string | string[] | undefined): WhatIfRules {
  if (typeof raw !== "string" || raw.length > 2000) return {};
  let v: Record<string, unknown>;
  try {
    v = JSON.parse(raw);
  } catch {
    return {};
  }
  if (!v || typeof v !== "object") return {};
  const out: WhatIfRules = {};
  const num = (x: unknown) => (typeof x === "number" && isFinite(x) && x > 0 ? x : undefined);
  const nums = (x: unknown, max: number) => (Array.isArray(x) ? x.filter((n): n is number => Number.isInteger(n) && n >= 0 && n <= max).slice(0, 24) : undefined);
  if (v.noMistakes === true) out.noMistakes = true;
  if (Array.isArray(v.setups)) out.setups = v.setups.filter((s): s is string => typeof s === "string").slice(0, 50);
  if (Array.isArray(v.grades)) out.grades = v.grades.filter((g): g is Grade => ["A", "B", "C", "D"].includes(g as string));
  if (v.side === "long" || v.side === "short") out.side = v.side;
  out.skipHours = nums(v.skipHours, 23);
  out.skipWeekdays = nums(v.skipWeekdays, 6);
  for (const k of ["skipAfterLossMinutes", "maxTradesPerDay", "stopAfterLosses", "dailyLossLimit", "dailyProfitStop", "capLossR", "capLossUsd"] as const) out[k] = num(v[k]);
  for (const k of Object.keys(out) as (keyof WhatIfRules)[]) {
    const x = out[k];
    if (x === undefined || (Array.isArray(x) && !x.length)) delete out[k];
  }
  return out;
}

/** Single rules worth trying, each with what it would have changed. */
function suggestions(list: Trade[]): Suggestion[] {
  const out: [string, WhatIfRules][] = [
    ["No trades with mistakes", { noMistakes: true }],
    ["Max 1 trade a day", { maxTradesPerDay: 1 }],
    ["Max 2 trades a day", { maxTradesPerDay: 2 }],
    ["Max 3 trades a day", { maxTradesPerDay: 3 }],
    ["Stop after 2 losses in a row", { stopAfterLosses: 2 }],
    ["Wait 10 minutes after a loss", { skipAfterLossMinutes: 10 }],
    ["Cap every loss at 1R", { capLossR: 1 }],
  ];
  if (list.some((t) => t.grade)) out.push(["Only A and B grades", { grades: ["A", "B"] }]);
  const setups = groupStats(list, (t) => t.setup).filter(([, s]) => s.n >= MIN_GROUP);
  const winners = setups.filter(([, s]) => s.expectancy > 0).map(([k]) => k);
  if (winners.length && winners.length < setups.length) out.push([`Only setups that make money (${winners.length})`, { setups: winners }]);
  const hours = groupStats(list, (t) => String(+t.openedAt.slice(11, 13))).filter(([, s]) => s.n >= MIN_GROUP).sort((a, b) => a[1].net - b[1].net);
  if (hours[0] && hours[0][1].net < 0) out.push([`Skip the ${hourLabel(+hours[0][0])} hour`, { skipHours: [+hours[0][0]] }]);
  const days = groupStats(list, (t) => String(new Date(t.closedAt.slice(0, 10) + "T12:00:00Z").getUTCDay())).filter(([, s]) => s.n >= MIN_GROUP).sort((a, b) => a[1].net - b[1].net);
  if (days[0] && days[0][1].net < 0) out.push([`Skip ${DOW[+days[0][0]]}s`, { skipWeekdays: [+days[0][0]] }]);
  return out
    .map(([label, rules]) => ({ label, rules, delta: ruleValue(list, rules).delta }))
    .filter((s) => Math.abs(s.delta) >= 1)
    .sort((a, b) => b.delta - a.delta);
}

export default async function WhatIfPage({ searchParams }: PageProps<"/what-if">) {
  const [all, playbooks] = await Promise.all([getAllTrades(), getPlaybooks()]);
  const sp = await searchParams;
  const list = applyFilters(all, readFilters(sp));
  if (!list.length) {
    return (
      <TitleRow all={all}>
        <h1>What-if</h1>
        <p className="sub">{all.length ? "No trades in this view." : "Import your trades, then replay them here with rules like “no trades after two losses” to see what they would have changed."}</p>
        {!all.length && <p style={{ marginTop: 20 }}><Link className="btn" href="/import">Import trades</Link></p>}
      </TitleRow>
    );
  }
  const setups = [...new Set([...playbooks.map((p) => p.name), ...list.map((t) => t.setup).filter((s): s is string => !!s)])].filter((s) => list.some((t) => t.setup === s)).sort();
  // The browser only needs what the replay reads.
  const slim = list.map((t) => ({ ...t, notes: null }));
  return (
    <>
      <TitleRow all={all}>
        <h1>What-if</h1>
        <p className="sub">Replay your own trades with rules you choose, and see what your results would have been. It shows which habits are costing you money.</p>
      </TitleRow>
      <WhatIf trades={slim} setups={setups} initial={readRules(sp.rules)} suggestions={suggestions(list)} />
    </>
  );
}
