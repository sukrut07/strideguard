"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Pause, Play, Rotate3D } from "lucide-react";
import "./figure.css";

const actions = [
  {
    title: "Walk",
    label: "walking cycle",
    duration: 2.4,
    phases: [
      [
        "Foot contact",
        "The mint leg reaches forward as the foot meets the ground.",
      ],
      [
        "Mid-stance",
        "The hip moves over the supporting foot while the opposite leg swings forward.",
      ],
      [
        "Push-off",
        "The supporting leg trails behind the hip as the foot starts to lift.",
      ],
      [
        "Swing",
        "The knee bends to clear the floor, then straightens for the next step.",
      ],
    ],
  },
  {
    title: "Squat",
    label: "squat cycle",
    duration: 4,
    phases: [
      ["Descent", "Watch the hip move back as both knees begin to bend."],
      ["Lowering", "The knee angle decreases while the feet stay planted."],
      [
        "Bottom",
        "The hips reach their lowest point and the direction of movement reverses.",
      ],
      ["Return", "The knees and hips extend as the torso returns upright."],
    ],
  },
  {
    title: "Chair rise",
    label: "chair rise",
    duration: 5,
    phases: [
      ["Seated", "The hips start over the seat with the feet on the ground."],
      [
        "Lift-off",
        "The torso leans forward and the hips lift away from the seat.",
      ],
      ["Standing", "The hips move above the feet as the knees straighten."],
      ["Sit down", "The hips move back toward the seat as both knees bend."],
    ],
  },
];
const starts = [
  [0, 0.16, 0.43, 0.6],
  [0, 0.18, 0.43, 0.58],
  [0, 0.1, 0.4, 0.61],
];
const views = [
  ["Side", 0],
  ["3D", 0.58],
  ["Front", Math.PI / 2],
  ["Rear", -Math.PI / 2],
] as const;

