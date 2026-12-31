"use client";
import { useEffect, useState, type RefObject } from "react";
import { Camera, ScanLine } from "lucide-react";
import { contain } from "../pose/geometry";
import type { Reading } from "../../app/workspace/detector";

export default function CameraStage({
  video,
  canvas,
  r,
  active,
  mirror,
  privacy,
  onJoint,
  enable,
  wireless,
  error,
}: {
  video: RefObject<HTMLVideoElement | null>;
  canvas: RefObject<HTMLCanvasElement | null>;
  r?: Reading;
  active: boolean;
  mirror: boolean;
  privacy: boolean;
  onJoint: (id: number) => void;
  enable: () => void;
  wireless?: boolean;
  error: string;
}) {
  const [box, resize] = useState<ReturnType<typeof contain>>();
  useEffect(() => {
    const v = video.current!,
      stage = v.parentElement!.parentElement!;
    function measure() {
      if (v.videoWidth && v.videoHeight)
        resize(
          contain(
            stage.clientWidth,
            stage.clientHeight,
            v.videoWidth,
            v.videoHeight,
          ),
        );
    }
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    v.addEventListener("loadedmetadata", measure);
    v.addEventListener("resize", measure);
    window.addEventListener("orientationchange", measure);
    measure();
    return () => {
      observer.disconnect();
      v.removeEventListener("loadedmetadata", measure);
      v.removeEventListener("resize", measure);
      window.removeEventListener("orientationchange", measure);
    };
  }, [video]);
  return (
    <div className="camera-stage">
      <div
        className="framebox"
        style={{ ...box, transform: mirror ? "scaleX(-1)" : undefined }}
      >
        <video
          ref={video}
          muted
          playsInline
          style={{ opacity: privacy || !active ? 0 : 1 }}
          aria-label="Full-frame camera preview"
        />
        <canvas
          ref={canvas}
          aria-label="Live landmarks. Use the Joints panel for keyboard selection."
          onClick={(e) => {
            if (!r) return;
            const rect = e.currentTarget.getBoundingClientRect();
            let distance = 32,
              id = -1;
            r.points.forEach(([x, y], i) => {
              const d = Math.hypot(
                e.clientX - rect.left - (mirror ? 1 - x : x) * rect.width,
                e.clientY - rect.top - y * rect.height,
              );
              if (d < distance) {
                id = i;
                distance = d;
              }
            });
            if (id >= 0) onJoint(id);
          }}
        />
      </div>
      {!active && !wireless && (
        <div className="standby">
          <ScanLine size={58} />
          <h2>{error ? "Camera unavailable" : "Full-body tracking"}</h2>
          <p>
            {error ||
              "Keep the head and both feet in view. Use only with consent. Video stays on this device."}
          </p>
          <button onClick={enable}>
            <Camera size={18} />
            {error ? "Retry camera and model" : "Enable Camera"}
          </button>
        </div>
      )}
    </div>
  );
}
