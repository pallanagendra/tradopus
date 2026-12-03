"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { saveAccountRules } from "@/app/actions";
import type { Account } from "@/lib/trading/types";

const num = (s: string) => (s.trim() === "" ? null : Number(s.replace(/[$,\s]/g, "")));
const str = (v: number | null) => (v == null ? "" : String(v));

type Key = "dailyLossLimit" | "maxRiskPerTrade" | "maxContracts";

export function RulesForm({ account, demo }: { account: Account; demo: boolean }) {
  const router = useRouter();
  const [f, setF] = useState<Record<Key, string>>({
    dailyLossLimit: str(account.dailyLossLimit),
    maxRiskPerTrade: str(account.maxRiskPerTrade),
    maxContracts: str(account.maxContracts),
  });
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();
  const field = (k: Key, label: string, hint: string) => (
    <div>
      <label className="label" htmlFor={`r-${k}`}>{label}</label>
      <input id={`r-${k}`} className="input" style={{ width: "100%" }} inputMode="decimal" value={f[k]} placeholder={hint} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
    </div>
  );
  const save = () =>
    start(async () => {
      const v = { dailyLossLimit: num(f.dailyLossLimit), maxRiskPerTrade: num(f.maxRiskPerTrade), maxContracts: num(f.maxContracts) };
      if (Object.values(v).some((x) => x != null && !(isFinite(x) && x > 0))) return setMsg("Use positive numbers only, like 500.");
      const res = await saveAccountRules(account.id, v);
      setMsg(res.error ?? "Saved.");
      if (!res.error) router.refresh();
    });
  return (
    <form onSubmit={(e) => { e.preventDefault(); save(); }}>
      <p className="sub" style={{ fontSize: 14, margin: 0 }}>The limits you set for yourself on this account. Leave a box empty for no rule.</p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: "0 14px" }}>
        {field("dailyLossLimit", "Daily loss limit ($)", "500")}
        {field("maxRiskPerTrade", "Max risk per trade ($)", "150")}
        {field("maxContracts", "Max contracts", "3")}
      </div>
      <div style={{ display: "flex", gap: 10, alignItems: "center", marginTop: 14 }}>
        <button className="btn" type="submit" disabled={pending || demo}>Save rules</button>
        <span role="status" className="sub" style={{ fontSize: 14 }}>{demo ? "Saving is off in the demo. These are sample rules." : msg}</span>
      </div>
    </form>
  );
}
