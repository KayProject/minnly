import Link from "next/link";
import type { ReactNode } from "react";
import { Mark } from "./Mark";
import { Wordmark } from "./Wordmark";
import { StartCta } from "../front/Cta";

/** Reading pages: the bar, the text on the light ground, and the links at the foot. `fit` keeps a short page to one phone screen. */
export function DocShell({ children, fit = false }: { children: ReactNode; fit?: boolean }) {
  return (
    <div className={`doc${fit ? " is-fit" : ""}`}>
      <header className="doc-bar">
        <Link className="ap-brand" href="/" aria-label="Minnly home"><Mark /><Wordmark /></Link>
        <StartCta />
      </header>
      <main className="doc-main">{children}</main>
      <footer className="doc-foot">
        <nav aria-label="Legal and about">
          <Link href="/agent">The agent</Link>
          <Link href="/terms">Terms</Link>
          <Link href="/privacy">Privacy</Link>
          <Link href="/cookies">Cookies</Link>
          <a href="https://github.com/KayProject/minnly">Code</a>
        </nav>
        <p>Minnly is made by Namite Studio.</p>
      </footer>
    </div>
  );
}
