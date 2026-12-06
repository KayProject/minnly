"use client";
import { useLayoutEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { StartCta } from "./Cta";
import { Phone } from "./Phone";
import { ABOUT, CLOSING, STEPS, WALL } from "./content";

gsap.registerPlugin(ScrollTrigger);

/** Runs a scroll animation only when motion is welcome; everything starts in its final place otherwise. */
function useMotion(build: (el: HTMLElement) => void | (() => void)) {
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const mm = gsap.matchMedia();
    mm.add("(prefers-reduced-motion: no-preference)", () => build(el));
    return () => mm.revert();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return ref;
}

/** Dark block: one big statement, a small render card, the price note and a button. */
export function About() {
  return (
    <section className="about" aria-labelledby="about-title">
      <div className="about-top">
        <div>
          <h2 id="about-title" className="about-line">{ABOUT.line}</h2>
          <p className="about-body">{ABOUT.body}</p>
        </div>
        <div className="about-card" aria-hidden="true" />
      </div>
      <div className="about-foot">
        <p className="about-tag">{ABOUT.tag}</p>
        <p className="about-note">{ABOUT.note}</p>
        <StartCta />
      </div>
    </section>
  );
}

/** Three cards side by side, one step each. */
export function Steps() {
  return (
    <section className="steps" aria-labelledby="steps-title">
      <h2 id="steps-title" className="section-title">{STEPS.title}</h2>
      <ol className="deck">
        {STEPS.cards.map((c, i) => (
          <li key={c.word} className="step-card" data-i={i}>
            <div className="step-phone"><Phone screens={[c.screen]} /></div>
            <h3 className="step-word">{c.word}</h3>
            <p className="step-line">{c.line}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Last word before the footer: one line and the button. */
export function Closing() {
  return (
    <section className="closing" aria-labelledby="closing-title">
      <h2 id="closing-title" className="section-title">{CLOSING.title}</h2>
      <p>{CLOSING.line}</p>
      <StartCta label={CLOSING.cta} />
    </section>
  );
}

/** The red price band: one plan. */
type Tile = { person: string; tag: string; photo: string; tint: string } | { big: string; small: string; tint: string };

/** Big words, then a wall of people and numbers that drifts sideways as the page scrolls. */
export function Wall() {
  const ref = useMotion((el) => {
    const track = el.querySelector<HTMLElement>(".wall-track");
    if (!track || !window.matchMedia("(min-width: 821px)").matches) return;
    const tw = gsap.to(track, {
      x: () => -Math.max(0, track.scrollWidth - el.clientWidth),
      ease: "none",
      scrollTrigger: { trigger: el, start: "top bottom", end: "bottom top", scrub: 0.6, invalidateOnRefresh: true },
    });
    return () => tw.kill();
  });
  return (
    <section className="wall" ref={ref} aria-labelledby="wall-title">
      <div className="wall-head">
        <h2 id="wall-title" className="wall-title">{WALL.title}</h2>
        <div className="wall-side">
          <p>{WALL.line}</p>
          <StartCta />
        </div>
      </div>
      <ul className="wall-track">
        {WALL.columns.map((col, c) => (
          <li key={c} className="wall-col" data-col={c % 2 ? "low" : "high"}>
            {(col as readonly Tile[]).map((t) => "person" in t ? (
              <figure key={t.person} className="wall-tile wall-person" data-tint={t.tint}>
                <img src={`/landing/people/${t.photo}.webp`} alt="" width={412} height={664} loading="lazy" decoding="async" />
                <figcaption><b>{t.person}</b><span>{t.tag}</span></figcaption>
              </figure>
            ) : (
              <div key={t.big} className="wall-tile wall-number" data-tint={t.tint}>
                <b>{t.big}</b><span>{t.small}</span>
              </div>
            ))}
          </li>
        ))}
      </ul>
    </section>
  );
}
