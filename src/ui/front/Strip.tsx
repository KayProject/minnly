import { AssetMark } from "../parts/AssetMark";
import { STRIP, STRIP_CAPTION } from "./content";

/** Dark band of everything a gift can turn into, running slowly sideways. */
export function Strip() {
  const row = (hidden: boolean) => (
    <ul className="strip-row" aria-hidden={hidden || undefined}>
      {STRIP.map((s) => (
        <li key={s.name} className="strip-item"><AssetMark asset={s.asset} size={36} /><span>{s.name}</span></li>
      ))}
    </ul>
  );
  return (
    <section className="strip" aria-label={STRIP_CAPTION}>
      <div className="strip-track">{row(false)}{row(true)}</div>
      <p className="strip-caption">{STRIP_CAPTION}</p>
    </section>
  );
}
