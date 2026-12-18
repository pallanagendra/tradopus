import type { Unit } from "./format";

/** Cookie holding the ids of the dashboard widgets the viewer has hidden, comma separated. */
export const HIDDEN_COOKIE = "tp_dash_hidden";
/** Cookie holding the dashboard widget ids in the viewer's order, comma separated. */
export const ORDER_COOKIE = "tp_dash_order";
/** Cookie holding the dashboard's P&L unit: usd, r or pct. */
export const UNIT_COOKIE = "tp_dash_unit";
/** Cookie holding the account size, in dollars, that percent view divides by. */
export const SIZE_COOKIE = "tp_dash_size";

export interface DashPrefs {
  hidden: string[];
  order: string[];
  unit: Unit;
  size: number | null;
}

/** Reads the dashboard preferences from cookie values, ignoring anything malformed. */
export function readPrefs(get: (name: string) => string | undefined): DashPrefs {
  const list = (v?: string) => (v ?? "").split(",").filter(Boolean);
  const u = get(UNIT_COOKIE);
  const size = Number(get(SIZE_COOKIE));
  return {
    hidden: list(get(HIDDEN_COOKIE)),
    order: list(get(ORDER_COOKIE)),
    unit: u === "r" || u === "pct" ? u : "usd",
    size: Number.isFinite(size) && size > 0 ? size : null,
  };
}

/** Puts ids in the saved order; ids the saved order doesn't know keep their default place after the known ones before them. */
export function applyOrder(ids: string[], saved: string[]): string[] {
  const known = saved.filter((id) => ids.includes(id));
  const out = [...known];
  ids.forEach((id, i) => {
    if (out.includes(id)) return;
    const prev = ids.slice(0, i).reverse().find((x) => out.includes(x));
    out.splice(prev ? out.indexOf(prev) + 1 : 0, 0, id);
  });
  return out;
}

/** Spans for widgets in order, filling each 12-column row: a widget that doesn't fit starts a new row, and the last widget in a short row stretches to fill it. */
export function packRows(spans: number[]): number[] {
  const out = [...spans];
  let used = 0,
    last = -1;
  out.forEach((s, i) => {
    if (used + s > 12) {
      if (last >= 0) out[last] += 12 - used;
      used = 0;
    }
    used += s;
    last = i;
  });
  if (last >= 0) out[last] += 12 - used;
  return out;
}
