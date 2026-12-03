"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deletePlaybook, savePlaybook } from "@/app/actions";
import type { Playbook } from "@/lib/trading/types";

export function PlaybookEditor({ playbook, demo, startOpen = false }: { playbook?: Playbook; demo: boolean; startOpen?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(startOpen);
  const [name, setName] = useState(playbook?.name ?? "");
  const [description, setDescription] = useState(playbook?.description ?? "");
  const [rules, setRules] = useState((playbook?.rules ?? []).join("\n"));
  const [msg, setMsg] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [pending, start] = useTransition();

  if (!open) {
    return (
      <p style={{ marginTop: 12 }}>
        <button className="btn ghost" onClick={() => setOpen(true)}>Edit playbook</button>
      </p>
    );
  }
  const save = () =>
    start(async () => {
      const res = await savePlaybook({ id: playbook?.id, name, description, rules: rules.split("\n") });
      if (res.error) return setMsg(res.error);
      setMsg("Saved.");
      if (!playbook) {
        setName("");
        setDescription("");
        setRules("");
      }
      router.refresh();
    });
  const id = playbook?.id ?? "new";
  return (
    <form onSubmit={(e) => { e.preventDefault(); save(); }} style={{ marginTop: 8 }}>
      <label className="label" htmlFor={`pb-name-${id}`}>Name</label>
      <input id={`pb-name-${id}`} className="input" style={{ width: "100%" }} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Opening range break" required />
      <label className="label" htmlFor={`pb-desc-${id}`}>What it is</label>
      <input id={`pb-desc-${id}`} className="input" style={{ width: "100%" }} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="One line on when you take it" />
      <label className="label" htmlFor={`pb-rules-${id}`}>Rules, one per line</label>
      <textarea id={`pb-rules-${id}`} className="input" style={{ width: "100%", minHeight: 110 }} value={rules} onChange={(e) => setRules(e.target.value)} placeholder={"5-minute close outside the range\nStop on the other side of the range"} />
      <div style={{ display: "flex", gap: 10, alignItems: "center", marginTop: 12, flexWrap: "wrap" }}>
        <button className="btn" type="submit" disabled={pending || demo}>{playbook ? "Save changes" : "Add playbook"}</button>
        {playbook && (
          <button type="button" className={confirm ? "btn danger" : "btn ghost"} disabled={pending || demo}
            onClick={() => {
              if (!confirm) return setConfirm(true);
              start(async () => {
                const res = await deletePlaybook(playbook.id);
                if (res.error) setMsg(res.error);
                else router.refresh();
              });
            }}>
            {confirm ? "Confirm delete" : "Delete"}
          </button>
        )}
        {playbook && <button type="button" className="btn ghost" onClick={() => setOpen(false)}>Close</button>}
        <span role="status" className="sub" style={{ fontSize: 14 }}>{demo ? "Saving is off in the demo." : msg}</span>
      </div>
    </form>
  );
}
