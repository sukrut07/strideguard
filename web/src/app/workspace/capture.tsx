"use client";
import { SwitchCamera } from "lucide-react";
import { Manual, Conditions, context } from "./mobility";
import { useRef, useEffect, useState } from "react";
import { cloud, type Requester, type Visit } from "./api";
import {
  describeCameraInventory,
  inferFacingFromLabel,
  isMobileDevice,
  nextCameraDevice,
  useCameraDevices,
} from "./devices";
import { monitor, type Reading } from "./detector";

const MAX_FILE_BYTES = 104_857_600;
const DIRECT_STORAGE_THRESHOLD_BYTES = 3_500_000;

type Props = { api: Requester; patient: string; done: (v: Visit) => void };
export default function Capture(props: Props) {
  const [consent, set] = useState(false);
  return consent ? (
    <Recorder {...props} />
  ) : (
    <>
      <Manual {...props} />
      <form
        className="panel"
        onSubmit={(e) => {
          e.preventDefault();
          set(true);
        }}
      >
        <small>1 / 5 · Recording consent</small>
        <h3>Before you begin</h3>
        <p>
          Explain video and audio capture, pose processing, server storage and
          clinical review. Records remain until deleted. Use the patient history
          screen or visit report to erase the record. Use only test recordings
          in the open local demo. Stop if consent is withdrawn.
        </p>
        <label>
          <input type="checkbox" required />
          The participant consents to assessment, video processing and private
          recording retention.
        </label>
        <label>
          <input type="checkbox" required />I will supervise this TUG and have
          confirmed suitability after checking current pain, fatigue,
          assistance, footwear and mobility changes. If unsuitable, use the
          manual form to defer.
        </label>
        <button>Choose assessment</button>
      </form>
    </>
  );
}

