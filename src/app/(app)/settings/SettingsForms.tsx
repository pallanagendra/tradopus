"use client";

import { useActionState } from "react";
import { changeEmail, updateProfile } from "@/app/auth-actions";
import { useTimeZones } from "@/lib/useTimeZones";

function Status({ state, demo }: { state: { error?: string; message?: string } | undefined; demo: boolean }) {
  if (demo) return <p className="sub" style={{ fontSize: 14, marginTop: 10 }}>Saving is off in the demo.</p>;
  if (state?.error) return <p role="alert" className="note err">{state.error}</p>;
  if (state?.message) return <p role="status" className="note ok">{state.message}</p>;
  return null;
}

export function ProfileForm({ demo, name, timezone }: { demo: boolean; name: string; timezone: string }) {
  const [state, action, pending] = useActionState(updateProfile, undefined);
  const all = useTimeZones();
  const zones = timezone && !all.includes(timezone) ? [timezone, ...all] : all;
  return (
    <form action={action}>
      <label className="label" htmlFor="s-name">Name</label>
      <input id="s-name" name="displayName" className="input" style={{ width: "100%" }} defaultValue={name} maxLength={80} autoComplete="name" />
      <label className="label" htmlFor="s-tz">Time zone</label>
      <select id="s-tz" name="timezone" className="select" style={{ width: "100%" }} defaultValue={timezone} key={zones.length}>
        <option value="">Not set</option>
        {zones.map((z) => <option key={z} value={z}>{z.replace(/_/g, " ")}</option>)}
      </select>
      <Status state={state} demo={demo} />
      <button className="btn" type="submit" disabled={pending || demo} style={{ marginTop: 14 }}>{pending ? "Saving…" : "Save profile"}</button>
    </form>
  );
}

export function EmailForm({ demo, email }: { demo: boolean; email: string }) {
  const [state, action, pending] = useActionState(changeEmail, undefined);
  return (
    <form action={action}>
      <p className="sub" style={{ fontSize: 14 }}>{email ? <>You sign in as <strong>{email}</strong>.</> : "No email on file."} We&apos;ll send a confirmation link to the new address.</p>
      <label className="label" htmlFor="s-email">New email</label>
      <input id="s-email" name="email" type="email" required className="input" style={{ width: "100%" }} autoComplete="email" />
      <Status state={state} demo={demo} />
      <button className="btn" type="submit" disabled={pending || demo} style={{ marginTop: 14 }}>{pending ? "Sending…" : "Change email"}</button>
    </form>
  );
}
