/** Splits delimited text into rows of cells. Handles quoted cells, doubled quotes and CRLF. */
export function parseCSV(text: string): string[][] {
  const src = text.replace(/^﻿/, "");
  const firstLine = src.split(/\r?\n/, 1)[0] ?? "";
  const counts: [string, number][] = [",", "\t", ";"].map((d) => [d, firstLine.split(d).length]);
  const delim = counts.sort((a, b) => b[1] - a[1])[0][0];

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === delim) {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((x) => x.trim() !== ""));
}

/** "1,234.50", "$(12.50)", "-$12.50", "12.50-", "(12.5)" → number. Empty → NaN. */
export function parseNumber(input: unknown): number {
  if (typeof input === "number") return input;
  let s = String(input ?? "").trim();
  if (!s) return NaN;
  let neg = false;
  if (/^\(.*\)$/.test(s.replace(/[$\s]/g, ""))) neg = true;
  if (/^-|^\$-|-$/.test(s.replace(/\s/g, ""))) neg = true;
  s = s.replace(/[^0-9.eE]/g, "");
  if (!s) return NaN;
  const v = parseFloat(s);
  if (isNaN(v)) return NaN;
  return neg ? -v : v;
}

const p2 = (n: number | string) => String(n).padStart(2, "0");
const MONTHS: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };

function hour24(h: number, ap?: string) {
  if (!ap) return h;
  const a = ap.toUpperCase();
  if (a === "PM" && h < 12) return h + 12;
  if (a === "AM" && h === 12) return 0;
  return h;
}

/**
 * Parses the date/time formats platforms export into wall-clock "YYYY-MM-DDTHH:MM:SS".
 * Time zone suffixes are dropped: times are kept as the platform wrote them.
 */
export function parseDateTime(input: unknown): string | null {
  const s = String(input ?? "").trim();
  if (!s) return null;
  const time = (h = "0", mi = "0", se = "0", ap?: string) => `${p2(hour24(+h, ap))}:${p2(mi)}:${p2(se)}`;
  const year = (y: string) => (+y < 100 ? 2000 + +y : +y);
  let m: RegExpMatchArray | null;

  // 2026-11-03T09:41:12, 2026-11-03 09:41, "2026-11-03, 09:41:12"
  m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s,]+(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?\s*(AM|PM)?)?/i);
  if (m) return `${m[1]}-${p2(m[2])}-${p2(m[3])}T${time(m[4], m[5], m[6], m[7])}`;

  // IBKR: 20261103;094112 or 20261103 094112 or 20261103
  m = s.match(/^(\d{4})(\d{2})(\d{2})(?:[;\s,]+(\d{2}):?(\d{2}):?(\d{2})?)?$/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}T${time(m[4], m[5], m[6])}`;

  // US: 11/3/2026 9:41:12 AM, 11/03/26 09:41, 11/03/2026
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})(?:[T\s,]+(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?\s*(AM|PM)?)?/i);
  if (m) return `${year(m[3])}-${p2(m[1])}-${p2(m[2])}T${time(m[4], m[5], m[6], m[7])}`;

  // 03-Nov-2026 09:41:12 or 3 Nov 2026 09:41
  m = s.match(/^(\d{1,2})[-\s]([A-Za-z]{3})[a-z]*[-\s](\d{2,4})(?:[T\s,]+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?)?/);
  if (m && MONTHS[m[2].toLowerCase()]) return `${year(m[3])}-${p2(MONTHS[m[2].toLowerCase()])}-${p2(m[1])}T${time(m[4], m[5], m[6], m[7])}`;

  const d = new Date(s);
  if (!isNaN(d.getTime())) {
    return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}T${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`;
  }
  return null;
}

/** Shifts a wall-clock "YYYY-MM-DDTHH:MM:SS" by whole hours. */
export function shiftHours(iso: string, hours: number): string {
  if (!hours) return iso;
  const [d, t] = iso.split("T");
  const [y, mo, da] = d.split("-").map(Number);
  const [h, mi, se] = t.split(":").map(Number);
  const dt = new Date(Date.UTC(y, mo - 1, da, h + hours, mi, se));
  return dt.toISOString().slice(0, 19);
}

export const normHeader = (h: string) => h.toLowerCase().replace(/[^a-z0-9]/g, "");
