"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { HIDDEN_COOKIE } from "@/lib/dashboardPrefs";

export interface Widget {
  id: string;
  title: string;
  /** Columns out of 12 on wide screens. */
  span: 4 | 5 | 6 | 7 | 8 | 12;
  /** The widget sharing its row; when that one is hidden, this one takes the full width. */
  pair?: string;
  node: ReactNode;
}

function writeHidden(ids: Set<string>) {
  document.cookie = `${HIDDEN_COOKIE}=${encodeURIComponent([...ids].join(","))}; path=/; max-age=31536000; samesite=lax`;
}

/** The dashboard's widgets in a 12-column grid, with a menu to show or hide each one. The choice is kept in a cookie so the server renders it without a flash. */
export function DashboardGrid({ widgets, initialHidden }: { widgets: Widget[]; initialHidden: string[] }) {
  const [hidden, setHidden] = useState(() => new Set(initialHidden));
  const [open, setOpen] = useState(false);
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

  const save = (next: Set<string>) => {
    setHidden(next);
    writeHidden(next);
  };
  const toggle = (id: string) => {
    const next = new Set(hidden);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    save(next);
  };
  const shown = widgets.filter((w) => !hidden.has(w.id));

  return (
    <>
      <div className="dash-bar">
        <span className="sub">
          {shown.length} of {widgets.length} widgets
        </span>
        <div className="menu" ref={menu}>
          <button className="btn ghost" aria-expanded={open} aria-haspopup="true" onClick={() => setOpen((o) => !o)}>
            Customize
          </button>
          {open && (
            <div className="menu-pop" role="group" aria-label="Dashboard widgets">
              {widgets.map((w) => (
                <label key={w.id} className="menu-item">
                  <input type="checkbox" checked={!hidden.has(w.id)} onChange={() => toggle(w.id)} />
                  {w.title}
                </label>
              ))}
              <button className="btn ghost" style={{ width: "100%", marginTop: 8 }} onClick={() => save(new Set())} disabled={!hidden.size}>
                Show all
              </button>
            </div>
          )}
        </div>
      </div>
      <div className="dash">
        {shown.map((w) => (
          <div key={w.id} className={`w w${w.pair && hidden.has(w.pair) ? 12 : w.span}`}>
            {w.node}
          </div>
        ))}
        {!shown.length && <p className="sub w w12">All widgets are hidden. Use Customize to bring them back.</p>}
      </div>
    </>
  );
}
