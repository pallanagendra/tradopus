import { APP_ENV, isProduction } from "@/lib/appEnv";

/** A small fixed label on Dev and Test so nobody mistakes them for the live site. Hidden in production. */
export function EnvBadge() {
  if (isProduction) return null;
  return (
    <div className={`envbadge ${APP_ENV}`} role="note" aria-label={`${APP_ENV} environment`}>
      {APP_ENV === "test" ? "Test" : "Dev"}
    </div>
  );
}
