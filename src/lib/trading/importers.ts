import { normHeader, parseCSV, parseDateTime, parseNumber, shiftHours } from "./csv";
import { pointValue } from "./instruments";
import type { Fill, ImportedTrade, Side } from "./types";

/**
 * Broker / platform CSV importers.
 *
 * Each format is recognised from its header row. Formats that export round trips map straight to trades;
 * formats that export fills or executions go through `fillsToTrades`, which rebuilds round trips by
 * following the position from flat to flat (scale-ins and partial exits stay in one trade).
 *
 * Header names below come from public guides and memory of each platform's export, not from verified
 * sample files. The generic importers catch anything close, so a renamed column usually still works.
 */

export type FormatId =
  | "tradovate-performance"
  | "tradovate-fills"
  | "topstepx"
  | "ninjatrader-trades"
  | "ninjatrader-executions"
  | "rithmic"
  | "ibkr"
  | "thinkorswim"
  | "webull"
  | "tradestation"
  | "generic-trades"
  | "generic-fills";

export const FORMATS: { id: FormatId; name: string; hint: string }[] = [
  { id: "tradovate-performance", name: "Tradovate Performance", hint: "Account Reports, Performance tab, Download CSV" },
  { id: "tradovate-fills", name: "Tradovate Fills / Orders", hint: "Account Reports, Fills or Orders tab, Download CSV" },
  { id: "topstepx", name: "TopstepX", hint: "Trades view, Export" },
  { id: "ninjatrader-trades", name: "NinjaTrader 8 Trades", hint: "Control Center, Account Performance, Trades tab, right-click, Export" },
  { id: "ninjatrader-executions", name: "NinjaTrader 8 Executions", hint: "Control Center, Executions tab, right-click, Export" },
  { id: "rithmic", name: "Rithmic R|Trader Pro", hint: "Recent Orders / Completed Orders, Export" },
  { id: "ibkr", name: "Interactive Brokers", hint: "Flex Query or Activity Statement, Trades section, CSV" },
  { id: "thinkorswim", name: "thinkorswim (Schwab)", hint: "Monitor, Account Statement, Export to file" },
  { id: "webull", name: "Webull", hint: "Orders, Order History, Export" },
  { id: "tradestation", name: "TradeStation", hint: "Trade Manager, Filled Orders, Export" },
  { id: "generic-trades", name: "Trade list (any platform)", hint: "One row per trade with entry and exit prices" },
  { id: "generic-fills", name: "Fill list (any platform)", hint: "One row per execution with side, quantity, price and time" },
];

type Cols = Map<string, number>;
class Row {
  constructor(private cols: Cols, private cells: string[]) {}
  get(...names: string[]): string {
    for (const n of names) {
      const i = this.cols.get(n);
      if (i != null) {
        const v = (this.cells[i] ?? "").trim();
        if (v !== "") return v;
      }
    }
    return "";
  }
  num(...names: string[]) {
    return parseNumber(this.get(...names));
  }
  /** Sum of absolute values of every listed column that has a number (fees are split across columns on some platforms). */
  sumAbs(...names: string[]) {
    let t = 0;
    for (const n of names) {
      const v = parseNumber(this.get(n));
      if (!isNaN(v)) t += Math.abs(v);
    }
    return t;
  }
}

