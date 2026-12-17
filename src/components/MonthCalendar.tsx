"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { monthLabel, pnlClass, val, valShort, type Unit } from "@/lib/format";
import type { DayDetail } from "@/lib/trading/dashboard";

const p2 = (n: number) => String(n).padStart(2, "0");

/** Month grid of daily net P&L, Monday to Friday plus a week total. Weekend trades count toward the week total. */
export function MonthCalendar({ days, initialMonth, unit = "usd" }: { days: Record<string, DayDetail>; initialMonth: string; unit?: Unit }) {
  const [ym, setYm] = useState(initialMonth);
  const [y, m] = ym.split("-").map(Number);
  const max = Math.max(1, ...Object.values(days).map((d) => Math.abs(d.pnl)));
  const first = new Date(Date.UTC(y, m - 1, 1));
  const last = new Date(Date.UTC(y, m, 0));
  const start = new Date(first);
  start.setUTCDate(1 - ((first.getUTCDay() + 6) % 7));
  const move = (d: number) => {
    const n = new Date(Date.UTC(y, m - 1 + d, 1));
    setYm(`${n.getUTCFullYear()}-${p2(n.getUTCMonth() + 1)}`);
  };

  const weeks: ReactNode[] = [];
  for (const d = new Date(start); d <= last; ) {
    const cells: ReactNode[] = [];
    let wk = 0,
      wn = 0,
      wd = 0,
      any = false;
    for (let i = 0; i < 7; i++) {
      const key = `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}`;
      const inMonth = d.getUTCMonth() === m - 1;
      const v = days[key];
      if (v && inMonth) {
        wk += v.pnl;
        wn += v.n;
        wd++;
      }
      if (i < 5) {
        if (inMonth) any = true;
        if (!inMonth) cells.push(<div key={key} className="cell out" />);
        else if (v) {
          const a = Math.round(12 + (Math.abs(v.pnl) / max) * 48);
          cells.push(
            <Link
              key={key}
              href={`/trades?day=${key}`}
              className="cell"
              style={{ background: `color-mix(in srgb, ${v.pnl >= 0 ? "var(--up)" : "var(--down)"} ${a}%, var(--panel))` }}
              title={`${v.n} trade${v.n === 1 ? "" : "s"} on ${key}, ${v.wins} won, ${v.losses} lost`}
            >
              <span className="dn">{d.getUTCDate()}</span>
              <span className="pv">
                <span className="full">{val(v.pnl, unit)}</span>
                <span className="short">{valShort(v.pnl, unit)}</span>
              </span>
              <span className="dn">
                {v.n} tr<span className="wp"> · {v.wins + v.losses ? Math.round((v.wins / (v.wins + v.losses)) * 100) : 0}%</span>
                {unit !== "r" && v.r != null && <span className="cr"> · {v.r >= 0 ? "+" : "−"}{Math.abs(v.r).toFixed(1)}R</span>}
              </span>
            </Link>,
          );
        } else
          cells.push(
            <div key={key} className="cell">
              <span className="dn">{d.getUTCDate()}</span>
            </div>,
          );
      }
      d.setUTCDate(d.getUTCDate() + 1);
    }
    if (any)
      weeks.push(
        <div key={`w${weeks.length}`} style={{ display: "contents" }}>
          {cells}
          <div className="cell week">
            <span className="dn">Week</span>
            <span className={`pv ${pnlClass(wk)}`}>
              {wn ? (
                <>
                  <span className="full">{val(wk, unit)}</span>
                  <span className="short">{valShort(wk, unit)}</span>
                </>
              ) : (
                "–"
              )}
            </span>
            <span className="dn">
              {wn ? (
                <>
                  <span className="full">{`${wd} day${wd === 1 ? "" : "s"} · ${wn} tr`}</span>
                  <span className="short">{`${wd}d · ${wn}t`}</span>
                </>
              ) : (
                ""
              )}
            </span>
          </div>
        </div>,
      );
  }

  const inMonth = Object.entries(days).filter(([k]) => k.startsWith(ym));
  const mNet = inMonth.reduce((a, [, v]) => a + v.pnl, 0);

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, marginBottom: 8 }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 12, flexWrap: "wrap" }}>
          <h2 style={{ margin: 0 }}>{monthLabel(ym)}</h2>
          {inMonth.length > 0 && (
            <span className="sub" style={{ fontSize: 14 }}>
              <b className={pnlClass(mNet)}>{val(mNet, unit)}</b> over {inMonth.length} day{inMonth.length === 1 ? "" : "s"}
            </span>
          )}
        </div>
        <div style={{ display: "flex", gap: 6 }}>
          <button className="btn ghost" style={{ minHeight: 36, padding: "4px 12px" }} onClick={() => move(-1)} aria-label="Previous month">‹</button>
          <button className="btn ghost" style={{ minHeight: 36, padding: "4px 12px" }} onClick={() => move(1)} aria-label="Next month">›</button>
        </div>
      </div>
      <div className="calwrap">
      <div className="cal">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Week"].map((d) => (
          <div key={d} className="dh">{d}</div>
        ))}
        {weeks}
      </div>
      </div>
    </div>
  );
}
