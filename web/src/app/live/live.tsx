"use client";
import Link from "next/link";
import { useEffect, useState, useRef } from "react";
import { monitor, type Reading } from "../workspace/detector";
import { client, demo } from "../workspace/api";
import { Camera, ScanLine } from "lucide-react";

const tools = [
  "framing",
  "tracking",
  "angles",
  "protocol",
  "privacy",
  "unsupported",
] as const;
type Tool = (typeof tools)[number];
const degrees = (n?: number) => (n === undefined ? "—" : n + "°");
function explain(tool: Tool, r?: Reading) {
  if (tool === "protocol")
    return "Open the doctor dashboard, select a test patient and choose New assessment. Confirm consent, measure the 3 m course and select Set up TUG. Keep a supervisor beside the participant. This preview does not run a timed assessment.";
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
  useEffect(() => {
    if (!active) return;
    const stop = () => {
      start(false);
      show(undefined);
    };
    const release = monitor(
      video.current!,
      canvas.current!,
      false,
      show,
      (m) => {
        fail(m);
        stop();
      },
    );
    function hidden() {
      if (document.hidden) stop();
    }
    document.addEventListener("visibilitychange", hidden);
    return () => {
      document.removeEventListener("visibilitychange", hidden);
      release();
    };
  }, [active]);
  if (!demo) return <Link href="/workspace">Return to workspace</Link>;
  return (
    <section>
      <div className="row">
        <small className="mr-auto">MediaPipe Pose Full · Local preview</small>
        <Link className="ghost btn" href="/workspace">
          Doctor dashboard →
        </Link>
      </div>
      <h2>Live pose detector</h2>
      <p>
        Use with consent. This preview keeps frames in your browser and leaves
        the microphone off.
      </p>
      <div className="live-grid">
        <div>
          <div
            className="relative overflow-hidden rounded-2xl bg-black"
            style={{ transform: mirror ? "scaleX(-1)" : "" }}
          >
            <video
              ref={video}
              playsInline
              muted
              style={{ minHeight: active ? 0 : 300 }}
            />
            <canvas
              ref={canvas}
              className="absolute inset-0 w-full h-full pointer-events-none"
            />
            {!active && (
              <ScanLine
                className="absolute top-1/2 left-1/2 -translate-1/2 accent"
                size={72}
              />
            )}
          </div>
          <div className="row my-3">
            <button
              onClick={() => {
                fail("");
                show(undefined);
                start(!active);
              }}
            >
              <Camera size={18} />
              {active ? "Stop camera" : "Start camera"}
            </button>
            <label>
              <input
                type="checkbox"
                checked={mirror}
                onChange={() => flip(!mirror)}
              />
              Mirror preview
            </label>
          </div>
          {error && <p role="alert">{error}</p>}
          <div className="panel">
            <small>Live measurements</small>
            {Object.entries({
              "Left knee": degrees(reading?.left),
              "Right knee": degrees(reading?.right),
              "Trunk tilt": degrees(reading?.tilt),
              "Visible points": reading ? reading.visible + " / 33" : "—",
              "Detection rate": reading?.rate ? reading.rate + " fps" : "—",
            }).map(([k, v]) => (
              <div className="row justify-between mt-2" key={k}>
                {k}
                <b>{v}</b>
              </div>
            ))}
          </div>
        </div>
        <div className="panel">
          <small>Camera assistant</small>
          <h3 role="status">
            {reading?.status || (active ? "Starting detector…" : "Camera off")}
          </h3>
          <p>
            {reading?.advice ||
              "Position the camera side-on, with head and feet in view."}
          </p>
          <hr />
          <div className="row">
            {tools.slice(0, 5).map((t) => (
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
          {tool !== "framing" || agent ? <p>{explain(tool, reading)}</p> : null}
          <p className="text-sm">
            Use setup questions only. Leave out personal information.
          </p>
        </div>
      </div>
    </section>
  );
}
