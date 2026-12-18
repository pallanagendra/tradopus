"use client";

import { useState, useTransition } from "react";
import { fillExcursions } from "@/app/chart-actions";

/** Button that works out MAE/MFE for trades that don't have it yet. */
export function ExcursionFill({ missing, demo }: { missing: number; demo: boolean }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState("");
  if (demo || missing === 0) return null;
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", marginTop: 12 }}>
      <button
        type="button"
        className="btn ghost"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await fillExcursions();
            setMsg(r.error ?? (r.filled ? `Worked out ${r.filled} more.` : "No more could be worked out from the free feed.") + (r.remaining && !r.error ? ` ${r.remaining} recent trades still need it; press again to try more.` : ""));
          })
        }
      >
        {pending ? "Working it out…" : `Work out MAE/MFE (${missing} trades without)`}
      </button>
      <span className="sub" role="status" style={{ fontSize: 14 }}>{msg}</span>
    </div>
  );
}
