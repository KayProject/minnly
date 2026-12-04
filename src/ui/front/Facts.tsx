import { FACTS } from "./content";

/** The plain facts: label on the left, value on the right, hairlines between rows. */
export function Facts() {
  return (
    <section className="facts" aria-labelledby="facts-h">
      <h2 id="facts-h">What you get</h2>
      <dl>
        {FACTS.map(([k, v]) => (
          <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
        ))}
      </dl>
    </section>
  );
}