export default function Figure() {
  const host = useRef<HTMLDivElement>(null);
  const control = useRef({
    action: 0,
    t: 0,
    yaw: 0.58,
    orbit: false,
    speed: 1,
    paused: false,
    refresh: () => {},
  });
  const [action, setAction] = useState(0),
    [phase, setPhase] = useState(0),
    [paused, setPaused] = useState(false),
    [view, setView] = useState("3D"),
    [orbit, setOrbit] = useState(false),
    [slow, setSlow] = useState(false),
    [mode, setMode] = useState("Loading");
  const [attempt, setAttempt] = useState(0);
  const drag = useRef<number | null>(null);
  const current = actions[action];
  useEffect(() => {
    const node = host.current!,
      state = control.current;
    let scene:
      ReturnType<typeof import("./motion-scene").createScene> | undefined;
    let stopped = false,
      visible = false,
      frame = 0,
      last = 0;
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const tick = (now: number) => {
      frame = 0;
      if (!scene || !visible || document.hidden || stopped) return;
      if (!state.paused && last)
        state.t =
          (state.t +
            (Math.min(now - last, 50) * state.speed) /
              (1000 * actions[state.action].duration)) %
          1;
      if (state.orbit && last)
        state.yaw =
          (state.yaw + (Math.min(now - last, 50) * Math.PI) / 9000) %
          (2 * Math.PI);
      last = now;
      scene.draw(state.action, state.t, state.yaw);
      setPhase(starts[state.action].filter((p) => p <= state.t).length - 1);
      if (!state.paused || state.orbit) frame = requestAnimationFrame(tick);
    };
    function refresh() {
      last = 0;
      if (!frame) frame = requestAnimationFrame(tick);
    }
    state.refresh = refresh;
    function reduce() {
      if (
        media.matches ||
        document.documentElement.classList.contains("reduce")
      ) {
        state.paused = true;
        state.orbit = false;
        setOrbit(false);
        setPaused(true);
        refresh();
      }
    }
    const changes = new MutationObserver(reduce);
    changes.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    reduce();
    const resize = new ResizeObserver(() => {
      scene?.resize();
      refresh();
    });
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible && !scene) void load();
      refresh();
    });
    let loading = false;
    async function load() {
      if (loading) return;
      loading = true;
      try {
        const { createScene } = await import("./motion-scene");
        if (stopped) return;
        scene = createScene(node);
        setMode(scene.webgl ? "WebGL" : "2D fallback");
        refresh();
      } catch {
        if (!stopped) setMode("Unavailable");
      }
    }
    function restored() {
      scene?.resize();
      refresh();
    }
    node.addEventListener("webglcontextrestored", restored, true);
    resize.observe(node);
    observer.observe(node);
    document.addEventListener("visibilitychange", refresh);
    media.addEventListener("change", reduce);
    return () => {
      stopped = true;
      state.refresh = () => {};
      cancelAnimationFrame(frame);
      changes.disconnect();
      resize.disconnect();
      observer.disconnect();
      scene?.dispose();
      node.removeEventListener("webglcontextrestored", restored, true);
      document.removeEventListener("visibilitychange", refresh);
      media.removeEventListener("change", reduce);
    };
  }, [attempt]);
  function pause(value: boolean) {
    if (value) {
      control.current.orbit = false;
      setOrbit(false);
    }
    control.current.paused = value;
    setPaused(value);
    control.current.refresh();
  }
  function rotate(yaw: number, name = "") {
    const state = control.current;
    state.orbit = false;
    setOrbit(false);
    state.yaw = yaw % (Math.PI * 2);
    setView(name);
    state.refresh();
  }
  function seek(value: number) {
    rotate(control.current.yaw, view);
    control.current.t = value;
    pause(true);
  }
  return (
    <div className="motion-lab">
      <div className="motion-view">
        <div className="motion-top">
          <span role="status">Illustration · {mode}</span>
          {mode === "Unavailable" && (
            <button
              onClick={() => {
                setMode("Loading");
                setAttempt((n) => n + 1);
              }}
            >
              Retry illustration
            </button>
          )}
          <button
            className="motion-speed"
            aria-pressed={slow}
            title="Half speed"
            onClick={() => {
              control.current.speed = slow ? 1 : 0.5;
              setSlow(!slow);
            }}
          >
            0.5×
          </button>
          <button
            aria-label={(paused ? "Play " : "Pause ") + current.label}
            onClick={() => pause(!paused)}
          >
            {paused ? <Play size={18} /> : <Pause size={18} />}
          </button>
        </div>
        <div
          className="motion-stage"
          ref={host}
          role="group"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
              e.preventDefault();
              rotate(
                control.current.yaw +
                  ((e.key === "ArrowLeft" ? -1 : 1) * Math.PI) / 12,
              );
            }
          }}
          aria-label={
            current.label +
            " with hip centre and knee angle. Drag or use left and right arrow keys to rotate."
          }
          onPointerDown={(e) => {
            rotate(control.current.yaw, view);
            drag.current = e.clientX;
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (drag.current === null) return;
            const s = control.current;
            rotate(
              s.yaw +
                ((e.clientX - drag.current) * 2 * Math.PI) /
                  e.currentTarget.clientWidth,
            );
            drag.current = e.clientX;
          }}
          onLostPointerCapture={() => {
            drag.current = null;
          }}
        >
          <span data-joint="" aria-hidden="true">
            Hip centre
          </span>
          <span data-joint="" aria-hidden="true">
            Knee
          </span>
        </div>
        <output aria-live="off" className="model-readout" />
        <div className="motion-bottom">
          {views.map(([name, yaw]) => (
            <button
              key={name}
              aria-pressed={view === name && !orbit}
              onClick={() => rotate(yaw, name)}
            >
              {name}
            </button>
          ))}
          <button
            aria-label="Auto rotate 360 degrees"
            aria-pressed={orbit}
            onClick={() => {
              control.current.orbit = !orbit;
              setOrbit(!orbit);
              setView("");
              control.current.refresh();
            }}
          >
            <Rotate3D size={17} />
            360°
          </button>
        </div>
      </div>
      <div className="motion-info">
        <div className="motion-options">
          {actions.map((a, i) => (
            <button
              key={a.title}
              aria-pressed={action === i}
              onClick={() => {
                control.current.action = i;
                control.current.t = 0;
                setAction(i);
                setPhase(0);
                control.current.refresh();
              }}
            >
              {a.title}
            </button>
          ))}
        </div>
        <p>
          Follow the mint leg. Drag to rotate, choose 360° for a continuous
          view, or select a phase to freeze the movement.
        </p>
        <div className="motion-phases">
          {current.phases.map(([name, detail], i) => (
            <button
              key={name}
              aria-pressed={phase === i}
              onClick={() =>
                seek((starts[action][i] + (starts[action][i + 1] ?? 1)) / 2)
              }
            >
              <b>0{i + 1}</b>
              <span>
                <strong>{name}</strong>
                {detail}
              </span>
            </button>
          ))}
        </div>
        <p>
          The model measures the angle between thigh and shin. Knee flexion is
          180° minus that angle. Trunk lean is measured from vertical. Camera
          estimates vary with viewpoint and visibility.
        </p>
        <Link href="/pose-estimation">How landmarks work</Link>
      </div>
    </div>
  );
}
