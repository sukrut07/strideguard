import { useEffect, useMemo, useState } from "react";
import type { Reading } from "../workspace/detector";
import { reliable } from "../../components/pose/geometry";
import { smoother, type Method } from "./filters";

const paths = [
  [11, 12, 24, 23, 11],
  [15, 13, 11],
  [12, 14, 16],
  [23, 25, 27],
  [24, 26, 28],
];
const ids = Array.from(new Set(paths.flat()));
type Pose = Record<number, number[] | undefined>;
function filtered(samples: Reading[], method: Method) {
  const pose: Pose = {};
  for (const id of ids) {
    const filters = [smoother(method), smoother(method), smoother(method)];
    for (const r of samples.slice(-24)) {
      const point = r.points[id];
      const valid =
        r.status === "Full body visible" &&
        reliable(point) &&
        Number.isFinite(point[2]);
      const values = filters.map((f, i) =>
        f(valid ? point[i] : undefined, r.ms),
      );
      pose[id] = values.every((v): v is number => v !== undefined)
        ? values
        : undefined;
    }
  }
  return pose;
}

function skeleton(points: Pose, rotation: number, aspect: number) {
  const angle = (rotation * Math.PI) / 180;
  function project(id: number) {
    const p = points[id];
    if (p)
      return [
        100 + 140 * ((p[0] - 0.5) * Math.cos(angle) + p[2] * Math.sin(angle)),
        90 + (140 * (p[1] - 0.5)) / aspect,
      ];
  }
  return paths.flatMap((path, k) =>
    path.slice(1).map((id, i) => {
      const a = project(path[i]),
        b = project(id);
      return a && b ? (
        <line
          key={k + "-" + i}
          x1={a[0]}
          y1={a[1]}
          x2={b[0]}
          y2={b[1]}
          stroke="currentColor"
          strokeWidth="2"
        />
      ) : null;
    }),
  );
}

export default function CameraLab({ samples }: { samples: Reading[] }) {
  const [method, select] = useState<Method>("raw");
  const [rotation, rotate] = useState(0);
  const [ghost, save] = useState<{ points: Pose; aspect: number }>();
  const [checked, check] = useState(false);
  const [marks, mark] = useState<
    { ms: number; status: string; label: string }[]
  >([]);
  const points = useMemo(() => filtered(samples, method), [samples, method]);
  const r = samples.at(-1);
  const ready = r?.status === "Full body visible";
  const aspect = r ? r.width / r.height : 1;
  const cue = !checked
    ? "Secure the camera and check the entire path with your supervisor."
    : !ready
      ? r?.advice || "Enable the camera to check framing."
      : "Full body in view. Check that the image is steady.";
  useEffect(
    () => () => {
      if ("speechSynthesis" in window && speechSynthesis.speaking)
        speechSynthesis.cancel();
    },
    [],
  );
  function read() {
    const synth = window.speechSynthesis;
    const voice = synth
      ?.getVoices()
      .find((v) => v.localService && v.lang.startsWith("en"));
    if (!voice) {
      setUnavailable(true);
      return;
    }
    const u = new SpeechSynthesisUtterance(cue);
    u.voice = voice;
    synth.cancel();
    synth.speak(u);
  }
  const [unavailable, setUnavailable] = useState(false);
  return (
    <section className="sg-box">
      <h3>Camera lab</h3>
      <label>
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => check(e.target.checked)}
        />{" "}
        Camera and path checked
      </label>
      <p>{cue}</p>
      <button type="button" onClick={read}>
        Read setup aloud
      </button>
      {unavailable && <p role="status">Local English voice unavailable.</p>}
      {r && (
        <>
          <p>
            {r.runtime} · {r.rate || "…"} fps · {Math.round(r.latency)} ms ·{" "}
            {r.visible} of 33 visible
          </p>
          <meter
            min={0}
            max={100}
            value={r.coverage}
            aria-label="Full-body coverage"
          />{" "}
          {r.coverage}% full-body coverage
          <p>Recent frames · solid means full body visible</p>
          <svg
            viewBox="0 0 120 14"
            role="img"
            aria-label={
              samples.filter((s) => s.status === "Full body visible").length +
              " full-body frames out of " +
              samples.length
            }
          >
            {samples.map((s, i) => (
              <rect
                key={i}
                x={i}
                width="1"
                height={s.status === "Full body visible" ? 14 : 4}
                fill="currentColor"
              />
            ))}
          </svg>
          {ready && r.left !== undefined && r.right !== undefined && (
            <p>
              Knee angles · left {r.left}° · right {r.right}° · difference{" "}
              {Math.abs(r.left - r.right)}°
            </p>
          )}
          <label>
            Display smoothing{" "}
            <select
              value={method}
              onChange={(e) => select(e.target.value as Method)}
            >
              {["raw", "exponential", "Kalman", "One Euro"].map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </label>
          <p>
            Relative depth illustration. Hidden joints are omitted. Dashed lines
            show your pinned reference.
          </p>
          <svg
            viewBox="0 0 200 180"
            role="img"
            aria-label="Rotatable pose illustration"
            style={{ width: "100%", maxHeight: 230 }}
          >
            {ghost && (
              <g strokeDasharray="3 3" opacity=".55">
                {skeleton(ghost.points, rotation, ghost.aspect)}
              </g>
            )}
            {skeleton(points, rotation, aspect)}
            {ids.map((id) =>
              points[id] && rotation === 0 ? (
                <circle
                  key={id}
                  r="3"
                  cx={100 + 140 * (points[id]![0] - 0.5)}
                  cy={90 + (140 * (points[id]![1] - 0.5)) / aspect}
                  fill="currentColor"
                />
              ) : null,
            )}
          </svg>
          <label>
            Rotate {rotation}°{" "}
            <input
              type="range"
              min="-90"
              max="90"
              value={rotation}
              onChange={(e) => rotate(+e.target.value)}
            />
          </label>
          <p>
            Pin only with permission. The reference stays in this panel across
            camera restarts until cleared or closed.
          </p>
          <button
            type="button"
            disabled={!ready}
            onClick={() => save({ points, aspect })}
          >
            Pin reference pose
          </button>
          <p>
            Fictional research only. Exports contain elapsed times, tracking
            status and labels.
          </p>
          {["Occlusion", "Camera moved", "Partial view"].map((label) => (
            <button
              key={label}
              type="button"
              disabled={marks.length >= 100}
              onClick={() =>
                mark([
                  ...marks,
                  { ms: Math.round(r.ms), status: r.status, label },
                ])
              }
            >
              {label}
            </button>
          ))}
        </>
      )}
      {marks.length > 0 && (
        <a
          download="tracking-annotations.json"
          href={
            "data:application/json," + encodeURIComponent(JSON.stringify(marks))
          }
        >
          Export {marks.length} annotations
        </a>
      )}
      {(ghost || marks.length > 0) && (
        <button
          type="button"
          onClick={() => {
            save(undefined);
            mark([]);
          }}
        >
          Clear reference and annotations
        </button>
      )}
    </section>
  );
}
