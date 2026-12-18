"use client";

import {
  AreaSeries,
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  LineStyle,
  createChart,
  createSeriesMarkers,
  type IChartApi,
  type SeriesMarker,
  type Time,
  type UTCTimestamp,
} from "lightweight-charts";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { clearTradeBars, loadTradeBars, saveTradeBars, type TradeBars } from "@/app/chart-actions";
import { aggregate, parseBarsCsv, tzOffset, wallClockToEpoch, type Bar } from "@/lib/market/bars";
import type { Trade } from "@/lib/trading/types";

const SIZES: [string, number][] = [["1m", 60], ["2m", 120], ["5m", 300], ["15m", 900], ["1h", 3600], ["1D", 86400]];

/** Reads a CSS color variable as the browser resolves it (light-dark() included), as #rrggbb. */
function cssColor(el: HTMLElement, name: string): string {
  const probe = document.createElement("span");
  probe.style.color = `var(${name})`;
  probe.style.display = "none";
  el.appendChild(probe);
  const c = getComputedStyle(probe).color;
  probe.remove();
  // A canvas turns any CSS color (rgb, oklch, color()) into #rrggbb.
  const ctx = document.createElement("canvas").getContext("2d");
  if (!ctx) return c;
  ctx.fillStyle = "#000";
  ctx.fillStyle = c;
  return String(ctx.fillStyle);
}
const alpha = (hex: string, a: number) => {
  const m = hex.match(/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
  return m ? `rgba(${parseInt(m[1], 16)}, ${parseInt(m[2], 16)}, ${parseInt(m[3], 16)}, ${a})` : hex;
};

const fmtPx = (v: number) => (Math.abs(v) >= 1000 ? v.toFixed(2) : Math.abs(v) >= 1 ? v.toFixed(2) : v.toPrecision(4));

/**
 * The trade on a candlestick chart: bars around the trade with its entry and exit marked, and lines at the
 * entry, exit and stop. Bars come from the free market data feed, a file the trader uploads, or (demo) invented bars.
 */
export function TradeChart({ trade, demo }: { trade: Trade; demo: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const router = useRouter();
  const [data, setData] = useState<TradeBars | null>(null);
  const [size, setSize] = useState<number | null>(null);
  const [legend, setLegend] = useState<Bar | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const [reload, setReload] = useState(0);
  const [scheme, setScheme] = useState(0);
  const file = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let live = true;
    loadTradeBars(trade.id)
      .then((d) => {
        if (!live) return;
        setData(d);
        // MAE/MFE was just worked out from these bars: show it in the trade's facts.
        if (d.excursion && trade.maePoints == null) router.refresh();
      })
      .catch(() => live && setData({ bars: [], step: 60, source: null, feedSymbol: null, tz: "America/New_York", error: "Couldn't load the chart." }));
    return () => {
      live = false;
    };
    // Load once per trade (or on reload); the refresh above must not fetch the bars again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trade.id, reload]);

  // Redraw in the other palette when the system switches between light and dark.
  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const on = () => setScheme((n) => n + 1);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

  const step = size ?? data?.step ?? 60;
  const tz = data?.tz ?? "America/New_York";
  const openSec = useMemo(() => wallClockToEpoch(trade.openedAt, tz), [trade.openedAt, tz]);
  const closeSec = useMemo(() => wallClockToEpoch(trade.closedAt, tz), [trade.closedAt, tz]);
  const sizes = SIZES.filter(([, s]) => data && s >= data.step && s % data.step === 0).slice(0, 5);

  useEffect(() => {
    const el = box.current;
    if (!el || !data?.bars.length) return;
    const base = data.bars;
    const bars = step === data.step ? base : aggregate(base, step);
    // The chart's axis is in UTC; shift each time by the trade's time zone so the axis shows the trader's clock.
    const offsets = new Map<number, number>();
    const shift = (t: number) => {
      const hour = Math.floor(t / 3600);
      if (!offsets.has(hour)) offsets.set(hour, tzOffset(t, tz));
      return (t + offsets.get(hour)!) as UTCTimestamp;
    };
    const c = {
      ink: cssColor(el, "--ink"),
      mute: cssColor(el, "--mute"),
      line: cssColor(el, "--line"),
      brand: cssColor(el, "--brand"),
      up: cssColor(el, "--up"),
      down: cssColor(el, "--down"),
      upink: cssColor(el, "--upink"),
      downink: cssColor(el, "--downink"),
    };
    const chart = createChart(el, {
      autoSize: true,
      layout: { background: { type: ColorType.Solid, color: "transparent" }, textColor: c.mute, fontFamily: getComputedStyle(el).fontFamily, fontSize: 12, attributionLogo: true },
      grid: { vertLines: { color: alpha(c.line, 0.6) }, horzLines: { color: alpha(c.line, 0.6) } },
      rightPriceScale: { borderColor: c.line },
      timeScale: { borderColor: c.line, timeVisible: step < 86400, secondsVisible: false, rightOffset: 4 },
      crosshair: { mode: CrosshairMode.Normal },
    });
    chartRef.current = chart;
    const candles = chart.addSeries(CandlestickSeries, {
      upColor: c.up, downColor: c.down, borderUpColor: c.up, borderDownColor: c.down, wickUpColor: c.up, wickDownColor: c.down,
      priceLineVisible: false,
    });
    // Shade the time the trade was open, behind the candles.
    const held = chart.addSeries(
      AreaSeries,
      {
        priceScaleId: "held", lineVisible: false, lineColor: "rgba(0,0,0,0)", topColor: alpha(c.brand, 0.1), bottomColor: alpha(c.brand, 0.1),
        lastValueVisible: false, priceLineVisible: false, crosshairMarkerVisible: false,
        autoscaleInfoProvider: () => ({ priceRange: { minValue: 0, maxValue: 1 } }),
      },
      0,
    );
    held.priceScale().applyOptions({ scaleMargins: { top: 0, bottom: 0 }, visible: false });
    const inTrade = (t: number) => t + step > openSec && t <= closeSec;
    held.setData(bars.map((b) => (inTrade(b.time) ? { time: shift(b.time), value: 1 } : { time: shift(b.time) })));
    candles.setData(bars.map((b) => ({ time: shift(b.time), open: b.open, high: b.high, low: b.low, close: b.close })));
    if (bars.some((b) => b.volume > 0)) {
      const vol = chart.addSeries(HistogramSeries, { priceScaleId: "", priceFormat: { type: "volume" }, lastValueVisible: false, priceLineVisible: false });
      vol.priceScale().applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
      vol.setData(bars.map((b) => ({ time: shift(b.time), value: b.volume, color: alpha(b.close >= b.open ? c.up : c.down, 0.28) })));
    }

    const long = trade.side === "long";
    const win = trade.pnl >= 0;
    const at = (sec: number) => shift(Math.floor(sec / step) * step);
    const markers: SeriesMarker<Time>[] = [];
    if (trade.entryPrice != null)
      markers.push({ time: at(openSec), position: long ? "atPriceBottom" : "atPriceTop", price: trade.entryPrice, shape: long ? "arrowUp" : "arrowDown", color: c.brand, text: `${long ? "Buy" : "Sell"} ${trade.qty} @ ${fmtPx(trade.entryPrice)}`, size: 1.4 });
    if (trade.exitPrice != null)
      markers.push({ time: at(closeSec), position: long ? "atPriceTop" : "atPriceBottom", price: trade.exitPrice, shape: long ? "arrowDown" : "arrowUp", color: win ? c.upink : c.downink, text: `${long ? "Sell" : "Buy"} ${trade.qty} @ ${fmtPx(trade.exitPrice)}`, size: 1.4 });
    markers.sort((a, b) => Number(a.time) - Number(b.time));
    createSeriesMarkers(candles, markers);

    const line = (price: number | null, color: string, title: string, style: LineStyle) =>
      price != null && candles.createPriceLine({ price, color, lineWidth: 1, lineStyle: style, axisLabelVisible: true, title });
    line(trade.entryPrice, c.brand, "Entry", LineStyle.Dotted);
    line(trade.exitPrice, win ? c.up : c.down, "Exit", LineStyle.Dotted);
    line(trade.stopPrice, c.down, "Stop", LineStyle.Dashed);

    // Open on the trade, with room either side.
    const pad = Math.max(step * 30, (closeSec - openSec) * 0.5);
    const from = shift(openSec - pad), to = shift(closeSec + pad);
    const first = Number(shift(bars[0].time)), last = Number(shift(bars[bars.length - 1].time));
    try {
      chart.timeScale().setVisibleRange({ from: Math.max(first, from) as UTCTimestamp, to: Math.min(last, to) as UTCTimestamp });
    } catch {
      chart.timeScale().fitContent();
    }

    const byTime = new Map(bars.map((b) => [Number(shift(b.time)), b]));
    chart.subscribeCrosshairMove((p) => setLegend(p.time != null ? byTime.get(Number(p.time)) ?? null : null));
    return () => {
      chart.remove();
      chartRef.current = null;
    };
  }, [data, step, tz, trade, openSec, closeSec, scheme]);

  const last = data?.bars.length ? data.bars[data.bars.length - 1] : null;
  const shown = legend ?? last;

  function onFile(f: File | undefined) {
    if (!f) return;
    setMsg(null);
    f.text().then((text) => {
      const all = parseBarsCsv(text, tz);
      // Keep a day either side of the trade.
      const bars = all.filter((b) => b.time >= openSec - 86400 && b.time <= closeSec + 86400);
      if (!all.length) return setMsg("Couldn't read bars from that file. It needs open, high, low, close and time (or date and time) columns.");
      if (!bars.length) return setMsg(`That file has ${all.length} bars, but none within a day of this trade. Check the file covers ${trade.openedAt.slice(0, 10)} and the time zone in Settings (${tz}).`);
      start(async () => {
        const res = await saveTradeBars(trade.id, bars);
        if (res.error) setMsg(res.error);
        else {
          setSize(null);
          setReload((n) => n + 1);
          router.refresh();
        }
      });
    });
  }

  const sourceNote =
    data?.source === "sample" ? "Demo bars, invented around the sample trade"
    : data?.source === "upload" ? "Bars from your uploaded file"
    : data?.source === "yahoo" ? `Free delayed data${data.feedSymbol ? ` for ${data.feedSymbol}` : ""}${data.step > 60 ? `, ${SIZES.find(([, s]) => s === data.step)?.[0] ?? ""} bars are the finest the feed still keeps for this date` : ""}`
    : null;

  return (
    <section className="tchart" aria-label="Trade chart">
      <div className="tchart-head">
        <div className="tchart-legend" aria-live="off">
          {shown ? (
            <>
              <span>O <b>{fmtPx(shown.open)}</b></span>
              <span>H <b>{fmtPx(shown.high)}</b></span>
              <span>L <b>{fmtPx(shown.low)}</b></span>
              <span>C <b className={shown.close >= shown.open ? "pos" : "neg"}>{fmtPx(shown.close)}</b></span>
            </>
          ) : (
            <span className="sub">{data ? "No bars" : "Loading chart…"}</span>
          )}
        </div>
        <div className="tchart-tools">
          {sizes.length > 1 && (
            <div role="radiogroup" aria-label="Bar size" className="tchart-sizes">
              {sizes.map(([label, s]) => (
                <button key={s} type="button" role="radio" aria-checked={step === s} className="tchart-size" onClick={() => setSize(s)}>
                  {label}
                </button>
              ))}
            </div>
          )}
          {!demo && data && (
            <button type="button" className="btn ghost tchart-btn" disabled={busy} onClick={() => file.current?.click()}>
              Upload bars
            </button>
          )}
          <input ref={file} type="file" accept=".csv,.txt,text/csv" hidden onChange={(e) => (onFile(e.target.files?.[0]), (e.target.value = ""))} />
        </div>
      </div>
      <div className="tchart-plot">
        {data?.bars.length ? (
          <div ref={box} className="tchart-canvas" />
        ) : data ? (
          <div className="tchart-empty">
            <p><b>No price bars for this trade yet.</b></p>
            <p className="sub">{data.error} Export 1-minute bars for {trade.symbol} on {trade.openedAt.slice(0, 10)} from your charting platform (TradingView, NinjaTrader, Sierra Chart, thinkorswim) as CSV and upload them here.</p>
            {!demo && (
              <p style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 12 }}>
                <button type="button" className="btn" disabled={busy} onClick={() => file.current?.click()}>Upload bars</button>
                <button type="button" className="btn ghost" disabled={busy} onClick={() => setReload((n) => n + 1)}>Try the feed again</button>
              </p>
            )}
          </div>
        ) : (
          <div className="tchart-skel" aria-hidden="true" />
        )}
      </div>
      <div className="tchart-foot">
        <span className="sub">
          {sourceNote}
          {data?.bars.length ? `. Times in ${tz}.` : ""}
        </span>
        {data?.source === "upload" && (
          <button type="button" className="linkish" disabled={busy} onClick={() => start(async () => { await clearTradeBars(trade.id); setSize(null); setReload((n) => n + 1); })}>
            Use the free feed instead
          </button>
        )}
        {msg && <span className="neg" role="alert">{msg}</span>}
      </div>
    </section>
  );
}
