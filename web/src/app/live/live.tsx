"use client";
import AnimatedSelect from "@/components/AnimatedSelect";

import { useEffectEvent, useEffect, useState, useRef } from "react";
import { preference } from "../preferences";
import { monitor, type Reading } from "../workspace/detector";
import { client, demo } from "../workspace/api";
import {
  Maximize,
  CircleCheck,
  Circle,
  CircleDot,
  ListChecks,
  Minimize,
  PanelRight,
  Settings2,
  Focus,
  SwitchCamera,
} from "lucide-react";
import type { Stage } from "../workspace/detector";
import { draw } from "../workspace/skeleton";
import Research from "../../components/pose/research";
import CameraStage from "../../components/camera/stage";
import { Checks, Signals } from "../../components/camera/measurements";
import { Inspector, Metrics, deg } from "../../components/pose/inspector";
import { reliable } from "../../components/pose/geometry";
import "./studio.css";
import {
  Counter,
  achieved,
  progress,
  tasks,
  modes,
  source,
  posture,
  signal,
  interpret,
  type Task,
  type Mode,
  type Trial,
} from "./engine";
import Report, { compare } from "./report";

const tools = [
  "framing",
  "tracking",
  "angles",
  "protocol",
  "privacy",
  "results",
  "comparison",
  "unsupported",
] as const;
type Tool = (typeof tools)[number];
const degrees = (n?: number) => (n === undefined ? "—" : n + "°");
function explain(
  tool: Tool,
  r: Reading | undefined,
  rows: Trial[],
  task: Task,
) {
  if (tool === "results")
    return rows.length
      ? tasks[rows[0].task][0] +
          " · " +
          interpret(rows[0]) +
          " Usable samples: " +
          rows[0].coverage +
          "%."
      : "No completed trial yet. Start a timed action after checking the camera.";
  if (tool === "comparison")
    return (
      compare(rows) ||
      "Complete left and right seated marches in Parkinson’s follow-up for an equal-duration comparison."
    );
  if (tool === "protocol")
    return (
      "Choose an action and confirm supervision. " +
      tasks[task][1] +
      " Begin at the tone. For the separate three-metre TUG use New assessment in the clinical workspace."
    );
  if (tool === "privacy")
    return "This preview uses video only. No camera frames are saved or sent to the assistant. Questions go to local Ollama. Stop the camera before leaving.";
  if (tool === "unsupported")
    return "I can help with framing, tracking, joint angles and assessment setup. I cannot diagnose a condition or predict a fall.";
  if (!r) return "Start the camera to check live measurements.";
  if (tool === "angles")
    return (
      "Left knee " +
      degrees(r.left) +
      ", right knee " +
      degrees(r.right) +
      ", trunk tilt " +
      degrees(r.tilt) +
      ". These are projected angles. A dash means the required joints are not reliably visible."
    );
  if (tool === "tracking")
    return (
      r.visible +
      " of 33 landmarks are in frame above the visibility threshold. Full-body coverage is " +
      r.coverage +
      "% over " +
      r.frames +
      " analysed frames. This measures visibility, not accuracy."
    );
  return r.advice;
}
export default function Studio({ assistant }: { assistant: boolean }) {
  const video = useRef<HTMLVideoElement>(null),
    canvas = useRef<HTMLCanvasElement>(null);
  const [active, start] = useState(false),
    [mirror, flip] = useState(true),
    [reading, show] = useState<Reading>(),
    [error, fail] = useState(""),
    [tool, choose] = useState<Tool>("framing"),
    [agent, label] = useState(""),
    [busy, wait] = useState(false);
  const [mode, setMode] = useState<Mode>("Mobility review"),
    [task, pick] = useState<Task>("chair"),
    [seconds, duration] = useState(20),
    [target, goal] = useState(5),
    [consent, confirm] = useState(false),
    [rows, change] = useState<Trial[]>([]),
    [remaining, tick] = useState<number>(),
    [count, tally] = useState(0),
    [audioMuted, setAudioMuted] = useState(false);
  const rowsRef = useRef<Trial[]>([]);
  useEffect(() => {
    rowsRef.current = rows;
  }, [rows]);
  const run = useRef<{
    counter: Counter;
    begin: number;
    mode: Mode;
    seconds: number;
    target: number;
  } | null>(null);
  const sound = useRef<AudioContext | null>(null);
  const timed = remaining !== undefined,
    cdc = mode === "CDC chair stand";
  function tone(at: number) {
    const ctx = sound.current;
    if (!ctx) return;
    const oscillator = ctx.createOscillator(),
      gain = ctx.createGain();
    gain.gain.value = 0.08;
    oscillator.frequency.value = 730;
    oscillator.connect(gain);
    gain.connect(ctx.destination);
    oscillator.start(at);
    oscillator.stop(at + 0.22);
  }
  function finish(interrupted: boolean) {
    const trial = run.current;
    if (!trial) return;
    run.current = null;
    const row = trial.counter.finish(
      trial.mode,
      trial.seconds,
      trial.target,
      interrupted,
    );
    const nextRows = [row, ...rowsRef.current];
    rowsRef.current = nextRows;
    change(nextRows);
    if (achieved(row)) {
      const { next } = progress(row.mode, row.task, nextRows);
      if (next) pick(next);
      confirm(false);
      visit("Actions");
      expand(false);
    }
    tick(undefined);
    tally(0);
    if (interrupted) {
      void sound.current?.close();
      sound.current = null;
    } else if (sound.current) tone(sound.current.currentTime);
  }
  const [state, phase] = useState<Stage>("IDLE"),
    [device, switchTo] = useState("user"),
    [devices, list] = useState<MediaDeviceInfo[]>([]),
    [speed, speedTo] = useState(15),
    [view, display] = useState("Skeleton"),
    [labels, setLabels] = useState(false),
    [guide, setGuide] = useState(false),
    [selected, select] = useState(25),
    [tab, visit] = useState("Actions"),
    [focus, expand] = useState(false),
    [full, setFull] = useState(false),
    [options, configure] = useState(false),
    [generation, reset] = useState(0),
    [spoken, speak] = useState(""),
    [samples, series] = useState<Reading[]>([]);
  const root = useRef<HTMLDivElement>(null);
  const render = useEffectEvent((r: Reading, trail: Reading[]) => {
    draw(canvas.current!, r.points, {
      mode: view,
      mirror,
      labels,
      guide,
      selected: tab === "Joints" ? selected : undefined,
      trail: trail.slice(-35).map((f) => f.points),
    });
  });
  useEffect(() => {
    const fullChange = () => setFull(!!document.fullscreenElement);
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        expand(false);
        configure(false);
      }
    };
    document.addEventListener("fullscreenchange", fullChange);
    document.addEventListener("keydown", key);
    queueMicrotask(() => {
      flip(localStorage["sg.mirror"] !== "off");
      setLabels(localStorage["sg.labels"] === "on");
      setGuide(localStorage["sg.guide"] === "on");

      display(preference("overlay"));
    });
    return () => {
      document.removeEventListener("fullscreenchange", fullChange);
      document.removeEventListener("keydown", key);
    };
  }, []);
  useEffect(() => {
    queueMicrotask(() => {
      expand(false);
      visit(assistant ? "Assistant" : preference("panel"));
    });
  }, [assistant]);
  function clear() {
    show(undefined);
    series([]);
    speak("");
    fail("");
    reset((n) => n + 1);
  }
  function toggleCamera() {
    finish(true);
    clear();
    phase(active ? "STOPPED" : "REQUESTING_PERMISSION");
    start(!active);
  }
  const endTrial = useEffectEvent(finish);
  useEffect(() => {
    if (!active) return;
    function stop() {
      endTrial(true);
      start(false);
      show(undefined);
    }
    const history: Reading[] = [];
    let lastUI = -Infinity;
    const release = monitor(
      video.current!,
      canvas.current!,
      false,
      (r) => {
        if (history.length && history.at(-1)?.width !== r.width)
          history.length = 0;
        history.push(r);
        if (history.length > 120) history.shift();
        if (r.ms - lastUI > 180) {
          lastUI = r.ms;
          show(r);
          series([...history]);
          phase(r.status === "Full body visible" ? "TRACKING" : "DEGRADED");
        }
        const trial = run.current;
        if (!trial) return;
        const elapsed = (performance.now() - trial.begin) / 1000;
        if (elapsed < 0 || elapsed >= trial.seconds) return;
        trial.counter.feed(elapsed, r);
        tally(trial.counter.hits.length);
      },
      (m) => {
        fail(m);
        phase("ERROR");
        series([]);
        stop();
      },
      {
        device,
        speed,
        state: phase,
        onDevices: list,
        render: (r) => render(r, history),
      },
    );
    const clock = setInterval(() => {
      const trial = run.current;
      if (!trial) return;
      const left = trial.seconds - (performance.now() - trial.begin) / 1000;
      if (left <= 0) endTrial(false);
      else tick(Math.ceil(left));
    }, 70);
    function hide() {
      if (document.hidden) {
        phase("PAUSED");
        series([]);
        stop();
      }
    }
    document.addEventListener("visibilitychange", hide);
    return () => {
      clearInterval(clock);
      document.removeEventListener("visibilitychange", hide);
      release();
      void sound.current?.close();
      sound.current = null;
    };
  }, [active, device, speed, generation]);
  function scrollToReport() {
    if (document.fullscreenElement) void document.exitFullscreen();
    const reduce =
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
      document.documentElement.classList.contains("reduce");
    document
      .getElementById("results")
      ?.scrollIntoView({ behavior: reduce ? "auto" : "smooth" });
  }
  function begin() {
    try {
      const ctx = sound.current ?? new AudioContext();
      sound.current = ctx;
      setAudioMuted(false);
      void ctx
        .resume()
        .then(() => {
          if (ctx.state === "running") tone(ctx.currentTime + 3);
          else setAudioMuted(true);
        })
        .catch(() => setAudioMuted(true));
      run.current = {
        counter: new Counter(task, !cdc),
        begin: performance.now() + 3000,
        mode,
        seconds,
        target,
      };
      tick(seconds + 3);
      if (window.innerWidth < 801)
        video.current?.scrollIntoView({ block: "center" });
      fail("");
    } catch {
      setAudioMuted(true);
      run.current = {
        counter: new Counter(task, !cdc),
        begin: performance.now() + 3000,
        mode,
        seconds,
        target,
      };
      tick(seconds + 3);
    }
  }
  const ready = reading && signal(task, reading) !== undefined;

  const { plan, completed, next } = progress(mode, task, rows);
  const latest = rows.find((row) => row.mode === mode && row.task === task);

  const r = reading;
  const feet = [27, 28, 29, 30, 31, 32].every((i) => reliable(r?.points[i]));
  const stats = {
    Landmarks: r ? r.visible + " / 33" : undefined,
    Inference: r?.rate ? r.rate + " fps" : undefined,
    "Body coverage": r ? r.coverage + "%" : undefined,
    Lighting: r ? (r.light >= 35 ? "Adequate" : "Low") : undefined,
    "Preview time": r ? (r.ms / 1000).toFixed(1) + " s" : undefined,
    "Left knee": deg(r?.left),
    "Right knee": deg(r?.right),
    "Trunk tilt": deg(r?.tilt),
  };
  return (
    <section className="studio">
      <div className={"desk no-print" + (focus ? " focused" : "")} ref={root}>
        <div className="studio-head">
          <div>
            <small>MediaPipe / Pose Full</small>
            <h1>Live detection</h1>
          </div>
          <div className="row">
            <button
              className="ghost"
              onClick={() => {
                expand(false);
                visit("Actions");
              }}
            >
              Timed actions
            </button>
            <button
              className="ghost"
              aria-pressed={focus}
              onClick={() => expand(!focus)}
            >
              <Focus size={17} />
              {focus ? "Show panel" : "Focus mode"}
            </button>
            <button
              className="ghost"
              aria-label={full ? "Exit fullscreen" : "Fullscreen"}
              onClick={async () => {
                try {
                  if (full) await document.exitFullscreen();
                  else await root.current!.requestFullscreen();
                } catch {
                  expand(true);
                  fail("Fullscreen unavailable. Focus mode enabled.");
                }
              }}
            >
              {full ? <Minimize /> : <Maximize />}
            </button>
          </div>
        </div>
        {!focus && (
          <dl className="session-stats">
            {Object.entries({
              "Session progress": completed.size + " / " + plan.length,
              "Visible landmarks": stats.Landmarks,
              "Tracking rate": stats.Inference,
              "Full-body coverage": stats["Body coverage"],
              "Preview time": stats["Preview time"],
            }).map(([title, value]) => (
              <div key={title}>
                <dt>{title}</dt>
                <dd>{value ?? "—"}</dd>
              </div>
            ))}
          </dl>
        )}
        <div className={focus ? "workbench" : "workbench guided"}>
          {!focus && (
            <aside className="plan-rail" aria-label="Action checklist">
              <small>
                <ListChecks size={17} /> Session plan
              </small>
              <label>
                Assessment mode
                <AnimatedSelect
                  disabled={timed}
                  value={mode}
                  onChange={(e) => {
                    const m = e.target.value as Mode;
                    visit("Actions");
                    setMode(m);
                    pick(modes[m][0]);
                    duration(m === "CDC chair stand" ? 30 : 20);
                    confirm(false);
                  }}
                >
                  {Object.keys(modes).map((m) => (
                    <option key={m}>{m}</option>
                  ))}
                </AnimatedSelect>
              </label>

              <div className="plan-total">
                <strong>Actions</strong>
                <span>
                  {completed.size} / {plan.length} done
                </span>
              </div>
              <progress value={completed.size} max={plan.length} />
              {plan.map((id, i) => {
                const done = completed.has(id);
                const Icon = done
                  ? CircleCheck
                  : id === task
                    ? CircleDot
                    : Circle;
                const result = rows.find(
                  (row) =>
                    row.mode === mode && row.task === id && achieved(row),
                );
                return (
                  <button
                    className="plan-item"
                    key={id}
                    disabled={timed}
                    aria-pressed={id === task}
                    onClick={() => {
                      visit("Actions");
                      pick(id);
                      confirm(false);
                    }}
                  >
                    <Icon size={19} aria-hidden />
                    <span>
                      {tasks[id][0]}
                      <em>
                        {done
                          ? "Completed · " + result?.hits.length + " reps"
                          : id === task
                            ? timed
                              ? "Tracking"
                              : "Selected"
                            : "Step " + (i + 1)}
                      </em>
                    </span>
                  </button>
                );
              })}
              <p>
                Example plan only. Use movements approved by the supervising
                clinician. Checks show detected activity, not a diagnosis.
              </p>
              {rows.length > 0 && (
                <button
                  type="button"
                  className="ghost report-jump"
                  onClick={scrollToReport}
                >
                  Session report ({rows.length})
                </button>
              )}
            </aside>
          )}
          <div className="feed">
            <div className="feedline">
              <b role="status">{state.replaceAll("_", " ")}</b>
              <span>
                {timed
                  ? remaining > seconds
                    ? "Get ready · " + (remaining - seconds)
                    : tasks[task][0] +
                      " · " +
                      remaining +
                      " s · " +
                      count +
                      " reps"
                  : r
                    ? posture(task, r)
                    : "Local preview"}
              </span>
              {rows.length > 0 && (
                <button
                  type="button"
                  className="ghost report-jump"
                  onClick={scrollToReport}
                >
                  Report ({rows.length}) ↓
                </button>
              )}
            </div>
            <CameraStage
              video={video}
              canvas={canvas}
              r={r}
              active={active}
              mirror={mirror}
              privacy={view === "Skeleton only"}
              error={error}
              enable={toggleCamera}
              onJoint={(id) => {
                select(id);
                expand(false);
                visit("Joints");
              }}
            />
            <div className="guidance" aria-live="polite">
              {r ? (
                <>
                  <strong>{r.status}</strong> ·{" "}
                  {r.status === "Full body visible"
                    ? tab === "Actions"
                      ? tasks[task][1]
                      : "Select a joint in the image or open Joints to inspect it."
                    : r.advice}
                </>
              ) : active ? (
                "Waiting for the camera and Pose Full model."
              ) : (
                "Local video only · Microphone off · No recording"
              )}
            </div>
            <div className="dock">
              <button className={active ? "stop" : ""} onClick={toggleCamera}>
                {active ? "Stop camera" : "Start camera"}
              </button>
              <AnimatedSelect
                value={view}
                aria-label="Display mode"
                onChange={(e) => display(e.target.value)}
              >
                {[
                  "Original",
                  "Skeleton",
                  "Skeleton only",
                  "Angles",
                  "Trails",
                ].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </AnimatedSelect>
              <button
                className="ghost"
                aria-pressed={mirror}
                onClick={() => flip(!mirror)}
              >
                Mirror
              </button>
              <button
                className="ghost"
                disabled={timed}
                aria-label="Switch camera"
                title="Switch camera"
                onClick={() => {
                  const usable = devices.filter((d) => d.deviceId);
                  const current = (
                    video.current?.srcObject as MediaStream | null
                  )
                    ?.getVideoTracks()[0]
                    ?.getSettings().deviceId;
                  const idx = usable.findIndex((d) => d.deviceId === current);
                  const next =
                    usable.length > 1
                      ? usable[(idx + 1) % usable.length].deviceId
                      : device === "user"
                        ? "environment"
                        : "user";
                  switchTo(next);
                  clear();
                }}
              >
                <SwitchCamera size={18} />
              </button>
              <button
                className="ghost"
                aria-expanded={options}
                aria-label="Camera settings"
                onClick={() => configure(!options)}
              >
                <Settings2 size={18} />
              </button>
              <button
                className="ghost"
                aria-label="Toggle measurement panel"
                onClick={() => expand(!focus)}
              >
                <PanelRight size={18} />
              </button>
              {timed && (
                <button className="stop" onClick={() => finish(true)}>
                  Stop timer
                </button>
              )}
            </div>
            {options && (
              <div className="setup">
                <label>
                  Camera
                  <AnimatedSelect
                    disabled={timed}
                    value={device}
                    onChange={(e) => {
                      switchTo(e.target.value);
                      clear();
                    }}
                  >
                    <option value="user">Front preferred</option>
                    <option value="environment">Rear preferred</option>
                    {devices
                      .filter((d) => d.deviceId)
                      .map((d, i) => (
                        <option key={d.deviceId} value={d.deviceId}>
                          {d.label || "Camera " + (i + 1)}
                        </option>
                      ))}
                  </AnimatedSelect>
                </label>
                <label>
                  Frame limit
                  <AnimatedSelect
                    value={speed}
                    disabled={timed}
                    onChange={(e) => {
                      speedTo(+e.target.value);
                      clear();
                    }}
                  >
                    {[10, 15, 24, 30].map((n) => (
                      <option key={n}>{n}</option>
                    ))}
                  </AnimatedSelect>
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={labels}
                    onChange={() => setLabels(!labels)}
                  />
                  Joint labels
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={guide}
                    onChange={() => setGuide(!guide)}
                  />
                  Framing guide
                </label>
                <button className="ghost" disabled={timed} onClick={clear}>
                  Reset measurements
                </button>
                <button
                  className="ghost"
                  disabled={timed}
                  onClick={() => {
                    clear();
                    setGuide(true);
                    visit("Overview");
                    expand(false);
                  }}
                >
                  Recalibrate
                </button>
              </div>
            )}
            {error && <p role="alert">{error}</p>}
          </div>
          {!focus && (
            <aside className="monitor" aria-label="Live tools">
              <div className="tabstrip">
                {[
                  "Overview",
                  "Joints",
                  "Movement",
                  "Quality",
                  "Actions",
                  "Assistant",
                ].map((t) => (
                  <button
                    key={t}
                    aria-pressed={tab === t}
                    onClick={() => visit(t)}
                  >
                    {t}
                  </button>
                ))}
              </div>
              <div key={tab} className="tool-content">
                {tab === "Overview" && (
                  <>
                    <h2>Live measurements</h2>
                    <Metrics items={stats} />
                    <p>
                      Unavailable values need a visible joint or more samples.
                    </p>
                    <Checks
                      key={generation}
                      r={r}
                      connected={
                        !!r ||
                        state === "INITIALISING_CAMERA" ||
                        state === "LOADING_MODEL" ||
                        state === "CALIBRATING"
                      }
                      ready={!!r || state === "CALIBRATING"}
                    />
                    <button
                      className="ghost"
                      onClick={() =>
                        speak(
                          Object.entries(stats)
                            .map(([k, v]) => k + " " + (v ?? "unavailable"))
                            .join(", "),
                        )
                      }
                    >
                      Read measurements
                    </button>
                    <span className="sr-only" role="status">
                      {spoken}
                    </span>
                  </>
                )}
                {tab === "Joints" && (
                  <Inspector
                    key={generation}
                    samples={samples}
                    selected={selected}
                    select={select}
                  />
                )}
                {(tab === "Movement" || tab === "Quality") && (
                  <>
                    <h2>
                      {tab === "Quality" ? "Tracking quality" : "Movement"}
                    </h2>
                    <Signals samples={samples} quality={tab === "Quality"} />
                    {tab === "Movement" && !timed && (
                      <Research samples={samples} />
                    )}
                  </>
                )}
                {tab === "Actions" && (
                  <div className="controls">
                    <div className="action-title">
                      <small>
                        {completed.size === plan.length
                          ? "Plan complete"
                          : timed
                            ? "In progress"
                            : "Current test"}
                      </small>
                      <h2>{tasks[task][0]}</h2>
                      <p>{tasks[task][1]}</p>
                      {!timed && latest && !achieved(latest) && (
                        <p role="status" className="trial-feedback">
                          {latest.issue ||
                            (cdc
                              ? "Manual review needed"
                              : latest.hits.length +
                                " of " +
                                latest.target +
                                " reps recorded")}
                        </p>
                      )}
                      <div className="action-count">
                        <strong>
                          {timed
                            ? count
                            : latest && !latest.issue
                              ? latest.hits.length
                              : 0}{" "}
                          <span>reps</span>
                        </strong>
                        <span>
                          {timed
                            ? remaining > seconds
                              ? "Get ready"
                              : remaining + " s left"
                            : ready
                              ? "In frame"
                              : active
                                ? "Check framing"
                                : "Camera off"}
                        </span>
                      </div>
                    </div>
                    {audioMuted && (
                      <p role="status" className="trial-feedback">
                        Audio cue unavailable or muted; follow the visual countdown.
                      </p>
                    )}
                    <fieldset disabled={timed}>
                      {mode === "Parkinson’s follow-up" && (
                        <p>
                          For established care plans only. Use a stable chair.
                          Compare sides at the same duration. This is an
                          observational exercise, not a validated Parkinson’s
                          scale.
                        </p>
                      )}
                      {cdc && (
                        <p>
                          Use a straight-backed 17-inch chair without arms, flat
                          feet, crossed arms against the chest and hands on
                          opposite shoulders. Stand beside the participant. Say
                          Go at the tone and time independently. Stop if arm
                          support is needed and record zero manually.{" "}
                          <a className="accent" href={source}>
                            CDC instructions
                          </a>
                        </p>
                      )}
                      <div className="fields">
                        <label>
                          Seconds
                          <input
                            type="number"
                            min={5}
                            max={120}
                            disabled={cdc}
                            value={seconds || ""}
                            onChange={(e) => duration(+e.target.value)}
                          />
                        </label>
                        {!cdc && (
                          <label>
                            Target reps
                            <input
                              type="number"
                              min={1}
                              max={100}
                              value={target || ""}
                              onChange={(e) => goal(+e.target.value)}
                            />
                          </label>
                        )}
                      </div>
                      <label>
                        <input
                          type="checkbox"
                          checked={consent}
                          onChange={(e) => confirm(e.target.checked)}
                        />
                        Consent and supervision confirmed
                      </label>
                    </fieldset>
                    {timed ? (
                      <button className="stop" onClick={() => finish(true)}>
                        Stop trial
                      </button>
                    ) : (
                      <button
                        disabled={
                          !ready ||
                          !consent ||
                          !Number.isInteger(seconds) ||
                          seconds < 5 ||
                          seconds > 120 ||
                          (!cdc &&
                            (!Number.isInteger(target) ||
                              target < 1 ||
                              target > 100))
                        }
                        onClick={begin}
                      >
                        Start timed action
                      </button>
                    )}
                    <div className="upcoming" aria-live="polite">
                      {next ? (
                        <>
                          <small>Up next</small>
                          <strong>{tasks[next][0]}</strong>
                        </>
                      ) : completed.size === plan.length ? (
                        "All actions complete"
                      ) : cdc ? (
                        "Verify the manual count in the report."
                      ) : (
                        "Final action"
                      )}
                    </div>
                    <p>
                      Start at the tone after 3 seconds. Stop if help is needed.
                    </p>
                    {!cdc && (
                      <p>
                        Complete each movement and return to the starting
                        position. The checklist updates when the timer ends.
                      </p>
                    )}
                    {rows[0]?.mode === mode && !timed && (
                      <p role="status">
                        {tasks[rows[0].task][0]} · {interpret(rows[0])}
                      </p>
                    )}
                  </div>
                )}
                {tab === "Assistant" && (
                  <div id="assistant">
                    <h2>Local assistant</h2>
                    {[
                      "Are both feet visible?",
                      "How well am I being tracked?",
                      "What are the current knee angles?",
                      "Why is tracking unreliable?",
                      "How do I position the camera?",
                      "Explain this movement phase.",
                      "What does this measurement mean?",
                    ].map((q, i) => (
                      <button
                        className="ghost prompt"
                        key={q}
                        onClick={() => {
                          choose(
                            i === 1
                              ? "tracking"
                              : i === 2
                                ? "angles"
                                : "framing",
                          );
                          label(
                            i === 0
                              ? !r
                                ? "Waiting for video"
                                : feet
                                  ? "Both heels, ankles and toes are visible."
                                  : "Move the camera back to include both feet."
                              : i === 5
                                ? r
                                  ? tasks[task][0] +
                                    " · " +
                                    posture(task, r) +
                                    ". " +
                                    tasks[task][1]
                                  : "Waiting for video"
                                : i === 6
                                  ? "Coverage measures usable frames, not clinical accuracy."
                                  : "Local check",
                          );
                        }}
                      >
                        {q}
                      </button>
                    ))}{" "}
                    <div className="row">
                      {tools.slice(0, 7).map((t) => (
                        <button
                          key={t}
                          className={
                            tool === t ? "capitalize" : "ghost capitalize"
                          }
                          onClick={() => {
                            choose(t);
                            label("");
                          }}
                        >
                          {t}
                        </button>
                      ))}
                    </div>
                    {demo ? (
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          const question = String(
                            new FormData(e.currentTarget).get("question"),
                          ).trim();
                          if (!question) return;
                          wait(true);
                          try {
                            const result = await client("")<{
                              tool: Tool;
                              model: string;
                            }>("/coach", "POST", { question });
                            choose(result.tool);
                            label(result.model + " · " + result.tool);
                          } catch (err) {
                            choose("framing");
                            label("Offline · " + String(err));
                          } finally {
                            wait(false);
                          }
                        }}
                      >
                        <label>
                          Ask about this session
                          <input
                            required
                            maxLength={240}
                            name="question"
                            placeholder="How well am I being tracked?"
                          />
                        </label>
                        <button disabled={busy}>
                          {busy ? "Checking…" : "Ask local AI"}
                        </button>
                      </form>
                    ) : (
                      <p>
                        Local AI offline in hosted mode. Choose a question above
                        for on-device guidance.
                      </p>
                    )}{" "}
                    <p role="status" className="accent">
                      {agent}
                    </p>
                    {tool !== "framing" || agent ? (
                      <p>{explain(tool, reading, rows, task)}</p>
                    ) : null}
                    <p>
                      Ask about your last trial, tracking or side comparison.
                      Leave out personal information.
                    </p>
                  </div>
                )}
              </div>
            </aside>
          )}
        </div>
      </div>
      {rows.length > 0 && (
        <Report
          timed={timed}
          rows={rows}
          change={change}
          clear={() => {
            if (!run.current) {
              rowsRef.current = [];
              change([]);
              pick(modes[mode][0]);
              confirm(false);
            }
          }}
        />
      )}
    </section>
  );
}
