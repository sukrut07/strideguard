"use client";
import { SwitchCamera } from "lucide-react";
import { useEffect, useState, useRef } from "react";
import { Counter, SingleArmCounter, type Task } from "../live/engine";
import { monitor, type Reading } from "./detector";
import type { Requester } from "./api";
import { library, type Action } from "./movements";
import {
  describeCameraInventory,
  inferFacingFromLabel,
  isMobileDevice,
  nextCameraDevice,
  useCameraDevices,
} from "./devices";
import dynamic from "next/dynamic";
const Pair = dynamic(() => import("./pair").then((m) => m.Pair));
export type Step = {
  task: Action;
  outcome: "completed" | "manual" | "skipped" | "unreliable";
  note: string;
  frames: number;
  valid: number;
  seconds: number;
  tilt?: number;
  attempt: string;
  clinical?: string;
  plain?: string;
};
export type Camera = "phone" | "environment" | "user" | "manual";
function demo(task: Action) {
  const arm = task === "arms" || task.endsWith("Arm"),
    march = task === "left" || task === "right";
  const low = task === "chair" || task === "bend";
  return (
    <svg
      viewBox="0 0 160 96"
      width="160"
      height="96"
      aria-hidden="true"
      stroke="currentColor"
      strokeWidth="4"
      strokeLinecap="round"
      fill="none"
    >
      {[0, 1].map((n) => (
        <g
          key={n}
          transform={
            "translate(" + (36 + n * 85) + " " + (low && n ? 14 : 0) + ")"
          }
          opacity={n ? 1 : 0.52}
        >
          <circle cy="11" r="7" />
          <path d="M0 20V50" />
          {[-1, 1].map((d) => (
            <g key={d} transform={"scale(" + d + " 1)"}>
              <path
                d={
                  arm &&
                  n &&
                  (task === "arms" ||
                    task === (d === 1 ? "leftArm" : "rightArm"))
                    ? "M0 24L14 18L22 4"
                    : "M0 24L12 28L16 46"
                }
              />
              <path
                d={
                  march
                    ? n && task === (d === 1 ? "left" : "right")
                      ? "M0 50L18 39V60"
                      : "M0 50L14 53V75"
                    : low && n
                      ? "M0 50L18 50V71"
                      : "M0 50L7 67L10 87"
                }
              />
            </g>
          ))}
        </g>
      ))}
    </svg>
  );
}
export function Studio({
  api,
  steps,
  finish,
}: {
  api: Requester;
  steps: Action[];
  finish: (rows: Step[], camera: Camera) => void;
}) {
  const video = useRef<HTMLVideoElement>(null),
    overlay = useRef<HTMLCanvasElement>(null);
  const [camera, choose] = useState<Camera>(
      steps[0] === "observe" ? "manual" : "user",
    ),
    [deviceId, setDeviceId] = useState(""),
    [trackSettings, setTrackSettings] = useState<MediaTrackSettings>(),
    [trackLabel, setTrackLabel] = useState(""),
    [stream, connect] = useState<MediaStream>(),
    [rows, save] = useState<Step[]>([]),
    [active, start] = useState(false),
    [paused, pause] = useState(false),
    [message, say] = useState("Choose a camera to check your framing."),
    [phase, show] = useState("Waiting"),
    [note, write] = useState(""),
    [retry, reset] = useState(0);
  const { mobile, permission, devices, setDevices } = useCameraDevices();
  const activeTrack = useRef<MediaStreamTrack | undefined>(undefined);
  const firstTask = steps[0];
  useEffect(() => {
    if (firstTask !== "observe" && isMobileDevice())
      queueMicrotask(() => choose("environment"));
  }, [firstTask]);
  const task = steps[rows.length];
  const stats = useRef({
    frames: 0,
    valid: 0,
    seconds: 0,
    tilt: undefined as number | undefined,
  });
  const running = useRef(false);
  function advance(outcome: Step["outcome"]) {
    running.current = false;
    const next: Step[] = [
      ...rows,
      {
        task,
        outcome,
        attempt: crypto.randomUUID(),
        note: outcome === "completed" ? "" : note,
        ...stats.current,
        tilt:
          task === "posture" && outcome === "completed"
            ? stats.current.tilt
            : undefined,
      },
    ];
    if (next.length === steps.length) {
      finish(next, camera);
      return;
    }
    save(next);
    write("");
    show("Ready");
    pause(false);
  }
  const [complete, mark] = useState(false);
  useEffect(() => {
    if (!complete) return;
    const timer = setTimeout(() => {
      mark(false);
      advance("completed");
    }, 1200);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [complete]);
  useEffect(() => {
    if (complete) return;
    stats.current = { frames: 0, valid: 0, seconds: 0, tilt: undefined };
    running.current = false;
    if (
      !active ||
      camera === "manual" ||
      (camera === "phone" && !stream) ||
      paused
    )
      return;
    const unilateral = task === "leftArm" || task === "rightArm";
    const key: Task =
      unilateral || task === "posture" ? "arms" : (task as Task);
    const counter = unilateral
      ? new SingleArmCounter(task)
      : new Counter(key, true);
    let origin = 0;
    running.current = true;
    return monitor(
      video.current!,
      overlay.current!,
      false,
      (r: Reading) => {
        if (!running.current) return;
        const sample = r;
        const visible =
          r.status === "Full body visible" &&
          (task === "posture"
            ? r.tilt !== undefined
            : counter.measurement(sample) !== undefined);
        const s = stats.current;
        if (!visible) {
          if (origin) {
            s.frames++;
            if (task !== "posture")
              counter.feed((performance.now() - origin) / 1000, {
                ...sample,
                status: "Unreliable",
              });
          }
          s.tilt = undefined;
          counter.armed = false;
          counter.pending = false;
          counter.candidate = "";
          show("Tracking paused");
          say(
            sample.status === "Full body visible"
              ? unilateral
                ? "Keep the other arm lowered and both wrists visible"
                : "Show the required joints"
              : sample.status + " · " + r.advice,
          );
          return;
        }
        const now = performance.now();
        if (!origin) origin = now;
        const t = (now - origin) / 1000;
        if (task !== "posture") counter.feed(t, sample);
        s.frames++;
        s.valid++;
        s.seconds = Math.round(t * 100) / 100;
        s.tilt = r.tilt;
        say("Full body visible");
        show(
          task === "posture"
            ? String(r.tilt) + "° from vertical"
            : counter.pending
              ? "Return to start"
              : counter.position(sample),
        );
        if (counter.hits.length) {
          running.current = false;
          const trial = counter.finish("Mobility review", t, 1);
          if (trial.issue) {
            show("Retry required");
            say(trial.issue);
            return;
          }
          show("Completed");
          mark(true);
        }
      },
      (err) => {
        activeTrack.current = undefined;
        setTrackSettings(undefined);
        setTrackLabel("");
        say(err);
        start(false);
      },
      {
        quality: {
          maxGapMs: 500,
          maxJump: 0.18,
          maxShoulderSpan: key === "arms" ? 1 : 0.14,
        },
        device: camera === "phone" ? undefined : deviceId || camera,
        stream: camera === "phone" ? stream : undefined,
        onDevices: setDevices,
        onTrack(track) {
          activeTrack.current = track;
          setTrackSettings(track.getSettings?.());
          setTrackLabel(track.label || "");
        },
      },
    );
  }, [active, task, camera, deviceId, stream, retry, paused, complete, setDevices]);
  function change(value: Camera) {
    choose(value);
    setDeviceId("");
    setTrackSettings(undefined);
    setTrackLabel("");
    start(false);
    pause(false);
    connect(undefined);
    show("Waiting");
    say("Check framing before starting.");
  }
  function switchLocalCamera() {
    if (camera === "manual" || camera === "phone" || complete) return;
    const current = activeTrack.current?.getSettings?.() ?? trackSettings;
    const next = nextCameraDevice({
      active,
      selected: deviceId || camera,
      currentFacing: current?.facingMode,
      currentLabel: activeTrack.current?.label,
      currentDeviceId: current?.deviceId,
      devices,
    });
    if (next === "user" || next === "environment") {
      setDeviceId("");
      choose(next);
    } else {
      setDeviceId(next);
      const label = devices.find((d) => d.deviceId === next)?.label || "";
      choose(
        inferFacingFromLabel(label) ??
          (camera === "user" ? "environment" : "user"),
      );
    }
    say(active ? "Switching camera…" : "Check framing before starting.");
  }
  return (
    <div className="sg-studio" data-source={camera}>
      <div>
        {camera !== "manual" && (
          <>
            <div className="sg-feed">
              <video ref={video} muted playsInline />
              <canvas ref={overlay} />
              {!active && (
                <span>
                  {camera === "phone" ? "Phone preview" : "Camera off"}
                </span>
              )}
            </div>
            <small>
              {describeCameraInventory({
                mobile,
                permission,
                devices,
                active,
                settings: trackSettings,
                trackLabel,
                fallbackFacing: camera,
              })}
            </small>
            <p role="status">{message}</p>
          </>
        )}
        {!rows.length && task !== "observe" && (
          <label>
            Video source
            <select
              disabled={complete}
              value={camera}
              onChange={(e) => change(e.target.value as Camera)}
            >
              <option value="user">Front camera / webcam</option>
              <option value="environment">Rear camera</option>
              <option value="phone">Scan QR with phone</option>
              <option value="manual">Manual observation</option>
            </select>
          </label>
        )}
        {camera !== "manual" &&
          camera !== "phone" &&
          devices.some((d) => d.deviceId) && (
            <label>
              Detected camera
              <select
                disabled={complete}
                value={deviceId}
                onChange={(e) => {
                  const id = e.target.value;
                  setDeviceId(id);
                  if (id) {
                    const label =
                      devices.find((d) => d.deviceId === id)?.label || "";
                    const inferred = inferFacingFromLabel(label);
                    if (inferred) choose(inferred);
                  }
                  if (active) say("Switching camera…");
                }}
              >
                <option value="">
                  Auto ({camera === "environment" ? "rear" : "front"} preferred)
                </option>
                {devices
                  .filter((d) => d.deviceId)
                  .map((d, i) => (
                    <option key={d.deviceId} value={d.deviceId}>
                      {d.label || `Camera ${i + 1}`}
                    </option>
                  ))}
              </select>
            </label>
          )}
        {camera === "phone" && (
          <Pair
            api={api}
            onStream={(s) => {
              if (!s) {
                running.current = false;
                pause(false);
                show("Waiting");
                say("Camera interrupted. Recheck framing before restarting.");
              }
              connect(s);
              start(!!s);
            }}
          />
        )}
        {camera !== "manual" && (
          <div className="row">
            {camera !== "phone" && !complete && (
              <button
                type="button"
                className="ghost"
                onClick={switchLocalCamera}
              >
                <SwitchCamera size={17} aria-hidden /> Switch camera
              </button>
            )}
            {!active && camera === "phone" && stream && (
              <button
                onClick={() => {
                  pause(false);
                  start(true);
                }}
              >
                Retry phone tracking
              </button>
            )}
            {!active && camera !== "phone" && (
              <button
                onClick={() => {
                  say("Starting camera…");
                  start(true);
                }}
              >
                Start camera
              </button>
            )}
            {active && !complete && (
              <>
                <button
                  className="ghost"
                  onClick={() =>
                    video.current?.parentElement
                      ?.requestFullscreen?.()
                      .catch(() => say("Fullscreen unavailable"))
                  }
                >
                  Fullscreen
                </button>
                <button onClick={() => pause(!paused)}>
                  {paused ? "Resume" : "Pause"}
                </button>
                <button
                  className="ghost"
                  onClick={() => {
                    reset(retry + 1);
                    show("Ready");
                  }}
                >
                  Retry
                </button>
                {task === "posture" && (
                  <button
                    disabled={paused || message !== "Full body visible"}
                    onClick={() => {
                      if (
                        stats.current.valid >= 4 &&
                        stats.current.valid >= stats.current.frames * 0.85 &&
                        stats.current.seconds > 0 &&
                        stats.current.tilt !== undefined
                      )
                        advance("completed");
                      else say("Hold still for more samples");
                    }}
                  >
                    Capture angle
                  </button>
                )}
              </>
            )}
          </div>
        )}
      </div>
      <div className="sg-box">
        <small>
          Step {rows.length + 1} of {steps.length} · {paused ? "Paused" : phase}
        </small>
        <progress
          aria-label="Completed actions"
          value={rows.length + Number(complete)}
          max={steps.length}
        />
        <h2 aria-live="polite">{library[task][0]}</h2>
        {task !== "observe" && demo(task)}
        <p>{library[task][1]}</p>
        <ol>
          {steps.map((t, n) => (
            <li key={t} aria-current={n === rows.length ? "step" : undefined}>
              {library[t][0]} ·{" "}
              {rows[n]?.outcome || (n === rows.length ? "Current" : "Waiting")}
            </li>
          ))}
        </ol>
        {!complete && (
          <details open={camera === "manual"}>
            <summary>Manual observation or skip</summary>
            <label>
              Observation or reason
              <textarea
                maxLength={500}
                value={note}
                onChange={(e) => write(e.target.value)}
              />
            </label>
            <div className="row">
              {(task === "observe"
                ? (["manual"] as const)
                : (["manual", "skipped", "unreliable"] as const)
              ).map((o) => (
                <button
                  className="ghost"
                  key={o}
                  disabled={!note.trim()}
                  onClick={() => advance(o)}
                >
                  {o === "manual"
                    ? "Record observation"
                    : o === "skipped"
                      ? "Skip"
                      : "Unreliable"}
                </button>
              ))}
            </div>
          </details>
        )}
      </div>
    </div>
  );
}
