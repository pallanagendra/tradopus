"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { saveOnboarding } from "@/app/auth-actions";
import { useLocalTimeZone, useTimeZones } from "@/lib/useTimeZones";

const EXPERIENCE = ["Under a year", "1 to 3 years", "3 to 5 years", "Over 5 years"];
const MARKETS = ["Futures", "Stocks", "Options", "Forex", "Crypto"];
const PLATFORMS = ["NinjaTrader", "Tradovate", "Rithmic", "TradeStation", "Interactive Brokers", "Thinkorswim", "Webull", "TopstepX", "Sierra Chart", "MetaTrader", "Other"];

function Toggles({ options, value, onChange, label }: { options: string[]; value: string[]; onChange: (v: string[]) => void; label: string }) {
  return (
    <div role="group" aria-label={label} style={{ marginTop: 6 }}>
      {options.map((o) => {
        const on = value.includes(o);
        return (
          <button key={o} type="button" className="toggle" aria-pressed={on} onClick={() => onChange(on ? value.filter((x) => x !== o) : [...value, o])}>
            {o}
          </button>
        );
      })}
    </div>
  );
}

export function Onboarding({ demo, initialName }: { demo: boolean; initialName: string }) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [name, setName] = useState(initialName);
  const [experience, setExperience] = useState("");
  const [markets, setMarkets] = useState<string[]>([]);
  const [platforms, setPlatforms] = useState<string[]>([]);
  const [picked, setTimezone] = useState<string | null>(null);
  const zones = useTimeZones();
  const local = useLocalTimeZone();
  const timezone = picked ?? local ?? "America/New_York";
  const [accountName, setAccountName] = useState("Main account");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  const finish = (then: "/import" | "/dashboard") =>
    start(async () => {
      setError("");
      if (demo) return router.push(then);
      const res = await saveOnboarding({ displayName: name, experience, markets, platforms, timezone, accountName });
      if (res.error) return setError(res.error);
      router.push(then);
    });

  const titles = ["Welcome to Tradopus", "What do you trade?", "Last step: your first account"];
  return (
    <div>
      <div className="steps" aria-hidden="true">{[0, 1, 2].map((i) => <i key={i} className={i <= step ? "on" : ""} />)}</div>
      <p className="sub" style={{ fontSize: 13 }}>Step {step + 1} of 3</p>
      <h1 style={{ marginTop: 6 }}>{titles[step]}</h1>

      {step === 0 && (
        <form onSubmit={(e) => { e.preventDefault(); setStep(1); }}>
          <p className="sub">Tell us a little about you.</p>
          <label className="label" htmlFor="ob-name">What should we call you?</label>
          <input id="ob-name" className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={80} placeholder="Your name" autoFocus />
          <p className="label">How long have you been trading?</p>
          <div role="radiogroup" aria-label="Trading experience">
            {EXPERIENCE.map((x) => (
              <button key={x} type="button" role="radio" aria-checked={experience === x} className="toggle" onClick={() => setExperience(x)}>{x}</button>
            ))}
          </div>
          <button className="btn" type="submit">Continue</button>
        </form>
      )}

      {step === 1 && (
        <form onSubmit={(e) => { e.preventDefault(); setStep(2); }}>
          <p className="sub">Pick all that apply. This sets up your imports and reports.</p>
          <p className="label">Markets</p>
          <Toggles options={MARKETS} value={markets} onChange={setMarkets} label="Markets" />
          <p className="label">Platforms or brokers</p>
          <Toggles options={PLATFORMS} value={platforms} onChange={setPlatforms} label="Platforms" />
          <div style={{ display: "flex", gap: 10 }}>
            <button className="btn ghost" type="button" onClick={() => setStep(0)}>Back</button>
            <button className="btn" type="submit">Continue</button>
          </div>
        </form>
      )}

      {step === 2 && (
        <form onSubmit={(e) => { e.preventDefault(); finish("/import"); }}>
          <p className="sub">Trades go into accounts. You can add more accounts later.</p>
          <label className="label" htmlFor="ob-account">Account name</label>
          <input id="ob-account" className="input" value={accountName} onChange={(e) => setAccountName(e.target.value)} maxLength={80} placeholder="Main account" />
          <label className="label" htmlFor="ob-tz">Your time zone</label>
          <select id="ob-tz" className="select" style={{ width: "100%" }} value={timezone} onChange={(e) => setTimezone(e.target.value)}>
            {(zones.length ? zones : [timezone]).map((z) => <option key={z} value={z}>{z.replace(/_/g, " ")}</option>)}
          </select>
          <p className="sub" style={{ fontSize: 13, marginTop: 6 }}>Used for your trading calendar and time-of-day reports.</p>
          {error && <p role="alert" className="note err">{error}</p>}
          <button className="btn" type="submit" disabled={pending}>{pending ? "Setting up…" : "Import my first trades"}</button>
          <div style={{ display: "flex", gap: 10 }}>
            <button className="btn ghost" type="button" onClick={() => setStep(1)} disabled={pending}>Back</button>
            <button className="btn ghost" type="button" onClick={() => finish("/dashboard")} disabled={pending}>Skip import for now</button>
          </div>
        </form>
      )}
    </div>
  );
}
