import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="site">
      <nav aria-label="Legal and about">
        <Link href="/agent">The agent</Link>
        <Link href="/terms">Terms</Link>
        <Link href="/privacy">Privacy</Link>
        <Link href="/cookies">Cookies</Link>
        <a href="https://github.com/KayProject/minnly">Code</a>
      </nav>
      <p className="foot">Minnly runs on Celo. Gifts are held by a public contract until they are claimed or returned.</p>
    </footer>
  );
}
