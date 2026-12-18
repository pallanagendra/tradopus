import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { fillsToTrades } from "../trading/importers";
import { fetchFlex, flexTime, parseFlexFills, xmlElements } from "./ibkrFlex";
import { activitiesToFills, fetchSnapFills, snapSignature } from "./snaptrade";

const FLEX = `<?xml version="1.0" encoding="UTF-8"?>
<FlexQueryResponse queryName="Tradopus" type="AF">
<FlexStatements count="1"><FlexStatement accountId="U123" fromDate="20261101" toDate="20261130">
<Trades>
<Trade accountId="U123" assetCategory="FUT" symbol="MESZ6" buySell="BUY" quantity="2" tradePrice="6880.25" ibCommission="-1.24" dateTime="20261117;093512" ibExecID="0001.a" levelOfDetail="EXECUTION" />
<Trade accountId="U123" assetCategory="FUT" symbol="MESZ6" buySell="BUY" quantity="2" tradePrice="6880.25" ibCommission="-2.48" dateTime="20261117;093512" ibExecID="" levelOfDetail="ORDER" />
<Trade accountId="U123" assetCategory="FUT" symbol="MESZ6" buySell="SELL" quantity="-2" tradePrice="6884.75" ibCommission="-1.24" dateTime="20261117;094108" ibExecID="0001.b" levelOfDetail="EXECUTION" />
<Trade accountId="U123" assetCategory="OPT" symbol="SPY 261218C00600000" buySell="BUY" quantity="1" tradePrice="2.5" dateTime="20261117;100000" ibExecID="0001.c" levelOfDetail="EXECUTION" />
<Trade accountId="U123" assetCategory="STK" symbol="AT&amp;T" buySell="SELL (Ca.)" quantity="-5" tradePrice="20" dateTime="20261117;100000" ibExecID="0001.d" levelOfDetail="EXECUTION" />
</Trades></FlexStatement></FlexStatements></FlexQueryResponse>`;

describe("IBKR Flex", () => {
  it("reads attributes and the time formats IBKR writes", () => {
    expect(xmlElements(`<Trade a="1" b="x &amp; y"/><Trades>`, "Trade")).toEqual([{ a: "1", b: "x & y" }]);
    expect(flexTime("20261117;093512")).toBe("2026-11-17T09:35:12");
    expect(flexTime("2026-11-17;09:35:12")).toBe("2026-11-17T09:35:12");
    expect(flexTime("2026-11-17 09:35")).toBe("2026-11-17T09:35:00");
    expect(flexTime(undefined, "20261117", "093512")).toBe("2026-11-17T09:35:12");
  });
  it("keeps executions only, skips options and cancellations, and pairs a round trip", () => {
    const { fills, skipped } = parseFlexFills(FLEX);
    expect(fills.map((f) => f.id)).toEqual(["ibkr:0001.a", "ibkr:0001.b"]);
    expect(skipped).toBe(2);
    const { trades } = fillsToTrades(fills, "ibkr-sync");
    expect(trades).toHaveLength(1);
    expect(trades[0]).toMatchObject({ symbol: "MESZ6", side: "long", qty: 2, openedAt: "2026-11-17T09:35:12", closedAt: "2026-11-17T09:41:08", fees: 2.48, pnl: 42.52 });
  });
  it("asks again while IBKR is still making the statement", async () => {
    const urls: string[] = [];
    let n = 0;
    const fake = (async (url: string) => {
      urls.push(url);
      if (url.includes("SendRequest")) return new Response("<FlexStatementResponse><Status>Success</Status><ReferenceCode>42</ReferenceCode></FlexStatementResponse>");
      return new Response(n++ === 0 ? "<FlexStatementResponse><Status>Warn</Status><ErrorCode>1019</ErrorCode></FlexStatementResponse>" : FLEX);
    }) as unknown as typeof fetch;
    const xml = await fetchFlex("123456789012", "987654", fake, 1);
    expect(xml).toContain("FlexQueryResponse");
    expect(urls[0]).toContain("/SendRequest?t=123456789012&q=987654&v=3");
    expect(urls[2]).toContain("/GetStatement?t=123456789012&q=42&v=3");
  });
  it("explains a bad token in plain words", async () => {
    const fake = (async () => new Response("<FlexStatementResponse><Status>Fail</Status><ErrorCode>1015</ErrorCode><ErrorMessage>Token is invalid.</ErrorMessage></FlexStatementResponse>")) as unknown as typeof fetch;
    await expect(fetchFlex("1", "2", fake, 1)).rejects.toThrow(/token isn't valid/);
  });
});

describe("SnapTrade", () => {
  it("signs requests the way SnapTrade's own SDK does", async () => {
    const path = "/accounts";
    const query = "clientId=ABC&timestamp=1700000000";
    const expected = createHmac("sha256", encodeURI("secret/key")).update(JSON.stringify({ content: null, path, query })).digest("base64");
    expect(await snapSignature(path, query, "secret/key")).toBe(expected);
  });
  it("turns buys and sells into fills and skips the rest", () => {
    const { fills, skipped } = activitiesToFills(
      [
        { id: "1", type: "BUY", date: "2026-11-17T00:00:00Z", units: "10", price: "190.5", fee: "0", instrument: { symbol: "AAPL", kind: "equity" } },
        { id: "2", type: "SELL", date: "2026-11-20", units: "-10", price: "195", fee: "1", instrument: { symbol: "AAPL" } },
        { id: "3", type: "DIVIDEND", date: "2026-11-21", units: "0", price: "0", instrument: { symbol: "AAPL" } },
        { id: "4", type: "BUY", date: "2026-11-21", units: "1", price: "3", instrument: { symbol: "AAPL  261218C00200000", kind: "option" } },
      ],
      "Schwab 1234",
    );
    expect(fills.map((f) => [f.id, f.side, f.qty, f.time])).toEqual([
      ["snap:1", "buy", 10, "2026-11-17T00:00:00"],
      ["snap:2", "sell", 10, "2026-11-20T00:00:00"],
    ]);
    expect(skipped).toBe(1);
  });
  it("reads every account, oldest fill first", async () => {
    const seen: string[] = [];
    const fake = (async (url: string, init: RequestInit) => {
      seen.push(url);
      expect((init.headers as Record<string, string>).Signature).toBeTruthy();
      if (url.includes("/transactions"))
        return Response.json({ data: [
          { id: "b", type: "SELL", date: "2026-11-20", units: "-1", price: "11", instrument: { symbol: "XYZ" } },
          { id: "a", type: "BUY", date: "2026-11-20", units: "1", price: "10", instrument: { symbol: "XYZ" } },
        ] });
      return Response.json([{ id: "acc1", name: "Individual", institution_name: "Webull" }]);
    }) as unknown as typeof fetch;
    const got = await fetchSnapFills({ clientId: "C", consumerKey: "K" }, "2025-01-01", fake);
    expect(got.fills.map((f) => f.id)).toEqual(["snap:a", "snap:b"]);
    expect(seen[1]).toContain("/accounts/acc1/transactions?clientId=C&startDate=2025-01-01");
    expect(fillsToTrades(got.fills, "snaptrade-sync").trades[0]).toMatchObject({ side: "long", pnl: 1 });
  });
});
