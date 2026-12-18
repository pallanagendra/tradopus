import { POINT_VALUE } from "./instruments";
import type { Account, Grade, Playbook, Trade } from "./types";

const p2 = (n: number) => String(n).padStart(2, "0");
const iso = (d: Date) =>
  `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}T${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}:00`;

export const SAMPLE_PLAYBOOKS: Playbook[] = [
  { id: "pb-orb", name: "Opening range break", description: "Trade the first clean break of the 15-minute opening range.", rules: ["Range set in the first 15 minutes", "5-minute close outside the range", "Volume above average on the break", "Stop on the other side of the range"] },
  { id: "pb-vwap", name: "VWAP reclaim", description: "Price loses VWAP, reclaims it and holds the retest.", rules: ["5-minute close back across VWAP", "Retest of VWAP holds", "Stop beyond the retest", "Target the prior swing"] },
  { id: "pb-poc", name: "POC rejection", description: "Fade a tag of the prior day's point of control.", rules: ["Tag of prior day POC", "Rejection wick on the 5-minute", "Delta diverges from price", "Stop beyond the wick"] },
  { id: "pb-trend", name: "Trend pullback", description: "Join the trend on a pullback to the 20 EMA.", rules: ["Higher timeframe trend agrees", "Pullback to the 20 EMA", "Entry on the first reversal bar", "Stop past the pullback extreme"] },
];

export const SAMPLE_ACCOUNT: Account = {
  id: "sample-account",
  name: "Sample account",
  broker: "Sample",
  dailyLossLimit: 200,
  maxRiskPerTrade: 125,
  maxContracts: 3,
};

