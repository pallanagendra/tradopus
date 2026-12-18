import { describe, expect, it } from "vitest";
import { parseDateTime, parseNumber } from "./csv";
import { detectFormat, fillsToTrades, importCsv } from "./importers";
import { pointValue, rootSymbol } from "./instruments";
import { computeStats } from "./stats";
import { sampleTrades } from "./sample";

describe("parsing helpers", () => {
  it("reads money in the formats platforms export", () => {
    expect(parseNumber("$(12.50)")).toBe(-12.5);
    expect(parseNumber("-$1,234.50")).toBe(-1234.5);
    expect(parseNumber("12.50-")).toBe(-12.5);
    expect(parseNumber("$ 40.00")).toBe(40);
    expect(parseNumber("")).toBeNaN();
  });
  it("reads dates in the formats platforms export", () => {
    expect(parseDateTime("11/03/2026 09:41:12")).toBe("2026-11-03T09:41:12");
    expect(parseDateTime("11/3/2026 1:05:00 PM")).toBe("2026-11-03T13:05:00");
    expect(parseDateTime("2026-11-03T09:41:12.123-05:00")).toBe("2026-11-03T09:41:12");
    expect(parseDateTime("2026-11-03, 09:41:12")).toBe("2026-11-03T09:41:12");
    expect(parseDateTime("20261103;094112")).toBe("2026-11-03T09:41:12");
    expect(parseDateTime("11/3/26 09:41:12")).toBe("2026-11-03T09:41:12");
    expect(parseDateTime("03-Nov-2026 09:41")).toBe("2026-11-03T09:41:00");
  });
  it("finds futures roots and point values", () => {
    expect(rootSymbol("MESZ6")).toBe("MES");
    expect(rootSymbol("/MNQZ26")).toBe("MNQ");
    expect(rootSymbol("MES 12-26")).toBe("MES");
    expect(rootSymbol("ESZ6")).toBe("ES");
    expect(rootSymbol("F.US.MNQZ26")).toBe("MNQ");
    expect(rootSymbol("AAPL")).toBe("AAPL");
    expect(rootSymbol("SILZ6")).toBe("SIL");
    expect(pointValue("MNQZ6")).toBe(2);
    expect(pointValue("AAPL")).toBe(1);
  });
});

