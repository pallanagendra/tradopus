import Link from "next/link";
import type { ReactNode } from "react";

/** Two-panel frame for sign in, sign up, password reset and onboarding. */
export function AuthShell({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="auth">
      <aside className="auth-brand">
        <Link href="/" style={{ textDecoration: "none", color: "#fff" }} aria-label="Tradopus home">
          <span className="display" style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 21 }}>
            <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true">
              <rect x="1" y="1" width="24" height="24" rx="6" fill="#fff" />
              <path d="M5 18 L10 12 L14 15 L21 7" stroke="var(--up)" strokeWidth="2.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            Tradopus
          </span>
        </Link>
        <div>
          <h2>See your edge.<br />Master your trades.</h2>
          <div className="more">
            {aside ?? (
              <>
                <ul>
                  <li>Import fills from the platforms you already use</li>
                  <li>Find the setups, times and habits that pay you</li>
                  <li>Hold yourself to your own risk rules, every day</li>
                </ul>
                <figure className="preview" aria-label="Example of a Tradopus summary">
                  <div className="k">
                    <div><b>+$4,218</b><span>Net P&amp;L</span></div>
                    <div><b>58%</b><span>Win rate</span></div>
                    <div><b>1.9</b><span>Profit factor</span></div>
                  </div>
                  <svg viewBox="0 0 300 64" preserveAspectRatio="none" aria-hidden="true">
                    <path d="M0 56 L25 50 L50 52 L75 40 L100 44 L125 34 L150 36 L175 26 L200 30 L225 18 L250 22 L275 10 L300 6 L300 64 L0 64 Z" fill="rgb(255 255 255 / 0.16)" />
                    <path d="M0 56 L25 50 L50 52 L75 40 L100 44 L125 34 L150 36 L175 26 L200 30 L225 18 L250 22 L275 10 L300 6" fill="none" stroke="#fff" strokeWidth="2" vectorEffect="non-scaling-stroke" />
                  </svg>
                  <figcaption style={{ fontSize: 12, opacity: 0.8, marginTop: 6 }}>Sample numbers</figcaption>
                </figure>
              </>
            )}
          </div>
        </div>
        <p className="more" style={{ margin: 0, fontSize: 13, opacity: 0.85 }}>Your trades are private to your account.</p>
      </aside>
      <main className="auth-main">
        <div className="auth-card">{children}</div>
      </main>
    </div>
  );
}

