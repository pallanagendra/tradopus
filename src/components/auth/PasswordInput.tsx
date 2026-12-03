"use client";

import { useState } from "react";
import { passwordScore } from "@/lib/auth";

const WORDS = ["", "Weak", "Fair", "Good", "Strong"];

/** Password field with a show/hide button and, for new passwords, a strength meter. */
export function PasswordInput({ id = "password", name = "password", label = "Password", isNew = false, autoFocus = false }: { id?: string; name?: string; label?: string; isNew?: boolean; autoFocus?: boolean }) {
  const [shown, setShown] = useState(false);
  const [value, setValue] = useState("");
  const score = passwordScore(value);
  return (
    <>
      <label className="label" htmlFor={id}>{label}</label>
      <div className="pw">
        <input
          id={id}
          name={name}
          type={shown ? "text" : "password"}
          className="input"
          required
          minLength={isNew ? 8 : undefined}
          maxLength={72}
          autoComplete={isNew ? "new-password" : "current-password"}
          autoFocus={autoFocus}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          aria-describedby={isNew ? `${id}-hint` : undefined}
        />
        <button type="button" onClick={() => setShown(!shown)} aria-pressed={shown} aria-label={shown ? "Hide password" : "Show password"}>
          {shown ? "Hide" : "Show"}
        </button>
      </div>
      {isNew && (
        <>
          <div className="meter" aria-hidden="true">
            {[1, 2, 3, 4].map((n) => <i key={n} className={score >= n ? (score < 2 ? "on weak" : "on") : ""} />)}
          </div>
          <p id={`${id}-hint`} className="sub" style={{ fontSize: 13, marginTop: 6 }}>
            {value ? `${WORDS[score] || "Too short"}. ` : ""}At least 8 characters with a letter and a number.
          </p>
        </>
      )}
    </>
  );
}
