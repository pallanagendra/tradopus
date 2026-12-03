"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { importTrades } from "@/app/actions";
import { dateTime, money, pnlClass } from "@/lib/format";
import { FORMATS, importCsv, type FormatId, type ImportResult } from "@/lib/trading/importers";

export function ImportPanel({ accounts, demo }: { accounts: string[]; demo: boolean }) {
  const [text, setText] = useState("");
  const [fileName, setFileName] = useState("");
  const [format, setFormat] = useState<FormatId | "">("");
  const [shift, setShift] = useState(0);
  const [feeSide, setFeeSide] = useState("");
  const [account, setAccount] = useState(accounts[0] ?? "Main");
  const [result, setResult] = useState<ImportResult | null>(null);
  const [saved, setSaved] = useState<string>("");
  const [pending, start] = useTransition();

  const run = (t = text, f = format, s = shift, fee = feeSide) => {
    setSaved("");
    if (!t.trim()) return setResult(null);
    setResult(importCsv(t, { format: f || undefined, shiftHours: s, feePerContractSide: parseFloat(fee) || 0 }));
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    const t = await file.text();
    setFileName(file.name);
    setText(t);
    run(t);
  };

  const save = () =>
    start(async () => {
      if (!result) return;
      const res = await importTrades({ accountName: account, broker: result.format?.name ?? "CSV", trades: result.trades });
      if (res.error) setSaved(res.error);
      else setSaved(`Added ${res.added} trade${res.added === 1 ? "" : "s"}${res.duplicates ? `, skipped ${res.duplicates} already imported` : ""}${res.invalid ? `, ${res.invalid} could not be saved` : ""}.`);
    });

  const net = result?.trades.reduce((a, t) => a + t.pnl, 0) ?? 0;

  return (
    <div className="grid2b" style={{ gridTemplateColumns: "minmax(0,1fr) minmax(0,1.4fr)" }}>
      <section className="panel">
        <h2>1. Choose your file</h2>
        <label
          style={{ display: "block", border: "1.5px dashed var(--line)", borderRadius: 10, padding: 24, textAlign: "center", cursor: "pointer" }}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            onFile(e.dataTransfer.files[0]);
          }}
        >
          <input type="file" accept=".csv,.txt,.tsv,text/csv" style={{ display: "none" }} onChange={(e) => onFile(e.target.files?.[0])} />
          <strong>{fileName || "Drop a CSV here or click to choose"}</strong>
          <span className="sub" style={{ display: "block", fontSize: 14 }}>The file is read in your browser first, so you can check it before saving.</span>
        </label>
        <label className="label" htmlFor="paste">Or paste CSV text</label>
        <textarea id="paste" className="input" style={{ width: "100%", minHeight: 100 }} value={text} onChange={(e) => { setText(e.target.value); setFileName(""); run(e.target.value); }} />

        <label className="label" htmlFor="fmt">Platform</label>
        <select id="fmt" className="select" style={{ width: "100%" }} value={format} onChange={(e) => { const v = e.target.value as FormatId | ""; setFormat(v); run(text, v); }}>
          <option value="">Detect automatically</option>
          {FORMATS.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
        </select>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          <div>
            <label className="label" htmlFor="shift">Shift times by</label>
            <select id="shift" className="select" style={{ width: "100%" }} value={shift} onChange={(e) => { const v = +e.target.value; setShift(v); run(text, format, v); }}>
              {[-8, -7, -6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6].map((h) => <option key={h} value={h}>{h === 0 ? "No shift" : `${h > 0 ? "+" : ""}${h} hours`}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="fee">Fee per contract per side</label>
            <input id="fee" className="input" style={{ width: "100%" }} inputMode="decimal" placeholder="Only if the file has none" value={feeSide} onChange={(e) => { setFeeSide(e.target.value); run(text, format, shift, e.target.value); }} />
          </div>
        </div>

        <details style={{ marginTop: 18 }}>
          <summary className="sub" style={{ cursor: "pointer" }}>Where to find the export on each platform</summary>
          <ul style={{ paddingLeft: 18, fontSize: 14 }}>
            {FORMATS.map((f) => <li key={f.id}><strong>{f.name}:</strong> {f.hint}</li>)}
          </ul>
        </details>
      </section>

      <section className="panel">
        <h2>2. Check and save</h2>
        {!result && <p className="sub">Your trades will appear here once a file is loaded.</p>}
        {result && (
          <>
            <p style={{ margin: "0 0 8px" }}>
              {result.format ? <>Read as <strong>{result.format.name}</strong>: {result.trades.length} trades, net <span className={pnlClass(net)}>{money(net, 2)}</span>.</> : "Not recognised."}
            </p>
            {result.warnings.map((w) => <p key={w} className="sub" style={{ fontSize: 14 }}>{w}</p>)}
            {result.trades.length > 0 && (
              <>
                <div className="scroll" style={{ maxHeight: 360, overflowY: "auto", margin: "10px 0" }}>
                  <table className="ledger">
                    <thead><tr><th>Closed</th><th>Symbol</th><th>Side</th><th className="n">Qty</th><th className="n">Entry</th><th className="n">Exit</th><th className="n">Net</th></tr></thead>
                    <tbody>
                      {result.trades.slice(0, 200).map((t) => (
                        <tr key={t.importKey}>
                          <td style={{ whiteSpace: "nowrap" }}>{dateTime(t.closedAt)}</td>
                          <td>{t.symbol}</td>
                          <td style={{ textTransform: "capitalize" }}>{t.side}</td>
                          <td className="n">{t.qty}</td>
                          <td className="n">{t.entryPrice ?? "–"}</td>
                          <td className="n">{t.exitPrice ?? "–"}</td>
                          <td className={`n ${pnlClass(t.pnl)}`}>{money(t.pnl, 2)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {result.trades.length > 200 && <p className="sub" style={{ fontSize: 14 }}>Showing the first 200.</p>}
                <label className="label" htmlFor="acct">Save into account</label>
                <input id="acct" className="input" list="accts" value={account} onChange={(e) => setAccount(e.target.value)} placeholder="e.g. Apex 50K #1" />
                <datalist id="accts">{accounts.map((a) => <option key={a} value={a} />)}</datalist>
                <div style={{ display: "flex", gap: 10, alignItems: "center", marginTop: 14, flexWrap: "wrap" }}>
                  <button className="btn green" disabled={pending || demo} onClick={save}>{pending ? "Saving…" : `Save ${result.trades.length} trades`}</button>
                  <span role="status" className="sub" style={{ fontSize: 14 }}>{demo ? "Saving is off in the demo." : saved}</span>
                  {saved.startsWith("Added") && <Link href="/dashboard">See the dashboard</Link>}
                </div>
              </>
            )}
          </>
        )}
      </section>
    </div>
  );
}
