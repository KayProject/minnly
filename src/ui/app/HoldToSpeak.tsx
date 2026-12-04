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
          {/* Phosphor Microphone, fill weight. */}
          <svg viewBox="0 0 256 256" width="22" height="22" fill="currentColor"><path d="M80,128V64a48,48,0,0,1,96,0v64a48,48,0,0,1-96,0Zm128,0a8,8,0,0,0-16,0,64,64,0,0,1-128,0,8,8,0,0,0-16,0,80.11,80.11,0,0,0,72,79.6V240a8,8,0,0,0,16,0V207.6A80.11,80.11,0,0,0,208,128Z" /></svg>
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

