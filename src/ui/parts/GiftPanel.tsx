/** The gift itself: the brand's red panel, the amount in the display face, the message under it. */
export function GiftPanel({ amount, from, message, note }: { amount: string; from: string; message?: string | null; note?: string }) {
  return (
    <section className="panel" aria-label={`A gift of ${amount} from ${from}`} style={{ paddingBottom: 64 }}>
      <p className="meta" style={{ margin: 0 }}>FROM {from.toUpperCase()}{note ? <><br />{note}</> : null}</p>
      <p className="display" style={{ fontSize: "clamp(3rem, 16vw, 6rem)", margin: "16px 0 8px" }}>${amount}</p>
      {message ? <p style={{ margin: 0, fontSize: "var(--t-title3)", lineHeight: 1.35, maxWidth: "28ch" }}>{message}</p> : null}
      <div className="ramp red" aria-hidden="true"><i /><i /><i /><i /><i /></div>
    </section>
  );
}
