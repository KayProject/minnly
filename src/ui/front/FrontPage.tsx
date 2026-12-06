"use client";
import { useEffect } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { Nav } from "./Nav";
import { Hero } from "./Hero";
import { Strip } from "./Strip";
import { About, Statement, Steps, Wall } from "./Sections";
import { Footer } from "./Footer";
import "./front.css";

gsap.registerPlugin(ScrollTrigger);

export function FrontPage() {
  // Smooth scroll drives ScrollTrigger from the GSAP ticker; skipped when reduced motion is asked for.
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const l = new Lenis({ lerp: 0.09, autoRaf: false });
    l.on("scroll", ScrollTrigger.update);
    const raf = (t: number) => l.raf(t * 1000);
    gsap.ticker.add(raf);
    gsap.ticker.lagSmoothing(0);
    return () => { gsap.ticker.remove(raf); l.destroy(); };
  }, []);

  return (
    <div className="front">
      <Nav />
      <main>
        <Hero />
        <Strip />
        <About />
        <Steps />
        <Statement />
        <Wall />
      </main>
      <Footer />
    </div>
  );
}
