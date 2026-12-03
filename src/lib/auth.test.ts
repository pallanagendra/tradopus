import { describe, expect, it } from "vitest";
import { authErrorMessage, passwordProblem, passwordScore, safeNext } from "./auth";

describe("safeNext", () => {
  it("keeps same-site paths", () => {
    expect(safeNext("/trades?side=long")).toBe("/trades?side=long");
  });
  it("refuses other sites and odd values", () => {
    for (const bad of ["//evil.com", "/\\evil.com", "https://evil.com", "", null, undefined]) expect(safeNext(bad)).toBe("/dashboard");
    expect(safeNext("javascript:alert(1)", "/welcome")).toBe("/welcome");
  });
});

describe("passwords", () => {
  it("needs 8+ characters with a letter and a number", () => {
    expect(passwordProblem("short1")).toMatch(/8 characters/);
    expect(passwordProblem("onlyletters")).toMatch(/letter and one number/);
    expect(passwordProblem("12345678")).toMatch(/letter and one number/);
    expect(passwordProblem("tradeMES2026")).toBeNull();
    expect(passwordProblem("a1".repeat(40))).toMatch(/72/);
  });
  it("scores strength from 0 to 4", () => {
    expect(passwordScore("")).toBe(0);
    expect(passwordScore("abcdefg1")).toBe(1);
    expect(passwordScore("Abcdefgh12!x")).toBe(4);
  });
});

describe("auth errors", () => {
  it("turns Supabase codes into plain language", () => {
    expect(authErrorMessage({ code: "invalid_credentials", message: "Invalid login credentials" })).toMatch(/don't match/);
    expect(authErrorMessage({ code: "email_not_confirmed" })).toMatch(/Confirm your email/);
    expect(authErrorMessage({ status: 429, message: "x" })).toMatch(/Too many/);
    expect(authErrorMessage({ message: "Something odd" })).toBe("Something odd");
  });
});
