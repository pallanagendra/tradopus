import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { safeNext } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

/** Landing point for every emailed link (sign-up confirmation, magic link, password reset, email change) and for Google sign-in. */
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;
  const code = url.searchParams.get("code");
  const next = safeNext(url.searchParams.get("next"));
  // Google or Supabase can send the visitor back with an error instead of a code (for example when they cancel).
  const providerError = url.searchParams.get("error_description") ?? url.searchParams.get("error");
  if (providerError) return NextResponse.redirect(new URL(`/login?error=${encodeURIComponent(providerError)}`, request.url));
  const supabase = await createClient();
  const { error } = tokenHash && type
    ? await supabase.auth.verifyOtp({ type, token_hash: tokenHash })
    : code
      ? await supabase.auth.exchangeCodeForSession(code)
      : { error: new Error("Missing token") };
  // A link opened in another browser than the one that asked for it (say, the email app on a phone) can't finish a
  // code sign-in: the code's other half stays in the first browser. Supabase has already confirmed the address by
  // then, so say so instead of calling the link broken.
  if (error && code && !tokenHash && /code verifier|code_verifier|both auth code/i.test(error.message)) {
    const to = next.startsWith("/reset-password") ? "/login?mode=forgot&error=browser" : `/login?confirmed=1&next=${encodeURIComponent(next)}`;
    return NextResponse.redirect(new URL(to, request.url));
  }
  return NextResponse.redirect(new URL(error ? "/login?error=confirm" : next, request.url));
}