describe("format detection and import", () => {
  it("Tradovate Performance: round trips, longs and shorts", () => {
    const csv = `symbol,_priceFormat,_priceFormatType,_tickSize,buyFillId,sellFillId,qty,buyPrice,sellPrice,pnl,boughtTimestamp,soldTimestamp,duration
MESZ6,-2,0,0.25,101,102,2,6900.25,6905.75,$55.00,11/03/2026 09:31:05,11/03/2026 09:40:10,9min 5sec
MNQZ6,-2,0,0.25,104,103,1,25500.00,25510.00,$20.00,11/03/2026 10:05:00,11/03/2026 10:01:00,4min`;
    const r = importCsv(csv);
    expect(r.format?.id).toBe("tradovate-performance");
    expect(r.trades).toHaveLength(2);
    expect(r.trades[0]).toMatchObject({ side: "long", qty: 2, entryPrice: 6900.25, exitPrice: 6905.75, pnl: 55, openedAt: "2026-11-03T09:31:05" });
    expect(r.trades[1]).toMatchObject({ side: "short", entryPrice: 25510, exitPrice: 25500, openedAt: "2026-11-03T10:01:00", closedAt: "2026-11-03T10:05:00" });
  });

  it("TopstepX: round trips with fees subtracted", () => {
    const csv = `Id,ContractName,EnteredAt,ExitedAt,EntryPrice,ExitPrice,Fees,PnL,Size,Type,TradeDay,TradeDuration,Commissions
9001,MNQZ6,11/04/2026 09:35:00 -05:00,11/04/2026 09:50:00 -05:00,25600,25580,0.74,40,1,Short,11/04/2026,00:15:00,0.50`;
    const r = importCsv(csv);
    expect(r.format?.id).toBe("topstepx");
    expect(r.trades[0]).toMatchObject({ symbol: "MNQZ6", side: "short", pnl: 38.76, fees: 1.24, importKey: "tsx:9001" });
  });

  it("NinjaTrader 8 Trades grid", () => {
    const csv = `Trade number,Instrument,Account,Strategy,Market pos.,Qty,Entry price,Exit price,Entry time,Exit time,Entry name,Exit name,Profit,Cum. net profit,Commission,MAE,MFE,ETD,Bars
1,MES 12-26,Sim101,,Long,3,6890.5,6886.5,11/5/2026 9:45:10 AM,11/5/2026 9:52:00 AM,Entry,Stop1,($60.00),($63.72),$3.72,$75.00,$15.00,$75.00,3`;
    const r = importCsv(csv);
    expect(r.format?.id).toBe("ninjatrader-trades");
    expect(r.trades[0]).toMatchObject({ symbol: "MES 12-26", side: "long", qty: 3, pnl: -63.72, fees: 3.72, account: "Sim101" });
  });

  it("Rithmic fills rebuild into a scaled trade", () => {
    const csv = `Account,Status,Buy/Sell,Qty To Fill,Symbol,Exchange,Avg Fill Price,Qty Filled,Update Time,Order Number
APEX-1,Filled,B,1,MESZ6,CME,6900.00,1,2026-11-06 09:30:01,1
APEX-1,Filled,B,1,MESZ6,CME,6898.00,1,2026-11-06 09:31:00,2
APEX-1,Cancelled,S,2,MESZ6,CME,,0,2026-11-06 09:32:00,3
APEX-1,Filled,S,2,MESZ6,CME,6904.00,2,2026-11-06 09:40:00,4`;
    const r = importCsv(csv);
    expect(r.format?.id).toBe("rithmic");
    expect(r.trades).toHaveLength(1);
    expect(r.trades[0]).toMatchObject({ side: "long", qty: 2, entryPrice: 6899, exitPrice: 6904, pnl: 50, account: "APEX-1" });
  });

  it("Interactive Brokers trades with signed quantity and negative commission", () => {
    const csv = `Symbol,DateTime,Quantity,TradePrice,IBCommission,Buy/Sell
MESZ6,"20261107;093000",-2,6910.25,-1.24,SELL
MESZ6,"20261107;094500",2,6905.25,-1.24,BUY`;
    const r = importCsv(csv);
    expect(r.format?.id).toBe("ibkr");
    expect(r.trades[0]).toMatchObject({ side: "short", qty: 2, pnl: 47.52, fees: 2.48 });
  });

  it("thinkorswim account statement with preamble rows", () => {
    const csv = `This document was exported from the paperMoney platform.

Account Trade History
,Exec Time,Spread,Side,Qty,Pos Effect,Symbol,Exp,Strike,Type,Price,Net Price,Order Type
,11/9/26 09:35:00,FUTURE,BUY,+1,TO OPEN,/MNQZ26,DEC 26,,FUTURE,25400.00,25400.00,MKT
,11/9/26 09:41:00,FUTURE,SELL,-1,TO CLOSE,/MNQZ26,DEC 26,,FUTURE,25425.50,25425.50,LMT`;
    const r = importCsv(csv);
    expect(r.format?.id).toBe("thinkorswim");
    expect(r.trades[0]).toMatchObject({ side: "long", qty: 1, pnl: 51 });
  });

  it("generic trade list with loose headers", () => {
    const csv = `Date,Time,Ticker,Direction,Contracts,Entry Price,Exit Price,Commission
2026-11-10,10:00,MESZ6,Short,1,6920,6915,1.24`;
    const r = importCsv(csv);
    expect(r.format?.id).toBe("generic-trades");
    expect(r.trades[0]).toMatchObject({ side: "short", pnl: 23.76, openedAt: "2026-11-10T10:00:00" });
  });

  it("generic fills that flip from long to short", () => {
    const { trades, openPositions } = fillsToTrades([
      { symbol: "MES", side: "buy", qty: 1, price: 100, time: "2026-11-11T09:30:00", fees: 0, account: null, id: null },
      { symbol: "MES", side: "sell", qty: 2, price: 102, time: "2026-11-11T09:35:00", fees: 0, account: null, id: null },
      { symbol: "MES", side: "buy", qty: 1, price: 101, time: "2026-11-11T09:40:00", fees: 0, account: null, id: null },
    ]);
    expect(openPositions).toBe(0);
    expect(trades.map((t) => [t.side, t.pnl])).toEqual([
      ["long", 10],
      ["short", 5],
    ]);
  });

  it("reports unknown files and open positions", () => {
    expect(importCsv("a,b\n1,2").format).toBeNull();
    const r = importCsv(`Symbol,Side,Qty,Price,Time\nMES,Buy,1,100,2026-11-12 09:30`);
    expect(r.openPositions).toBe(1);
    expect(r.trades).toHaveLength(0);
  });

  it("time shift moves every timestamp", () => {
    const r = importCsv(`Symbol,Side,Qty,Entry Price,Exit Price,Entry Time,Exit Time\nMES,Long,1,100,101,2026-11-12 23:30,2026-11-13 00:10`, { shiftHours: 1 });
    expect(r.trades[0].openedAt).toBe("2026-11-13T00:30:00");
  });

  it("detects formats from headers alone", () => {
    expect(detectFormat(["Instrument", "Action", "Quantity", "Price", "Time", "ID", "E/X", "Position"])).toBe("ninjatrader-executions");
    expect(detectFormat(["orderId", "Account", "B/S", "Contract", "avgPrice", "filledQty", "Fill Time", "Status"])).toBe("tradovate-fills");
  });
});

