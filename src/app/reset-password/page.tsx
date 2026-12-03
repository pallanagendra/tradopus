import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/AuthShell";
import { requireViewer } from "@/lib/data";
import { NewPasswordForm } from "./NewPasswordForm";

export const metadata: Metadata = { title: "Choose a new password" };

/** Reached from the reset email. The confirm route has already signed the visitor in. */
export default async function ResetPasswordPage() {
  const viewer = await requireViewer();
  return (
    <AuthShell>
      <h1>Choose a new password</h1>
      <p className="sub">{viewer.email ? `For ${viewer.email}.` : "For your Tradopus account."} You&apos;ll stay signed in on this device.</p>
      <NewPasswordForm demo={viewer.demo} />
    </AuthShell>
  );
}
