import Link from "next/link";
import { money } from "@/lib/format";
import type { Insight } from "@/lib/trading/insights";

const MARK = { good: "Strength", bad: "Leak", info: "Pattern" } as const;

/** Findings as cards: what was found, what it's worth and where to act on it. */
export function InsightCards({ items, qs }: { items: Insight[]; qs: string }) {
  return (
    <div className="ins-cards">
      {items.map((i) => (
        <article key={i.id} className={`ins ${i.tone}`}>
          <div className="ins-top">
            <span className="ins-kind">{MARK[i.tone]}</span>
            {i.tone !== "info" && Math.abs(i.impact) >= 1 && <span className="ins-val">{i.tone === "bad" ? money(-Math.abs(i.impact)) : money(Math.abs(i.impact))}</span>}
          </div>
          <h3>{i.title}</h3>
          <p>{i.detail}</p>
          {(i.whatIf || i.href) && (
            <div className="ins-acts">
              {i.whatIf && <Link href={`/what-if?${new URLSearchParams([...new URLSearchParams(qs), ["rules", JSON.stringify(i.whatIf)]])}`}>Test the fix in What-if</Link>}
              {i.href && <Link href={i.href}>See the trades</Link>}
            </div>
          )}
        </article>
      ))}
    </div>
  );
}
