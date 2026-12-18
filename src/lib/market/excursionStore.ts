import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { excursionFromBars, type Excursion } from "../trading/excursion";
import type { Trade } from "../trading/types";
import { wallClockToEpoch, type Bar } from "./bars";

/** Works out a trade's MAE/MFE from its bars and saves it on the trade. Returns what was saved, or null. */
export async function storeExcursion(supabase: SupabaseClient, trade: Trade, bars: Bar[], step: number, tz: string): Promise<Excursion | null> {
  const ex = excursionFromBars(trade, bars, wallClockToEpoch(trade.openedAt, tz), wallClockToEpoch(trade.closedAt, tz), step);
  if (!ex) return null;
  if (ex.maePoints === trade.maePoints && ex.mfePoints === trade.mfePoints) return ex;
  const { error } = await supabase.from("trades").update({ mae_points: ex.maePoints, mfe_points: ex.mfePoints }).eq("id", trade.id);
  if (error) {
    console.warn("excursion: save failed", error.message);
    return null;
  }
  return ex;
}
