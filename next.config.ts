import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Every app page is per-user and read at request time, so Cache Components is left off for now.
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;

// Lets `next dev` use Cloudflare bindings locally. Workers AI only runs remotely, which needs a Cloudflare login, so it is
// off by default and the help assistant answers from its help text instead. Set REMOTE_BINDINGS=1 to use the real model.
initOpenNextCloudflareForDev({ remoteBindings: process.env.REMOTE_BINDINGS === "1" });
