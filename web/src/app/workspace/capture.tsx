"use client";
import { useRef, useEffect, useState } from "react";
import type { Requester, Visit } from "./api";
import { draw } from "./skeleton";
type Props = { api: Requester; patient: string; done: (v: Visit) => void };
export default function Capture(props: Props) {
  const [consent, set] = useState(false);
  return consent ? (
    <Recorder {...props} />
  ) : (
    <form
      className="panel"
      onSubmit={(e) => {
        e.preventDefault();
        set(true);
      }}
    >
      <small>Recording consent</small>
      <h3>Before you begin</h3>
      <p>
        Explain video and audio capture, pose processing, private storage and
        clinical review. Records remain until deleted. Use the patient history
        screen to erase the record. Stop if consent is withdrawn.
      </p>
      <label>
        <input type="checkbox" required />
        The participant has given informed consent.
      </label>
      <button>Choose assessment</button>
    </form>
  );
}
function Recorder({ api, patient, done }: Props) {
  const [choice, C] = useState(false),
    [file, F] = useState<File>(),
    [preview, U] = useState(""),
    [live, L] = useState(false),
    [recording, R] = useState(false),
    [status, S] = useState(""),
    [error, E] = useState(""),
    [busy, B] = useState(false),
    [chair, A] = useState(0.2),
    [line, D] = useState(0.8),
    [cue, Q] = useState(""),
    [mirror, M] = useState(false);
  const video = useRef<HTMLVideoElement>(null),
    overlay = useRef<HTMLCanvasElement>(null),
    rec = useRef<MediaRecorder | null>(null),
    timer = useRef(0);
  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    queueMicrotask(() => U(url));
    return () => URL.revokeObjectURL(url);
  }, [file]);
  useEffect(() => {
    if (!live) return;
    let active = true,
      stream: MediaStream | undefined,
      frame = 0;
    const v = video.current!,
      canvas = overlay.current!;
    let model: import("@mediapipe/tasks-vision").PoseLandmarker | undefined;
    async function start() {
      try {
        if (
          !navigator.mediaDevices ||
          !window.MediaRecorder ||
          !window.speechSynthesis
        )
          throw Error("Use a supported HTTPS browser or upload a recording.");
        stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 } },
          audio: true,
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        v.srcObject = stream;
        await v.play();
        const { FilesetResolver, PoseLandmarker } =
          await import("@mediapipe/tasks-vision");
        model = await PoseLandmarker.createFromOptions(
          await FilesetResolver.forVisionTasks("/vision"),
          {
            baseOptions: { modelAssetPath: "/vision/pose.task" },
            runningMode: "VIDEO",
            numPoses: 2,
          },
        );
        if (!active) {
          model.close();
          return;
        }
        canvas.width = v.videoWidth;
        canvas.height = v.videoHeight;
        const probe = document.createElement("canvas");
        probe.width = 32;
        probe.height = 20;
        const ctx = probe.getContext("2d")!;
        let last = 0;
        function detect(now: number) {
          if (!active) return;
          if (now - last > 100 && v.readyState >= 2) {
            last = now;
            ctx.drawImage(v, 0, 0, 32, 20);
            const data = ctx.getImageData(0, 0, 32, 20).data;
            const light =
              data.reduce((a, b, i) => (i % 4 === 3 ? a : a + b), 0) / 1920;
            const poses = model!.detectForVideo(v, now).landmarks;
            const points = poses[0]?.map((p) => [p.x, p.y, p.z, p.visibility]);
            draw(canvas, points);
            S(
              light < 35
                ? "Increase lighting"
                : poses.length > 1
                  ? "Multiple people visible"
                  : !points
                    ? "No participant detected"
                    : [0, 11, 12, 23, 24, 25, 26, 27, 28].some(
                          (i) =>
                            points[i][3] < 0.55 ||
                            points[i][1] > 0.98 ||
                            points[i][1] < 0.02,
                        )
                      ? "Show the full body including both feet"
                      : "Full body visible",
            );
          }
          frame = requestAnimationFrame(detect);
        }
        detect(performance.now());
      } catch (e) {
        if (active) {
          E(
            "Camera or model unavailable. Check camera and microphone access. " +
              String(e),
          );
          L(false);
        }
      }
    }
    void start();
    return () => {
      active = false;
      cancelAnimationFrame(frame);
      clearTimeout(timer.current);
      stream?.getTracks().forEach((t) => t.stop());
      model?.close();
      v.srcObject = null;
      draw(canvas);
    };
  }, [live]);
  function record() {
    try {
      const parts: Blob[] = [];
      const r = (rec.current = new MediaRecorder(
        video.current!.srcObject as MediaStream,
      ));
      r.ondataavailable = (e) => parts.push(e.data);
      r.onstop = () => {
        L(false);
        R(false);
        M(false);
        F(
          new File(
            parts,
            "assessment." + (r.mimeType.includes("mp4") ? "mp4" : "webm"),
            { type: r.mimeType.split(";")[0] },
          ),
        );
      };
      r.start();
      R(true);
      const start = performance.now();
      timer.current = window.setTimeout(() => {
        const word = new SpeechSynthesisUtterance("Go");
        word.lang = "en-US";
        word.onstart = () => Q(((performance.now() - start) / 1000).toFixed(2));
        word.onerror = () => E("Cue unavailable. Repeat with a spoken Go.");
        speechSynthesis.speak(word);
        timer.current = window.setTimeout(() => {
          if (r.state === "recording") r.stop();
        }, 87000);
      }, 1800);
    } catch (e) {
      E(String(e));
    }
  }
  if (!choice)
    return (
      <div className="panel">
        <small>Assessment selection</small>
        <h3>Timed Up and Go</h3>
        <p>
          Supervised chair rise, three-metre walk, turn, return and sitting.
        </p>
        <button onClick={() => C(true)}>Set up TUG</button>
      </div>
    );
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (!file) return;
        B(true);
        E("");
        const data = new FormData(e.currentTarget),
          body = new FormData();
        body.set("file", file);
        body.set(
          "setup",
          JSON.stringify({
            consent: true,
            older: data.has("older"),
            measured: data.has("measured"),
            supervised: data.has("supervised"),
            chair,
            line,
            cue: Number(cue),
          }),
        );
        try {
          done(
            await api<Visit>("/patients/" + patient + "/visits", "POST", body),
          );
        } catch (e) {
          E(String(e));
        } finally {
          B(false);
        }
      }}
    >
      <h3>Calibrate the three-metre course</h3>
      <p>
        Use a standard armchair, regular shoes and the usual walking aid. Fix
        the camera side-on and level. Stay beside the participant for safety.
        Stop if assistance is needed. Keep the participant clearly
        distinguishable. Multiple detected bodies invalidate analysis.
      </p>
      <p>
        Start seated. On “Go”, stand, walk normally to the line, turn, return
        and sit back down. Time independently with a stopwatch. Keep still for
        two seconds before and after. Live capture uses the microphone and
        speaks Go automatically.
      </p>
      <div className="cards">
        <div className="panel">
          {!live && (
            <>
              <button
                type="button"
                onClick={() => {
                  F(undefined);
                  U("");
                  Q("");
                  E("");
                  S("Loading camera and model…");
                  L(true);
                }}
              >
                Enable camera
              </button>
              <label>
                Or upload MP4, WebM or MOV · 100 MiB / 90 s
                <input
                  type="file"
                  accept="video/mp4,video/webm,video/quicktime"
                  onChange={(e) => {
                    F(e.target.files?.[0]);
                    Q("");
                    E("");
                  }}
                />
              </label>
            </>
          )}
          {live && (
            <>
              <p role="status">{status}</p>
              <label>
                <input
                  type="checkbox"
                  checked={mirror}
                  onChange={() => M(!mirror)}
                />
                Mirror preview only
              </label>
              {recording ? (
                <button
                  type="button"
                  onClick={() => {
                    clearTimeout(timer.current);
                    rec.current?.stop();
                  }}
                >
                  Stop recording
                </button>
              ) : (
                <div className="row">
                  <button
                    type="button"
                    disabled={status !== "Full body visible"}
                    onClick={record}
                  >
                    Record and cue
                  </button>
                  <button
                    type="button"
                    className="ghost"
                    onClick={() => {
                      L(false);
                      M(false);
                    }}
                  >
                    Cancel
                  </button>
                </div>
              )}
            </>
          )}
          <div
            className="relative"
            style={{ transform: mirror ? "scaleX(-1)" : "" }}
          >
            <video
              ref={video}
              muted={live}
              playsInline
              controls={!live}
              src={preview || undefined}
              onError={() => {
                if (!live && preview)
                  E("Browser cannot play this clip. Convert to H.264 MP4.");
              }}
            />
            <canvas
              className="absolute inset-0 w-full h-full pointer-events-none"
              ref={overlay}
            />
            {[chair, line].map((x, i) => (
              <div
                key={i}
                style={{
                  left: x * 100 + "%",
                  borderColor: i ? "#ffce70" : "#59e6c6",
                }}
                className="absolute top-0 h-4/5 border-l-2 pointer-events-none"
              />
            ))}
          </div>
        </div>
        <div className="panel">
          <p>
            Align teal with the seated hip and gold with the measured turn line.
            Use at least 30% of the frame width.
          </p>
          <label>
            Chair · {Math.round(chair * 100)}%
            <input
              type="range"
              min="0"
              max="1"
              step=".005"
              value={chair}
              onChange={(e) => A(+e.target.value)}
            />
          </label>
          <label>
            Line · {Math.round(line * 100)}%
            <input
              type="range"
              min="0"
              max="1"
              step=".005"
              value={line}
              onChange={(e) => D(+e.target.value)}
            />
          </label>
          <label>
            Go timestamp in seconds · check audio
            <input
              required
              type="number"
              min=".4"
              step=".001"
              value={cue}
              onChange={(e) => Q(e.target.value)}
            />
          </label>
          {file && (
            <button
              type="button"
              className="ghost"
              onClick={() => Q(video.current!.currentTime.toFixed(3))}
            >
              Use playback position
            </button>
          )}
          <label>
            <input type="checkbox" required name="measured" />
            Measured 3 m and verified markers
          </label>
          <label>
            <input type="checkbox" required name="supervised" />
            Supervised and verified Go
          </label>
          <label>
            <input type="checkbox" name="older" />
            Older adult · eligible for CDC screening
          </label>
          <button disabled={!file || busy || live}>
            {busy ? "Uploading…" : "Analyse recording"}
          </button>
        </div>
      </div>
      <p role="alert">{error}</p>
    </form>
  );
}
