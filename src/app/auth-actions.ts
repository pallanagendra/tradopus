"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isDemo, SUPABASE_KEY, SUPABASE_URL } from "@/lib/supabase/env";
import { authErrorMessage, passwordProblem, safeNext } from "@/lib/auth";

export type AuthState = { error?: string; message?: string; email?: string } | undefined;

async function origin() {
  const h = await headers();
  const proto = h.get("x-forwarded-proto") ?? "https";
  return h.get("origin") ?? `${proto}://${h.get("x-forwarded-host") ?? h.get("host")}`;
}
const email = (form: FormData) => String(form.get("email") ?? "").trim().toLowerCase();
const confirmUrl = async (next: string) => `${await origin()}/auth/confirm?next=${encodeURIComponent(next)}`;

export async function signIn(_: AuthState, form: FormData): Promise<AuthState> {
  if (isDemo) redirect("/dashboard");
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email: email(form), password: String(form.get("password") ?? "") });
  if (error) return { error: authErrorMessage(error), email: email(form) };
  redirect(safeNext(form.get("next")));
}

export async function signUp(_: AuthState, form: FormData): Promise<AuthState> {
  if (isDemo) redirect("/dashboard");
  const password = String(form.get("password") ?? "");
  const problem = passwordProblem(password);
  if (problem) return { error: problem, email: email(form) };
  if (form.get("terms") !== "on") return { error: "Please accept the terms to create an account.", email: email(form) };
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: email(form),
    password,
    options: { emailRedirectTo: await confirmUrl("/welcome") },
  });
  if (error) return { error: authErrorMessage(error), email: email(form) };
  if (data.session) redirect("/welcome");
  return { message: `We sent a confirmation link to ${email(form)}. Open it to finish creating your account.`, email: email(form) };
}

export async function sendMagicLink(_: AuthState, form: FormData): Promise<AuthState> {
  if (isDemo) redirect("/dashboard");
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email: email(form),
    options: { emailRedirectTo: await confirmUrl(safeNext(form.get("next"))), shouldCreateUser: true },
  });
  if (error) return { error: authErrorMessage(error), email: email(form) };
  return { message: `Check ${email(form)} for a sign-in link. It works once and expires in an hour.`, email: email(form) };
}

async function googleEnabled(): Promise<boolean> {
  try {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: SUPABASE_KEY } });
    if (!res.ok) return true; // Can't tell: let Supabase decide.
    const body = (await res.json()) as { external?: { google?: boolean } };
    return body.external?.google !== false;
  } catch {
    return true;
  }
}

export async function signInWithGoogle(form: FormData) {
  if (isDemo) redirect("/dashboard");
  // Supabase answers a sign-in with a provider that is switched off with a bare JSON error page, so ask first.
  if (!(await googleEnabled())) redirect(`/login?error=${encodeURIComponent("Google sign-in isn't set up yet. Use your email instead.")}`);
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: await confirmUrl(safeNext(form.get("next"))) },
  });
  if (error || !data.url) redirect(`/login?error=${encodeURIComponent(error ? authErrorMessage(error) : "Google sign-in isn't available right now.")}`);
  redirect(data.url);
}

export async function sendPasswordReset(_: AuthState, form: FormData): Promise<AuthState> {
  if (isDemo) redirect("/dashboard");
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email(form), { redirectTo: await confirmUrl("/reset-password") });
  if (error) return { error: authErrorMessage(error), email: email(form) };
  // Same answer whether or not the address has an account, so the form can't be used to probe for accounts.
  return { message: `If ${email(form)} has a Tradopus account, a link to reset the password is on its way.`, email: email(form) };
}

export async function updatePassword(_: AuthState, form: FormData): Promise<AuthState> {
  if (isDemo) redirect("/dashboard");
  const password = String(form.get("password") ?? "");
  const problem = passwordProblem(password);
  if (problem) return { error: problem };
  if (password !== String(form.get("confirm") ?? "")) return { error: "The two passwords don't match." };
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) return { error: "This reset link has expired. Ask for a new one from the sign-in page." };
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: authErrorMessage(error) };
  if (form.get("from") === "settings") return { message: "Password changed." };
  redirect("/dashboard?password=updated");
}

export async function changeEmail(_: AuthState, form: FormData): Promise<AuthState> {
  if (isDemo) return { error: "Saving is off in the demo." };
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ email: email(form) }, { emailRedirectTo: await confirmUrl("/settings") });
  if (error) return { error: authErrorMessage(error) };
  return { message: `We sent a confirmation link to ${email(form)}. The change takes effect once you open it.` };
}

export async function signOut(form?: FormData) {
  if (!isDemo) {
    const supabase = await createClient();
    await supabase.auth.signOut({ scope: form?.get("everywhere") === "on" ? "global" : "local" });
  }
  redirect("/login?signedout=1");
}

const MARKETS = new Set(["Futures", "Stocks", "Options", "Forex", "Crypto"]);
const EXPERIENCE = new Set(["Under a year", "1 to 3 years", "3 to 5 years", "Over 5 years"]);

export interface OnboardingInput {
  displayName: string;
  experience: string;
  markets: string[];
  platforms: string[];
  timezone: string;
  accountName: string;
}

export async function saveOnboarding(input: OnboardingInput): Promise<{ error?: string }> {
  if (isDemo) return { error: "Saving is off in the demo." };
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const uid = claims?.claims?.sub;
  if (!uid) return { error: "Please sign in again." };
  const tz = typeof input.timezone === "string" && /^[A-Za-z_]+(\/[A-Za-z_+-]+)*$/.test(input.timezone) ? input.timezone : null;
  const { error } = await supabase.from("profiles").upsert({
    id: uid,
    display_name: input.displayName.trim().slice(0, 80) || null,
    experience: EXPERIENCE.has(input.experience) ? input.experience : null,
    markets: (input.markets ?? []).filter((m) => MARKETS.has(m)),
    platforms: (input.platforms ?? []).filter((p) => typeof p === "string").map((p) => p.slice(0, 60)).slice(0, 12),
    timezone: tz,
    onboarded_at: new Date().toISOString(),
  });
  if (error) return { error: error.message };
  const name = input.accountName.trim().slice(0, 80);
  if (name) {
    const { error: aErr } = await supabase.from("accounts").upsert({ name, broker: input.platforms?.[0]?.slice(0, 80) ?? null }, { onConflict: "user_id,name" });
    if (aErr) return { error: aErr.message };
  }
  revalidatePath("/", "layout");
  return {};
}

export async function updateProfile(_: AuthState, form: FormData): Promise<AuthState> {
  if (isDemo) return { error: "Saving is off in the demo." };
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const uid = claims?.claims?.sub;
  if (!uid) return { error: "Please sign in again." };
  const tz = String(form.get("timezone") ?? "");
  const { error } = await supabase
    .from("profiles")
    .upsert({ id: uid, display_name: String(form.get("displayName") ?? "").trim().slice(0, 80) || null, timezone: /^[A-Za-z_]+(\/[A-Za-z_+-]+)*$/.test(tz) ? tz : null });
  if (error) return { error: error.message };
  revalidatePath("/", "layout");
  return { message: "Saved." };
}