// Header aliases, normalised (lower case, letters and digits only).
const A = {
  symbol: ["symbol", "contract", "contractname", "instrument", "ticker", "product", "market", "underlying", "name"],
  side: ["side", "buysell", "bs", "action", "direction", "marketpos", "longshort", "type", "transactiontype", "ordertype"],
  qty: ["qty", "quantity", "filledqty", "qtyfilled", "filled", "size", "contracts", "shares", "position", "lots", "fillqty", "totalqty"],
  price: ["price", "fillprice", "avgfillprice", "avgprice", "executionprice", "tprice", "tradeprice", "averageprice", "execprice", "netprice"],
  time: ["time", "datetime", "timestamp", "filltime", "exectime", "executiontime", "updatetime", "filledtime", "tradetime", "date", "tradedate", "createtime", "placedtime"],
  entry: ["entryprice", "entry", "avgentry", "avgentryprice", "openprice", "priceopen", "buyprice"],
  exit: ["exitprice", "exit", "avgexit", "avgexitprice", "closeprice", "priceclose", "sellprice"],
  open: ["entrytime", "opentime", "opened", "entrydate", "opendate", "entrydatetime", "enteredat", "opendatetime", "boughttimestamp"],
  close: ["exittime", "closetime", "closed", "exitdate", "closedate", "exitdatetime", "exitedat", "closedatetime", "soldtimestamp"],
  pnl: ["netpnl", "netprofit", "pnl", "profit", "profitloss", "realizedpnl", "realizedpl", "pl", "grosspnl", "net", "realized"],
  fees: ["fees", "fee", "commission", "commissions", "comm", "commfee", "ibcommission", "clearingfee", "exchangefee", "nfafee", "regfee", "totalfees"],
  account: ["account", "accountname", "accountid", "accountnumber", "acct"],
  status: ["status", "orderstatus"],
  id: ["id", "fillid", "executionid", "execid", "tradeid", "orderid", "ordernumber", "tradenumber"],
};
const NET_PNL = new Set(["netpnl", "netprofit", "net"]);

export interface ImportResult {
  format: { id: FormatId; name: string } | null;
  trades: ImportedTrade[];
  skippedRows: number;
  openPositions: number;
  warnings: string[];
}

export interface ImportOptions {
  /** Force a format instead of detecting it. */
  format?: FormatId;
  /** Hours to add to every timestamp (e.g. +1 to move Central time to Eastern). */
  shiftHours?: number;
  /** Fees per contract per side, used when the file has no fee column. */
  feePerContractSide?: number;
}

/**
 * Finds the header row: the row that matches the most known column names. Statements from thinkorswim and
 * Interactive Brokers put the trades section after other sections, often hundreds of rows in, so every row is
 * looked at (the earliest wins a tie).
 */
function findHeader(rows: string[][]): number {
  const known = new Set(Object.values(A).flat());
  let best = 0,
    bestScore = -1;
  for (let i = 0; i < rows.length; i++) {
    const score = rows[i].filter((c) => known.has(normHeader(c))).length;
    if (score > bestScore) {
      best = i;
      bestScore = score;
    }
  }
  return best;
}

const has = (h: Set<string>, ...names: string[]) => names.every((n) => h.has(n));
const any = (h: Set<string>, names: string[]) => names.some((n) => h.has(n));

export function detectFormat(headers: string[]): FormatId | null {
  const h = new Set(headers.map(normHeader));
  if (has(h, "buyprice", "sellprice", "boughttimestamp", "soldtimestamp")) return "tradovate-performance";
  if (has(h, "contractname", "enteredat", "exitedat")) return "topstepx";
  if (has(h, "marketpos", "entryprice", "exitprice")) return "ninjatrader-trades";
  if (has(h, "instrument", "action", "price", "time") && any(h, ["ex", "position", "orderid", "rate"])) return "ninjatrader-executions";
  if (has(h, "buysell") && any(h, ["avgfillprice", "fillprice"]) && any(h, ["qtyfilled", "filledqty", "fillqty"])) return "rithmic";
  if ((h.has("tprice") || h.has("tradeprice")) && any(h, ["datetime", "tradedate", "date"])) return "ibkr";
  if (has(h, "exectime", "side", "qty", "price") && any(h, ["poseffect", "spread"])) return "thinkorswim";
  if (any(h, ["filledtime"]) && any(h, ["avgprice"]) && h.has("side")) return "webull";
  if (has(h, "fillid", "contractid") || has(h, "bs", "contract")) return "tradovate-fills";
  if (has(h, "bs") || (has(h, "filledtime") && h.has("type"))) return "tradestation";
  if (any(h, A.entry) && any(h, A.exit)) return "generic-trades";
  if (any(h, A.side) && any(h, A.price) && any(h, A.time)) return "generic-fills";
  return null;
}

