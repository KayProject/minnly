import { ImageResponse } from "next/og";

export const alt = "Minnly: a red gift panel reading 20 dollars, from Mum, happy birthday";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OG() {
  const ramp = ["#6E0516", "#8F0A1F", "#A80C22", "#C20F27", "#D92030"];
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#F7F5F4", padding: 64, fontFamily: "sans-serif" }}>
        <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "space-between", paddingRight: 48 }}>
          <div style={{ fontSize: 44, fontWeight: 800, color: "#121212", letterSpacing: 2 }}>MINNLY</div>
          <div style={{ display: "flex", flexDirection: "column", fontSize: 64, fontWeight: 800, lineHeight: 1.05, color: "#121212" }}>
            <span>THE GIFT IS THEIRS.</span>
            <span style={{ color: "#DD0426" }}>SO IS THE CHOICE.</span>
          </div>
          <div style={{ fontSize: 28, color: "#5C5A58" }}>Their own currency, gold, dollars or crypto.</div>
        </div>
        <div style={{ width: 420, display: "flex", flexDirection: "column", background: "#DD0426", borderRadius: 8, padding: 40, color: "#fff", position: "relative" }}>
          <div style={{ fontSize: 22, opacity: 0.9 }}>FROM MUM</div>
          <div style={{ fontSize: 150, fontWeight: 800, marginTop: 24 }}>$20</div>
          <div style={{ fontSize: 32 }}>Happy birthday, Tolu.</div>
          <div style={{ position: "absolute", right: 0, bottom: 0, display: "flex" }}>
            {ramp.map((c) => <div key={c} style={{ width: 48, height: 48, background: c }} />)}
          </div>
        </div>
      </div>
    ),
    size,
  );
}