function Recorder({ api, patient, done }: Props) {
  const [ready, setReady] = useState(false);
  const [choice, C] = useState(false),
    [file, F] = useState<File>(),
    [preview, U] = useState(""),
    [live, L] = useState(false),
    [recording, R] = useState(false),
    [status, S] = useState(""),
    [advice, help] = useState(""),
    [error, E] = useState(""),
    [busy, B] = useState(false),
    [chair, A] = useState(0.2),
    [line, D] = useState(0.8),
    [cue, Q] = useState(""),
    [mirror, M] = useState(false),
    [idemKey, setIdemKey] = useState(""),
    [device, setDevice] = useState("user"),
    [trackSettings, setTrackSettings] = useState<MediaTrackSettings>(),
    [trackLabel, setTrackLabel] = useState(""),
    [latestReading, setLatestReading] = useState<Reading>();
  const { mobile, permission, devices, setDevices, refresh } = useCameraDevices();
  const video = useRef<HTMLVideoElement>(null),
    overlay = useRef<HTMLCanvasElement>(null),
    rec = useRef<MediaRecorder | null>(null),
    activeTrack = useRef<MediaStreamTrack | undefined>(undefined),
    manualDevice = useRef(false),
    manualMirror = useRef(false),
    timer = useRef(0),
    cueFallbackTimer = useRef(0);

  useEffect(() => {
    if (isMobileDevice() && !manualDevice.current) {
      queueMicrotask(() => setDevice("environment"));
    }
  }, []);

  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    queueMicrotask(() => U(url));
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => {
    if (!live) return;
    const stop = monitor(
      video.current!,
      overlay.current!,
      true,
      (r) => {
        S(r.status);
        help(r.advice);
        setLatestReading(r);
      },
      (message) => {
        const recorder = rec.current;
        if (recorder) {
          recorder.onstop = null;
          recorder.ondataavailable = null;
          if (recorder.state !== "inactive") recorder.stop();
          window.speechSynthesis?.cancel();
        }
        activeTrack.current = undefined;
        setTrackSettings(undefined);
        setTrackLabel("");
        setLatestReading(undefined);
        E(message);
        L(false);
        R(false);
        refresh();
      },
      {
        device,
        onDevices: (list) => {
          setDevices(list);
          refresh();
        },
        onTrack(track) {
          activeTrack.current = track;
          const settings = track.getSettings?.();
          setTrackSettings(settings);
          setTrackLabel(track.label || "");
          if (!manualMirror.current) {
            const facing =
              settings?.facingMode ??
              (device === "user" || device === "environment"
                ? device
                : inferFacingFromLabel(track.label || ""));
            if (facing) M(facing === "user");
          }
        },
        quality: { maxGapMs: 500, maxJump: 0.18, maxShoulderSpan: 0.14 },
      },
    );
    const timeout = timer;
    const cueTimer = cueFallbackTimer;
    return () => {
      activeTrack.current = undefined;
      clearTimeout(timeout.current);
      clearTimeout(cueTimer.current);
      stop();
    };
  }, [live, device, setDevices, refresh]);

  function applyDevice(next: string) {
    manualDevice.current = true;
    setDevice(next);
    if (!manualMirror.current) {
      const label = devices.find((d) => d.deviceId === next)?.label || "";
      const facing =
        next === "user" || next === "environment"
          ? next
          : inferFacingFromLabel(label);
      if (facing) M(facing === "user");
    }
    if (live) S("Switching camera…");
  }

  function switchCamera() {
    if (recording || busy) return;
    const current = activeTrack.current?.getSettings?.() ?? trackSettings;
    applyDevice(
      nextCameraDevice({
        active: live,
        selected: device,
        currentFacing: current?.facingMode,
        currentLabel: activeTrack.current?.label,
        currentDeviceId: current?.deviceId,
        devices,
      }),
    );
  }

  function record() {
    setReady(false);
    try {
      if (!window.MediaRecorder || !window.speechSynthesis)
        throw Error("Recording or speech unavailable. Upload a clip instead.");
      const parts: Blob[] = [];
      const r = (rec.current = new MediaRecorder(
        video.current!.srcObject as MediaStream,
      ));
      r.ondataavailable = (e) => parts.push(e.data);
      r.onstop = () => {
        L(false);
        R(false);
        M(false);
        const f = new File(
          parts,
          "assessment." + (r.mimeType.includes("mp4") ? "mp4" : "webm"),
          { type: r.mimeType.split(";")[0] },
        );
        F(f);
        setIdemKey(crypto.randomUUID());
      };
      r.start();
      R(true);
      const start = performance.now();
      timer.current = window.setTimeout(() => {
        let marked = false;
        const markCue = () => {
          if (marked) return;
          marked = true;
          Q(((performance.now() - start) / 1000).toFixed(2));
        };
        const word = new SpeechSynthesisUtterance("Go");
        word.lang = "en-US";
        word.onstart = markCue;
        word.onerror = () => {
          markCue();
          E("Audio cue unavailable; verify Go timestamp from playback.");
        };
        speechSynthesis.speak(word);
        cueFallbackTimer.current = window.setTimeout(markCue, 750);
        timer.current = window.setTimeout(() => {
          if (r.state === "recording") r.stop();
        }, 87000);
      }, 1800);
    } catch (e) {
      E(e instanceof Error ? e.message : String(e));
    }
  }

  if (!choice)
    return (
      <div className="panel">
        <small>2 / 5 · Assessment selection</small>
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
        if (!file || busy) return;
        if (file.size > MAX_FILE_BYTES) {
          E("Maximum 100 MiB upload size exceeded.");
          return;
        }
        if (Math.abs(chair - line) < 0.3) {
          E("Path must span at least 30% of image width.");
          return;
        }
        const cueNum = Number(cue);
        if (!Number.isFinite(cueNum) || cueNum < 0.4 || cueNum >= 90) {
          E("Go timestamp must be between 0.4 and 90 seconds.");
          return;
        }
        B(true);
        E("");
        const data = new FormData(e.currentTarget),
          setupPayload = {
            consent: true,
            older: Number(data.get("age")) >= 65,
            context: { ...context(data), consent: true },
            measured: data.has("measured"),
            supervised: data.has("supervised"),
            chair,
            line,
            cue: cueNum,
          };
        const key = idemKey || crypto.randomUUID();
        if (!idemKey) setIdemKey(key);
        try {
          if (file.size > DIRECT_STORAGE_THRESHOLD_BYTES) {
            const ticket = await api<{
              mode: "signed" | "multipart";
              upload_id: string;
              path?: string;
              token?: string;
              signed_url?: string;
            }>("/patients/" + patient + "/upload-url", "POST");
            if (ticket.mode === "signed" && ticket.path && ticket.token) {
              if (cloud) {
                const uploaded = await cloud.storage
                  .from("recordings")
                  .uploadToSignedUrl(ticket.path, ticket.token, file, {
                    contentType: file.type || "application/octet-stream",
                  });
                if (uploaded.error) {
                  throw new Error(
                    "Direct recording upload failed. Check connection and retry.",
                  );
                }
              } else if (ticket.signed_url) {
                const put = await fetch(ticket.signed_url, {
                  method: "PUT",
                  headers: {
                    "content-type": file.type || "application/octet-stream",
                  },
                  body: file,
                });
                if (!put.ok) throw new Error("Recording upload failed.");
              }
              done(
                await api<Visit>(
                  "/patients/" + patient + "/visits/from-storage",
                  "POST",
                  {
                    upload_id: ticket.upload_id,
                    mime: file.type || "video/mp4",
                    setup: setupPayload,
                  },
                  { "Idempotency-Key": key },
                ),
              );
              return;
            }
          }
          const body = new FormData();
          body.set("file", file);
          body.set("setup", JSON.stringify(setupPayload));
          done(
            await api<Visit>("/patients/" + patient + "/visits", "POST", body, {
              "Idempotency-Key": key,
            }),
          );
        } catch (err) {
          E(err instanceof Error ? err.message : String(err));
        } finally {
          B(false);
        }
      }}
    >
      <small>
        {busy
          ? "5 / 5 · Sending for analysis"
          : file
            ? "4 / 5 · Verify recording"
            : "3 / 5 · Camera and course setup"}
      </small>
      <progress
        aria-label="Assessment progress"
        max={5}
        value={busy ? 5 : file ? 4 : 3}
      />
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
          <small>
            {describeCameraInventory({
              mobile,
              permission,
              devices,
              active: live,
              settings: trackSettings,
              trackLabel,
              fallbackFacing: device,
            })}
          </small>
          <div className="row">
            <label>
              Camera source
              <select
                disabled={recording || busy}
                value={device}
                onChange={(e) => applyDevice(e.target.value)}
              >
                <option value="environment">Rear camera (preferred)</option>
                <option value="user">Front camera / selfie</option>
                {devices
                  .filter((d) => d.deviceId)
                  .map((d, i) => (
                    <option key={d.deviceId} value={d.deviceId}>
                      {d.label || `Camera ${i + 1}`}
                    </option>
                  ))}
              </select>
            </label>
            <button
              type="button"
              className="ghost"
              disabled={recording || busy}
              onClick={switchCamera}
            >
              <SwitchCamera size={17} aria-hidden /> Switch camera
            </button>
          </div>
          {!live && (
            <>
              <button
                type="button"
                onClick={() => {
                  F(undefined);
                  U("");
                  Q("");
                  E("");
                  setIdemKey("");
                  S("Loading camera and model…");
                  setReady(false);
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
                    const selectedFile = e.target.files?.[0];
                    F(selectedFile);
                    Q("");
                    setIdemKey(crypto.randomUUID());
                    if (selectedFile && selectedFile.size > MAX_FILE_BYTES) {
                      E("Maximum 100 MiB upload size exceeded.");
                    } else {
                      E("");
                    }
                  }}
                />
              </label>
            </>
          )}
          {live && (
            <>
              <p role="status">{status}</p>
              <p>{advice}</p>
              <label>
                <input
                  type="checkbox"
                  checked={mirror}
                  onChange={() => {
                    manualMirror.current = true;
                    M(!mirror);
                  }}
                />
                Mirror preview only
              </label>
              {recording ? (
                <button
                  type="button"
                  onClick={() => {
                    clearTimeout(timer.current);
                    clearTimeout(cueFallbackTimer.current);
                    rec.current?.stop();
                  }}
                >
                  Stop recording
                </button>
              ) : (
                <div className="row">
                  <label>
                    <input
                      type="checkbox"
                      checked={ready}
                      onChange={(e) => setReady(e.target.checked)}
                    />
                    I confirmed the protocol, view of required joints and safe
                    supervision for this attempt.
                  </label>
                  <button
                    type="button"
                    disabled={!ready || status !== "Full body visible"}
                    onClick={record}
                  >
                    Record and cue
                  </button>
                  <button
                    type="button"
                    className="ghost"
                    onClick={() => {
                      manualMirror.current = false;
                      activeTrack.current = undefined;
                      setTrackSettings(undefined);
                      setTrackLabel("");
                      setLatestReading(undefined);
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
              className="w-full max-h-[64svh] object-contain"
              src={preview || undefined}
              onError={() => {
                if (!live && preview)
                  E("Browser cannot play this clip. Convert to H.264 MP4.");
              }}
            />
            <canvas
              className="absolute inset-0 w-full h-full object-contain pointer-events-none"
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
          {live && latestReading && (
            <small>
              {latestReading.status} · {latestReading.visible}/33 joints ·{" "}
              {latestReading.rate} fps ·{" "}
              {latestReading.light >= 35 ? "Light OK" : "Low light"} —{" "}
              {latestReading.advice}
            </small>
          )}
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
              max="89.99"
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
          <Conditions video />
          <button disabled={!file || busy || live}>
            {busy ? "Uploading…" : "Analyse recording"}
          </button>
        </div>
      </div>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
