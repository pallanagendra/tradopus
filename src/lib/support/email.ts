import "server-only";
import { serverSetting } from "./ai";

/**
 * Email through Resend's free plan (3,000 emails a month, 100 a day). Settings, set as Worker secrets by the deploy:
 *   RESEND_API_KEY  the API key. Without it nothing is emailed; questions still land in the support inbox.
 *   SUPPORT_EMAIL   where new questions are sent (your own inbox), and the Reply-To on replies.
 *   SUPPORT_FROM    the sender, e.g. "Tradopus Support <support@tradopus.com>". Needs tradopus.com verified in
 *                   Resend. Until then the default onboarding@resend.dev can only send to the Resend account's own
 *                   address, which is enough for the new-question notices but not for replies to users.
 */
export function emailSettings() {
  return {
    apiKey: serverSetting("RESEND_API_KEY"),
    supportEmail: serverSetting("SUPPORT_EMAIL"),
    from: serverSetting("SUPPORT_FROM") || "Tradopus Support <onboarding@resend.dev>",
  };
}

export function canEmail(): boolean {
  return Boolean(emailSettings().apiKey);
}

export async function sendEmail(msg: { to: string; subject: string; text: string; replyTo?: string }): Promise<{ ok: true } | { ok: false; error: string }> {
  const { apiKey, from } = emailSettings();
  if (!apiKey) return { ok: false, error: "Email isn't set up yet (no RESEND_API_KEY)." };
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [msg.to], subject: msg.subject, text: msg.text, reply_to: msg.replyTo || undefined }),
    });
    if (res.ok) return { ok: true };
    const body = (await res.json().catch(() => null)) as { message?: string } | null;
    return { ok: false, error: body?.message || `Resend answered ${res.status}` };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't reach Resend" };
  }
}
