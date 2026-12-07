/** Which deployment this is: "production", "test" or "dev". The deploy workflow sets NEXT_PUBLIC_APP_ENV for each environment at build time. */
export type AppEnv = "production" | "test" | "dev";

const raw = (process.env.NEXT_PUBLIC_APP_ENV ?? "").toLowerCase();
export const APP_ENV: AppEnv = raw === "production" || raw === "prod" ? "production" : raw === "test" || raw === "staging" ? "test" : "dev";
export const isProduction = APP_ENV === "production";

/** Public address of this deployment, for links in emails and metadata. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "").replace(/\/$/, "") || "http://localhost:3000";

/**
 * Production stays behind a "coming soon" page until launch. Set the GitHub variable LAUNCHED=true on the
 * production environment and redeploy to open it. Dev is never offline.
 */
export const isOffline = isProduction && (process.env.NEXT_PUBLIC_LAUNCHED ?? "").toLowerCase() !== "true";
