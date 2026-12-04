import "./quote.css";

export type Place = { src: string; label: string; mark?: boolean };
export type QuoteRow = { label: string; value: string; strong?: boolean; wide?: boolean };

/**
 * The live price, as one capsule: a photo of where the money is going on the left,
 * the numbers on a dark panel on the right. Loading and loaded rows take the same space, so nothing moves when the price lands.
 */
export function QuoteCard({ place, rows, loading, note }: { place: Place; rows: QuoteRow[]; loading?: boolean; note?: string | null }) {
  return (
    <section className="qc" aria-label="Your live price" aria-busy={loading || undefined}>
      <svg className="qc-arcs" viewBox="0 0 400 200" preserveAspectRatio="none" aria-hidden="true">
        <path d="M-60 -20 C 120 40, 120 160, -60 220" />
        <path d="M-20 -20 C 190 40, 190 160, -20 220" />
        <path d="M30 -20 C 260 40, 260 160, 30 220" />
      </svg>
      <div className={`qc-place${place.mark ? " is-mark" : ""}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={place.src} alt="" width={180} height={180} />
        <span>{place.label}</span>
      </div>
      <div className="qc-panel" aria-live="polite">
        {loading ? (
          <dl className="qc-rows">
            {["You get", "Rate", "Price", "Arrives"].map((l) => (
              <div key={l} className={`qc-row${l === "You get" ? " is-strong" : l === "Rate" ? " is-wide" : ""}`}><dt>{l}</dt><dd><span className="qc-skel" /></dd></div>
            ))}
          </dl>
        ) : (
          <dl className="qc-rows">
            {rows.map((r) => (
              <div key={r.label} className={`qc-row${r.strong ? " is-strong" : r.wide ? " is-wide" : ""}`}><dt>{r.label}</dt><dd>{r.value}</dd></div>
            ))}
          </dl>
        )}
        {note && <p className="qc-note">{note}</p>}
      </div>
    </section>
  );
}
