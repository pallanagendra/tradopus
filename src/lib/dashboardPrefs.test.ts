import { describe, expect, it } from "vitest";
import { applyOrder, packRows, readPrefs } from "./dashboardPrefs";

describe("dashboard preferences", () => {
  it("reads cookies and ignores bad values", () => {
    const c: Record<string, string> = { tp_dash_unit: "pct", tp_dash_size: "50000", tp_dash_hidden: "edge,,daily" };
    expect(readPrefs((n) => c[n])).toEqual({ hidden: ["edge", "daily"], order: [], unit: "pct", size: 50000 });
    expect(readPrefs((n) => ({ tp_dash_unit: "euro", tp_dash_size: "-3" })[n])).toMatchObject({ unit: "usd", size: null });
  });

  it("applies a saved order and keeps new widgets near their default place", () => {
    expect(applyOrder(["a", "b", "c", "d"], ["c", "a"])).toEqual(["c", "d", "a", "b"]);
    expect(applyOrder(["a", "b"], ["x", "b", "a"])).toEqual(["b", "a"]);
    expect(applyOrder(["a", "b", "c"], [])).toEqual(["a", "b", "c"]);
  });

  it("fills each 12-column row", () => {
    expect(packRows([12, 8, 4, 7, 5])).toEqual([12, 8, 4, 7, 5]);
    expect(packRows([8, 6, 6])).toEqual([12, 6, 6]);
    expect(packRows([4, 4, 6])).toEqual([4, 8, 12]);
    expect(packRows([6])).toEqual([12]);
  });
});
