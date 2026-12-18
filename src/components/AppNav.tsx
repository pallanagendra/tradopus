"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

const ITEMS = [
  ["/dashboard", "Dashboard"],
  ["/journal", "Journal"],
  ["/trades", "Trades"],
  ["/reports", "Reports"],
  ["/insights", "Insights"],
  ["/what-if", "What-if"],
  ["/playbooks", "Playbooks"],
  ["/risk", "Risk"],
  ["/import", "Import"],
] as const;

export function AppNav() {
  const path = usePathname();
  const sp = useSearchParams();
  // Keep account, instrument and month filters when moving between views.
  const keep = new URLSearchParams();
  for (const k of ["account", "symbol", "month"]) {
    const v = sp.get(k);
    if (v) keep.set(k, v);
  }
  const qs = keep.size ? `?${keep}` : "";
  return (
    <nav className="nav" aria-label="Main">
      {ITEMS.map(([href, label]) => (
        <Link key={href} href={href === "/import" || href === "/playbooks" ? href : href + qs} aria-current={path.startsWith(href) ? "page" : undefined}>
          {label}
        </Link>
      ))}
    </nav>
  );
}
