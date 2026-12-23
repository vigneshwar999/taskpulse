import { ImageResponse } from "next/og";

export const alt = "TaskPulse for Primus: is Primus working right now?";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Shows no live status on purpose: shared pictures are cached and would go out of date. */
export default function Image() {
  const bars = [62, 80, 74, 90, 58, 84, 96, 70, 88, 76, 92, 66, 82, 94, 72, 86, 60, 90, 78, 84];
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#0b5a8a", color: "#fff", padding: 72 }}>
        <div style={{ display: "flex", fontSize: 40, fontWeight: 700 }}>TaskPulse for Primus</div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: 92, fontWeight: 700, lineHeight: 1.02, letterSpacing: -2 }}>Is Primus working right now?</div>
          <div style={{ display: "flex", fontSize: 34, marginTop: 24, opacity: 0.92 }}>Live status, which tasks finish, and what happened to yours.</div>
        </div>
        <div style={{ display: "flex", alignItems: "flex-end", height: 110, borderBottom: "3px solid #fff" }}>
          {bars.map((h, i) => <div key={i} style={{ width: 26, height: h, marginRight: 10, background: "#fff" }} />)}
        </div>
      </div>
    ),
    size,
  );
}
