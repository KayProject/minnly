import Link from "next/link";
import { FitWord } from "./FitWord";
import { StartCta } from "./Cta";
import { CLOSE } from "./content";

/** The landing page closes on the question and button, the links, then the wordmark edge to edge. */
export function Footer() {
  return (
    <footer className="site-footer">
      <div className="footer-close">
        <p className="footer-question">{CLOSE}</p>
        <StartCta />
      </div>
      <div className="footer-row">
        <p>Minnly runs on Celo. Gifts are held by a public contract until they are claimed or returned.</p>
        <nav aria-label="Legal and about">
          <Link href="/agent">The agent</Link>
          <Link href="/terms">Terms</Link>
          <Link href="/privacy">Privacy</Link>
          <Link href="/cookies">Cookies</Link>
          <a href="https://github.com/KayProject/minnly">Code</a>
        </nav>
      </div>
      <div className="footer-mark" aria-hidden="true">
        <FitWord className="footer-word" text="Minnly" gutter={0} phoneGutter={0} />
        <span className="footer-knot" />
      </div>
      <p className="footer-legal">Minnly is made by Namite Studio.</p>
    </footer>
  );
}
