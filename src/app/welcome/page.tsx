import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/AuthShell";
import { getProfile, requireViewer } from "@/lib/data";
import { Onboarding } from "./Onboarding";

export const metadata: Metadata = { title: "Welcome" };

export default async function WelcomePage({ searchParams }: PageProps<"/welcome">) {
  const viewer = await requireViewer();
  const profile = await getProfile();
  const sp = await searchParams;
  if (profile.onboarded && !viewer.demo && sp.again === undefined) redirect("/dashboard");
  return (
    <AuthShell
      aside={
        <ul>
          <li>Three quick questions so your journal fits how you trade</li>
          <li>You can change any of it later in Settings</li>
        </ul>
      }
    >
      <Onboarding demo={viewer.demo} initialName={profile.displayName ?? ""} />
    </AuthShell>
  );
}
