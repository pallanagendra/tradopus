"use client";

import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type DragEvent, type ReactNode } from "react";
import type { Unit } from "@/lib/format";
import { HIDDEN_COOKIE, ORDER_COOKIE, SIZE_COOKIE, UNIT_COOKIE, applyOrder, packRows } from "@/lib/dashboardPrefs";

export interface Widget {
  id: string;
  title: string;
  /** Columns out of 12 on wide screens. A short row is filled by stretching its last widget. */
  span: 4 | 5 | 6 | 7 | 8 | 12;
  node: ReactNode;
}

function setCookie(name: string, value: string) {
  document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=31536000; samesite=lax`;
}

const UNITS: [Unit, string, string][] = [
  ["usd", "$", "Dollars"],
  ["r", "R", "R-multiples"],
  ["pct", "%", "Percent of account size"],
];

/**
 * The dashboard's widgets in a 12-column grid. The viewer can switch the P&L unit, show or hide widgets, and
 * drag them (or use the arrows in Customize) into their own order. Choices are kept in cookies so the server
 * renders them without a flash.
 */
export function DashboardGrid({
  widgets,
  initialHidden,
  initialOrder,
  unit,
  size,
}: {
  widgets: Widget[];
  initialHidden: string[];
  initialOrder: string[];
  unit: Unit;
  size: number | null;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [hidden, setHidden] = useState(() => new Set(initialHidden));
  const [order, setOrder] = useState(() => applyOrder(widgets.map((w) => w.id), initialOrder));
  const [open, setOpen] = useState(false);
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [grab, setGrab] = useState<string | null>(null);
  const [sizeText, setSizeText] = useState(size ? String(size) : "");
  const menu = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !menu.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  const byId = new Map(widgets.map((w) => [w.id, w]));
  const saveHidden = (next: Set<string>) => {
    setHidden(next);
    setCookie(HIDDEN_COOKIE, [...next].join(","));
  };
  const saveOrder = (next: string[]) => {
    setOrder(next);
    setCookie(ORDER_COOKIE, next.join(","));
  };
  const toggle = (id: string) => {
    const next = new Set(hidden);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    saveHidden(next);
  };
  const move = (id: string, d: -1 | 1) => {
    const i = order.indexOf(id),
      j = i + d;
    if (j < 0 || j >= order.length) return;
    const next = [...order];
    [next[i], next[j]] = [next[j], next[i]];
    saveOrder(next);
  };
  const dropOn = (target: string) => {
    if (!dragging || dragging === target) return;
    const from = order.indexOf(dragging),
      to = order.indexOf(target);
    const next = order.filter((id) => id !== dragging);
    next.splice(next.indexOf(target) + (from < to ? 1 : 0), 0, dragging);
    saveOrder(next);
  };
  const setUnit = (u: Unit) => {
    setCookie(UNIT_COOKIE, u);
    start(() => router.refresh());
  };
  const saveSize = () => {
    const n = Number(sizeText.replace(/[$,\s]/g, ""));
    if (!(n > 0) || n === size) return;
    setCookie(SIZE_COOKIE, String(n));
    start(() => router.refresh());
  };

  const shown = order.filter((id) => !hidden.has(id)).map((id) => byId.get(id)!);
  const spans = packRows(shown.map((w) => w.span));
  const dragProps = (id: string) => ({
    draggable: grab === id,
    onDragStart: (e: DragEvent) => {
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", id);
      setDragging(id);
    },
    onDragEnd: () => {
      setDragging(null);
      setOver(null);
      setGrab(null);
    },
    onDragOver: (e: DragEvent) => {
      if (!dragging) return;
      e.preventDefault();
      if (over !== id) setOver(id);
    },
    onDrop: (e: DragEvent) => {
      e.preventDefault();
      dropOn(id);
      setOver(null);
    },
  });

  return (
    <MotionConfig reducedMotion="user">
      <div className="dash-bar">
        <div className="units" role="group" aria-label="Show P&L in">
          {UNITS.map(([u, label, title]) => (
            <button key={u} className="toggle" aria-pressed={unit === u} title={title} disabled={pending} onClick={() => unit !== u && setUnit(u)}>
              {unit === u && <motion.span layoutId="unit-pill" className="pill" transition={{ type: "spring", stiffness: 500, damping: 36 }} />}
              <span className="lbl">{label}</span>
            </button>
          ))}
        </div>
        {unit === "pct" && (
          <label className="size">
            <span className="sub">Account size $</span>
            <input
              className="input"
              inputMode="decimal"
              value={sizeText}
              placeholder="50,000"
              onChange={(e) => setSizeText(e.target.value)}
              onBlur={saveSize}
              onKeyDown={(e) => e.key === "Enter" && saveSize()}
            />
          </label>
        )}
        <span className="sub grow" aria-live="polite">
          {pending ? "Updating…" : unit === "pct" && !size ? "Enter your account size to see percent. Showing dollars." : `${shown.length} of ${widgets.length} widgets`}
        </span>
        <div className="menu" ref={menu}>
          <button className="btn ghost" aria-expanded={open} aria-haspopup="true" onClick={() => setOpen((o) => !o)}>
            Customize
          </button>
          <AnimatePresence>
          {open && (
            <motion.div
              className="menu-pop"
              role="group"
              aria-label="Dashboard widgets"
              style={{ transformOrigin: "top right" }}
              initial={{ opacity: 0, scale: 0.96, y: -6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: -6 }}
              transition={{ duration: 0.16, ease: "easeOut" }}
            >
              <p className="sub" style={{ fontSize: 13, margin: "2px 8px 6px" }}>Show, hide and order widgets. On a computer you can also drag a widget by its ⠿ handle.</p>
              {order.map((id, i) => (
                <motion.div layout="position" transition={{ type: "spring", stiffness: 600, damping: 40 }} key={id} className="menu-item">
                  <label>
                    <input type="checkbox" checked={!hidden.has(id)} onChange={() => toggle(id)} />
                    {byId.get(id)!.title}
                  </label>
                  <span className="mv">
                    <button aria-label={`Move ${byId.get(id)!.title} up`} disabled={i === 0} onClick={() => move(id, -1)}>↑</button>
                    <button aria-label={`Move ${byId.get(id)!.title} down`} disabled={i === order.length - 1} onClick={() => move(id, 1)}>↓</button>
                  </span>
                </motion.div>
              ))}
              <button
                className="btn ghost"
                style={{ width: "100%", marginTop: 8 }}
                onClick={() => {
                  saveHidden(new Set());
                  saveOrder(widgets.map((w) => w.id));
                }}
                disabled={!hidden.size && order.every((id, i) => widgets[i].id === id)}
              >
                Reset layout
              </button>
            </motion.div>
          )}
          </AnimatePresence>
        </div>
      </div>
      <div className="dash">
        <AnimatePresence initial={false} mode="popLayout">
        {shown.map((w, i) => (
          <motion.div
            key={w.id}
            layout="position"
            className="w"
            style={{ ["--span" as string]: spans[i] }}
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0, transition: { duration: 0.4, ease: [0.16, 1, 0.3, 1] } }}
            exit={{ opacity: 0, scale: 0.97, transition: { duration: 0.18 } }}
            transition={{ layout: { type: "spring", stiffness: 380, damping: 34 } }}
          >
          <div
            className={`wi${dragging === w.id ? " dragging" : ""}${over === w.id && dragging !== w.id ? " over" : ""}`}
            {...dragProps(w.id)}
          >
            <button
              className="handle"
              aria-label={`Drag to move ${w.title}`}
              title="Drag to move"
              onMouseDown={() => setGrab(w.id)}
              onMouseUp={() => setGrab(null)}
            >
              ⠿
            </button>
            {w.node}
          </div>
          </motion.div>
        ))}
        </AnimatePresence>
        {!shown.length && <p className="sub w">All widgets are hidden. Use Customize to bring them back.</p>}
      </div>
    </MotionConfig>
  );
}
