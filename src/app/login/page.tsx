import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/Logo";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const sp = await searchParams;
  const next = typeof sp.next === "string" ? sp.next : "/dashboard";
  const mode = sp.mode === "signup" ? "signup" : "signin";
  return (
    <main className="band" style={{ minHeight: "100svh", display: "grid", placeItems: "center" }}>
      <div style={{ width: "min(400px, 100%)" }}>
        <Link href="/" style={{ textDecoration: "none" }}><Logo /></Link>
        <h1 style={{ marginTop: 28, fontSize: 34 }}>{mode === "signup" ? "Create your journal" : "Sign in"}</h1>
        <p className="sub">See your edge. Master your trades.</p>
        <LoginForm mode={mode} next={next} />
        <p className="sub" style={{ marginTop: 18, fontSize: 14 }}>
          {mode === "signup" ? (
            <>Already have an account? <Link href={`/login?next=${encodeURIComponent(next)}`}>Sign in</Link></>
          ) : (
            <>New to Tradopus? <Link href={`/login?mode=signup&next=${encodeURIComponent(next)}`}>Create an account</Link></>
          )}
        </p>
      </div>
    </main>
  );
}
