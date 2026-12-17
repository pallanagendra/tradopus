"use client";

import { animate, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { pct, pf, val, type Unit } from "@/lib/format";

export type TickerFormat = "val" | "pct" | "pf" | "ratio" | "int";

const fmt = (v: number, f: TickerFormat, unit: Unit) =>
  f === "pct" ? pct(v) : f === "pf" ? pf(v) : f === "ratio" ? v.toFixed(2) : f === "int" ? String(Math.round(v)) : val(v, unit);

/** A number that counts up to its value on first show, and glides to a new value when it changes. */
export function Ticker({ value, format = "val", unit = "usd" }: { value: number; format?: TickerFormat; unit?: Unit }) {
  const reduce = useReducedMotion();
  const from = useRef<number | null>(null);
  const [shown, setShown] = useState(value);

  useEffect(() => {
    const start = from.current ?? 0;
    from.current = value;
    if (reduce || !Number.isFinite(value) || start === value) {
      setShown(value);
      return;
    }
    const c = animate(start, value, { duration: 0.9, ease: [0.16, 1, 0.3, 1], onUpdate: setShown });
    return () => c.stop();
  }, [value, reduce]);

  return <span style={{ fontVariantNumeric: "tabular-nums" }}>{fmt(Number.isFinite(value) ? shown : value, format, unit)}</span>;
}
