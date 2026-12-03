"use client";

import { useActionState } from "react";
import { updatePassword } from "@/app/auth-actions";
import { PasswordInput } from "@/components/auth/PasswordInput";

export function NewPasswordForm({ demo, from }: { demo: boolean; from?: "settings" }) {
  const [state, action, pending] = useActionState(updatePassword, undefined);
  return (
    <form action={action}>
      {from && <input type="hidden" name="from" value={from} />}
      <PasswordInput label="New password" isNew autoFocus={!from} />
      <PasswordInput id="confirm" name="confirm" label="Type it again" />
      {state?.error && <p role="alert" className="note err">{state.error}</p>}
      {state?.message && <p role="status" className="note ok">{state.message}</p>}
      <button className="btn" type="submit" disabled={pending || demo} style={from ? { width: "auto", marginTop: 14 } : undefined}>
        {pending ? "Saving…" : from ? "Change password" : "Save and continue"}
      </button>
    </form>
  );
}
