import Link from "next/link";
import { Mark } from "../parts/Mark";
import { StartCta } from "./Cta";

/** Top bar: the mark and name on the left, sign in and the main button on the right. Tone follows the section beneath. */
export function Nav() {
  return (
    <header className="site-nav" data-tone="light">
      <Link className="nav-brand" href="/" aria-label="Minnly home"><Mark /><span>Minnly</span></Link>
      <span className="nav-end">
        <Link className="nav-link" href="/app">Sign in</Link>
        <StartCta />
      </span>
    </header>
  );
}
