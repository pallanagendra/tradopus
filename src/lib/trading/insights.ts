import { excursionSummary } from "./excursion";
import { EMOTIONS, NEGATIVE_EMOTIONS, POSITIVE_EMOTIONS } from "./mindset";
import { followedPlan, rMultiple } from "./risk";
import { byClose, computeStats, dayOf, groupStats, minutesHeld, type Stats } from "./stats";
import type { Playbook, Trade } from "./types";
import { simulate, type WhatIfRules } from "./whatif";

export type Tone = "good" | "bad" | "info";

/** One plain-language finding about the trader's own results. */
export interface Insight {
  id: string;
  tone: Tone;
  title: string;
  detail: string;
  /** Dollars this finding is worth: money lost to a leak, or made by a strength. Used to rank findings. */
  impact: number;
  /** Where to look at the trades behind it. */
  href?: string;
  /** Rules for the what-if simulator that test the fix. */
  whatIf?: WhatIfRules;
}

export { EMOTIONS, NEGATIVE_EMOTIONS, POSITIVE_EMOTIONS };

/** Fewer trades than this in a group is too few to say anything about it. */
export const MIN_GROUP = 5;

const usd = (v: number) => `${v < 0 ? "−" : ""}$${Math.abs(Math.round(v)).toLocaleString("en-US")}`;
const pct = (v: number) => `${Math.round(v * 100)}%`;
const plural = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;
const DOW = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const hourLabel = (h: number) => `${h % 12 || 12} ${h < 12 ? "am" : "pm"}`;

/** Trade number within its day (1 = the day's first trade), by open time. */
export function tradeNumberInDay(list: Trade[]): Map<string, number> {
  const out = new Map<string, number>();
  const days = new Map<string, Trade[]>();
  for (const t of list) {
    const k = dayOf(t.closedAt);
    if (!days.has(k)) days.set(k, []);
    days.get(k)!.push(t);
  }
  for (const ts of days.values()) [...ts].sort((a, b) => (a.openedAt < b.openedAt ? -1 : 1)).forEach((t, i) => out.set(t.id, i + 1));
  return out;
}

/** Trades opened within `minutes` of a losing trade's close on the same day. */
export function revengeTrades(list: Trade[], minutes = 10): Set<string> {
  const out = new Set<string>();
  const sorted = [...list].sort((a, b) => (a.openedAt < b.openedAt ? -1 : 1));
  const losses = byClose(list).filter((t) => t.pnl < 0);
  for (const t of sorted) {
    const open = Date.parse(t.openedAt + "Z");
    const day = dayOf(t.openedAt);
    if (losses.some((l) => l.id !== t.id && dayOf(l.closedAt) === day && open >= Date.parse(l.closedAt + "Z") && open - Date.parse(l.closedAt + "Z") <= minutes * 60000)) out.add(t.id);
  }
  return out;
}

/** Trades with any sign of a slip: a mistake tag, a negative feeling, or the plan not followed. */
export function isSlip(t: Trade, playbooks: Map<string, Playbook>): boolean {
  if (t.mistakes.length) return true;
  if (t.emotions?.some((e) => NEGATIVE_EMOTIONS.includes(e))) return true;
  const plan = t.followedPlan ?? followedPlan(t, playbooks);
  return plan === false;
}

export interface DayDiscipline {
  day: string;
  trades: number;
  clean: number;
  pnl: number;
}

/** Whether the trader has gone through a trade at all: marked it reviewed or logged anything about how it went. */
export const isJournaled = (t: Trade) =>
  t.reviewed || t.mistakes.length > 0 || (t.emotions?.length ?? 0) > 0 || t.followedPlan != null || t.rulesFollowed.length > 0 || t.grade != null;

/**
 * Share of each day's trades that were clean (no slip), oldest first. Only trades the trader has gone through count:
 * a freshly imported trade has no mistakes simply because nobody has looked at it yet.
 */
