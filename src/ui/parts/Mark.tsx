import { BOW, KNOT } from "./mark-paths";

/** The mark: the bow takes the text colour, the knot stays red. */
export function Mark({ className, knot = "var(--red)" }: { className?: string; knot?: string }) {
  return (
    <svg className={className} viewBox="0 0 1000 1000" aria-hidden="true" focusable="false">
      <path d={BOW} fill="currentColor" fillRule="evenodd" />
      <path d={KNOT} fill={knot} />
    </svg>
  );
}
