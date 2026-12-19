/**
 * What the help assistant knows about Tradopus. Keep it in step with the app: when a feature changes, change its
 * section here. Each answer the assistant gives is grounded in the few sections that match the question best.
 */
export interface HelpSection {
  id: string;
  title: string;
  /** The page it lives on, linked in answers. */
  href?: string;
  keywords: string[];
  body: string;
}

export const HELP: HelpSection[] = [
  {
    id: "about",
    title: "What Tradopus is",
    keywords: ["what", "tradopus", "about", "journal", "app", "features", "overview", "edge"],
    body: "Tradopus is a trading journal and performance analytics app for futures and stock traders. Import your trades from your platform's CSV export (or sync a supported broker) and see your net P&L, win rate, profit factor, expectancy, drawdown, a daily P&L calendar, what each setup earns and what each mistake costs. Main pages: Dashboard, Journal, Trades, Reports, Insights, What-if, Playbooks, Risk, Import and Settings.",
  },
  {
    id: "import",
    title: "Importing trades from a CSV",
    href: "/import",
    keywords: ["import", "csv", "upload", "file", "export", "tradovate", "topstep", "topstepx", "ninjatrader", "rithmic", "thinkorswim", "webull", "tradestation", "ibkr", "interactive", "broker", "platform", "duplicate", "time", "timezone", "hours", "shift"],
    body: "Go to Import, pick the account the trades belong to (or type a new account name), and drop your platform's CSV export. Tradopus recognises the file from its header row: Tradovate (Performance, Fills or Orders), TopstepX (Trades), NinjaTrader 8 (Account Performance, Trades, Executions), Rithmic R|Trader Pro (Orders), Interactive Brokers (Flex Query or Activity Statement trades), thinkorswim (Account Statement, Account Trade History), Webull (Order history), TradeStation (Filled orders), or any generic file with a trade list (entry and exit prices) or a fill list (side, quantity, price, time). Fill files are rebuilt into round trips from flat to flat, so scale-ins and partial exits stay one trade and a reversal starts a new one. Re-importing the same file skips trades already saved. Times are stored as the platform wrote them; the import screen can shift them by whole hours if your platform exports in another time zone. If a file isn't recognised, send it to support with account numbers removed.",
  },
  {
    id: "sync",
    title: "Broker auto-sync",
    href: "/import",
    keywords: ["sync", "auto", "automatic", "connect", "broker", "ibkr", "interactive", "flex", "token", "query", "snaptrade", "api", "tradovate", "topstepx", "rithmic", "ninjatrader"],
    body: "Import has a Connect a broker section. Free connections supported: Interactive Brokers through the Flex Web Service (create a Flex Query under Performance & Reports, Flex Queries, then a Flex token under Settings, Flex Web Service; paste the query ID and token) and SnapTrade with a personal API key (client ID and consumer key; daily data, often date only). Keys are stored encrypted. Syncing runs while the app is open in your browser. Tradovate, TopstepX, NinjaTrader and Rithmic charge traders for API access, so those stay on CSV import.",
  },
  {
    id: "dashboard",
    title: "Dashboard",
    href: "/dashboard",
    keywords: ["dashboard", "home", "tiles", "widgets", "customize", "hide", "reorder", "drag", "edge", "score", "radar", "equity", "curve", "calendar", "percent", "dollars", "r", "units", "account", "size", "streak"],
    body: "The Dashboard shows stat tiles (net P&L, win rate, profit factor, average win and loss, streaks), an Edge score radar, the equity curve, net P&L by day, a monthly calendar, P&L by weekday, entry hour and setup, what mistakes cost, and recent trades. Use Customize to show or hide widgets and drag them to reorder. Switch figures between $, R and % (for % type your account size). Filters at the top narrow by account, instrument and month, and carry over when you move between pages.",
  },
  {
    id: "journal",
    title: "Daily journal",
    href: "/journal",
    keywords: ["journal", "day", "daily", "notes", "note", "diary", "green", "red", "days"],
    body: "Journal shows one card per trading day with that day's intraday P&L curve, stats, its trades and a note you can write for the day. Filter to green days, red days or days with notes.",
  },
  {
    id: "trades",
    title: "Trade view and trade page",
    href: "/trades",
    keywords: ["trades", "trade", "list", "table", "columns", "sort", "bulk", "delete", "review", "reviewed", "setup", "grade", "mistakes", "tags", "notes", "stop", "search", "edit"],
    body: "Trades lists every trade with P&L, ROI, initial risk, realized R, setup, grade and mistakes. Search by symbol, setup, tag or mistake; sort any column; choose columns under Columns; select trades for Bulk actions (mark reviewed, set the setup, add a mistake, delete). Open a trade to journal it: setup, A to D grade, mistakes, tags, notes, initial stop (for R-multiples), the playbook rules you followed, and your Mindset (feeling, confidence 1 to 5, whether you followed your plan). Mark a trade reviewed with the tick.",
  },
  {
    id: "chart",
    title: "Trade chart",
    keywords: ["chart", "candles", "bars", "replay", "entry", "exit", "markers", "price", "data", "mae", "mfe"],
    body: "Each trade's page shows a price chart with entry and exit markers, the stop line and the time held. Bars come from a free delayed market data source for futures and stocks: 1-minute bars cover about the last 30 days, 5-minute about 60 days, hourly about 2 years. For older trades or instruments without data, upload your own bars CSV on the trade page. MAE and MFE (how far a trade went against and for you) are worked out from 1 or 5-minute bars, or you can type them. Tick-by-tick replay is not available yet.",
  },
  {
    id: "reports",
    title: "Reports",
    href: "/reports",
    keywords: ["reports", "statistics", "stats", "breakdown", "symbol", "instrument", "setup", "time", "hour", "weekday", "duration", "expectancy", "profit factor", "drawdown"],
    body: "Reports break your results down by setup, mistake, hour opened, weekday, instrument, side, time in trade, grade, tag and account, so you can compare P&L, win rate and averages for each group.",
  },
  {
    id: "insights",
    title: "Insights",
    href: "/insights",
    keywords: ["insights", "findings", "mindset", "feeling", "emotion", "confidence", "discipline", "plan", "mae", "mfe", "exits", "psychology"],
    body: "Insights ranks findings by how many dollars they made or cost you (a group needs at least five trades), breaks results down by feeling, confidence before entry and plan followed or broken, shows a discipline meter, and summarises exits with MAE and MFE and a scatter plot. Add setups, mistakes and Mindset to trades to unlock more.",
  },
  {
    id: "whatif",
    title: "What-if simulator",
    href: "/what-if",
    keywords: ["what-if", "whatif", "simulate", "simulator", "rules", "replay", "max trades", "losses in a row", "stop", "loss limit", "target"],
    body: "What-if replays your own trades with rules you choose and shows what your results would have been: max trades a day, stop after N losses in a row, wait after a loss, daily loss limit, stop once up for the day, and cutting losses at a number of R or dollars. It shows what each rule is worth so you see which habits cost you money.",
  },
  {
    id: "playbooks",
    title: "Playbooks",
    href: "/playbooks",
    keywords: ["playbook", "playbooks", "setup", "setups", "strategy", "rules", "checklist"],
    body: "Playbooks hold each setup with its rules. For each one you see win rate, average R and what following every rule earned against skipping one. Setups found in your trades that have no playbook yet are listed so you can create one. Tick the rules you followed on each trade's page.",
  },
  {
    id: "risk",
    title: "Risk rules and R-multiples",
    href: "/risk",
    keywords: ["risk", "r", "r-multiple", "stop", "loss limit", "daily loss", "max risk", "contracts", "size", "rules", "1r"],
    body: "Risk lets you set your own daily loss limit, max risk per trade and max contracts, and checks every day against them: a chart of daily P&L against your loss limit and a list of days that broke a rule. Add each trade's initial stop to get R-multiples and see losses that went past 1R. Tradopus has no prop firm rules (no trailing drawdown or firm presets).",
  },
  {
    id: "account",
    title: "Account, sign-in and settings",
    href: "/settings",
    keywords: ["login", "sign", "signin", "password", "reset", "forgot", "google", "magic", "link", "email", "verify", "confirm", "settings", "profile", "name", "timezone", "delete account", "sessions", "sign out"],
    body: "Sign in with email and password, Google, or a magic link sent by email. Forgot your password: use Forgot password on the sign-in page. Settings holds your profile (name, experience, markets, platforms, time zone), your email address (changing it sends a confirmation link), a password (handy if you signed up with Google or a link), and sessions: sign out on this device or everywhere. If a confirmation email doesn't arrive, check spam and wait a few minutes before asking for another. To delete your account, send it through Feedback in the help bubble.",
  },
  {
    id: "accounts",
    title: "Trading accounts",
    keywords: ["accounts", "multiple accounts", "account", "combine", "filter", "evaluation", "funded"],
    body: "Trades belong to accounts. Create an account by typing its name on Import. Use the account filter at the top of each page to look at one account or all of them together.",
  },
  {
    id: "privacy",
    title: "Data, privacy and cost",
    keywords: ["privacy", "data", "secure", "security", "safe", "price", "pricing", "cost", "free", "paid", "subscription", "plan", "billing", "coffee", "donate", "donation", "support", "tip", "export", "mobile", "phone", "app"],
    body: "Your trades are private to your account and protected by row level security; broker keys are stored encrypted. Tradopus works in the browser on desktop and phone. Tradopus is free to use during early access, as an introductory offer; paid plans come later and users hear about them first. If it helps you, you can support it with the optional Buy me a coffee button in the header or on Settings. For billing, data export or deleting your data, use Send feedback in the help bubble. Feedback (ideas, bugs, questions, praise) goes to the team, who reply by email.",
  },
];

const WORD = /[a-z0-9&-]+/g;

/** The sections that match a question best, most relevant first. Plain keyword scoring: cheap and predictable. */
export function findSections(question: string, limit = 4): HelpSection[] {
  const q = question.toLowerCase();
  const words = new Set(q.match(WORD) ?? []);
  const scored = HELP.map((s) => {
    let score = 0;
    for (const k of s.keywords) {
      if (k.includes(" ") || k.includes("-")) {
        if (q.includes(k)) score += 3;
      } else if (words.has(k)) score += 2;
    }
    for (const w of s.title.toLowerCase().match(WORD) ?? []) if (w.length > 3 && words.has(w)) score += 1;
    return { s, score };
  });
  const hits = scored.filter((x) => x.score > 0).sort((a, b) => b.score - a.score).map((x) => x.s);
  return (hits.length ? hits : HELP.filter((s) => s.id === "about")).slice(0, limit);
}

export function sectionsAsContext(sections: HelpSection[]): string {
  return sections.map((s) => `## ${s.title}${s.href ? ` (page: ${s.href})` : ""}\n${s.body}`).join("\n\n");
}
