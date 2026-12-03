import { Suspense, type ReactNode } from "react";
import { FilterBar } from "@/components/FilterBar";
import { filterOptions, getAccounts } from "@/lib/data";
import type { Trade } from "@/lib/trading/types";

/** Page title row with the account, instrument and month filters on the right. */
export async function TitleRow({ all, children }: { all: Trade[]; children: ReactNode }) {
  const accounts = await getAccounts();
  const { symbols, months } = filterOptions(all);
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 16, justifyContent: "space-between", alignItems: "flex-start" }}>
      <div style={{ flex: "1 1 420px" }}>{children}</div>
      <Suspense>
        <FilterBar accounts={accounts} symbols={symbols} months={months} />
      </Suspense>
    </div>
  );
}
