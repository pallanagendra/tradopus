import type { MetadataRoute } from "next";
import { isProduction, SITE_URL } from "@/lib/appEnv";

/** Only production may be indexed. Dev and Test tell every crawler to stay out. */
export default function robots(): MetadataRoute.Robots {
  if (!isProduction) return { rules: { userAgent: "*", disallow: "/" } };
  return { rules: { userAgent: "*", allow: "/", disallow: ["/dashboard", "/trades", "/reports", "/import", "/playbooks", "/risk", "/settings", "/welcome", "/auth/"] }, host: SITE_URL };
}
