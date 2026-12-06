"use client";
import { useLayoutEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { PillLink } from "../kit/PillButton";
import { StartCta, useCta } from "./Cta";
import { Phone } from "./Phone";
import { DAY, HERO, SUB } from "./content";

gsap.registerPlugin(ScrollTrigger);

const SCREENS = DAY.map((d) => d.screen);

/** Headline over a red mat; on scroll the phone rises, plays one gift day screen by screen, then goes dark. */
export function Hero() {
  const cta = useCta();
  const root = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const mm = gsap.matchMedia();
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      const q = gsap.utils.selector(el);
      const shots = q(".phone-shot");
      const notes = q(".hero-note");
      gsap.set(shots.slice(1), { autoAlpha: 0 });
      gsap.set(notes, { autoAlpha: 0, scale: 0.86, y: 12 });

      const cssNum = (name: string) => parseFloat(getComputedStyle(el).getPropertyValue(name)) || 0;
      const tl = gsap.timeline({
        defaults: { ease: "none" },
        scrollTrigger: { trigger: el, start: "top top", end: "bottom bottom", scrub: 0.6, invalidateOnRefresh: true },
      });
      // Rise: the words leave, the mat fills the view, the phone comes to the centre.
      tl.to(q(".hero-copy"), { yPercent: -60, autoAlpha: 0, duration: 1 }, 0)
        .to(q(".hero-mat"), { top: () => cssNum("--mat-top-end") * window.innerHeight / 100, left: 0, right: 0, borderRadius: 0, duration: 1 }, 0)
        .to(q(".hero-phone"), { top: "50%", yPercent: -50, scale: () => cssNum("--phone-grow"), duration: 1 }, 0)
        .to(notes[0], { autoAlpha: 1, scale: 1, y: 0, duration: 0.3, ease: "back.out(2)" }, 0.8);
      // The day: each screen fades in over the last, its note pops beside the phone.
      SCREENS.forEach((_, i) => {
        if (i === 0) return;
        const at = 1 + i * 0.9;
        tl.to(notes[i - 1], { autoAlpha: 0, y: -12, duration: 0.2 }, at - 0.25)
          .to(shots[i], { autoAlpha: 1, duration: 0.3 }, at)
          .to(notes[i], { autoAlpha: 1, scale: 1, y: 0, duration: 0.3, ease: "back.out(2)" }, at + 0.1);
      });
      // Dark: the screen goes to Night and the dark band takes over the view.
      const end = 1 + SCREENS.length * 0.9;
      tl.to(notes[notes.length - 1], { autoAlpha: 0, duration: 0.2 }, end - 0.2)
        .to(q(".phone-night"), { autoAlpha: 1, duration: 0.35 }, end)
        .to(q(".hero-dark"), { clipPath: "inset(0% 0% 0% 0% round 0px)", duration: 0.6 }, end + 0.3);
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
          <div className="hero-ctas">
            <StartCta />
            {!cta.receiver && <PillLink href="/app" variant="ghost" chip={false} className="hero-ghost">Sign in</PillLink>}
          </div>
        </div>
        <div className="hero-mat" aria-hidden="true" />
        <div className="hero-phone">
          <Phone screens={SCREENS} label="Minnly on a phone: a $20 birthday gift sent on the day and turned into gold" />
          {DAY.map((d) => (
            <p key={d.screen} className="hero-note" data-side={d.side} aria-hidden="true"><span className="hero-note-dot" />{d.note}</p>
          ))}
        </div>
        <div className="hero-dark" aria-hidden="true" />
      </div>
    </section>
  );
}
