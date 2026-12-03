"use client";

import { useActionState } from "react";
import { signIn, signUp } from "@/app/actions";

export function LoginForm({ mode, next }: { mode: "signin" | "signup"; next: string }) {
  const [state, action, pending] = useActionState(mode === "signup" ? signUp : signIn, undefined);
  return (
    <form action={action}>
      <input type="hidden" name="next" value={next} />
      <label className="label" htmlFor="email">Email</label>
      <input id="email" name="email" type="email" autoComplete="email" required className="input" style={{ width: "100%" }} />
      <label className="label" htmlFor="password">Password</label>
      <input id="password" name="password" type="password" autoComplete={mode === "signup" ? "new-password" : "current-password"} required minLength={mode === "signup" ? 8 : undefined} className="input" style={{ width: "100%" }} />
      <button className="btn" type="submit" disabled={pending} style={{ width: "100%", marginTop: 20 }}>
        {pending ? "One moment…" : mode === "signup" ? "Create account" : "Sign in"}
      </button>
      {state?.error && <p role="alert" className="neg" style={{ fontSize: 14 }}>{state.error}</p>}
      {state?.message && <p role="status" style={{ fontSize: 14 }}>{state.message}</p>}
    </form>
  );
}
