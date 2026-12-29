"use client";
import AnimatedSelect from "@/components/AnimatedSelect";
import { useState, useEffect, useRef } from "react";
import { draw } from "../../app/workspace/skeleton";
import { joints, projected, reliable } from "./geometry";
import type { Reading } from "../../app/workspace/detector";

export function Spark({
  values,
  label,
}: {
  values: (number | undefined)[];
  label: string;
}) {
  const data = values.filter((v): v is number => v !== undefined);
  if (!data.length)
    return <p>{label} unavailable · waiting for visible points</p>;
  const low = Math.min(...data),
    high = Math.max(...data);
  return (
    <details className="sparkline">
      <summary>
        {label} · {low.toFixed(1)} – {high.toFixed(1)}
      </summary>
      <svg viewBox="0 0 270 70" role="img" aria-label={label + " history"}>
        <path
          stroke="var(--a)"
          fill="none"
          strokeWidth={2}
          d={values
            .map((v, i) =>
              v === undefined
                ? ""
                : (values[i - 1] === undefined ? "M" : "L") +
                  (i * 266) / Math.max(1, values.length - 1) +
                  " " +
                  (64 - ((v - low) * 58) / (high - low || 1)),
            )
            .join(" ")}
        />
      </svg>
      <p>
        Oldest first ·{" "}
        {values
          .slice(-25)
          .map((v) => v?.toFixed(1) ?? "—")
          .join(", ")}
      </p>
    </details>
  );
}
export function Metrics({
  items,
}: {
  items: Record<string, string | number | undefined>;
}) {
  return (
    <dl className="metrics">
      {Object.entries(items).map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v ?? "Unavailable"}</dd>
        </div>
      ))}
    </dl>
  );
}
export const deg = (v?: number) => (v === undefined ? undefined : v + "°");
export function Inspector({
  samples,
  selected,
  select,
}: {
  samples: Reading[];
  selected: number;
  select: (id: number) => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [saved, freeze] = useState<Reading[]>(),
    [index, seek] = useState(0),
    [scale, zoom] = useState(100);
  const r = saved?.[index] ?? samples.at(-1);
  const point = r?.points[selected];
  useEffect(() => {
    const c = ref.current!;
    if (!r) {
      draw(c);
      return;
    }
    c.width = r.width;
    c.height = r.height;
    draw(c, r.points, {
      mode: "Angles",
      selected,
      guide: false,
      mirror: false,
      labels: false,
    });
  }, [r, selected]);
  return (
    <>
      <label>
        Inspect joint
        <AnimatedSelect value={selected} onChange={(e) => select(+e.target.value)}>
          {joints.map((name, i) => (
            <option key={name} value={i}>
              {name}
            </option>
          ))}
        </AnimatedSelect>
      </label>
      <div className="bodyview">
        <canvas
          ref={ref}
          style={{ width: scale + "%" }}
          aria-label="Selected joint and angle arcs"
          onClick={(e) => {
            if (!r?.points.length) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const distances = r.points.map(([x, y]) =>
              Math.hypot(
                rect.left + x * rect.width - e.clientX,
                rect.top + y * rect.height - e.clientY,
              ),
            );
            select(distances.indexOf(Math.min(...distances)));
          }}
        />
      </div>
      <label>
        Diagram scale
        <input
          type="range"
          min={75}
          max={250}
          value={scale}
          onChange={(e) => zoom(+e.target.value)}
        />
      </label>
      <button
        className="ghost"
        disabled={!samples.length}
        onClick={() => {
          freeze(saved ? undefined : [...samples]);
          seek(0);
        }}
      >
        {saved ? "Resume live diagram" : "Freeze for replay"}
      </button>
      {saved && (
        <label>
          Replay · {((r?.ms ?? 0) / 1000).toFixed(1)}s
          <input
            type="range"
            value={index}
            min={0}
            max={saved.length - 1}
            onChange={(e) => seek(+e.target.value)}
          />
        </label>
      )}
      <Metrics
        items={{
          Visibility: point ? Math.round(point[3] * 100) + "%" : undefined,
          "Projected angle":
            r && deg(projected(r.points, selected, r.width, r.height)),
          "X / Y": reliable(point)
            ? point![0].toFixed(3) + " / " + point![1].toFixed(3)
            : undefined,
        }}
      />
      {["X", "Y"].map((axis, k) => (
        <Spark
          key={axis}
          label={axis + " (% frame)"}
          values={(saved ?? samples).map((f) =>
            reliable(f.points[selected])
              ? 100 * f.points[selected][k]
              : undefined,
          )}
        />
      ))}
      <p>
        Coordinates follow the original frame. Hidden joints and points without
        an angle definition are unavailable. Perspective changes apparent
        angles.
      </p>
    </>
  );
}
