import { ImageResponse } from "next/og";

export const alt = "StrideGuard — Clinical mobility review from everyday video";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  return new ImageResponse(
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        background: "#071421",
        color: "#ffffff",
        fontSize: 66,
        lineHeight: 1.15,
        padding: 96,
        width: "100%",
        height: "100%",
        justifyContent: "center",
        gap: 16,
      }}
    >
      <span style={{ color: "#59e6cb", fontSize: 42, fontWeight: 700 }}>
        StrideGuard
      </span>
      <span style={{ fontWeight: 600 }}>
        Clinical mobility review from everyday video.
      </span>
    </div>,
    size,
  );
}
