/** Which deployment this is: "production", "test" or "dev". Set NEXT_PUBLIC_APP_ENV per environment in Vercel. */
export type AppEnv = "production" | "test" | "dev";

const raw = (process.env.NEXT_PUBLIC_APP_ENV ?? "").toLowerCase();
export const APP_ENV: AppEnv = raw === "production" || raw === "prod" ? "production" : raw === "test" || raw === "staging" ? "test" : "dev";
export const isProduction = APP_ENV === "production";

/** Public address of this deployment, for links in emails and metadata. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "").replace(/\/$/, "") || "http://localhost:3000";
