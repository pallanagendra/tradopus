"use client";

import { useState, useTransition } from "react";
import { deleteTrade, updateJournal } from "@/app/actions";
import { NEGATIVE_EMOTIONS, POSITIVE_EMOTIONS } from "@/lib/trading/mindset";
import type { Grade, Playbook, Trade } from "@/lib/trading/types";

export function JournalForm({ trade, setups, mistakeOptions, playbooks, demo }: { trade: Trade; setups: string[]; mistakeOptions: string[]; playbooks: Playbook[]; demo: boolean }) {
  const [setup, setSetup] = useState(trade.setup ?? "");
  const [grade, setGrade] = useState<Grade | null>(trade.grade);
  const [mistakes, setMistakes] = useState(trade.mistakes);
  const [options, setOptions] = useState(mistakeOptions);
  const [newMistake, setNewMistake] = useState("");
  const [tags, setTags] = useState(trade.tags.join(", "));
  const [notes, setNotes] = useState(trade.notes ?? "");
  const [status, setStatus] = useState<string>("");
  const [stop, setStop] = useState(trade.stopPrice?.toString() ?? "");
  const [risk, setRisk] = useState(trade.plannedRisk?.toString() ?? "");
  const [followed, setFollowed] = useState(trade.rulesFollowed);
  const [emotions, setEmotions] = useState(trade.emotions ?? []);
  const [confidence, setConfidence] = useState<number | null>(trade.confidence ?? null);
  const [plan, setPlan] = useState<boolean | null>(trade.followedPlan ?? null);
  const [mae, setMae] = useState(trade.maePoints?.toString() ?? "");
  const [mfe, setMfe] = useState(trade.mfePoints?.toString() ?? "");
  const toggleEmotion = (e: string) => setEmotions((list) => (list.includes(e) ? list.filter((x) => x !== e) : [...list, e]));
  const num = (v: string) => (v.trim() === "" || !isFinite(Number(v)) ? null : Math.abs(Number(v)));
  const playbook = playbooks.find((p) => p.name === setup.trim());
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pending, start] = useTransition();

  const toggleMistake = (m: string) => setMistakes((list) => (list.includes(m) ? list.filter((x) => x !== m) : [...list, m]));
  const addMistake = () => {
    const v = newMistake.trim();
    if (!v) return;
    if (!options.includes(v)) setOptions([...options, v]);
    if (!mistakes.includes(v)) setMistakes([...mistakes, v]);
    setNewMistake("");
  };
  const save = () =>
    start(async () => {
      const res = await updateJournal(trade.id, {
        setup,
        grade,
        mistakes,
        tags: tags.split(",").map((t) => t.trim()).filter(Boolean),
        notes,
        stopPrice: stop.trim() === "" ? null : Number(stop),
        plannedRisk: risk.trim() === "" ? null : Number(risk),
        rulesFollowed: playbook ? followed.filter((x) => playbook.rules.includes(x)) : followed,
        emotions,
        confidence,
        followedPlan: plan,
        // Only when typed here, so MAE/MFE worked out from the chart meanwhile isn't wiped.
        ...(mae !== (trade.maePoints?.toString() ?? "") ? { maePoints: num(mae) } : {}),
        ...(mfe !== (trade.mfePoints?.toString() ?? "") ? { mfePoints: num(mfe) } : {}),
      });
      setStatus(res.error ?? "Saved.");
    });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <label className="label" htmlFor="setup">Setup</label>
      <input id="setup" className="input" style={{ width: "100%" }} list="setups" value={setup} onChange={(e) => setSetup(e.target.value)} placeholder="Which playbook setup was this?" />
      <datalist id="setups">{setups.map((s) => <option key={s} value={s} />)}</datalist>

      {playbook && playbook.rules.length > 0 && (
        <>
          <span className="label">Rules followed ({playbook.name})</span>
          <div>
            {playbook.rules.map((rule) => (
              <label key={rule} style={{ display: "flex", gap: 8, alignItems: "center", padding: "4px 0", fontSize: 15 }}>
                <input type="checkbox" checked={followed.includes(rule)} onChange={() => setFollowed((f) => (f.includes(rule) ? f.filter((x) => x !== rule) : [...f, rule]))} />
                {rule}
              </label>
            ))}
          </div>
        </>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: "0 14px" }}>
        <div>
          <label className="label" htmlFor="stop">Initial stop price</label>
          <input id="stop" className="input" style={{ width: "100%" }} inputMode="decimal" value={stop} onChange={(e) => setStop(e.target.value)} placeholder="Where the stop was first placed" />
        </div>
        <div>
          <label className="label" htmlFor="risk">Or planned risk ($)</label>
          <input id="risk" className="input" style={{ width: "100%" }} inputMode="decimal" value={risk} onChange={(e) => setRisk(e.target.value)} placeholder="Overrides the stop" />
        </div>
      </div>

      <span className="label">Execution grade</span>
      <div>
        {(["A", "B", "C", "D"] as Grade[]).map((g) => (
          <button key={g} type="button" className="toggle" aria-pressed={grade === g} onClick={() => setGrade(grade === g ? null : g)}>{g}</button>
        ))}
      </div>

      <span className="label">Mistakes</span>
      <div>
        {options.map((m) => (
          <button key={m} type="button" className="toggle mistake" aria-pressed={mistakes.includes(m)} onClick={() => toggleMistake(m)}>{m}</button>
        ))}
      </div>
      <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
        <input className="input" style={{ flex: 1 }} value={newMistake} onChange={(e) => setNewMistake(e.target.value)} placeholder="Add your own mistake" aria-label="New mistake"
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addMistake(); } }} />
        <button type="button" className="btn ghost" onClick={addMistake}>Add</button>
      </div>

      <fieldset className="mindset">
        <legend>Mindset</legend>
        <span className="label">How did you feel going in?</span>
        <div>
          {POSITIVE_EMOTIONS.map((e) => (
            <button key={e} type="button" className="toggle calm" aria-pressed={emotions.includes(e)} onClick={() => toggleEmotion(e)}>{e}</button>
          ))}
          {NEGATIVE_EMOTIONS.map((e) => (
            <button key={e} type="button" className="toggle mistake" aria-pressed={emotions.includes(e)} onClick={() => toggleEmotion(e)}>{e}</button>
          ))}
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "0 28px" }}>
          <div>
            <span className="label">Confidence before entry</span>
            <div>
              {[1, 2, 3, 4, 5].map((c) => (
                <button key={c} type="button" className="toggle" aria-pressed={confidence === c} aria-label={`Confidence ${c} of 5`} onClick={() => setConfidence(confidence === c ? null : c)}>{c}</button>
              ))}
            </div>
          </div>
          <div>
            <span className="label">Did you follow your plan?</span>
            <div>
              <button type="button" className="toggle calm" aria-pressed={plan === true} onClick={() => setPlan(plan === true ? null : true)}>Yes</button>
              <button type="button" className="toggle mistake" aria-pressed={plan === false} onClick={() => setPlan(plan === false ? null : false)}>No</button>
            </div>
          </div>
        </div>
      </fieldset>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: "0 14px" }}>
        <div>
          <label className="label" htmlFor="mae">MAE, points against you</label>
          <input id="mae" className="input" style={{ width: "100%" }} inputMode="decimal" value={mae} onChange={(e) => setMae(e.target.value)} placeholder="Worked out from the chart" />
        </div>
        <div>
          <label className="label" htmlFor="mfe">MFE, points in your favour</label>
          <input id="mfe" className="input" style={{ width: "100%" }} inputMode="decimal" value={mfe} onChange={(e) => setMfe(e.target.value)} placeholder="Worked out from the chart" />
        </div>
      </div>

      <label className="label" htmlFor="tags">Tags, separated by commas</label>
      <input id="tags" className="input" style={{ width: "100%" }} value={tags} onChange={(e) => setTags(e.target.value)} placeholder="Trend day, A+ setup" />

      <label className="label" htmlFor="notes">Notes</label>
      <textarea id="notes" className="input" style={{ width: "100%", minHeight: 160 }} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="What did you see, what did you feel, what would you do again?" />

      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", justifyContent: "space-between", marginTop: 18 }}>
        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <button className="btn" type="submit" disabled={pending || demo}>{pending ? "Saving…" : "Save journal"}</button>
          <span className="sub" role="status" style={{ fontSize: 14 }}>{demo ? "Saving is off in the demo." : status}</span>
        </div>
        <button
          type="button"
          disabled={demo || pending}
          className={confirmDelete ? "btn danger" : "btn ghost"}
          onClick={() => {
            if (!confirmDelete) return setConfirmDelete(true);
            start(async () => {
              const res = await deleteTrade(trade.id);
              if (res?.error) setStatus(res.error);
            });
          }}
        >
          {confirmDelete ? "Confirm delete" : "Delete trade"}
        </button>
      </div>
    </form>
  );
}
