/**
 * "Buy me a coffee" link, shown while Tradopus is free during early access.
 * The deploy workflow fills NEXT_PUBLIC_COFFEE_URL from the GitHub environment variable COFFEE_URL
 * (for example https://buymeacoffee.com/yourname or a Ko-fi / Stripe Payment Link). Only https links are used;
 * without one the coffee button stays hidden and the "free during early access" note still shows.
 */
const raw = (process.env.NEXT_PUBLIC_COFFEE_URL ?? "").trim();
export const COFFEE_URL = /^https:\/\/[^\s"'<>]+$/i.test(raw) ? raw : "";
