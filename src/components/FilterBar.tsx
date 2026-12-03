"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { monthLabel } from "@/lib/format";
import type { Account } from "@/lib/trading/types";

export function FilterBar({ accounts, symbols, months }: { accounts: Account[]; symbols: string[]; months: string[] }) {
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  const set = (k: string, v: string) => {
    const next = new URLSearchParams(sp.toString());
    if (v) next.set(k, v);
    else next.delete(k);
    next.delete("day");
    router.push(`${path}${next.size ? `?${next}` : ""}`);
  };
  return (
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
      {accounts.length > 1 && (
        <select className="select" aria-label="Account" value={sp.get("account") ?? ""} onChange={(e) => set("account", e.target.value)}>
          <option value="">All accounts</option>
          {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </select>
      )}
      <select className="select" aria-label="Instrument" value={sp.get("symbol") ?? ""} onChange={(e) => set("symbol", e.target.value)}>
        <option value="">All instruments</option>
        {symbols.map((s) => <option key={s} value={s}>{s}</option>)}
      </select>
      <select className="select" aria-label="Month" value={sp.get("month") ?? ""} onChange={(e) => set("month", e.target.value)}>
        <option value="">All dates</option>
        {months.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}
      </select>
    </div>
  );
}
