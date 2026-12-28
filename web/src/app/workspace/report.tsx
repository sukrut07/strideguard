"use client";
import { useEffect, useRef, useState } from "react";
import {
  LineChart,
  Line,
  Tooltip,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from "recharts";
import type { Requester, Visit, Frame } from "./api";
import { draw } from "./skeleton";
type Props = {
  api: Requester;
  id: string;
  previous: Visit[];
  changed: () => void;
};
export default function Report({ api, id, previous, changed }: Props) {
  const [visit, V] = useState<Visit>(),
    [error, E] = useState(""),
    [saved, S] = useState(false);
  const path = "/visits/" + id;
  useEffect(() => {
    let active = true,
      timer: number;
    async function load() {
      try {
        const v = await api<Visit>(path);
        if (!active) return;
        V(v);
        if (["queued", "processing"].includes(v.status))
          timer = window.setTimeout(load, 2000);
      } catch (e) {
        if (active) E(String(e));
      }
    }
    void load();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [api, path]);
  if (!visit?.result)
    return (
      <p role="status">
        {error || "Processing recording… " + (visit?.status || "")}
      </p>
    );
  const { metrics, reason, events, frames, summary } = visit.result;
  const past = previous.find(
    (v) => v.created_at < visit.created_at && v.reviewed && v.metrics,
  );
  return (
    <>
      <small>
        StrideGuard · {summary ? "MediaPipe Pose Full" : "Timed Up and Go"} ·{" "}
        {new Date(visit.created_at).toLocaleString()}
      </small>
      <h2>Clinician overview</h2>
      {summary && (
        <>
          <p>
            Demo recording · Squat movement. No timed walk was recorded, so TUG
            duration and fall-risk screening are unavailable.
          </p>
          <div className="cards">
            <div className="panel">
              <small>33 landmarks detected</small>
              <h2>
                {summary.detected} / {summary.samples}
              </h2>
              sampled frames
            </div>
            <div className="panel">
              <small>Mean knee angle range</small>
              <h2>
                {summary.low.toFixed(1)}° – {summary.high.toFixed(1)}°
              </h2>
              left and right averaged
            </div>
            <div className="panel">
              <small>Peak trunk tilt</small>
              <h2>{summary.tilt.toFixed(1)}°</h2>from image vertical
            </div>
          </div>
          <p>
            Angles were measurable in {summary.usable} samples. These are
            two-dimensional projections. Check the highlighted frames for camera
            perspective and joint visibility.
          </p>
        </>
      )}
      {reason && (
        <div className="panel">
          <b>Measurement unavailable · {visit.status}</b>
          <p>{reason}</p>
          <p>No screening result. Check the evidence before repeating.</p>
        </div>
      )}
      {metrics && (
        <>
          <p>
            {visit.reviewed
              ? "Reviewed"
              : "Provisional · Verify timing against stopwatch and recording"}
          </p>
          {visit.screen !== undefined && (
            <div className="panel">
              <b>
                {visit.screen
                  ? "At or above 12 seconds · review fall risk"
                  : "Below 12 seconds · falls remain possible"}
              </b>
              <p>
                CDC STEADI older-adult screening only. This is not a diagnosis.
              </p>
            </div>
          )}
          {past && (
            <p>
              Compared with the reviewed visit on{" "}
              {new Date(past.created_at).toLocaleDateString()}
            </p>
          )}
          <div className="cards">
            {Object.entries(metrics).map(([key, value]) => (
              <div className="panel" key={key}>
                <small>{key}</small>
                <h2>{value}</h2>
                {past?.metrics?.[key] !== undefined && (
                  <span>
                    Previously {past.metrics[key]} · Δ{" "}
                    {(value - past.metrics[key]).toFixed(2)}
                  </span>
                )}
              </div>
            ))}
          </div>
          <p>
            Standing was detected {metrics["Cue to standing (s)"]} s after Go.
            The participant spent {metrics["Turn zone (s)"]} s near the turn
            line. Check for pauses or assistance in these intervals. Measures
            without sufficient evidence are omitted.
          </p>
        </>
      )}
      {frames?.length ? (
        <Replay api={api} path={path} frames={frames} events={events} />
      ) : null}
      <form
        className="no-print"
        onChange={() => S(false)}
        onSubmit={async (e) => {
          e.preventDefault();
          const d = new FormData(e.currentTarget);
          try {
            V(
              await api<Visit>(path, "PATCH", {
                notes: d.get("notes"),
                reviewed: d.has("reviewed"),
              }),
            );
            S(true);
            changed();
            E("");
          } catch (e) {
            E(String(e));
          }
        }}
      >
        <label>
          Clinician observations
          <textarea
            name="notes"
            maxLength={5000}
            rows={4}
            defaultValue={visit.notes}
          />
        </label>
        {metrics && (
          <label>
            <input
              name="reviewed"
              type="checkbox"
              defaultChecked={visit.reviewed}
            />
            I verified the protocol, Go cue, seat contact, phases and
            independent stopwatch timing.
          </label>
        )}
        <div className="row">
          <button>Save review</button>
          <button
            type="button"
            className="ghost"
            onClick={() => window.print()}
          >
            Print / Save PDF
          </button>
          {saved && <span role="status">Review saved</span>}
        </div>
        <p role="alert">{error}</p>
      </form>
      <h3>Saved clinical notes</h3>
      <p className="whitespace-pre-wrap">{visit.notes || "No notes saved."}</p>
      <p>
        Research estimates · Validate independently. Provide supervision
        throughout testing.
      </p>
    </>
  );
}
function Replay({
  api,
  path,
  frames,
  events,
}: {
  api: Requester;
  path: string;
  frames: Frame[];
  events?: Record<string, number>;
}) {
  const v = useRef<HTMLVideoElement>(null),
    canvas = useRef<HTMLCanvasElement>(null);
  const [index, I] = useState(0),
    [error, E] = useState("");
  useEffect(() => {
    let url = "",
      active = true,
      raf = 0;
    const video = v.current!,
      c = canvas.current!;
    api<Blob>(path + "/video")
      .then((b) => {
        if (active) {
          url = URL.createObjectURL(b);
          video.src = url;
        }
      })
      .catch((e) => E(String(e)));
    let last = -1;
    function sync() {
      if (video.videoWidth && last !== video.currentTime) {
        last = video.currentTime;
        const i = frames.findIndex((f) => f.t >= last);
        const n =
          i < 0
            ? frames.length - 1
            : i > 0 && last - frames[i - 1].t < frames[i].t - last
              ? i - 1
              : i;
        I(n);
        c.width = video.videoWidth;
        c.height = video.videoHeight;
        draw(c, last > frames.at(-1)!.t + 0.1 ? undefined : frames[n].points);
      }
      raf = requestAnimationFrame(sync);
    }
    sync();
    return () => {
      active = false;
      cancelAnimationFrame(raf);
      URL.revokeObjectURL(url);
    };
  }, [api, path, frames]);
  function seek(t: number) {
    v.current!.pause();
    v.current!.currentTime = t;
  }
  const frame = frames[index];
  return (
    <>
      <h3>Timestamped evidence</h3>
      <p className="hidden print:block">
        {Object.entries(events || {})
          .map(([label, t]) => label + " " + t.toFixed(2) + " s")
          .join(" · ")}
      </p>
      <div className="row">
        {Object.entries(events || {}).map(([name, t]) => (
          <button
            className="ghost print:inline"
            key={name}
            onClick={() => seek(t)}
          >
            {name} · {t.toFixed(2)} s
          </button>
        ))}
      </div>
      <div className="cards">
        <div className="no-print">
          <div className="relative">
            <video
              ref={v}
              playsInline
              controls
              onError={() =>
                E("Playback unavailable. Try an H.264 MP4 recording.")
              }
            />
            <canvas
              ref={canvas}
              className="absolute inset-0 w-full h-full pointer-events-none"
            />
          </div>
          <label>
            Sample {index + 1} / {frames.length} · {frame.t.toFixed(3)} s
            <input
              type="range"
              min={0}
              max={frames.length - 1}
              value={index}
              onChange={(e) => seek(frames[+e.target.value].t)}
            />
          </label>
          <div className="row">
            <button
              className="ghost"
              disabled={!index}
              onClick={() => seek(frames[index - 1].t)}
            >
              Previous frame
            </button>
            <button
              className="ghost"
              disabled={index === frames.length - 1}
              onClick={() => seek(frames[index + 1].t)}
            >
              Next frame
            </button>
          </div>
          <p>{error}</p>
        </div>
        <div className="panel">
          <small>Projected angles · degrees / seconds</small>
          <ResponsiveContainer width="100%" height={235}>
            <LineChart data={frames}>
              <XAxis
                dataKey="t"
                type="number"
                domain={["dataMin", "dataMax"]}
              />
              <YAxis width={40} />
              <Tooltip contentStyle={{ background: "var(--card)" }} />
              <Line
                name="Knee"
                dataKey="knee"
                stroke="#19b999"
                dot={false}
                isAnimationActive={false}
              />
              <Line
                name="Trunk"
                dataKey="tilt"
                stroke="#dd9841"
                dot={false}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
          <p>
            Knee {frame.knee ?? "—"}° · Trunk {frame.tilt ?? "—"}°
          </p>
          {frame.points ? (
            <details>
              <summary>
                Landmark visibility · {frame.points.length} points
              </summary>
              <p>
                {frame.points
                  .map((p, i) => i + ": " + Math.round(p[3] * 100) + "%")
                  .join(" · ")}
              </p>
            </details>
          ) : (
            <p>Tracking unavailable at this sample</p>
          )}
        </div>
      </div>
    </>
  );
}
