"use client";

import { useActionState } from "react";
import { sendMagicLink, sendPasswordReset, signIn, signUp, type AuthState } from "@/app/auth-actions";
import { PasswordInput } from "@/components/auth/PasswordInput";

export type Mode = "signin" | "signup" | "magic" | "forgot";

const ACTIONS: Record<Mode, (s: AuthState, f: FormData) => Promise<AuthState>> = { signin: signIn, signup: signUp, magic: sendMagicLink, forgot: sendPasswordReset };
const BUTTON: Record<Mode, string> = { signin: "Sign in", signup: "Create account", magic: "Email me a link", forgot: "Send reset link" };

export function LoginForm({ mode, next }: { mode: Mode; next: string }) {
  const [state, action, pending] = useActionState(ACTIONS[mode], undefined);
  if (state?.message) {
    return (
      <div role="status" className="note ok" style={{ marginTop: 20 }}>
        <strong style={{ display: "block", marginBottom: 4 }}>Check your inbox</strong>
        {state.message} If it doesn&apos;t arrive in a few minutes, look in spam.
      </div>
    );
  }
  return (
    <form action={action}>
      <input type="hidden" name="next" value={next} />
      <label className="label" htmlFor="email">Email</label>
      <input id="email" name="email" type="email" autoComplete="email" required className="input" defaultValue={state?.email} autoFocus={mode !== "signin" && mode !== "signup"} />
      {(mode === "signin" || mode === "signup") && <PasswordInput isNew={mode === "signup"} />}
      {mode === "signup" && (
        <label className="check">
          <input type="checkbox" name="terms" required />
          <span>I agree to the Terms of Service and Privacy Policy.</span>
        </label>
      )}
      {state?.error && <p role="alert" className="note err">{state.error}</p>}
      <button className="btn" type="submit" disabled={pending}>{pending ? "One moment…" : BUTTON[mode]}</button>
    </form>
  );
}
