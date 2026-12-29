"use client";
import { useState, useRef, useEffect } from "react";
import { Pause, Play } from "lucide-react";
import {
  ResponsiveContainer,
  ComposedChart,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  Bar,
  Line,
} from "recharts";
import OrbitImages from "../components/OrbitImages";

const metrics = [
  {
    id: "phase",
    alt: "Phase duration",
    unit: "s",
    axis: "Timed Up and Go",
    labels: ["Rise", "Walk", "Turn", "Return", "Sit"],
    before: [2, 5, 2, 5, 2],
    after: [2, 4, 2, 4, 2],
  },
  {
    id: "knee",
    alt: "Knee angle",
    unit: "°",
    axis: "Walking cycle",
    before: [174, 163, 167, 174, 170, 146, 124, 151, 174],
    after: [175, 160, 165, 173, 166, 140, 118, 146, 175],
  },
  {
    id: "trunk",
    alt: "Trunk inclination",
    unit: "°",
    axis: "Walking cycle",
    before: [6, 8, 9, 7, 6, 8, 9, 7, 6],
    after: [5, 6, 8, 6, 5, 6, 8, 6, 5],
  },
  {
    id: "step",
    alt: "Step timing",
    unit: "s",
    axis: "Consecutive steps",
    labels: ["1", "2", "3", "4", "5", "6"],
    before: [0.6, 0.7, 0.6, 0.65, 0.58, 0.68],
    after: [0.55, 0.59, 0.56, 0.6, 0.54, 0.58],
  },
];
const images = metrics.map(({ id, alt }) => ({
  src: "/metrics/" + id + ".svg",
  alt,
}));
export default function Metrics() {
  const [index, select] = useState(0);
  const [reading, setReading] = useState(false);
  const [paused, toggle] = useState(false);
  const [reduce, setReduce] = useState(false);
  const [visible, show] = useState(false);
  const section = useRef<HTMLElement>(null);
  useEffect(() => {
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () =>
      setReduce(
        media.matches || document.documentElement.classList.contains("reduce"),
      );
    sync();
    const changes = new MutationObserver(sync);
    changes.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    media.addEventListener("change", sync);
    const view = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        show(true);
        view.disconnect();
      }
    });
    view.observe(section.current!);
    return () => {
      changes.disconnect();
      view.disconnect();
      media.removeEventListener("change", sync);
    };
  }, []);
  const m = metrics[index];
  const data = m.before.map((Before, i) => ({
    label: m.labels?.[i] ?? (100 * i) / (m.before.length - 1) + "%",
    Before,
    After: m.after[i],
  }));
  const animate = visible && !reduce && !paused;
  return (
    <section className="split" id="metrics" ref={section}>
      <div>
        <small>04 / Movement metrics</small>
        <h2>Look beyond total time</h2>
        <OrbitImages
          images={images}
          radiusX={340}
          radiusY={130}
          rotation={-8}
          duration={30}
          itemSize={108}
          depth={0.6}
          showPath
          pathColor="var(--blue)"
          itemRadius={20}
          paused={paused || reduce || reading}
          selectedIndex={index}
          onFrontChange={select}
          intro={!reduce}
          clickToFront={!reduce}
          onItemClick={select}
          centerContent={
            <span aria-live={paused || reduce ? "polite" : "off"}>{m.alt}</span>
          }
        />
        <div className="orbit-hint">
          Select a metric or drag the orbit.
          {!reduce && (
            <button
              type="button"
              onClick={() => toggle(!paused)}
              aria-label={paused ? "Play orbit" : "Pause orbit"}
            >
              {paused ? <Play size={16} /> : <Pause size={16} />}
            </button>
          )}
        </div>
      </div>
      <div
        className="comparison"
        onMouseEnter={() => setReading(true)}
        onMouseLeave={() => setReading(false)}
      >
        <small>Illustrative comparison · {m.axis}</small>
        <h3>
          {m.alt} ({m.unit})
        </h3>
        <div className="visit-key" data-lines={!m.labels}>
          {["Before", "After"].map((name, i) => (
            <span key={name}>
              {name}
              {index === 0 && " · " + (i ? 14 : 16) + " s"}
            </span>
          ))}
        </div>
        <ResponsiveContainer
          width="100%"
          height={195}
          initialDimension={{ width: 280, height: 195 }}
        >
          <ComposedChart
            key={m.id + visible}
            data={data}
            margin={{ top: 14, right: 14, left: 0, bottom: 0 }}
          >
            <defs>
              <pattern
                id="visit-stripes"
                width="6"
                height="6"
                patternUnits="userSpaceOnUse"
                patternTransform="rotate(35)"
              >
                <path d="M1 0V6" stroke="var(--before)" strokeWidth="2" />
              </pattern>
              <pattern
                id="visit-dots"
                width="6"
                height="6"
                patternUnits="userSpaceOnUse"
              >
                <circle cx="3" cy="3" r="1.5" fill="var(--after)" />
              </pattern>
            </defs>
            <CartesianGrid
              vertical={false}
              stroke="var(--border)"
              strokeDasharray="4 5"
            />
            <XAxis
              dataKey="label"
              tickLine={false}
              axisLine={false}
              fontSize={11}
              stroke="currentColor"
              minTickGap={3}
            />
            <YAxis
              width={32}
              fontSize={11}
              tickLine={false}
              axisLine={false}
              stroke="currentColor"
              domain={index === 1 ? [100, 180] : [0, "auto"]}
            />
            <Tooltip
              cursor={{ fill: "var(--blue)", opacity: 0.09 }}
              contentStyle={{
                background: "var(--surface)",
                borderRadius: 12,
                borderColor: "var(--border)",
              }}
            />
            {["Before", "After"].map((name, i) => {
              const color = i ? "var(--after)" : "var(--before)";
              const props = {
                dataKey: name,
                unit: m.unit,
                animationDuration: 850,
                animationBegin: i * 110,
                isAnimationActive: animate,
              };
              return m.labels ? (
                <Bar
                  key={name}
                  {...props}
                  fill={i ? "url(#visit-dots)" : "url(#visit-stripes)"}
                  stroke={color}
                  radius={[5, 5, 0, 0]}
                  maxBarSize={30}
                />
              ) : (
                <Line
                  key={name}
                  {...props}
                  type="monotone"
                  stroke={color}
                  strokeWidth={3}
                  strokeDasharray={i ? "6 5" : undefined}
                  dot={{ r: 3, fill: i ? "var(--surface)" : color }}
                />
              );
            })}
          </ComposedChart>
        </ResponsiveContainer>
        <p>
          Compare similar conditions.{" "}
          {index === 0
            ? "A shorter time alone does not establish recovery."
            : "These sample values illustrate how two visits can differ."}
        </p>
      </div>
    </section>
  );
}
