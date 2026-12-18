"use client";

import { useSyncExternalStore } from "react";

let zones: string[] | null = null;
const noop = () => () => {};
const EMPTY: string[] = [];

function allZones(): string[] {
  if (!zones) {
    const list = typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : [];
    // The browser's own zone can be missing from that list (Chrome reports "UTC" but lists only named zones),
    // and a select whose value has no option shows its first option while saving the value: Africa/Abidjan.
    const local = Intl.DateTimeFormat().resolvedOptions().timeZone;
    zones = local && !list.includes(local) ? [...list, local].sort() : list;
  }
  return zones;
}

/** Every IANA time zone the browser knows. Empty during server rendering. */
export const useTimeZones = () => useSyncExternalStore(noop, allZones, () => EMPTY);

/** The browser's own time zone, or null during server rendering. */
export const useLocalTimeZone = () => useSyncExternalStore(noop, () => Intl.DateTimeFormat().resolvedOptions().timeZone || null, () => null);
