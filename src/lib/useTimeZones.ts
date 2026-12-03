"use client";

import { useSyncExternalStore } from "react";

let zones: string[] | null = null;
const noop = () => () => {};
const EMPTY: string[] = [];

function allZones(): string[] {
  if (!zones) zones = typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : [Intl.DateTimeFormat().resolvedOptions().timeZone];
  return zones;
}

/** Every IANA time zone the browser knows. Empty during server rendering. */
export const useTimeZones = () => useSyncExternalStore(noop, allZones, () => EMPTY);

/** The browser's own time zone, or null during server rendering. */
export const useLocalTimeZone = () => useSyncExternalStore(noop, () => Intl.DateTimeFormat().resolvedOptions().timeZone || null, () => null);
