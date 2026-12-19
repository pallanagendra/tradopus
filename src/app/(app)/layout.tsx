import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { signOut } from "@/app/auth-actions";
import { AppNav } from "@/components/AppNav";
import { AutoSync } from "@/components/AutoSync";
import { CoffeeLink } from "@/components/CoffeeLink";
import { Logo } from "@/components/Logo";
import { getProfile, requireViewer } from "@/lib/data";
import { isSupportStaff } from "@/app/support-actions";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const viewer = await requireViewer();
  const [profile, staff] = await Promise.all([getProfile(), isSupportStaff()]);
  if (!profile.onboarded) redirect("/welcome");
  return (
    <>
      {viewer.demo && (
        <div className="demo band">
          <div className="wrap">
            Demo mode with sample MES and MNQ trades. Nothing you change is saved. Connect Supabase to sign in and keep your own trades.
          </div>
        </div>
      )}
      <header className="apphead band">
        <div className="wrap topbar">
          <Link href="/dashboard" style={{ textDecoration: "none" }}><Logo /></Link>
          <Suspense fallback={<nav className="nav" />}>
            <AppNav />
          </Suspense>
          <div style={{ display: "flex", gap: 10, alignItems: "center", fontSize: 14 }}>
            <CoffeeLink compact />
            {staff && <Link href="/support-inbox" className="sub" style={{ fontSize: 14 }}>Support inbox</Link>}
            <Link href="/settings" className="sub" style={{ fontSize: 14 }} title={viewer.email ?? undefined}>{profile.displayName || viewer.email || "Settings"}</Link>
            {!viewer.demo && (
              <form action={signOut}>
                <button className="btn ghost" type="submit">Sign out</button>
              </form>
            )}
          </div>
        </div>
      </header>
      {!viewer.demo && <AutoSync />}
      <main className="band">
        <div className="wrap">{children}</div>
      </main>
    </>
  );
}
