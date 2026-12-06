/* eslint-disable @next/next/no-img-element */
/** A real phone frame with real Minnly screens inside. `active` picks the screen on show; the rest wait underneath. */
export function Phone({ screens, active = 0, className, label }: { screens: readonly string[]; active?: number; className?: string; label?: string }) {
  return (
    <div className={["phone", className].filter(Boolean).join(" ")} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <div className="phone-screen">
        <span className="phone-status"><span>9:41</span></span>
        <div className="phone-shots">
          {screens.map((s, i) => (
            <img key={s} className="phone-shot" data-on={i === active || undefined} src={`/landing/screens/${s}.webp`} alt="" width={390} height={844} loading={i < 2 ? "eager" : "lazy"} decoding="async" />
          ))}
        </div>
        <span className="phone-night" />
      </div>
      <img className="phone-frame" src="/landing/phone.webp" alt="" width={639} height={1254} />
    </div>
  );
}
