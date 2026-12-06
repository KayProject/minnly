"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Sheet } from "./Sheet";

const SCRIPT = [
  { lead: "Send", said: "Tolu $20 for her birthday on Friday" },
  { lead: "Say", said: "\"Happy birthday, sis\"" },
  { lead: "Every year,", said: "send Chidi $15 on 2 March" },
];
const MAX_MS = 60_000, MIN_MS = 600;
const never = () => () => {};

function Lines() {
  return <ol className="hs-script">{SCRIPT.map((l) => <li key={l.said}>{l.lead} <b>{l.said}</b></li>)}</ol>;
}

/**
 * Press and hold to record, let go to send. Works with a finger, a mouse, or Space/Enter held down.
 * While held, a card shows what to say; a quick tap opens the same example in a sheet.
 * `round` gives the floating action button; otherwise a wide pill.
 */
export function HoldToSpeak({ label, onAudio, onError, disabled = false, round = false }: { label: string; onAudio: (audio: Blob) => void; onError: (message: string) => void; disabled?: boolean; round?: boolean }) {
  const [help, setHelp] = useState(false);
  const supported = useSyncExternalStore(never, () => "MediaRecorder" in window && !!navigator.mediaDevices?.getUserMedia, () => false);
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const rec = useRef<{ recorder: MediaRecorder; stream: MediaStream; started: number; timer: number; tick: number; cancelled: boolean } | null>(null);
  const holding = useRef(false);

  useEffect(() => () => { const r = rec.current; if (r) { r.cancelled = true; if (r.recorder.state !== "inactive") r.recorder.stop(); } }, []);

  async function start() {
    if (rec.current || disabled) return;
    holding.current = true;
    let stream: MediaStream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch { holding.current = false; onError("Minnly needs the microphone. Allow it in your browser, then hold the button again."); return; }
    // Let go before the microphone was ready (a tap, or the permission prompt): show what to say.
    if (!holding.current) { stream.getTracks().forEach((t) => t.stop()); setHelp(true); return; }
    const recorder = new MediaRecorder(stream);
    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    recorder.onstop = () => {
      const r = rec.current; rec.current = null;
      stream.getTracks().forEach((t) => t.stop());
      setRecording(false); setSeconds(0);
      if (!r || r.cancelled) return;
      clearTimeout(r.timer); clearInterval(r.tick);
      if (performance.now() - r.started < MIN_MS) { setHelp(true); return; }
      onAudio(new Blob(chunks, { type: recorder.mimeType || "audio/webm" }));
    };
    recorder.start();
    const started = performance.now();
    rec.current = { recorder, stream, started, cancelled: false,
      timer: window.setTimeout(() => stop(), MAX_MS),
      tick: window.setInterval(() => setSeconds(Math.floor((performance.now() - started) / 1000)), 250) };
    setRecording(true);
  }
  function stop() {
    holding.current = false;
    const r = rec.current; if (!r) return;
    clearTimeout(r.timer); clearInterval(r.tick);
    if (r.recorder.state !== "inactive") r.recorder.stop();
  }

  if (!supported) return null;
  const clock = `0:${String(seconds).padStart(2, "0")}`;
  return (
    <>
      <button type="button" className={`hs${round ? " is-round" : ""}${recording ? " is-on" : ""}`} disabled={disabled} aria-pressed={recording} aria-label={round ? label : undefined}
        onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); start(); }}
        onPointerUp={stop} onPointerCancel={stop} onContextMenu={(e) => e.preventDefault()}
        onKeyDown={(e) => { if ((e.key === " " || e.key === "Enter") && !e.repeat) { e.preventDefault(); start(); } }}
        onKeyUp={(e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); stop(); } }}>
        <span className="hs-mic" aria-hidden="true">
          {/* Remix Icon. */}
          <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M11.9998 1C14.7612 1 16.9998 3.23858 16.9998 6V10C16.9998 12.7614 14.7612 15 11.9998 15C9.23833 15 6.99976 12.7614 6.99976 10V6C6.99976 3.23858 9.23833 1 11.9998 1ZM3.05469 11H5.07065C5.55588 14.3923 8.47329 17 11.9998 17C15.5262 17 18.4436 14.3923 18.9289 11H20.9448C20.4837 15.1716 17.1714 18.4839 12.9998 18.9451V23H10.9998V18.9451C6.82814 18.4839 3.51584 15.1716 3.05469 11Z" /></svg>
        </span>
        {!round && <span className="hs-text" aria-live="polite">{recording ? `Listening · ${clock}` : label}</span>}
      </button>
      {recording && (
        // Lets touches pass through, so the finger keeps holding the button underneath.
        <div className="hs-over" aria-hidden="true">
          <div className="hs-card">
            <p className="hs-live"><span className="hs-dot" />Listening · {clock}</p>
            <p className="hs-say">Say it like this, with your own details</p>
            <Lines />
            <p className="ap-hint" style={{ textAlign: "center" }}>Let go of the button when you finish</p>
          </div>
        </div>
      )}
      <Sheet open={help} onClose={() => setHelp(false)} title="Hold the button, then speak">
        <p>Keep your finger on the button the whole time. Say who it&apos;s for, how much and which day, then let go.</p>
        <Lines />
      </Sheet>
    </>
  );
}

