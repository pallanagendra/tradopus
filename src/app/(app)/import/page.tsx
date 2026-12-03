import type { Metadata } from "next";
import { getAccounts, requireViewer } from "@/lib/data";
import { ImportPanel } from "./ImportPanel";

export const metadata: Metadata = { title: "Import" };

export default async function ImportPage() {
  const [viewer, accounts] = await Promise.all([requireViewer(), getAccounts()]);
  return (
    <>
      <h1>Import trades</h1>
      <p className="sub">
        Export a CSV from your platform and drop it here. Tradopus recognises the format, rebuilds round-trip trades from fills when it needs to, and
        skips trades you have already imported.
      </p>
      <ImportPanel accounts={accounts.map((a) => a.name)} demo={viewer.demo} />
    </>
  );
}
