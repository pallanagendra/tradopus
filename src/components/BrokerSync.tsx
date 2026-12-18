"use client";

import { useState, useTransition } from "react";
import { deleteConnection, saveConnection, setConnectionEnabled, syncNow, type ConnectionInput } from "@/app/sync-actions";
import type { Connection, Provider } from "@/lib/sync/run";

const NAME: Record<Provider, string> = { ibkr_flex: "Interactive Brokers", snaptrade: "SnapTrade" };
const EVERY: Record<Provider, string> = { ibkr_flex: "every 30 minutes", snaptrade: "every 6 hours (SnapTrade refreshes once a day)" };

function ago(iso: string | null): string {
  if (!iso) return "never";
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h} h ago`;
  return `${Math.round(h / 24)} days ago`;
}

/** Broker connections: what's connected, when it last synced, and a form to connect another. */
export function BrokerSync({ connections, accounts, demo }: { connections: Connection[]; accounts: string[]; demo: boolean }) {
  const [editing, setEditing] = useState<Connection | "new" | null>(connections.length ? null : "new");
  return (
    <section className="panel sync">
      <div className="sync-head">
        <div>
          <h2>Broker auto-sync</h2>
          <p className="sub">Connect a broker once and new trades arrive on their own while you use Tradopus. Free to use: no paid broker API needed.</p>
        </div>
        {editing === null && (
          <button type="button" className="btn" onClick={() => setEditing("new")} disabled={demo}>Connect a broker</button>
        )}
      </div>
      {demo && <p className="sub" style={{ marginTop: 10 }}>Connecting a broker is off in the demo. Sign in to use it.</p>}
      {connections.length > 0 && (
        <div className="sync-list">
          {connections.map((c) => (
            <ConnRow key={c.id} c={c} onEdit={() => setEditing(c)} />
          ))}
        </div>
      )}
      {editing !== null && (
        <ConnForm key={editing === "new" ? "new" : editing.id} conn={editing === "new" ? null : editing} accounts={accounts} onDone={() => setEditing(null)} canCancel={connections.length > 0 || editing !== "new"} demo={demo} />
      )}
    </section>
  );
}

function ConnRow({ c, onEdit }: { c: Connection; onEdit: () => void }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const status = !c.enabled ? "Paused" : c.lastStatus === "error" ? "Needs attention" : c.lastStatus === "ok" ? "Working" : "Not synced yet";
  return (
    <div className={`sync-row ${!c.enabled ? "off" : c.lastStatus === "error" ? "bad" : c.lastStatus === "ok" ? "good" : ""}`}>
      <div className="sync-main">
        <div className="sync-title">
          <b>{c.label}</b>
          <span className="chip">{NAME[c.provider]}</span>
          <span className="sync-dot">{status}</span>
        </div>
        <div className="sub" style={{ fontSize: 14 }}>
          Into “{c.accountName}”. Last sync {ago(c.lastSyncAt)}
          {c.enabled ? `, syncs ${EVERY[c.provider]}` : ""}.
        </div>
        {(msg ?? c.lastMessage) && <div className={`sync-msg ${c.lastStatus === "error" && !msg ? "neg" : ""}`} role="status">{msg ?? c.lastMessage}</div>}
      </div>
      <div className="sync-acts">
        <button
          type="button"
          className="btn"
          disabled={pending || !c.enabled}
          onClick={() =>
            start(async () => {
              setMsg("Syncing…");
              const r = await syncNow(c.id);
              setMsg(r.error ?? r.message ?? "Done.");
            })
          }
        >
          {pending ? "Syncing…" : "Sync now"}
        </button>
        <button type="button" className="btn ghost" onClick={onEdit} disabled={pending}>Edit</button>
        <button type="button" className="btn ghost" disabled={pending} onClick={() => start(async () => { await setConnectionEnabled(c.id, !c.enabled); })}>{c.enabled ? "Pause" : "Resume"}</button>
        <button
          type="button"
          className={confirm ? "btn danger" : "btn ghost"}
          disabled={pending}
          onClick={() => {
            if (!confirm) return setConfirm(true);
            start(async () => {
              const r = await deleteConnection(c.id);
              if (r.error) setMsg(r.error);
            });
          }}
        >
          {confirm ? "Confirm remove" : "Remove"}
        </button>
      </div>
    </div>
  );
}

function ConnForm({ conn, accounts, onDone, canCancel, demo }: { conn: Connection | null; accounts: string[]; onDone: () => void; canCancel: boolean; demo: boolean }) {
  const [tab, setTab] = useState<Provider | "soon">(conn?.provider ?? "ibkr_flex");
  const provider: Provider = tab === "soon" ? "ibkr_flex" : tab;
  const [label, setLabel] = useState(conn?.label ?? "");
  const [accountName, setAccountName] = useState(conn?.accountName ?? accounts[0] ?? "Main");
  const [queryId, setQueryId] = useState(conn?.settings.queryId ?? "");
  const [token, setToken] = useState("");
  const [clientId, setClientId] = useState("");
  const [consumerKey, setConsumerKey] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const editing = conn != null;

  const submit = () =>
    start(async () => {
      setMsg(editing ? "Saving…" : "Connecting and running the first sync…");
      const input: ConnectionInput = { id: conn?.id, provider, label, accountName, queryId, token, clientId, consumerKey };
      const r = await saveConnection(input);
      if (r.error && !r.id) return setMsg(r.error);
      setMsg(r.error ?? r.message ?? "Saved.");
      if (!r.error) setTimeout(onDone, 1200);
    });

  return (
    <form
      className="sync-form"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <h3>{editing ? `Edit ${conn.label}` : "Connect a broker"}</h3>
      {!editing && (
        <div className="units" role="group" aria-label="Broker" style={{ width: "fit-content", marginBottom: 6 }}>
          {(["ibkr_flex", "snaptrade", "soon"] as const).map((p) => (
            <button key={p} type="button" className="toggle" aria-pressed={tab === p} onClick={() => setTab(p)} style={tab === p ? { background: "var(--ink)", color: "var(--bg)" } : undefined}>
              {p === "soon" ? <>More brokers <span className="soon-badge">Soon</span></> : NAME[p]}
            </button>
          ))}
        </div>
      )}

      {tab === "soon" ? (
        <div className="sync-soon">
          <p>
            <b>Auto-sync for more brokers is coming soon.</b> We&apos;re working on direct connections for platforms like Tradovate, NinjaTrader, TopstepX, Rithmic and
            TradeStation.
          </p>
          <p className="sub">Until then, export a CSV from your platform and drop it in Import a CSV below. Tradopus reads all of these platforms&apos; exports today.</p>
          {canCancel && <button className="btn ghost" type="button" onClick={onDone} style={{ marginTop: 12 }}>Close</button>}
        </div>
      ) : (
      <>
      {provider === "ibkr_flex" ? (
        <ol className="sync-steps">
          <li>In IBKR Client Portal, open <b>Performance &amp; Reports → Flex Queries</b> and create a <b>Trade Confirmation</b> Flex query (it updates during the day). Tick the Trade Confirmations section with Account ID, Symbol, Asset Category, Buy/Sell, Quantity, Price, Commission, Date/Time and Execution ID. Set the format to <b>XML</b> and the period as long as it allows. An Activity Flex query with the Trades section at Execution level also works, but it only updates once a day.</li>
          <li>Open <b>Settings → Flex Web Service</b>, turn it on and generate a token. Choose the longest expiry and don&apos;t limit it to an IP address.</li>
          <li>Paste the query ID and the token below. The token is stored encrypted and only used to read your trades. It can&apos;t place orders.</li>
        </ol>
      ) : (
        <ol className="sync-steps">
          <li>Make a free account at <a href="https://snaptrade.com/personal" target="_blank" rel="noreferrer">snaptrade.com/personal</a> and connect your brokerage accounts there (Schwab, Webull, Robinhood, E*TRADE, Fidelity and more).</li>
          <li>Create a personal API key and copy the <b>client ID</b> and the <b>consumer key</b>.</li>
          <li>Paste both below. SnapTrade refreshes trades once a day and often gives only the trade date, not the time, so it suits swing trades better than day trades. Options are skipped for now.</li>
        </ol>
      )}

      <div className="wi-grid">
        <label className="label">Name<input className="input" value={label} onChange={(e) => setLabel(e.target.value)} placeholder={NAME[provider]} maxLength={80} /></label>
        <label className="label">
          Tradopus account
          <input className="input" list="sync-accounts" value={accountName} onChange={(e) => setAccountName(e.target.value)} maxLength={80} required />
          <datalist id="sync-accounts">{accounts.map((a) => <option key={a} value={a} />)}</datalist>
        </label>
        {provider === "ibkr_flex" ? (
          <>
            <label className="label">Flex query ID<input className="input" inputMode="numeric" value={queryId} onChange={(e) => setQueryId(e.target.value)} required placeholder="e.g. 987654" /></label>
            <label className="label">Flex token<input className="input" type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} placeholder={editing ? "Leave blank to keep the saved one" : "Long number from IBKR"} required={!editing} /></label>
          </>
        ) : (
          <>
            <label className="label">Client ID<input className="input" autoComplete="off" value={clientId} onChange={(e) => setClientId(e.target.value)} placeholder={editing ? "Leave blank to keep the saved one" : ""} required={!editing} /></label>
            <label className="label">Consumer key<input className="input" type="password" autoComplete="off" value={consumerKey} onChange={(e) => setConsumerKey(e.target.value)} placeholder={editing ? "Leave blank to keep the saved one" : ""} required={!editing} /></label>
          </>
        )}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", marginTop: 16 }}>
        <button className="btn" type="submit" disabled={pending || demo}>{pending ? "Working…" : editing ? "Save" : "Connect and sync"}</button>
        {canCancel && <button className="btn ghost" type="button" onClick={onDone} disabled={pending}>Cancel</button>}
        <span className="sub" role="status" style={{ fontSize: 14 }}>{msg}</span>
      </div>
      </>
      )}
    </form>
  );
}
