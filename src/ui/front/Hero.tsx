"use client";
import { useLayoutEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { StartCta } from "./Cta";
import { Phone } from "./Phone";
import { HERO, HERO_NOTE, HERO_SCREEN, SUB } from "./content";

gsap.registerPlugin(ScrollTrigger);

/** Headline over a red mat; on scroll the phone rises to the centre with the gift screen on it. */
export function Hero() {
  const root = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const mm = gsap.matchMedia();
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      const q = gsap.utils.selector(el);
      const note = q(".hero-note");
      gsap.set(note, { autoAlpha: 0, scale: 0.86, y: 12 });

      const cssNum = (name: string) => parseFloat(getComputedStyle(el).getPropertyValue(name)) || 0;
      const tl = gsap.timeline({
        defaults: { ease: "none" },
        scrollTrigger: { trigger: el, start: "top top", end: "bottom bottom", scrub: 0.6, invalidateOnRefresh: true },
      });
      // Rise: the words leave, the mat fills the view, the phone comes to the centre.
      tl.to(q(".hero-copy"), { yPercent: -60, autoAlpha: 0, duration: 1 }, 0)
        .to(q(".hero-mat"), { top: () => cssNum("--mat-top-end") * window.innerHeight / 100, left: 0, right: 0, borderRadius: 0, duration: 1 }, 0)
        .to(q(".hero-phone"), { top: "50%", yPercent: -50, scale: () => cssNum("--phone-grow"), duration: 1 }, 0)
        .to(note, { autoAlpha: 1, scale: 1, y: 0, duration: 0.3, ease: "back.out(2)" }, 0.8);
      // Hold on the screen a moment before the page moves on.
      tl.to({}, { duration: 0.6 }, 1.1);
      return () => tl.kill();
    });
    return () => mm.revert();
  }, []);

  return (
    <section className="hero" ref={root} aria-label="Minnly">
      <div className="hero-stage">
        <div className="hero-copy">
          <h1 className="hero-title">{HERO}</h1>
          <p className="hero-sub">{SUB}</p>
          <div className="hero-ctas"><StartCta /></div>
        </div>
        <div className="hero-mat" aria-hidden="true" />
        <div className="hero-phone">
          <Phone screens={[HERO_SCREEN]} label="Minnly on a phone: a $20 gift asking what it should become" />
          <p className="hero-note" data-side="left" aria-hidden="true"><span className="hero-note-dot" />{HERO_NOTE}</p>
        </div>
      </div>
    </section>
  );
}
