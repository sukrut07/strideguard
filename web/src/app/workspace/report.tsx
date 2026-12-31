"use client";
import { Book, result } from "../live/book";
import { tasks } from "../live/engine";
import { Summary } from "./guided";
import { Findings } from "./mobility";
import ReviewAssistant from "./review-assistant";
import { preference } from "../preferences";
import { KneeGrid } from "../../components/camera/knee-grid";
import AnimatedSelect from "@/components/AnimatedSelect";
import { CoverageRing } from "../movement-charts";
import { projected, reliable } from "../../components/pose/geometry";
import { useMemo, useEffect, useRef, useState } from "react";
import {
  CartesianGrid,
  ReferenceLine,
  LineChart,
  Line,
  Tooltip,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from "recharts";
import { apiBase, type Requester, type Visit, type Frame } from "./api";
import { draw } from "./skeleton";

type Props = {
  api: Requester;
  id: string;
  previous: Visit[];
  changed: () => void;
  deleted?: () => void;
};

export default function Report({ api, id, changed, deleted, previous }: Props) {
  const [visit, V] = useState<Visit>(),
    [error, E] = useState(""),
    [saved, S] = useState(false),
    [saving, setSaving] = useState(false),
    [actionBusy, setActionBusy] = useState(false),
    [retryCount, setRetryCount] = useState(0);
  const path = "/visits/" + id;
  const triggeredProcess = useRef("");
  const notesRef = useRef<HTMLTextAreaElement>(null);

  function insertIntoNotes(addition: string) {
    if (!notesRef.current) return;
    const existing = notesRef.current.value.trim();
    if (!existing.includes(addition)) {
      notesRef.current.value = existing ? `${existing}\n\n${addition}` : addition;
    }
    S(false);
  }

  useEffect(() => {
    let active = true,
      timer: number;
    async function load() {
      try {
        const v = await api<Visit>(path);
        if (!active) return;
        V(v);
        E("");
        if (v.status === "queued" && triggeredProcess.current !== v.id) {
          triggeredProcess.current = v.id;
          void api<Visit>(path + "/process", "POST")
            .then((processed) => {
              if (active) V(processed);
            })
            .catch(() => {
              triggeredProcess.current = "";
            });
        }
        if (["queued", "processing"].includes(v.status)) {
          timer = window.setTimeout(load, 2000);
        }
      } catch (e) {
        if (active) E(e instanceof Error ? e.message : String(e));
      }
    }
    void load();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [api, path, retryCount]);

  const runDeleteAction = async (
    promptText: string,
    endpoint: string,
    method: "POST" | "DELETE",
  ) => {
    if (!confirm(promptText)) return;
    setActionBusy(true);
    try {
      await api(endpoint, method);
      deleted?.();
    } catch (err) {
      E(err instanceof Error ? err.message : String(err));
    } finally {
      setActionBusy(false);
    }
  };

  const renderDeleteActions = () => (
    <div className="row no-print">
      <button
        type="button"
        className="ghost"
        disabled={actionBusy}
        onClick={() =>
          void runDeleteAction(
            "Withdraw recording consent and permanently delete this assessment and video?",
            path + "/withdraw-consent",
            "POST",
          )
        }
      >
        Withdraw consent & delete
      </button>
      <button
        type="button"
        className="ghost"
        disabled={actionBusy}
        onClick={() =>
          void runDeleteAction(
            "Permanently delete this visit and recording?",
            path,
            "DELETE",
          )
        }
      >
        Delete visit
      </button>
    </div>
  );

  if (!visit?.result) {
    const pending = !visit || ["queued", "processing"].includes(visit.status);
    return (
      <div className="panel">
        {error ? (
          <div className="row" role="alert">
            <span>{error}</span>
            <button
              type="button"
              className="ghost"
              onClick={() => {
                E("");
                setRetryCount((n) => n + 1);
              }}
            >
              Retry
            </button>
          </div>
        ) : (
          <p role="status">
            {pending
              ? "Processing recording… " + (visit?.status || "queued")
              : "Assessment status: " + visit.status}
          </p>
        )}
        {visit && ["queued", "processing"].includes(visit.status) && (
          <button
            type="button"
            className="ghost"
            disabled={actionBusy}
            onClick={async () => {
              setActionBusy(true);
              try {
                const updated = await api<Visit>(path + "/cancel", "POST");
                V(updated);
                changed();
              } catch (e) {
                E(e instanceof Error ? e.message : String(e));
              } finally {
                setActionBusy(false);
              }
            }}
          >
            {actionBusy ? "Cancelling…" : "Cancel processing"}
          </button>
        )}
        {visit && !pending && renderDeleteActions()}
      </div>
    );
  }

  const { live, metrics, reason, events, frames, summary } = visit.result;
  const terminalUnreviewable = ["failed", "cancelled"].includes(visit.status);
  const standingDelay = metrics?.["Cue to standing (s)"];
  const turnZone = metrics?.["Turn zone (s)"];

  return (
    <>
      <small>
        StrideGuard ·{" "}
        {live
          ? "Live movement review"
          : summary
            ? "MediaPipe Pose Full"
            : visit.interpretation?.assessment_type ||
              (visit.setup?.guided
                ? "Guided assessment"
                : "Timed Up and Go")}{" "}
        · {new Date(visit.created_at).toLocaleString()}
      </small>
      <h2>Functional mobility report</h2>
      {live && (
        <div className="panel">
          <h3>
            {live.person.label} · {live.person.age} years
          </h3>
          <p>
            {live.person.operator} · {live.person.profession} ·{" "}
            {live.person.organization}
          </p>
          <p>
            {live.person.goal} · {live.person.limits}
          </p>
          {live.trials.map((t) => (
            <p key={t.date}>
              {tasks[t.task][0]} · {result(t)}
            </p>
          ))}
          <p>{live.notes.notes}</p>
          <p>
            Original self-test copy. Clinical review and amendments are recorded
            separately below.
          </p>
          <Book data={live} />
        </div>
      )}
      {visit.setup?.guided && (
        <>
          <label className="no-print">
            <input type="checkbox" className="include-private" />
            Include participant details in print
          </label>
          <Summary
            data={visit.setup.guided}
            previous={previous.flatMap((v) =>
              v.reviewed &&
              v.patient === visit.patient &&
              v.created_at < visit.created_at &&
              v.setup?.guided
                ? [{ id: v.id, created_at: v.created_at, data: v.setup.guided }]
                : [],
            )}
          />
          <p>
            {visit.reviewed ? "Signed " + visit.reviewed_at : "Pending review"}
          </p>
        </>
      )}
      <Findings visit={visit} />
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
      {(metrics && !live && !visit.interpretation) ||
      (metrics &&
        visit.setup?.context?.quality === "Visible" &&
        Object.keys(metrics).length > 0) ? (
        <>
          <p>
            {visit.reviewed
              ? "Reviewed"
              : "Provisional · Verify timing against stopwatch and recording"}
          </p>
          <div className="cards">
            {Object.entries(metrics).map(([key, value]) => (
              <div className="panel" key={key}>
                <small>{key}</small>
                <h2>{value}</h2>
              </div>
            ))}
          </div>
          {(standingDelay !== undefined || turnZone !== undefined) && (
            <p>
              {standingDelay !== undefined &&
                `Standing was detected ${standingDelay} s after Go. `}
              {turnZone !== undefined &&
                `The participant spent ${turnZone} s near the turn line. `}
              Check for pauses or assistance in these intervals. Measures
              without sufficient evidence are omitted.
            </p>
          )}
        </>
      ) : null}
      {frames?.length ? (
        <Replay
          api={api}
          path={path}
          frames={frames}
          events={events}
          playbackToken={visit.playback_token}
        />
      ) : null}
      <ReviewAssistant
        key={visit.id + "-" + visit.status}
        visit={visit}
        api={api}
        canInsertNotes={!terminalUnreviewable}
        onInsertNotes={insertIntoNotes}
      />
      {!terminalUnreviewable && (
        <form
          className="no-print"
          onChange={() => S(false)}
          onSubmit={async (e) => {
            e.preventDefault();
            if (saving) return;
            const d = new FormData(e.currentTarget);
            setSaving(true);
            try {
              V(
                await api<Visit>(path, "PATCH", {
                  diagnosis: String(d.get("diagnosis") || ""),
                  follow_up: d.get("follow_up") || null,
                  notes: String(d.get("notes") ?? ""),
                  reviewed: d.has("reviewed") && visit.status === "complete",
                }),
              );
              S(true);
              changed();
              E("");
            } catch (err) {
              E(err instanceof Error ? err.message : String(err));
            } finally {
              setSaving(false);
            }
          }}
        >
          <label>
            Clinician observations
            <textarea
              ref={notesRef}
              name="notes"
              maxLength={5000}
              rows={4}
              defaultValue={visit.notes}
            />
          </label>
          <label>
            Clinician-entered diagnosis, if established
            <textarea
              name="diagnosis"
              maxLength={1500}
              defaultValue={visit.diagnosis}
            />
          </label>
          <label>
            Follow-up date
            <input
              type="date"
              name="follow_up"
              defaultValue={visit.follow_up || ""}
            />
          </label>
          {metrics && visit.status === "complete" && (
            <label>
              <input
                name="reviewed"
                type="checkbox"
                defaultChecked={visit.reviewed}
              />
              I reviewed the measurements, protocol and limitations and sign
              this conclusion.
            </label>
          )}
          <div className="row">
            <button disabled={saving}>
              {saving ? "Saving…" : "Save review"}
            </button>
            <button
              type="button"
              className="ghost"
              onClick={() => window.print()}
            >
              {live ? "Print review notes" : "Print / Save PDF"}
            </button>
            {saved && <span role="status">Review saved</span>}
          </div>
          {error && <p role="alert">{error}</p>}
        </form>
      )}
      {renderDeleteActions()}
      <div className="private-fields">
        {visit.diagnosis && (
          <p>
            {visit.reviewed ? "Signed diagnosis" : "Draft diagnosis"} ·{" "}
            {visit.diagnosis}
          </p>
        )}
        {visit.follow_up && <p>Follow-up · {visit.follow_up}</p>}
        {!!visit.revisions?.length && (
          <details>
            <summary>Previous signed versions</summary>
            {visit.revisions.map((v) => (
              <p key={v.reviewed_at}>
                {v.reviewed_at} · {v.diagnosis} · {v.notes}
              </p>
            ))}
          </details>
        )}
      </div>
      <h3>Clinician interpretation</h3>
      <p className="whitespace-pre-wrap private-fields">
        {visit.notes || "No notes saved."}
      </p>
      <p>
        Research estimates · Validate independently. Provide supervision
        throughout testing. Exports contain sensitive assessment data; follow
        institutional handling policies.
      </p>
    </>
  );
}

function Replay({
  api,
  path,
  frames,
  events,
  playbackToken,
}: {
  api: Requester;
  path: string;
  frames: Frame[];
  events?: Record<string, number>;
  playbackToken?: string;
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
    if (playbackToken) {
      video.src = `${apiBase}${path}/video?play=${encodeURIComponent(playbackToken)}`;
    } else {
      api<Blob>(path + "/video")
        .then((b) => {
          if (active) {
            url = URL.createObjectURL(b);
            video.src = url;
          }
        })
        .catch((e) => {
          if (active) E(e instanceof Error ? e.message : String(e));
        });
    }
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
        draw(
          c,
          Math.abs(last - frames[n].t) > 0.15 ? undefined : frames[n].points,
        );
      }
      raf = requestAnimationFrame(sync);
    }
    sync();
    return () => {
      active = false;
      cancelAnimationFrame(raf);
      if (url) URL.revokeObjectURL(url);
    };
  }, [api, path, frames, playbackToken]);

  function seek(t: number) {
    v.current!.pause();
    v.current!.currentTime = t;
  }
  const [table, showTable] = useState(false);
  const [size, resize] = useState([0, 0]);
  const [view, select] = useState(() => preference("signal"));
  const series = useMemo(
    () =>
      frames.map((f) => {
        const p = f.points;
        if (!p?.length) return f;
        return {
          ...f,
          left: projected(p, 25, size[0], size[1]),
          right: projected(p, 26, size[0], size[1]),
          visibility: Math.round(
            (p.reduce((sum, j) => sum + j[3], 0) * 100) / p.length,
          ),
          hip:
            reliable(p[23]) && reliable(p[24])
              ? Math.round((p[23][0] + p[24][0]) * 50)
              : undefined,
        };
      }),
    [frames, size],
  );
  const tracked = useMemo(
    () => frames.filter((f) => f.points?.length).length,
    [frames],
  );
  const frame = series[index];
  const signals: Record<string, string[]> = {
    Angles: ["knee", "tilt"],
    "Left / right knee": ["left", "right"],
    "Hip position": ["hip"],
    "Mean visibility": ["visibility"],
  };
  const keys = signals[view];
  const marks = Object.entries(events || {}).sort((a, b) => a[1] - b[1]);
  const [message, notify] = useState("");

  return (
    <>
      <h3>Timestamped evidence</h3>
      <p className="hidden print:block">
        {Object.entries(events || {})
          .map(([label, t]) => label + " " + t.toFixed(2) + " s")
          .join(" · ")}
      </p>
      <div className="row">
        {marks.map(([name, t], i) => (
          <button
            className="ghost print:inline"
            key={name}
            onClick={() => seek(t)}
          >
            {name} · {t.toFixed(2)} s{" "}
            {marks[i + 1] &&
              " · " + (marks[i + 1][1] - t).toFixed(2) + " s to next event"}
          </button>
        ))}
      </div>
      <div className="cards replay-grid">
        <div className="no-print">
          <div className="relative evidence">
            <video
              ref={v}
              onLoadedMetadata={({ currentTarget: t }) => {
                t.playbackRate = Number(preference("playback"));
                resize([t.videoWidth, t.videoHeight]);
              }}
              controlsList="nofullscreen"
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
          <div className="row">
            <AnimatedSelect
              aria-label="Playback speed"
              defaultValue={preference("playback")}
              onChange={(e) =>
                (v.current!.playbackRate = Number(e.target.value))
              }
            >
              {[0.25, 0.5, 1, 1.5, 2].map((n) => (
                <option value={n} key={n}>
                  {n}×
                </option>
              ))}
            </AnimatedSelect>
            <button
              className="ghost"
              onClick={async () => {
                try {
                  await v.current!.parentElement!.requestFullscreen();
                } catch {
                  notify("Fullscreen unavailable in this browser.");
                }
              }}
            >
              Fullscreen replay
            </button>
          </div>
          {(message || error) && <p role="status">{message || error}</p>}
        </div>
        <div className="panel">
          <KneeGrid data={series} current={frame} />
          <CoverageRing tracked={tracked} total={frames.length} />
          <label className="no-print">
            Signal
            <AnimatedSelect
              value={view}
              onChange={(e) => select(e.target.value)}
            >
              {Object.keys(signals).map((k) => (
                <option key={k}>{k}</option>
              ))}
            </AnimatedSelect>
          </label>
          <small>
            {view} ·{" "}
            {keys[0] === "hip"
              ? "% of image width"
              : keys[0] === "visibility"
                ? "%"
                : "projected degrees"}{" "}
            over seconds
          </small>
          <ResponsiveContainer
            width="100%"
            height={188}
            initialDimension={{ width: 300, height: 188 }}
          >
            <LineChart
              margin={{ right: 22, top: 8 }}
              data={series}
              onClick={({ activeLabel }) => {
                if (activeLabel != null) seek(+activeLabel);
              }}
            >
              <CartesianGrid
                vertical={false}
                stroke="var(--border)"
                strokeDasharray="4 4"
              />
              <XAxis
                dataKey="t"
                type="number"
                domain={["dataMin", "dataMax"]}
              />
              <YAxis width={40} />
              <Tooltip contentStyle={{ background: "var(--card)" }} />
              {keys.map((key, i) => (
                <Line
                  key={key}
                  name={key}
                  strokeWidth={2}
                  dataKey={key}
                  stroke={i ? "var(--trace-right)" : "var(--trace-left)"}
                  dot={false}
                  isAnimationActive={false}
                />
              ))}
              <ReferenceLine x={frame.t} stroke="var(--text)" />
            </LineChart>
          </ResponsiveContainer>
          <p>
            {keys
              .map(
                (k) =>
                  k +
                  " " +
                  (Object.entries(frame).find(([name]) => name === k)?.[1] ??
                    "—"),
              )
              .join(" · ")}
          </p>
          <details
            className="no-print"
            onToggle={(e) => showTable(e.currentTarget.open)}
          >
            <summary>Sample table</summary>
            <div className="samples">
              <table>
                <thead>
                  <tr>
                    <th>Time (s)</th>
                    {keys.map((k) => (
                      <th key={k}>{k}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {table &&
                    series.map((f, i) => (
                      <tr key={i}>
                        <td>
                          <button className="ghost" onClick={() => seek(f.t)}>
                            {f.t.toFixed(3)}
                          </button>
                        </td>
                        {keys.map((k) => (
                          <td key={k}>
                            {Object.entries(f).find(
                              ([name]) => name === k,
                            )?.[1] ?? "—"}
                          </td>
                        ))}
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </details>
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