function parseSide(raw: string, qtySign = 1): "buy" | "sell" | null {
  const s = raw.trim().toLowerCase();
  if (/^(b|bot|buy|bought|long|buy to open|buy to cover|bto|btc)\b/.test(s) || s === "b") return "buy";
  if (/^(s|sld|sell|sold|short|sell short|sell to open|sell to close|sto|stc|ss)\b/.test(s) || s === "s") return "sell";
  if (!s && qtySign) return qtySign > 0 ? "buy" : "sell";
  return null;
}

const round2 = (v: number) => Math.round(v * 100) / 100;
const round6 = (v: number) => Math.round(v * 1e6) / 1e6;

export function importCsv(text: string, opts: ImportOptions = {}): ImportResult {
  const rows = parseCSV(text);
  const warnings: string[] = [];
  if (rows.length < 2) return { format: null, trades: [], skippedRows: 0, openPositions: 0, warnings: ["The file has no data rows."] };
  const hi = findHeader(rows);
  const headers = rows[hi];
  const fmt = opts.format ?? detectFormat(headers);
  if (!fmt) {
    return {
      format: null,
      trades: [],
      skippedRows: rows.length - hi - 1,
      openPositions: 0,
      warnings: ["Could not recognise this file. It needs either entry and exit prices per row, or side, quantity, price and time per fill."],
    };
  }
  const cols: Cols = new Map();
  headers.forEach((h, i) => {
    const k = normHeader(h);
    // Tradovate exports carry raw "_timestamp" (UTC) next to "Timestamp" (local): the plain name wins.
    if (!cols.has(k) || (headers[cols.get(k)!].trim().startsWith("_") && !h.trim().startsWith("_"))) cols.set(k, i);
  });
  // A statement can have more sections after the trades: a one-cell row is a section title, so stop there.
  const after = rows.slice(hi + 1);
  const end = after.findIndex((r) => r.filter((c) => c.trim() !== "").length === 1 && r[0].trim() !== "" && !/^\d/.test(r[0].trim()));
  let body = end === -1 ? after : after.slice(0, end);
  // IBKR Activity Statements start every row with its section name ("Trades,Header,…" then "Trades,Data,…"):
  // keep only the rows of the section the header belongs to.
  if (normHeader(headers[1] ?? "") === "header" && headers[0]?.trim()) body = body.filter((r) => r[0]?.trim() === headers[0].trim());
  const data = body.filter((r) => r.length > 1).map((r) => new Row(cols, r));
  const meta = FORMATS.find((f) => f.id === fmt)!;
  const shift = opts.shiftHours ?? 0;
  const t = (s: string) => {
    const v = parseDateTime(s);
    return v ? shiftHours(v, shift) : null;
  };

  let trades: ImportedTrade[] = [];
  let skipped = 0;
  let open = 0;

  const fillFormats: FormatId[] = ["tradovate-fills", "ninjatrader-executions", "rithmic", "ibkr", "thinkorswim", "webull", "tradestation", "generic-fills"];

  if (fillFormats.includes(fmt)) {
    const fills: Fill[] = [];
    for (const r of data) {
      const f = readFill(fmt, r, t, opts);
      if (f === "skip") continue;
      if (!f) {
        skipped++;
        continue;
      }
      fills.push(f);
    }
    const res = fillsToTrades(fills, fmt);
    trades = res.trades;
    open = res.openPositions;
  } else {
    for (const r of data) {
      const tr = readTrade(fmt, r, t, cols, opts);
      if (!tr) {
        skipped++;
        continue;
      }
      trades.push(tr);
    }
  }

  if (skipped) warnings.push(`${skipped} row${skipped === 1 ? "" : "s"} could not be read and were left out.`);
  if (open) warnings.push(`${open} position${open === 1 ? " was" : "s were"} still open at the end of the file and ${open === 1 ? "was" : "were"} left out.`);
  return { format: { id: fmt, name: meta.name }, trades, skippedRows: skipped, openPositions: open, warnings };
}

