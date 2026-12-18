export type Side = "long" | "short";
export type Grade = "A" | "B" | "C" | "D";

/** A closed round-trip trade as stored in the journal. Prices are in the instrument's quote units, money in USD. */
export interface Trade {
  id: string;
  accountId: string | null;
  symbol: string;
  side: Side;
  qty: number;
  entryPrice: number | null;
  exitPrice: number | null;
  /** Wall-clock time as exported by the platform, "YYYY-MM-DDTHH:MM:SS". */
  openedAt: string;
  closedAt: string;
  fees: number;
  /** Net P&L after fees. */
  pnl: number;
  setup: string | null;
  tags: string[];
  mistakes: string[];
  notes: string | null;
  grade: Grade | null;
  source: string | null;
  /** Initial stop price, used to work out the risk taken. */
  stopPrice: number | null;
  /** Dollars at risk if the stop was hit. Overrides the risk worked out from the stop. */
  plannedRisk: number | null;
  /** The playbook rules the trader says this trade followed. */
  rulesFollowed: string[];
  /** Whether the trader has marked the trade as reviewed. */
  reviewed: boolean;
}

/** A trade produced by an importer, before it is saved. */
export interface ImportedTrade {
  symbol: string;
  side: Side;
  qty: number;
  entryPrice: number | null;
  exitPrice: number | null;
  openedAt: string;
  closedAt: string;
  fees: number;
  pnl: number;
  account: string | null;
  importKey: string;
}

export interface Fill {
  symbol: string;
  side: "buy" | "sell";
  qty: number;
  price: number;
  time: string;
  fees: number;
  account: string | null;
  id: string | null;
}

/** The trader's own risk rules for one account. All money in USD; null = no rule. */
export interface RiskRules {
  dailyLossLimit: number | null;
  maxRiskPerTrade: number | null;
  maxContracts: number | null;
}

export interface Account extends RiskRules {
  id: string;
  name: string;
  broker: string | null;
}

export interface Playbook {
  id: string;
  name: string;
  description: string | null;
  rules: string[];
}
