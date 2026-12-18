import { describe, expect, it } from "vitest";
import { findSections, HELP } from "./knowledge";

describe("help search", () => {
  it("finds the import section for platform questions", () => {
    expect(findSections("How do I import my Tradovate CSV?")[0].id).toBe("import");
  });
  it("finds broker sync", () => {
    expect(findSections("can I connect IBKR flex to sync automatically")[0].id).toBe("sync");
  });
  it("finds account help", () => {
    expect(findSections("I forgot my password")[0].id).toBe("account");
  });
  it("falls back to the overview", () => {
    expect(findSections("zzz qqq").map((s) => s.id)).toEqual(["about"]);
  });
  it("has unique ids", () => {
    expect(new Set(HELP.map((s) => s.id)).size).toBe(HELP.length);
  });
});
