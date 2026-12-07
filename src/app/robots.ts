import type { MetadataRoute } from "next";
import { isOffline, isProduction, SITE_URL } from "@/lib/appEnv";

/** Only a launched production site may be indexed. Dev, Test and the coming-soon page tell every crawler to stay out. */
export default function robots(): MetadataRoute.Robots {
  if (!isProduction || isOffline) return { rules: { userAgent: "*", disallow: "/" } };
  return { rules: { userAgent: "*", allow: "/", disallow: ["/dashboard", "/trades", "/reports", "/import", "/playbooks", "/risk", "/settings", "/welcome", "/auth/"] }, host: SITE_URL };
}