/** Invented MES/MNQ trades for demo mode, Oct 1 to Nov 30 2026. Deterministic. */
export function sampleTrades(): Trade[] {
  let s = 11;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const SETUPS: [string, number, number][] = [
    ["Opening range break", 0.52, 2.0],
    ["VWAP reclaim", 0.6, 1.5],
    ["POC rejection", 0.46, 1.6],
    ["Trend pullback", 0.56, 1.6],
  ];
  const LOSS_MISTAKES = ["Moved stop", "Chased entry", "Oversized", "Revenge trade", "Traded into news"];
  const WIN_NOTES = [
    "Waited for the 5-minute close, then took the first pullback.",
    "Scaled out half at 1R, let the rest run to the prior day high.",
    "Patient entry after the reclaim held twice.",
  ];
  const LOSS_NOTES: Record<string, string> = {
    "Moved stop": "Stop was right, I dragged it hoping for a turn. Rule: the stop stays where I placed it.",
    "Chased entry": "Missed the first entry and jumped in late, three points worse.",
    Oversized: "Doubled size after two winners and gave it back.",
    "Revenge trade": "Took this one straight after a loss to win it back. No setup.",
    "Traded into news": "Forgot about the 10:00 data release. Spread blew out.",
  };
  const TAGS = ["Trend day", "Chop", "News day", "A+ setup"];
  const out: Trade[] = [];
  const px: Record<string, number> = { MES: 6880, MNQ: 25400 };
  let id = 1;
  for (let d = new Date(Date.UTC(2026, 9, 1)); d <= new Date(Date.UTC(2026, 10, 30)); d.setUTCDate(d.getUTCDate() + 1)) {
    const wd = d.getUTCDay();
    if (wd === 0 || wd === 6 || (d.getUTCMonth() === 10 && d.getUTCDate() === 26)) continue;
    const k = Math.floor(r() * 4);
    let mins = 570 + Math.floor(r() * r() * 200);
    for (let i = 0; i < k; i++) {
      const sym = r() < 0.55 ? "MES" : "MNQ";
      const [setup, wp, rr] = SETUPS[Math.floor(r() * 4)];
      const side = r() < 0.55 ? "long" : "short";
      const qty = sym === "MES" ? 1 + Math.floor(r() * 4) : 1 + Math.floor(r() * 3);
      const risk = sym === "MES" ? 2 + r() * 3 : 8 + r() * 14;
      const mistakes: string[] = [];
      const win = r() < wp;
      let pts: number;
      if (win) {
        pts = risk * rr * (0.5 + r());
        if (r() < 0.12) {
          mistakes.push("Early exit");
          pts *= 0.5;
        }
      } else {
        pts = -risk * (0.6 + r() * 0.5);
        if (r() < 0.45) {
          mistakes.push(LOSS_MISTAKES[Math.floor(r() * LOSS_MISTAKES.length)]);
          pts *= 1.6;
        }
      }
      pts = Math.round(pts * 4) / 4;
      px[sym] += (r() - 0.48) * (sym === "MES" ? 30 : 110);
      const entry = Math.round(px[sym] * 4) / 4;
      const dir = side === "long" ? 1 : -1;
      const exit = entry + pts * dir;
      const stopPrice = Math.round((entry - risk * dir) * 4) / 4;
      const rules = SAMPLE_PLAYBOOKS.find((p) => p.name === setup)!.rules;
      const rulesFollowed = mistakes.length || r() < 0.15 ? rules.filter(() => r() < 0.6) : rules;
      const o = new Date(d);
      o.setUTCMinutes(mins);
      const c = new Date(o);
      c.setUTCMinutes(c.getUTCMinutes() + 3 + Math.floor(r() * 35));
      mins = c.getUTCHours() * 60 + c.getUTCMinutes() + 5 + Math.floor(r() * 45);
      const fees = +(1.24 * qty).toFixed(2);
      const pnl = +(pts * qty * POINT_VALUE[sym] - fees).toFixed(2);
      const notes = mistakes.length ? LOSS_NOTES[mistakes[0]] ?? null : win && r() < 0.25 ? WIN_NOTES[Math.floor(r() * WIN_NOTES.length)] : null;
      const grade: Grade = mistakes.length ? (win ? "B" : "D") : win ? "A" : "C";
      out.push({
        id: `sample-${id++}`,
        accountId: SAMPLE_ACCOUNT.id,
        symbol: sym === "MES" ? "MESZ6" : "MNQZ6",
        side,
        qty,
        entryPrice: entry,
        exitPrice: exit,
        openedAt: iso(o),
        closedAt: iso(c),
        fees,
        pnl,
        setup,
        tags: r() < 0.35 ? [TAGS[Math.floor(r() * TAGS.length)]] : [],
        mistakes,
        notes,
        grade,
        source: "sample",
        stopPrice,
        plannedRisk: null,
        rulesFollowed,
        reviewed: false,
      });
    }
  }
  // Older sample trades are reviewed; the last few, and the odd one before them, are still waiting.
  out.forEach((t, i) => (t.reviewed = i < out.length - 6 && i % 9 !== 4));
  addSampleMindset(out);
  return out;
}

const FELT_AFTER: Record<string, string> = {
  "Moved stop": "Hesitant",
  "Chased entry": "FOMO",
  Oversized: "Greedy",
  "Revenge trade": "Revenge",
  "Traded into news": "Anxious",
  "Early exit": "Anxious",
};

/** Feelings, confidence and plan answers for the demo, on their own random sequence so the trades stay the same. */
function addSampleMindset(trades: Trade[]) {
  let s = 29;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const CALM = ["Calm", "Focused", "Confident", "Patient"];
  const OFF = ["Bored", "Tired", "Frustrated"];
  trades.forEach((t, i) => {
    // Leave the newest trades unjournaled, as a trader would.
    if (i >= trades.length - 4) return;
    const m = t.mistakes[0];
    if (m && FELT_AFTER[m]) t.emotions = [FELT_AFTER[m]];
    else if (r() < 0.16) t.emotions = [OFF[Math.floor(r() * OFF.length)]];
    else t.emotions = [CALM[Math.floor(r() * CALM.length)]];
    t.confidence = m ? 1 + Math.floor(r() * 3) : 3 + Math.floor(r() * 3);
    t.followedPlan = !m && r() > 0.08;
  });
}
