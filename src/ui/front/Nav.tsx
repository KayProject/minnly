"use client";
import Link from "next/link";
import { Mark } from "../parts/Mark";
import { Wordmark } from "../parts/Wordmark";
import { StartCta, useCta } from "./Cta";

/** Floating bar: the mark and name on the left, the main button on the right. */
export function Nav() {
  const cta = useCta();
  return (
    <header className="site-nav">
      <div className="nav-bar">
        <Link className="nav-brand" href="/" aria-label="Minnly home"><Mark /><Wordmark /></Link>
        <span className="nav-end">
          {!cta.receiver && <Link className="nav-link" href="/app">Sign in</Link>}
          <StartCta />
        </span>
      </div>
    </header>
  );
}
