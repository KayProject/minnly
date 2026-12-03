import Link from "next/link";
import type { ReactNode } from "react";

export function Topbar({ right }: { right?: ReactNode }) {
  return (
    <header className="topbar">
      <Link className="brand" href="/" aria-label="Minnly home">Minnl<b>y</b></Link>
      <div className="row">{right}</div>
    </header>
  );
}
