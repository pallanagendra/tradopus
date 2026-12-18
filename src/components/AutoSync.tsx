"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { autoSync } from "@/app/sync-actions";

const KEY = "tp_autosync_at";
const EVERY_MS = 10 * 60 * 1000;

/** Asks the server to sync due broker connections, at most every 10 minutes per tab, and refreshes if trades arrived. */
export function AutoSync() {
  const router = useRouter();
  useEffect(() => {
    const run = () => {
      const last = Number(sessionStorage.getItem(KEY) || 0);
      if (Date.now() - last < EVERY_MS) return;
      sessionStorage.setItem(KEY, String(Date.now()));
      autoSync()
        .then((r) => r.added > 0 && router.refresh())
        .catch(() => {});
    };
    run();
    const t = setInterval(run, EVERY_MS);
    return () => clearInterval(t);
  }, [router]);
  return null;
}
