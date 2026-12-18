import type { Metadata } from "next";
import { BrokerSync } from "@/components/BrokerSync";
import { getAccounts, requireViewer } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { listConnections, type Connection } from "@/lib/sync/run";
import { ImportPanel } from "./ImportPanel";

export const metadata: Metadata = { title: "Import and sync" };

export default async function ImportPage() {
  const [viewer, accounts] = await Promise.all([requireViewer(), getAccounts()]);
  let connections: Connection[] = [];
  if (!viewer.demo) {
    try {
      connections = await listConnections(await createClient());
    } catch {
      // The sync tables arrive with a migration; the CSV import works without them.
    }
  }
  return (
    <>
      <h1>Import and sync</h1>
      <p className="sub" style={{ marginBottom: 22 }}>
        Connect a broker so trades arrive on their own, or drop a CSV from any platform. Either way Tradopus rebuilds round-trip trades from fills and skips
        trades you already have.
      </p>
      <BrokerSync connections={connections} accounts={accounts.map((a) => a.name)} demo={viewer.demo} />
      <h2 style={{ fontSize: 24, marginTop: 8 }}>Import a CSV</h2>
      <ImportPanel accounts={accounts.map((a) => a.name)} demo={viewer.demo} />
    </>
  );
}
