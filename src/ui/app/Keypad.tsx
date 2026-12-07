"use client";
import "./keypad.css";

/** Adds one key to a typed dollar amount: up to five whole digits and two decimals. */
export function pressKey(v: string, k: string) {
  if (k === "del") return v.slice(0, -1);
  if (k === ".") return v.includes(".") ? v : (v || "0") + ".";
  if (v.includes(".") && v.split(".")[1].length >= 2) return v;
  if (!v.includes(".") && v.replace(/^0/, "").length >= 5) return v;
  return v === "0" ? k : v + k;
}

/** The typed amount, large, with the cents set small. */
export function KeypadAmount({ keys }: { keys: string }) {
  const [w, c] = (keys || "0").split(".");
  return (
    <p className="kp-amt" aria-live="polite" aria-label={`$${keys || "0"}`}>
      <span>$</span>{w.split("").map((d, i) => <b key={`${i}-${d}`}>{d}</b>)}{keys.includes(".") && <small>.{c}</small>}
    </p>
  );
}

/** Twelve keys; the physical keyboard works too. */
export function Keypad({ onPress }: { onPress: (k: string) => void }) {
  return (
    <div className="kp" role="group" aria-label="Amount keypad" onKeyDown={(e) => { if (/^[0-9.]$/.test(e.key)) onPress(e.key); if (e.key === "Backspace") onPress("del"); }}>
      {["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "del"].map((k) => (
        <button key={k} type="button" className="kp-key" aria-label={k === "del" ? "Delete" : k === "." ? "Point" : k} onClick={() => onPress(k)}>
          {k === "del"
            ? <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path d="M6.53451 3H20.9993C21.5516 3 21.9993 3.44772 21.9993 4V20C21.9993 20.5523 21.5516 21 20.9993 21H6.53451C6.20015 21 5.88792 20.8329 5.70246 20.5547L0.369122 12.5547C0.145189 12.2188 0.145189 11.7812 0.369122 11.4453L5.70246 3.4453C5.88792 3.1671 6.20015 3 6.53451 3ZM12.9993 10.5858L10.1709 7.75736L8.75668 9.17157L11.5851 12L8.75668 14.8284L10.1709 16.2426L12.9993 13.4142L15.8277 16.2426L17.242 14.8284L14.4135 12L17.242 9.17157L15.8277 7.75736L12.9993 10.5858Z" /></svg>
            : k}
        </button>
      ))}
    </div>
  );
}