function readTrade(fmt: FormatId, r: Row, t: (s: string) => string | null, cols: Cols, opts: ImportOptions = {}): ImportedTrade | null {
  let symbol = "",
    side: Side = "long",
    qty = NaN,
    entry = NaN,
    exit = NaN,
    openedAt: string | null = null,
    closedAt: string | null = null,
    fees = 0,
    pnl = NaN,
    key = "";
  const account = r.get(...A.account) || null;

  if (fmt === "tradovate-performance") {
    const bought = t(r.get("boughttimestamp")),
      sold = t(r.get("soldtimestamp"));
    if (!bought || !sold) return null;
    const long = bought <= sold;
    symbol = r.get("symbol");
    side = long ? "long" : "short";
    qty = Math.abs(r.num("qty"));
    entry = long ? r.num("buyprice") : r.num("sellprice");
    exit = long ? r.num("sellprice") : r.num("buyprice");
    openedAt = long ? bought : sold;
    closedAt = long ? sold : bought;
    pnl = r.num("pnl"); // Tradovate's Performance P&L is before commissions.
    fees = r.sumAbs("commission", "commissions", "fees");
    pnl -= fees;
    key = `tv:${r.get("buyfillid")}:${r.get("sellfillid")}`;
  } else if (fmt === "topstepx") {
    symbol = r.get("contractname", "symbol");
    side = /short/i.test(r.get("type", "side")) ? "short" : "long";
    qty = Math.abs(r.num("size", "qty", "quantity"));
    entry = r.num("entryprice");
    exit = r.num("exitprice");
    openedAt = t(r.get("enteredat"));
    closedAt = t(r.get("exitedat"));
    fees = r.sumAbs("fees", "commissions", "commission");
    pnl = r.num("pnl", "profitandloss") - fees;
    key = r.get("id") ? `tsx:${r.get("id")}` : "";
  } else if (fmt === "ninjatrader-trades") {
    symbol = r.get("instrument");
    side = /short/i.test(r.get("marketpos")) ? "short" : "long";
    qty = Math.abs(r.num("qty", "quantity"));
    entry = r.num("entryprice");
    exit = r.num("exitprice");
    openedAt = t(r.get("entrytime"));
    closedAt = t(r.get("exittime"));
    fees = r.sumAbs("commission", "clearingfee", "exchangefee", "ipfee", "nfafee");
    pnl = r.num("profit") - fees;
    const n = r.get("tradenumber");
    key = n ? `nt:${account ?? ""}:${n}:${openedAt}` : "";
  } else {
    // generic-trades
    symbol = r.get(...A.symbol);
    const sideRaw = r.get(...A.side);
    side = parseSide(sideRaw) === "sell" ? "short" : "long";
    qty = Math.abs(r.num(...A.qty)) || 1;
    entry = r.num(...A.entry);
    exit = r.num(...A.exit);
    let o = r.get(...A.open),
      c = r.get(...A.close);
    const tm = r.get("time");
    if (tm && o && !/\d:\d/.test(o)) o += " " + tm;
    if (!o && !c) o = c = [r.get("date", "tradedate"), tm].filter(Boolean).join(" ");
    openedAt = t(o) ?? t(c);
    closedAt = t(c) ?? openedAt;
    fees = r.sumAbs(...A.fees.filter((f) => cols.has(f)));
    const pnlCol = A.pnl.find((p) => cols.has(p) && r.get(p) !== "");
    if (pnlCol) {
      pnl = r.num(pnlCol);
      if (!NET_PNL.has(pnlCol)) pnl -= fees;
    } else if (!isNaN(entry) && !isNaN(exit)) {
      pnl = (exit - entry) * (side === "long" ? 1 : -1) * qty * pointValue(symbol) - fees;
    }
  }

  // Tradovate's Performance report and some trade lists carry no fees: use the fee per contract the trader typed.
  if (!fees && opts.feePerContractSide && qty > 0 && !isNaN(pnl)) {
    fees = qty * opts.feePerContractSide * 2;
    pnl -= fees;
  }
  if (!symbol || !openedAt || !closedAt || isNaN(pnl) || !(qty > 0)) return null;
  const e = isNaN(entry) ? null : entry,
    x = isNaN(exit) ? null : exit;
  return {
    symbol,
    side,
    qty,
    entryPrice: e,
    exitPrice: x,
    openedAt,
    closedAt,
    fees: round2(fees),
    pnl: round2(pnl),
    account,
    importKey: key || `${fmt}:${account ?? ""}:${symbol}:${openedAt}:${closedAt}:${qty}:${e}:${x}:${round2(pnl)}`,
  };
}

