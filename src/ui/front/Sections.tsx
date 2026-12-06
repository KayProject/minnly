"use client";
import { useLayoutEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { StartCta } from "./Cta";
import { Phone } from "./Phone";
import { ABOUT, CLOSE, STEPS, WALL } from "./content";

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

/** Three cards that deal themselves into a tilted stack as the section arrives. */
export function Steps() {
  const ref = useMotion((el) => {
    if (!window.matchMedia("(min-width: 900px)").matches) return;
    const cards = el.querySelectorAll(".step-card");
    gsap.from(cards, {
      y: () => window.innerHeight * 0.6, rotation: 0, x: 0, stagger: 0.12, ease: "power2.out",
      scrollTrigger: { trigger: el.querySelector(".deck"), start: "top 95%", end: "center 60%", scrub: 0.6 },
    });
  });
  return (
    <section className="steps" ref={ref} aria-labelledby="steps-title">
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

/** The agent's own block: what it does and a way to its public page. */
export function Statement() {
  const ref = useMotion((el) => {
    const tl = gsap.timeline({ defaults: { ease: "none" }, scrollTrigger: { trigger: el, start: "top top", end: "bottom bottom", scrub: 0.6 } });
    tl.fromTo(el.querySelector(".statement-line"), { xPercent: 0, x: () => window.innerWidth }, { xPercent: -100, x: 0, duration: 1 }, 0)
      .fromTo(el.querySelector(".statement-flood"), { scale: 0 }, { scale: 1, duration: 0.55, ease: "power2.in" }, 0.35)
      .to(el.querySelector(".statement-line"), { color: "#ffffff", duration: 0.05 }, 0.62);
  });
  return (
    <section className="statement" ref={ref} aria-label={CLOSE}>
      <div className="statement-stage">
        <span className="statement-flood" aria-hidden="true" />
        <p className="statement-line">{CLOSE}</p>
      </div>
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
