/**
 * "Buy me a coffee" link, shown while Tradopus is free during early access.
 * Defaults to Tradopus's Buy Me a Coffee page. The GitHub environment variable COFFEE_URL (NEXT_PUBLIC_COFFEE_URL
 * at build) can point it elsewhere, with or without https://, or set it to "off" to hide the button.
 */
const DEFAULT_COFFEE_URL = "https://buymeacoffee.com/NexWave";

function normalize(value: string): string {
  const v = value.trim();
  if (!v) return DEFAULT_COFFEE_URL;
  if (/^(off|none|false)$/i.test(v)) return "";
  const url = /^https?:\/\//i.test(v) ? v.replace(/^http:/i, "https:") : `https://${v}`;
  return /^https:\/\/[^\s"'<>/]+\.[^\s"'<>]+$/i.test(url) ? url : DEFAULT_COFFEE_URL;
}

export const COFFEE_URL = normalize(process.env.NEXT_PUBLIC_COFFEE_URL ?? "");