export function disciplineByDay(list: Trade[], playbooks: Map<string, Playbook>): DayDiscipline[] {
  const m = new Map<string, DayDiscipline>();
  for (const t of byClose(list).filter(isJournaled)) {
    const k = dayOf(t.closedAt);
    const d = m.get(k) ?? { day: k, trades: 0, clean: 0, pnl: 0 };
    d.trades++;
    if (!isSlip(t, playbooks)) d.clean++;
    d.pnl += t.pnl;
    m.set(k, d);
  }
  return [...m.values()];
}

const better = (a: Stats, b: Stats) => a.expectancy - b.expectancy;

/** Plain-language findings, biggest money first. Groups with too few trades are left out. */
export function buildInsights(list: Trade[], playbooks: Playbook[]): Insight[] {
  const out: Insight[] = [];
  if (list.length < MIN_GROUP) return out;
  const pbs = new Map(playbooks.map((p) => [p.name, p]));
  const all = computeStats(list);

  // Cost of mistakes.
  const withMistakes = list.filter((t) => t.mistakes.length);
  if (withMistakes.length) {
    const s = computeStats(withMistakes);
    const worst = groupStats(withMistakes, (t) => t.mistakes).sort((a, b) => a[1].net - b[1].net)[0];
    if (s.net < 0)
      out.push({
        id: "mistakes",
        tone: "bad",
        title: `Mistakes cost you ${usd(-s.net)}`,
        detail: `${plural(withMistakes.length, "trade")} tagged with a mistake netted ${usd(s.net)}. Without them you'd be at ${usd(all.net - s.net)} instead of ${usd(all.net)}. The costliest is “${worst[0]}”: ${usd(worst[1].net)} over ${plural(worst[1].n, "trade")}.`,
        impact: s.net,
        href: `/trades?q=${encodeURIComponent(worst[0])}`,
        whatIf: { noMistakes: true },
      });
  }

  // Revenge trades.
  const rev = revengeTrades(list);
  if (rev.size >= 3) {
    const s = computeStats(list.filter((t) => rev.has(t.id)));
    const rest = computeStats(list.filter((t) => !rev.has(t.id)));
    if (s.expectancy < rest.expectancy)
      out.push({
        id: "revenge",
        tone: "bad",
        title: s.net < 0 ? `Trades right after a loss lost ${usd(-s.net)}` : "Trades right after a loss do worse",
        detail: `${plural(rev.size, "trade")} opened within 10 minutes of a loss won ${pct(s.winRate)} of the time and averaged ${usd(s.expectancy)}, against ${pct(rest.winRate)} and ${usd(rest.expectancy)} for the rest. A short break after a loss would help.`,
        impact: Math.min(s.net, (s.expectancy - rest.expectancy) * s.n),
        whatIf: { skipAfterLossMinutes: 10 },
      });
  }

  // Overtrading: results by trade number within the day.
  const num = tradeNumberInDay(list);
  const late = list.filter((t) => (num.get(t.id) ?? 1) > 2);
  if (late.length >= MIN_GROUP) {
    const s = computeStats(late);
    const early = computeStats(list.filter((t) => (num.get(t.id) ?? 1) <= 2));
    if (s.net < 0 && early.net > s.net)
      out.push({
        id: "overtrading",
        tone: "bad",
        title: `Your 3rd trade of the day onwards lost ${usd(-s.net)}`,
        detail: `Your first two trades each day netted ${usd(early.net)} (${pct(early.winRate)} winners). Every trade after that netted ${usd(s.net)} (${pct(s.winRate)} winners). Try stopping after two trades.`,
        impact: s.net,
        whatIf: { maxTradesPerDay: 2 },
      });
    else if (early.net < s.net && early.net < 0)
      out.push({
        id: "slow-start",
        tone: "info",
        title: "You trade better once the day is under way",
        detail: `Your first two trades each day netted ${usd(early.net)}, the rest ${usd(s.net)}. Waiting for the open to settle may help.`,
        impact: early.net / 2,
      });
  }

  // Losses bigger than the risk planned.
  const big = list.filter((t) => {
    const r = rMultiple(t);
    return r != null && r < -1.1;
  });
  if (big.length >= 2) {
    const s = computeStats(big);
    const saved = ruleValue(list, { capLossR: 1 }).delta;
    out.push({
      id: "oversized-losses",
      tone: "bad",
      title: `${plural(big.length, "loss", "losses")} went past your stop`,
      detail: `They cost ${usd(-s.net)}. Holding every loss to 1R would have saved about ${usd(saved)}. A stop that's moved, slipped or missing is the usual cause.`,
      impact: -saved,
      href: "/risk",
      whatIf: { capLossR: 1 },
    });
  }

  // Hours.
  const hours = groupStats(list, (t) => String(+t.openedAt.slice(11, 13))).filter(([, s]) => s.n >= MIN_GROUP);
  if (hours.length >= 2) {
    const sorted = [...hours].sort((a, b) => a[1].net - b[1].net);
    const [wk, ws] = sorted[0];
    const [bk, bs] = sorted[sorted.length - 1];
    if (ws.net < 0)
      out.push({
        id: "worst-hour",
        tone: "bad",
        title: `The ${hourLabel(+wk)} hour is your weakest`,
        detail: `${plural(ws.n, "trade")} opened between ${hourLabel(+wk)} and ${hourLabel((+wk + 1) % 24)} netted ${usd(ws.net)} with ${pct(ws.winRate)} winners.`,
        impact: ws.net,
        href: "/reports",
        whatIf: { skipHours: [+wk] },
      });
    if (bs.net > 0)
      out.push({
        id: "best-hour",
        tone: "good",
        title: `The ${hourLabel(+bk)} hour is your best`,
        detail: `${plural(bs.n, "trade")} opened in that hour netted ${usd(bs.net)} with ${pct(bs.winRate)} winners and a profit factor of ${bs.profitFactor === Infinity ? "∞" : bs.profitFactor.toFixed(2)}.`,
        impact: bs.net / 2,
        href: "/reports",
      });
  }

  // Weekdays.
  const days = groupStats(list, (t) => String(new Date(dayOf(t.closedAt) + "T12:00:00Z").getUTCDay())).filter(([, s]) => s.n >= MIN_GROUP);
  if (days.length >= 3) {
    const [wk, ws] = [...days].sort((a, b) => a[1].net - b[1].net)[0];
    if (ws.net < 0)
      out.push({
        id: "worst-weekday",
        tone: "bad",
        title: `${DOW[+wk]}s cost you ${usd(-ws.net)}`,
        detail: `${plural(ws.n, "trade")} on ${DOW[+wk]}s, ${pct(ws.winRate)} winners. Every other weekday together netted ${usd(all.net - ws.net)}.`,
        impact: ws.net,
        whatIf: { skipWeekdays: [+wk] },
      });
  }

  // Setups.
  const setups = groupStats(list, (t) => t.setup).filter(([, s]) => s.n >= MIN_GROUP);
  if (setups.length >= 2) {
    const sorted = [...setups].sort((a, b) => better(a[1], b[1]));
    const [bk, bs] = sorted[sorted.length - 1];
    const [wk, ws] = sorted[0];
    if (bs.net > 0)
      out.push({
        id: "best-setup",
        tone: "good",
        title: `“${bk}” is your edge`,
        detail: `${plural(bs.n, "trade")}, ${pct(bs.winRate)} winners, ${usd(bs.expectancy)} a trade on average and ${usd(bs.net)} in all. Give it more of your attention.`,
        impact: bs.net / 2,
        href: "/playbooks",
        whatIf: { setups: setups.filter(([, s]) => s.expectancy > 0).map(([k]) => k) },
      });
    if (ws.net < 0)
      out.push({
        id: "worst-setup",
        tone: "bad",
        title: `“${wk}” is losing money`,
        detail: `${plural(ws.n, "trade")}, ${pct(ws.winRate)} winners, ${usd(ws.net)} in all. Review its rules or stop trading it for a while.`,
        impact: ws.net,
        href: "/playbooks",
        whatIf: { setups: setups.filter(([k]) => k !== wk).map(([k]) => k) },
      });
  }

  // Long vs short.
  const sides = groupStats(list, (t) => t.side);
  if (sides.length === 2 && sides.every(([, s]) => s.n >= MIN_GROUP)) {
    const [wk, ws] = [...sides].sort((a, b) => a[1].net - b[1].net)[0];
    const [, bs] = [...sides].sort((a, b) => a[1].net - b[1].net)[1];
    if (ws.net < 0 && bs.net > 0)
      out.push({
        id: "side",
        tone: "bad",
        title: `Your ${wk} trades are losing`,
        detail: `${wk === "long" ? "Longs" : "Shorts"} netted ${usd(ws.net)} over ${plural(ws.n, "trade")}, while ${wk === "long" ? "shorts" : "longs"} made ${usd(bs.net)}.`,
        impact: ws.net,
        whatIf: { side: wk === "long" ? "short" : "long" },
      });
  }

  // Holding losers longer than winners.
  const winners = list.filter((t) => t.pnl > 0);
  const losers = list.filter((t) => t.pnl < 0);
  if (winners.length >= MIN_GROUP && losers.length >= MIN_GROUP) {
    const avgHold = (ts: Trade[]) => ts.reduce((a, t) => a + minutesHeld(t), 0) / ts.length;
    const hw = avgHold(winners),
      hl = avgHold(losers);
    if (hl > hw * 1.3 && hl - hw >= 2)
      out.push({
        id: "hold-losers",
        tone: "bad",
        title: "You hold losers longer than winners",
        detail: `Losing trades stay open ${Math.round(hl)} minutes on average, winners ${Math.round(hw)}. Hoping a loser comes back, and taking winners early, is a common leak.`,
        impact: -Math.abs(all.avgLoss) * 0.1 * losers.length,
      });
    else if (hw > hl * 1.3)
      out.push({
        id: "hold-winners",
        tone: "good",
        title: "You let winners run and cut losers",
        detail: `Winners stay open ${Math.round(hw)} minutes on average, losers ${Math.round(hl)}.`,
        impact: all.avgWin * 0.05 * winners.length,
      });
  }

  // Following the plan.
  const planned = list.map((t) => [t, t.followedPlan ?? followedPlan(t, pbs)] as const).filter(([, p]) => p != null);
  const yes = planned.filter(([, p]) => p).map(([t]) => t);
  const no = planned.filter(([, p]) => !p).map(([t]) => t);
  if (yes.length >= 3 && no.length >= 3) {
    const sy = computeStats(yes),
      sn = computeStats(no);
    if (sy.expectancy > sn.expectancy)
      out.push({
        id: "plan",
        tone: sn.net < 0 ? "bad" : "info",
        title: "Your plan works when you follow it",
        detail: `Trades that followed the plan averaged ${usd(sy.expectancy)} (${pct(sy.winRate)} winners). Trades that didn't averaged ${usd(sn.expectancy)} (${pct(sn.winRate)} winners), ${usd(sn.net)} in all.`,
        impact: sn.net < 0 ? sn.net : ((sn.expectancy - sy.expectancy) * sn.n) / 2,
      });
  }

  // Feelings.
  const felt = groupStats(list, (t) => t.emotions ?? []).filter(([, s]) => s.n >= 3);
  if (felt.length) {
    const [wk, ws] = [...felt].sort((a, b) => a[1].net - b[1].net)[0];
    if (ws.net < 0)
      out.push({
        id: "emotion",
        tone: "bad",
        title: `Trading while “${wk}” cost you ${usd(-ws.net)}`,
        detail: `${plural(ws.n, "trade")} where you felt ${wk.toLowerCase()} going in won ${pct(ws.winRate)} of the time. When you notice it, step away for a few minutes before the next trade.`,
        impact: ws.net,
      });
    const good = felt.filter(([k, s]) => POSITIVE_EMOTIONS.includes(k) && s.n >= MIN_GROUP).sort((a, b) => b[1].expectancy - a[1].expectancy);
    const [bk, bs] = good[0] ?? ["", computeStats([])];
    if (bs.net > 0 && bk !== wk)
      out.push({
        id: "emotion-best",
        tone: "good",
        title: `You trade best when “${bk}”`,
        detail: `${plural(bs.n, "trade")}, ${pct(bs.winRate)} winners, ${usd(bs.expectancy)} a trade on average.`,
        impact: bs.net / 3,
      });
  }

  // Sizing up.
  const sizes = list.map((t) => t.qty).sort((a, b) => a - b);
  const median = sizes[Math.floor(sizes.length / 2)];
  const bigSize = list.filter((t) => t.qty > median);
  if (bigSize.length >= MIN_GROUP && median > 0) {
    const sb = computeStats(bigSize),
      sr = computeStats(list.filter((t) => t.qty <= median));
    if (sb.net < 0 && sr.net > 0)
      out.push({
        id: "size",
        tone: "bad",
        title: `Bigger size is costing you`,
        detail: `Trades above your usual ${plural(median, "contract")} netted ${usd(sb.net)}. Trades at your usual size or smaller made ${usd(sr.net)}.`,
        impact: sb.net,
      });
  }

  // Exits, from MAE/MFE.
  const ex = excursionSummary(list);
  if (ex.counted >= MIN_GROUP) {
    if (ex.winnerCapture != null && ex.winnerCapture < 0.6 && ex.leftOnTable > 0)
      out.push({
        id: "exits",
        tone: "bad",
        title: `Winners kept ${pct(ex.winnerCapture)} of their best open profit`,
        detail: `On average your winning trades gave back ${pct(1 - ex.winnerCapture)} of the most they were up, about ${usd(ex.leftOnTable)} in all across ${plural(ex.counted, "trade")} with MAE/MFE recorded. A trailing stop or a scale-out plan may keep more.`,
        impact: -ex.leftOnTable / 3,
      });
    if (ex.losersOnceUp1R >= 2)
      out.push({
        id: "losers-once-up",
        tone: "bad",
        title: `${plural(ex.losersOnceUp1R, "loser")} were 1R in profit first`,
        detail: "These trades were up at least as much as you risked before turning into losses. A rule to move the stop to break-even at 1R would have saved them.",
        impact: -ex.losersOnceUp1R * Math.abs(all.avgLoss),
      });
  }

  // Strengths that need no fix.
  if (all.profitFactor > 1.5 && all.n >= 20)
    out.push({
      id: "pf",
      tone: "good",
      title: `A profit factor of ${all.profitFactor === Infinity ? "∞" : all.profitFactor.toFixed(2)}`,
      detail: `You make ${all.profitFactor === Infinity ? "money with no losses" : `$${all.profitFactor.toFixed(2)} for every $1 you lose`}. Above 1.5 is solid.`,
      impact: all.net / 4,
    });

  return out.sort((a, b) => Math.abs(b.impact) - Math.abs(a.impact));
}

/** What a single rule would have changed, for the simulator's "what each rule is worth" table. */
export function ruleValue(list: Trade[], rules: WhatIfRules): { net: number; delta: number; kept: number } {
  const r = simulate(list, rules);
  const net = r.kept.reduce((a, t) => a + t.pnl, 0);
  const real = list.reduce((a, t) => a + t.pnl, 0);
  return { net, delta: net - real, kept: r.kept.length };
}