function readFill(fmt: FormatId, r: Row, t: (s: string) => string | null, opts: ImportOptions): Fill | null | "skip" {
  const status = r.get(...A.status).toLowerCase();
  if (status && !/fill|exec|complete|done/.test(status)) return "skip";

  let symbol = r.get(...A.symbol);
  let qtyRaw = NaN,
    price = NaN,
    timeRaw = "",
    sideRaw = "";

  switch (fmt) {
    case "rithmic":
      qtyRaw = r.num("qtyfilled", "filledqty", "fillqty");
      price = r.num("avgfillprice", "fillprice");
      timeRaw = r.get("updatetime", "filltime", "createtime");
      sideRaw = r.get("buysell");
      break;
    case "ibkr":
      qtyRaw = r.num("quantity", "qty");
      price = r.num("tprice", "tradeprice", "price");
      timeRaw = r.get("datetime", "tradedate", "date");
      if (!/\d:\d|;\d/.test(timeRaw) && r.get("tradetime")) timeRaw += " " + r.get("tradetime");
      sideRaw = r.get("buysell", "side");
      if (/total|subtotal/i.test(r.get("header", "datadiscriminator"))) return "skip";
      break;
    case "thinkorswim":
      qtyRaw = r.num("qty");
      price = r.num("price", "netprice");
      timeRaw = r.get("exectime");
      sideRaw = r.get("side");
      break;
    case "ninjatrader-executions":
      qtyRaw = r.num("quantity", "qty");
      price = r.num("price");
      timeRaw = r.get("time");
      sideRaw = r.get("action");
      break;
    case "webull":
      qtyRaw = r.num("filled", "filledqty", "totalqty");
      price = r.num("avgprice", "price");
      timeRaw = r.get("filledtime", "placedtime");
      sideRaw = r.get("side");
      break;
    case "tradestation":
      qtyRaw = r.num("filled", "qtyfilled", "quantity", "qty");
      price = r.num("fillprice", "avgfillprice", "price");
      timeRaw = r.get("filledtime", "time", "date");
      sideRaw = r.get("bs", "side", "type");
      break;
    case "tradovate-fills":
      qtyRaw = r.num("filledqty", "qty", "quantity");
      price = r.num("avgfillprice", "avgprice", "price");
      timeRaw = r.get("filltime", "timestamp", "time", "date");
      sideRaw = r.get("bs", "buysell", "side", "action");
      symbol = symbol || r.get("contract");
      break;
    default:
      qtyRaw = r.num(...A.qty);
      price = r.num(...A.price);
      timeRaw = r.get(...A.time);
      if (r.get("date") && r.get("time") && !/\d:\d/.test(r.get("date"))) timeRaw = `${r.get("date")} ${r.get("time")}`;
      sideRaw = r.get(...A.side);
  }

  const side = parseSide(sideRaw, Math.sign(qtyRaw));
  const qty = Math.abs(qtyRaw);
  const time = t(timeRaw);
  if (!symbol || !side || !(qty > 0) || isNaN(price) || !time) return null;
  let fees = r.sumAbs(...A.fees);
  if (!fees && opts.feePerContractSide) fees = qty * opts.feePerContractSide;
  return { symbol, side, qty, price, time, fees, account: r.get(...A.account) || null, id: r.get(...A.id) || null };
}

