/** Shared auth helpers. Pure functions, safe on server and client. */

export function safeNext(v: unknown, fallback = "/dashboard"): string {
  const s = String(v ?? "");
  return s.startsWith("/") && !s.startsWith("//") && !s.startsWith("/\\") ? s : fallback;
}

/** Why a password isn't good enough, or null when it is. */
export function passwordProblem(pw: string): string | null {
  if (pw.length < 8) return "Use at least 8 characters.";
  if (pw.length > 72) return "Use 72 characters or fewer.";
  if (!/[a-zA-Z]/.test(pw) || !/[0-9]/.test(pw)) return "Use at least one letter and one number.";
  return null;
}

/** 0 to 4, for the strength meter. */
export function passwordScore(pw: string): number {
  if (!pw) return 0;
  let s = 0;
  if (pw.length >= 8) s++;
  if (pw.length >= 12) s++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) s++;
  if (/[0-9]/.test(pw) && /[^a-zA-Z0-9]/.test(pw)) s++;
  return s;
}

/** Plain-language messages for the errors Supabase Auth returns most often. */
export function authErrorMessage(e: { message?: string; code?: string; status?: number }): string {
  const code = e.code ?? "";
  const msg = (e.message ?? "").toLowerCase();
  if (code === "invalid_credentials" || msg.includes("invalid login credentials")) return "That email and password don't match. Try again or reset your password.";
  if (code === "email_not_confirmed" || msg.includes("email not confirmed")) return "Confirm your email first. Check your inbox for the link we sent.";
  if (code === "user_already_exists" || msg.includes("already registered")) return "There's already an account with this email. Sign in instead.";
  if (code === "weak_password") return "Choose a stronger password.";
  if (code === "over_email_send_rate_limit" || code === "over_request_rate_limit" || e.status === 429) return "Too many attempts. Wait a minute and try again.";
  if (code === "same_password") return "Choose a password you haven't used here before.";
  if (code === "email_address_invalid" || msg.includes("invalid email")) return "That email address doesn't look right.";
  if (code === "otp_expired" || msg.includes("expired")) return "That link has expired. Ask for a new one.";
  if (code === "provider_disabled" || msg.includes("provider is not enabled")) return "This sign-in method isn't turned on yet.";
  return e.message || "Something went wrong. Please try again.";
}
