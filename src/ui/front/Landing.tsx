"use client";
import { useEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { FitWord } from "./FitWord";
import { StartCta } from "./Cta";
import { SceneChoice, SceneDay, SceneOnce } from "./Scenes";
import { HERO, LIGHT, SPEC } from "./content";

gsap.registerPlugin(ScrollTrigger);

/** The pinned story: the gift sits in the studio, walks through three scenes, opens, and settles where the light page begins. */
export function Landing({ onReady }: { onReady?: () => void }) {
  const stage = useRef<HTMLDivElement>(null);
  const readyCb = useRef(onReady);
  useEffect(() => { readyCb.current = onReady; });

  useEffect(() => {
    const imgs = stage.current?.querySelectorAll<HTMLImageElement>(".gift img") ?? [];
    Promise.all([...imgs].map((i) => i.decode().catch(() => {}))).then(() => readyCb.current?.());
  }, []);

  useEffect(() => {
    const root = stage.current; if (!root) return;
    const ctx = gsap.context(() => {
      const q = gsap.utils.selector(root);
      const tall = () => window.innerWidth / window.innerHeight < 0.9;
      const vw = (n: number) => () => (window.innerWidth * n) / 100;
      const vh = (n: number) => () => (window.innerHeight * n) / 100;
      const nav = document.querySelector(".site-nav");

      gsap.set(q(".scene"), { autoAlpha: 0 });
      gsap.set(q(".choice-line, .scene-sent"), { opacity: 0.28 });
      gsap.set(q(".gift-open"), { autoAlpha: 0 });
      gsap.set(q(".light"), { yPercent: 101 });
      gsap.set(q(".light-in"), { autoAlpha: 0 });

      const tl = gsap.timeline({
        defaults: { ease: "none" },
        scrollTrigger: { trigger: root, start: "top top", end: () => `+=${window.innerHeight * 7}`, pin: true, scrub: 0.6, invalidateOnRefresh: true },
      });

      // Hero leaves; the gift steps aside for the scenes (below them on tall screens).
      tl.to(q(".hero-word"), { y: vh(-10), autoAlpha: 0, duration: 1.2, ease: "power2.in" }, 0.1)
        .to(q(".hero-ui"), { autoAlpha: 0, duration: 0.6 }, 0)
        .to(q(".gift"), { x: () => (tall() ? 0 : vw(22)()), y: () => (tall() ? vh(20)() : 0), scale: () => (tall() ? 0.5 : 0.8), duration: 1.4, ease: "power2.inOut" }, 0.2);

      // Set it once.
      tl.to(q(".s-once"), { autoAlpha: 1, duration: 0.5 }, 1.2)
        .to(q(".s-once"), { autoAlpha: 0, duration: 0.4 }, 3);

      // On the day: the gift lifts and leans like it's being sent, the link goes out.
      tl.to(q(".gift"), { y: () => (tall() ? vh(16)() : vh(-5)()), rotation: -7, duration: 0.8, ease: "power2.out" }, 3.3)
        .to(q(".gift"), { y: () => (tall() ? vh(20)() : 0), rotation: 0, duration: 0.8, ease: "power2.in" }, 4.4)
        .to(q(".s-day"), { autoAlpha: 1, duration: 0.5 }, 3.4)
        .to(q(".scene-sent"), { opacity: 1, duration: 0.4 }, 4.6)
        .to(q(".s-day"), { autoAlpha: 0, duration: 0.4 }, 5.4);

      // Their choice: the gift opens, the five choices light up one by one.
      tl.to(q(".gift-closed"), { autoAlpha: 0, duration: 0.6 }, 5.8)
        .to(q(".gift-open"), { autoAlpha: 1, duration: 0.6 }, 5.8)
        .to(q(".s-choice"), { autoAlpha: 1, duration: 0.5 }, 5.9);
      q(".choice-line").forEach((row, i) => tl.to(row, { opacity: 1, duration: 0.3 }, 6.4 + i * 0.45));
      tl.to(q(".s-choice"), { autoAlpha: 0, duration: 0.4 }, 8.9);

      // The gift settles centre, across the line where the light page starts.
      tl.to(q(".gift"), { x: 0, y: () => (tall() ? vh(2)() : vh(-2)()), scale: 0.62, duration: 1, ease: "power2.inOut" }, 9.1)
        .to(q(".light"), { yPercent: 0, duration: 1.2, ease: "power3.out" }, 9.6)
        .to(q(".light-in"), { autoAlpha: 1, duration: 0.6, stagger: 0.15 }, 10.4)
        .to({}, { duration: 1 });

      // The top bar turns dark once the light part reaches it.
      const facts = document.querySelector(".facts");
      if (nav && facts) ScrollTrigger.create({
        trigger: facts, start: "top 64px",
        onEnter: () => nav.setAttribute("data-tone", "dark"), onLeaveBack: () => nav.setAttribute("data-tone", "light"),
      });
    }, root);
    return () => ctx.revert();
  }, []);

  return (
    <div className="stage" ref={stage}>
      <div className="hero-ground" aria-hidden="true" />
      <FitWord className="hero-word" text="Minnly" />

      <div className="gift" aria-hidden="true">
        <img className="gift-closed" src="/gift/closed.webp" alt="" width={1000} height={1000} fetchPriority="high" />
        <img className="gift-open" src="/gift/open.webp" alt="" width={1000} height={1000} />
      </div>

      <div className="hero-ui">
        <h1 className="hero-q">{HERO}</h1>
        <dl className="spec">
          {SPEC.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
        </dl>
        <div className="dock">
          <span>Set a budget once.</span>
          <StartCta />
        </div>
      </div>

      <section className="scene s-once" aria-label="Set it once"><SceneOnce /></section>
      <section className="scene s-day" aria-label="On the day"><SceneDay /></section>
      <section className="scene s-choice" aria-label="Their choice"><SceneChoice /></section>

      <section className="light" aria-label="What Minnly does">
        <div className="light-body">
          <p className="light-text light-in">{LIGHT}</p>
          <div className="light-cta light-in"><StartCta /></div>
        </div>
      </section>
    </div>
  );
}