describe("stats", () => {
  it("computes profit factor, win rate and drawdown on sample data", () => {
    const s = computeStats(sampleTrades());
    expect(s.n).toBeGreaterThan(40);
    expect(s.profitFactor).toBeGreaterThan(1);
    expect(s.maxDrawdown).toBeLessThanOrEqual(0);
    expect(s.wins + s.losses).toBeLessThanOrEqual(s.n);
  });
});

describe("statements and quirks found in end-to-end testing", () => {
  it("finds the trades section of a thinkorswim statement past row 40 and stops at the next section", () => {
    const cash = Array.from({ length: 60 }, (_, i) => `11/3/26,09:${String(i).padStart(2, "0")}:00,TRD,${i},BOT +1 /MESZ26 @6850,,-1.24,1000.00`).join("\n");
    const csv = `Account Statement\n\nCash Balance\nDATE,TIME,TYPE,REF #,DESCRIPTION,Misc Fees,Commissions & Fees,AMOUNT,BALANCE\n${cash}\n\nAccount Trade History\n,Exec Time,Spread,Side,Qty,Pos Effect,Symbol,Exp,Strike,Type,Price,Net Price,Order Type\n,11/3/26 09:41:12,FUTURE,BUY,+1,TO OPEN,/MESZ26,DEC 26,,FUTURE,6850.25,6850.25,MKT\n,11/3/26 09:45:12,FUTURE,SELL,-1,TO CLOSE,/MESZ26,DEC 26,,FUTURE,6852.25,6852.25,MKT\n\nProfits and Losses\nSymbol,Description,P/L Open,P/L Day\n/MESZ26,Micro E-mini,$0.00,$10.00\n`;
    const r = importCsv(csv);
    expect(r.format?.id).toBe("thinkorswim");
    expect(r.trades).toHaveLength(1);
    expect(r.trades[0].pnl).toBe(10);
    expect(r.warnings).toEqual([]);
  });

  it("keeps only the Trades rows of an IBKR Activity Statement", () => {
    const csv = `Statement,Header,Field Name,Field Value
Statement,Data,Title,Activity Statement
Trades,Header,DataDiscriminator,Asset Category,Currency,Symbol,Date/Time,Quantity,T. Price,C. Price,Proceeds,Comm/Fee,Basis,Realized P/L,MTM P/L,Code
Trades,Data,Order,Futures,USD,MESZ6,"2026-11-03, 09:41:12",1,6850.25,6850,-34251.25,-0.62,34251.87,0,1.25,O
Trades,Data,Order,Futures,USD,MESZ6,"2026-11-03, 09:45:12",-1,6852.25,6850,34261.25,-0.62,-34251.87,8.76,0,C
Trades,SubTotal,,Futures,USD,MESZ6,,0,,,10,-1.24,0,8.76,0,
Deposits & Withdrawals,Header,Currency,Settle Date,Description,Amount
Deposits & Withdrawals,Data,USD,2026-11-01,Electronic Fund Transfer,5000`;
    const r = importCsv(csv);
    expect(r.trades.map((t) => t.pnl)).toEqual([8.76]);
    expect(r.warnings).toEqual([]);
  });

  it("reads Tradovate fill times from Timestamp, not the UTC _timestamp column", () => {
    const csv = `_id,_orderId,_contractId,_timestamp,_tradeDate,_action,_qty,_price,Fill ID,Order ID,Timestamp,Date,B/S,Quantity,Price,Contract,Product,commission
1,10,99,2026-11-03T15:41:12.000Z,2026-11-03,Buy,1,6850.25,1,10,11/03/2026 09:41:12,11/3/26, Buy,1,6850.25,MESZ6,MES,0.62
2,11,99,2026-11-03T15:45:12.000Z,2026-11-03,Sell,1,6852.25,2,11,11/03/2026 09:45:12,11/3/26, Sell,1,6852.25,MESZ6,MES,0.62`;
    const r = importCsv(csv);
    expect(r.format?.id).toBe("tradovate-fills");
    expect(r.trades[0].openedAt).toBe("2026-11-03T09:41:12");
  });

  it("values TradeStation @-prefixed futures symbols", () => {
    expect(rootSymbol("@MESZ26")).toBe("MES");
    expect(pointValue("@MNQZ26")).toBe(2);
  });

  it("applies the typed fee to round-trip files that carry none", () => {
    const csv = `symbol,_priceFormat,_priceFormatType,_tickSize,buyFillId,sellFillId,qty,buyPrice,sellPrice,pnl,boughtTimestamp,soldTimestamp,duration
MESZ6,-2,0,0.25,1,2,2,6850.25,6852.25,$20.00,11/03/2026 09:41:12,11/03/2026 09:45:12,4min`;
    const r = importCsv(csv, { feePerContractSide: 0.62 });
    expect(r.trades[0].fees).toBe(2.48);
    expect(r.trades[0].pnl).toBe(17.52);
  });
});
