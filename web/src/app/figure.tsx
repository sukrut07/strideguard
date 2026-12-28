"use client";
import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
type Point = [number, number];
const rad = Math.PI / 180;
function link([x, y]: Point, len: number, a: number): Point {
  return [x + len * Math.sin(a * rad), y + len * Math.cos(a * rad)];
}
function pose(t: number, side: number) {
  const swing = side * Math.cos(t),
    lift = Math.max(0, side * Math.sin(-t));
  const hip: Point = [269 + side * 8, 230 + 4 * Math.cos(t * 2)];
  const shoulder: Point = [284 + side * 15, hip[1] - 111];
  const knee = link(hip, 88, 9 + 24 * swing + 13 * lift);
  const flex = 9 + 47 * lift * lift;
  const ankle = link(knee, 89, 9 + 24 * swing + 13 * lift - flex);
  const toe = link(ankle, 37, 83 - 21 * lift);
  const elbow = link(shoulder, 62, -10 - 25 * swing);
  const wrist = link(elbow, 60, 22 - 21 * swing);
  return {
    knee,
    ankle,
    hip,
    flex,
    shoulder,
    links: [toe, ankle, knee, hip, shoulder, elbow, wrist],
  };
}
export default function Figure() {
  const [t, time] = useState(0.45),
    [paused, pause] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = root.current!,
      media = matchMedia("(prefers-reduced-motion: reduce)");
    let id = 0,
      visible = false,
      last = 0;
    const loop = (now: number) => {
      if (now - last >= 40) {
        last = now;
        time((n) => (n + 0.095) % (Math.PI * 2));
      }
      id = requestAnimationFrame(loop);
    };
    function sync() {
      cancelAnimationFrame(id);
      if (
        visible &&
        !paused &&
        !media.matches &&
        !document.documentElement.classList.contains("reduce")
      )
        id = requestAnimationFrame(loop);
    }
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    io.observe(el);
    media.addEventListener("change", sync);
    return () => {
      io.disconnect();
      cancelAnimationFrame(id);
      media.removeEventListener("change", sync);
    };
  }, [paused]);
  const near = pose(t, 1);
  return (
    <div
      className="walk"
      ref={root}
      onPointerMove={(e) => {
        if (
          e.pointerType === "mouse" &&
          !matchMedia("(prefers-reduced-motion: reduce)").matches &&
          !document.documentElement.classList.contains("reduce")
        )
          e.currentTarget.style.setProperty(
            "--offset",
            ((e.clientX - e.currentTarget.getBoundingClientRect().left) /
              e.currentTarget.clientWidth -
              0.5) *
              12 +
              "px",
          );
      }}
    >
      <div className="legend">
        <small>Illustration · Walking cycle</small>
        <button
          className="ghost"
          aria-label={paused ? "Play walking cycle" : "Pause walking cycle"}
          onClick={() => pause(!paused)}
        >
          {paused ? <Play size={18} /> : <Pause size={18} />}
        </button>
      </div>
      <svg
        viewBox="0 0 560 455"
        role="img"
        aria-label="Illustrative walking cycle with knee angle and ankle trajectories"
      >
        <path
          d="M32 416H530M270 40V416"
          stroke="var(--border)"
          strokeDasharray="5 5"
        />
        <circle
          cx="300"
          cy={near.shoulder[1] - 53}
          r="28"
          fill="var(--raised)"
          stroke="var(--a)"
          strokeWidth="2"
        />
        <path
          d={`M294 ${near.shoulder[1] - 25}L284 ${near.shoulder[1]}L269 ${near.hip[1]}`}
          stroke="var(--a)"
          strokeWidth="4"
        />
        {[-1, 1].map((side) => {
          const p = pose(t, side);
          return (
            <g
              key={side}
              stroke={side === 1 ? "var(--a)" : "var(--blue)"}
              opacity={side === 1 ? 1 : 0.64}
            >
              <polyline
                points={Array.from({ length: 36 }, (_, i) =>
                  pose(t - i * 0.06, side).ankle.join(","),
                ).join(" ")}
                strokeWidth="2"
                strokeDasharray="3 5"
                fill="none"
              />
              <polyline
                points={p.links.map((a) => a.join(",")).join(" ")}
                strokeWidth="20"
                opacity=".13"
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
              />
              <polyline
                points={p.links.map((a) => a.join(",")).join(" ")}
                strokeWidth="3"
                fill="none"
              />
              {p.links.map(([x, y], i) => (
                <circle
                  key={i}
                  cx={x}
                  cy={y}
                  r={6}
                  fill="var(--bg)"
                  strokeWidth="3"
                />
              ))}
            </g>
          );
        })}
        <g fill="var(--text)" fontSize="17">
          <path
            d={`M${near.knee} L420 270H510 M${near.hip}L156 201H49`}
            stroke="var(--muted)"
            fill="none"
            strokeDasharray="4 4"
          />
          <text x="420" y="260">
            Knee {Math.round(180 - near.flex)}°
          </text>
          <text x="50" y="191">
            Hip centre
          </text>
          <text x="42" y="439" fill="var(--muted)">
            Sagittal view
          </text>
        </g>
      </svg>
    </div>
  );
}
