"use client";
import dynamic from "next/dynamic";
import { useState, useRef, useEffect } from "react";
import { Pause, Play } from "lucide-react";
import OrbitImages from "../components/OrbitImages";

const MetricsChart = dynamic(() => import("./metrics-chart"), {
  ssr: false,
  loading: () => <div style={{ height: 195 }} aria-hidden="true" />,
});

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
    const view = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          show(true);
          view.disconnect();
        }
      },
      { rootMargin: "400px 0px" },
    );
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
        {visible ? (
          <MetricsChart
            chartKey={m.id + visible}
            data={data}
            unit={m.unit}
            hasLabels={!!m.labels}
            isKnee={index === 1}
            animate={animate}
          />
        ) : (
          <div style={{ height: 195 }} aria-hidden="true" />
        )}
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
