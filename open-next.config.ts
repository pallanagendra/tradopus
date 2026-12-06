import { defineCloudflareConfig } from "@opennextjs/cloudflare";

// Every app page is rendered per user at request time, so no incremental (ISR) cache is configured.
export default defineCloudflareConfig();
