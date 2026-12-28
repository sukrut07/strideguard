"use client";
import Link from "next/link";
import { useEffectEvent, useEffect, useState, useRef } from "react";
import { monitor, type Reading } from "../workspace/detector";
import { client, demo } from "../workspace/api";
import { Camera, ScanLine } from "lucide-react";
import {
  Counter,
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
      " Begin at the tone. For the separate three-metre TUG use New assessment in the doctor dashboard."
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
export default function Live() {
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
    [count, tally] = useState(0);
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
    change((old) => [row, ...old]);
    tick(undefined);
    tally(0);
    if (interrupted) {
      void sound.current?.close();
      sound.current = null;
    } else if (sound.current) tone(sound.current.currentTime);
  }
  const endTrial = useEffectEvent(finish);
  useEffect(() => {
    if (!active) return;
    function stop() {
      endTrial(true);
      start(false);
      show(undefined);
    }
    const release = monitor(
      video.current!,
      canvas.current!,
      false,
      (r) => {
        show(r);
        const trial = run.current;
        if (!trial) return;
        const elapsed = (performance.now() - trial.begin) / 1000;
        if (elapsed < 0 || elapsed >= trial.seconds) return;
        trial.counter.feed(elapsed, r);
        tally(trial.counter.hits.length);
      },
      (m) => {
        fail(m);
        stop();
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
      if (document.hidden) stop();
    }
    document.addEventListener("visibilitychange", hide);
    return () => {
      clearInterval(clock);
      document.removeEventListener("visibilitychange", hide);
      release();
      void sound.current?.close();
      sound.current = null;
    };
  }, [active]);
  function begin() {
    try {
      const ctx = sound.current ?? new AudioContext();
      sound.current = ctx;
      void ctx.resume();
      tone(ctx.currentTime + 3);
      run.current = {
        counter: new Counter(task),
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
      fail("Audio unavailable. Enable browser audio before starting.");
    }
  }
  const ready = reading && signal(task, reading) !== undefined;
  if (!demo) return <Link href="/workspace">Return to workspace</Link>;
  return (
    <section className="studio">
      <div className="no-print">
        <div className="row">
          <small className="mr-auto">Clinical workspace / 01</small>
          <a href="#assistant" className="accent">
            Ask about a trial ↓
          </a>
        </div>
        <h2>Live movement assessment</h2>
        <div className="live-grid">
          <aside className="panel controls">
            <small>01 / Action plan</small>
            <fieldset disabled={timed}>
              <label>
                Assessment mode
                <select
                  value={mode}
                  onChange={(e) => {
                    const m = e.target.value as Mode;
                    setMode(m);
                    pick(modes[m][0]);
                    duration(m === "CDC chair stand" ? 30 : 20);
                    confirm(false);
                  }}
                >
                  {Object.keys(modes).map((m) => (
                    <option key={m}>{m}</option>
                  ))}
                </select>
              </label>
              {modes[mode].map((id, i) => (
                <button
                  key={id}
                  aria-pressed={id === task}
                  className="task"
                  onClick={() => pick(id)}
                >
                  <span>0{i + 1}</span>
                  {tasks[id][0]}
                  <b>
                    {rows.some(
                      (t) => t.mode === mode && t.task === id && !t.issue,
                    )
                      ? "✓"
                      : "→"}
                  </b>
                </button>
              ))}
              <p>{tasks[task][1]}</p>
              {mode === "Parkinson’s follow-up" && (
                <p>
                  For established care plans only. Use a stable chair. Compare
                  sides at the same duration. This is an observational exercise,
                  not a validated Parkinson’s scale.
                </p>
              )}
              {cdc && (
                <p>
                  Use a straight-backed 17-inch chair without arms, flat feet,
                  crossed arms against the chest and hands on opposite
                  shoulders. Stand beside the participant. Say Go at the tone
                  and time independently. Stop if arm support is needed and
                  record zero manually.{" "}
                  <a className="accent" href={source}>
                    CDC instructions ↗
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
                    (!Number.isInteger(target) || target < 1 || target > 100))
                }
                onClick={begin}
              >
                Start timed action
              </button>
            )}
            {reading && !ready && (
              <p role="status">
                {reading.status === "Full body visible"
                  ? "Include both wrists in the frame."
                  : reading.advice}
              </p>
            )}
            <p>
              Three-second countdown. Begin at the tone. Stop if assistance is
              needed.
            </p>
            {rows.length > 0 && (
              <a className="accent" href="#results">
                Review session ({rows.length}) ↓
              </a>
            )}
          </aside>
          <div className="instrument">
            <div className="row">
              <small className="mr-auto">
                02 / Pose Full · {active ? "Camera enabled" : "Standby"}
              </small>
              <button
                className="ghost"
                onClick={() => {
                  finish(true);
                  fail("");
                  show(undefined);
                  start(!active);
                }}
              >
                <Camera size={17} />
                {active ? "Stop camera" : "Start camera"}
              </button>
            </div>
            <div className="scope">
              <div style={{ transform: mirror ? "scaleX(-1)" : "" }}>
                <video ref={video} muted playsInline />
                <canvas
                  ref={canvas}
                  className="absolute inset-0 w-full h-full pointer-events-none"
                />
              </div>
              {!active && (
                <div className="reticle">
                  <ScanLine size={64} />
                  <b>Camera off</b>
                  <span>Video stays in this browser · No audio capture</span>
                </div>
              )}
              {timed && (
                <div className="countdown">
                  {remaining > seconds
                    ? "Ready · " + (remaining - seconds)
                    : remaining + "s · " + count + " reps"}
                </div>
              )}
              <div className="hud">
                {reading ? posture(task, reading) : "Awaiting pose"} ·{" "}
                {reading?.visible ?? 0}/33 points
              </div>
            </div>
            <div className="row">
              <strong className="mr-auto" aria-live="polite">
                {timed
                  ? remaining > seconds
                    ? "Get ready · " + (remaining - seconds)
                    : tasks[task][0] +
                      " · " +
                      remaining +
                      "s · " +
                      count +
                      " reps"
                  : reading?.status ||
                    (active ? "Loading model…" : "Enable camera to begin")}
              </strong>
              <label>
                <input
                  type="checkbox"
                  checked={mirror}
                  onChange={() => flip(!mirror)}
                />
                Mirror
              </label>
            </div>
            {timed && (
              <progress
                className="w-full"
                max={seconds}
                value={Math.max(0, seconds - remaining)}
              />
            )}
            {error && <p role="alert">{error}</p>}
            <div className="measure">
              {[
                ["Left knee", degrees(reading?.left)],
                ["Right knee", degrees(reading?.right)],
                ["Trunk tilt", degrees(reading?.tilt)],
                ["Detection", reading?.rate ? reading.rate + " fps" : "—"],
              ].map(([k, v]) => (
                <div key={k}>
                  <span>{k}</span>
                  <b>{v}</b>
                </div>
              ))}
            </div>
            <p>
              {reading?.status === "Full body visible"
                ? tasks[task][1]
                : reading?.advice ||
                  "Fit the entire body in the frame with a fixed, level camera."}
            </p>
            {rows[0] && !timed && (
              <div className="resultstrip">
                <b>{tasks[rows[0].task][0]}</b>
                <p>{interpret(rows[0])}</p>
                <a href="#results">View report ↓</a>
              </div>
            )}
          </div>
        </div>
        <div id="assistant" className="panel assistantbox">
          <small>03 / Local assessment assistant</small>
          <hr />
          <div className="row">
            {tools.slice(0, 7).map((t) => (
              <button
                key={t}
                className={tool === t ? "capitalize" : "ghost capitalize"}
                onClick={() => {
                  choose(t);
                  label("");
                }}
              >
                {t}
              </button>
            ))}
          </div>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const question = String(
                new FormData(e.currentTarget).get("question"),
              ).trim();
              if (!question) return;
              wait(true);
              try {
                const result = await client("")<{ tool: Tool; model: string }>(
                  "/coach",
                  "POST",
                  { question },
                );
                choose(result.tool);
                label(result.model + " · " + result.tool);
              } catch (err) {
                label(String(err));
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
          <p role="status" className="accent">
            {agent}
          </p>
          {tool !== "framing" || agent ? (
            <p>{explain(tool, reading, rows, task)}</p>
          ) : null}
          <p>
            Ask about your last trial, tracking or side comparison. Leave out
            personal information.
          </p>
        </div>
      </div>
      {rows.length > 0 && (
        <Report rows={rows} change={change} clear={() => change([])} />
      )}
    </section>
  );
}
