import "./wordmark.css";

const D = "M0 100L0 0L51 0L59 60L67 0L118 0L118 100L88 100L87 32L76 100L42 100L31 32L30 100ZM121 0L153 0L153 100L121 100ZM156 100L156 0L209 0L221 68L223 0L254 0L254 100L201 100L189 32L187 100ZM257 100L257 0L310 0L322 68L324 0L355 0L355 100L302 100L290 32L288 100ZM358 0L390 0L393 64L438 62L438 100L358 100ZM441 0L487 0L494 42L501 0L547 0L510 58L510 100L478 100L478 58Z";

/** The name, drawn: heavy blocks with sliver counters. Its height follows the font size. */
export function Wordmark({ className }: { className?: string }) {
  return (
    <svg className={["wordmark", className].filter(Boolean).join(" ")} viewBox="0 0 547 100" fill="currentColor" aria-hidden="true" focusable="false">
      <path d={D} />
    </svg>
  );
}
