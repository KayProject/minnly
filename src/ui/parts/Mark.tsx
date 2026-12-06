import { useId } from "react";
import { BOW, KNOT_BOX } from "./mark-paths";

const [kx, ky, kw, kh] = KNOT_BOX;
const GAP = 22;

/** The mark: the bow takes the text colour, the knot stays red, with a clear gap cut around it. */
export function Mark({ className, knot = "var(--red)" }: { className?: string; knot?: string }) {
  const id = useId();
  return (
    <svg className={["mark", className].filter(Boolean).join(" ")} viewBox="0 0 1000 1000" overflow="visible" aria-hidden="true" focusable="false">
      <defs>
        <mask id={id} maskUnits="userSpaceOnUse" x="-100" y="-100" width="1200" height="1200">
          <rect x="-100" y="-100" width="1200" height="1200" fill="#fff" />
          <rect x={kx - GAP} y={ky - GAP} width={kw + 2 * GAP} height={kh + 2 * GAP} fill="#000" />
        </mask>
      </defs>
      <path d={BOW} mask={`url(#${id})`} fill="currentColor" fillRule="evenodd" stroke="currentColor" strokeWidth={34} strokeLinejoin="round" />
      <rect x={kx} y={ky} width={kw} height={kh} fill={knot} />
    </svg>
  );
}