/**
 * Rebuilds round-trip trades from fills. A trade opens when the position leaves flat and closes when it
 * returns to flat. A fill that flips the position closes the trade and opens a new one with the remainder.
 * Fills are grouped by account and symbol and processed in time order (file order breaks ties).
 */
export function fillsToTrades(fills: Fill[], source = "fills"): { trades: ImportedTrade[]; openPositions: number } {
  const groups = new Map<string, { f: Fill; i: number }[]>();
  fills.forEach((f, i) => {
    const k = `${f.account ?? ""}|${f.symbol}`;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push({ f, i });
  });

  const trades: ImportedTrade[] = [];
  let open = 0;

  for (const list of groups.values()) {
    list.sort((a, b) => (a.f.time < b.f.time ? -1 : a.f.time > b.f.time ? 1 : a.i - b.i));
    let pos = 0;
    let cur: {
      side: Side; openedAt: string; inQty: number; inCost: number; outQty: number; outCost: number; fees: number; ids: string[];
    } | null = null;

    for (const { f } of list) {
      let rem = f.side === "buy" ? f.qty : -f.qty;
      const feePerUnit = f.fees / f.qty;
      while (Math.abs(rem) > 1e-9) {
        if (!cur) {
          cur = { side: rem > 0 ? "long" : "short", openedAt: f.time, inQty: 0, inCost: 0, outQty: 0, outCost: 0, fees: 0, ids: [] };
        }
        if (f.id) cur.ids.push(f.id);
        if (pos === 0 || Math.sign(rem) === Math.sign(pos)) {
          const q = Math.abs(rem);
          cur.inQty += q;
          cur.inCost += q * f.price;
          cur.fees += q * feePerUnit;
          pos += rem;
          rem = 0;
        } else {
          const q = Math.min(Math.abs(rem), Math.abs(pos));
          cur.outQty += q;
          cur.outCost += q * f.price;
          cur.fees += q * feePerUnit;
          pos += Math.sign(rem) * q;
          rem -= Math.sign(rem) * q;
          if (Math.abs(pos) < 1e-9) {
            pos = 0;
            const sym = f.symbol;
            const entry = round6(cur.inCost / cur.inQty);
            const exit = round6(cur.outCost / cur.outQty);
            const dir = cur.side === "long" ? 1 : -1;
            const gross = (cur.outCost / cur.outQty - cur.inCost / cur.inQty) * dir * cur.outQty * pointValue(sym);
            trades.push({
              symbol: sym,
              side: cur.side,
              qty: cur.inQty,
              entryPrice: entry,
              exitPrice: exit,
              openedAt: cur.openedAt,
              closedAt: f.time,
              fees: round2(cur.fees),
              pnl: round2(gross - cur.fees),
              account: f.account,
              importKey: cur.ids.length
                ? `${source}:${f.account ?? ""}:${[...new Set(cur.ids)].join(",")}`.slice(0, 500)
                : `${source}:${f.account ?? ""}:${sym}:${cur.openedAt}:${f.time}:${cur.inQty}:${entry}:${exit}`,
            });
            cur = null;
          }
        }
      }
    }
    if (pos !== 0) open++;
  }
  trades.sort((a, b) => (a.closedAt < b.closedAt ? -1 : 1));
  return { trades, openPositions: open };
}
