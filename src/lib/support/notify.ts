import { SITE_URL } from "@/lib/appEnv";

/**
 * New-question emails go through Web3Forms (https://web3forms.com), the same free form-to-email service as the
 * nexwavesolutions.net contact form. Free plan: 250 emails a month, delivered to the inbox the access key belongs
 * to. It only accepts submissions from a browser, so the help widget sends it after the question is saved.
 * The key is public by design (it is in every page that has the form); set it as the GitHub environment variable
 * WEB3FORMS_KEY. Without it, questions still land in the support inbox.
 */
export const WEB3FORMS_KEY = process.env.NEXT_PUBLIC_WEB3FORMS_KEY ?? "";

export async function emailSupport(q: {
  id: string;
  name: string;
  email: string;
  subject: string;
  question: string;
  page: string;
  priority?: string;
  category?: string;
}): Promise<boolean> {
  if (!WEB3FORMS_KEY) return false;
  const tag = [q.priority === "high" ? "HIGH" : "", q.category].filter(Boolean).join(" · ");
  try {
    const res = await fetch("https://api.web3forms.com/submit", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        access_key: WEB3FORMS_KEY,
        from_name: "Tradopus support",
        subject: `[Tradopus support${tag ? ` · ${tag}` : ""}] ${q.subject}`.slice(0, 200),
        name: q.name || q.email,
        // Web3Forms sets this as the Reply-To, so replying from your inbox goes to the user.
        email: q.email,
        message: q.question,
        page: q.page,
        "Answer in the support inbox": `${SITE_URL}/support-inbox?id=${q.id}`,
        botcheck: "",
      }),
    });
    const json = (await res.json().catch(() => null)) as { success?: boolean } | null;
    return res.ok && json?.success === true;
  } catch {
    return false;
  }
}
