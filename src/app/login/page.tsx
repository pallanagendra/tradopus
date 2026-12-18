import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/auth/AuthShell";
import { GoogleButton } from "@/components/auth/GoogleButton";
import { safeNext } from "@/lib/auth";
import { isDemo } from "@/lib/supabase/env";
import { LoginForm, type Mode } from "./LoginForm";

export const metadata: Metadata = { title: "Sign in" };

const MODES: Mode[] = ["signin", "signup", "magic", "forgot"];
const TITLES: Record<Mode, [string, string]> = {
  signin: ["Welcome back", "Sign in to your trading journal."],
  signup: ["Create your account", "Free to start. Bring your trades from any platform."],
  magic: ["Sign in with a link", "We'll email you a link that signs you in. No password needed."],
  forgot: ["Reset your password", "Enter your email and we'll send you a link to choose a new one."],
};

function notice(sp: Record<string, string | string[] | undefined>): { kind: "err" | "ok"; text: string } | null {
  if (sp.signedout) return { kind: "ok", text: "You're signed out." };
  if (sp.confirmed) return { kind: "ok", text: "Your email is confirmed. Sign in to continue." };
  if (sp.error === "browser") return { kind: "err", text: "Open the reset link in the same browser where you asked for it, or ask for a new link below." };
  if (sp.error === "confirm") return { kind: "err", text: "That link didn't work. It may have expired or been used already. Ask for a new one below." };
  if (typeof sp.error === "string" && sp.error) return { kind: "err", text: sp.error.slice(0, 200) };
  return null;
}

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const sp = await searchParams;
  const next = safeNext(sp.next);
  const mode: Mode = MODES.includes(sp.mode as Mode) ? (sp.mode as Mode) : "signin";
  const q = (m: Mode) => `/login?${m === "signin" ? "" : `mode=${m}&`}next=${encodeURIComponent(next)}`;
  const [title, lead] = TITLES[mode];
  const n = notice(sp);
  return (
    <AuthShell>
      {(mode === "signin" || mode === "signup") && (
        <nav className="tabs" aria-label="Sign in or create an account" style={{ marginTop: 0, marginBottom: 24 }}>
          <Link href={q("signin")} aria-current={mode === "signin" ? "page" : undefined}>Sign in</Link>
          <Link href={q("signup")} aria-current={mode === "signup" ? "page" : undefined}>Create account</Link>
        </nav>
      )}
      <h1>{title}</h1>
      <p className="sub">{lead}</p>
      {n && <p role={n.kind === "err" ? "alert" : "status"} className={`note ${n.kind}`}>{n.text}</p>}
      {isDemo && <p className="note ok">This copy runs as a demo with sample trades. Any button below opens the demo.</p>}

      {(mode === "signin" || mode === "signup") && (
        <>
          <div style={{ marginTop: 20 }}><GoogleButton next={mode === "signup" ? "/welcome" : next} /></div>
          <div className="or">or with email</div>
        </>
      )}

      <LoginForm key={mode} mode={mode} next={next} />

      <div className="sub" style={{ marginTop: 20, fontSize: 14, display: "grid", gap: 8 }}>
        {mode === "signin" && (
          <>
            <span><Link href={q("forgot")}>Forgot your password?</Link></span>
            <span><Link href={q("magic")}>Email me a sign-in link instead</Link></span>
          </>
        )}
        {mode === "signup" && <span>Already have an account? <Link href={q("signin")}>Sign in</Link></span>}
        {(mode === "magic" || mode === "forgot") && <span><Link href={q("signin")}>Back to sign in</Link></span>}
      </div>
    </AuthShell>
  );
}
