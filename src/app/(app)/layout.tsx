import Link from "next/link";
import { Suspense } from "react";
import { signOut } from "@/app/actions";
import { AppNav } from "@/components/AppNav";
import { Logo } from "@/components/Logo";
import { requireViewer } from "@/lib/data";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const viewer = await requireViewer();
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
            {viewer.email && <span className="sub" style={{ fontSize: 14 }}>{viewer.email}</span>}
            {!viewer.demo && (
              <form action={signOut}>
                <button className="btn ghost" type="submit">Sign out</button>
              </form>
            )}
          </div>
        </div>
      </header>
      <main className="band">
        <div className="wrap">{children}</div>
      </main>
    </>
  );
}
