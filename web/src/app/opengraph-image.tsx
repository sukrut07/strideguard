import { ImageResponse } from "next/og";
export default function Image() {
  return new ImageResponse(
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        background: "#071421",
        color: "white",
        fontSize: 74,
        padding: 100,
        width: "100%",
        height: "100%",
        justifyContent: "center",
      }}
    >
      <span style={{ color: "#59e6cb" }}>StrideGuard</span>Clinical mobility
      review
      <br />
      from everyday video.
    </div>,
    { width: 1200, height: 630 },
  );
}
