"use client";
import AnimatedSelect from "@/components/AnimatedSelect";
import { Book, type Person, type Notes, type LiveData } from "./book";
import type { Requester, Visit } from "../workspace/api";
import { useState } from "react";
import { interpret, source, tasks, threshold, type Trial } from "./engine";

export function compare(rows: Trial[]) {
  const latest = (task: string) =>
    rows.find(
      (t) => !t.issue && t.task === task && t.mode === "Parkinson’s follow-up",
    );
  const a = latest("left"),
    b = latest("right");
  if (!a || !b) return "";
  if (a.seconds !== b.seconds)
    return "Repeat left and right tasks for equal durations before comparing counts.";
  return (
    "Seated marches over " +
    a.seconds +
    " seconds per side • Left " +
    a.hits.length +
    " / Right " +
    b.hits.length +
    ". Review camera angle, fatigue and assistance before interpreting any difference. No disease severity score is assigned."
  );
}

function Review({
  trial,
  save,
  patientAge,
}: {
  patientAge: number;
  trial: Trial;
  save: (t: Trial) => void;
}) {
  const [group, G] = useState(trial.review?.group ?? ""),
    [count, C] = useState(trial.review?.count.toString() ?? "");
  const age = patientAge;
  if (age < 60 || age > 94)
    return (
      <p>
        No CDC table comparison for this age. Discuss the observed movement with
        the supervising professional.
      </p>
    );
  const cutoff = threshold(age, group);
  return (
    <details className="no-print">
      <summary>Verify manual count and CDC reference</summary>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (cutoff !== undefined)
            save({
              ...trial,
              review: { count: Number(count), group, age: Number(age), cutoff },
            });
        }}
      >
        <div className="fields">
          <label>
            Age
            <input
              type="number"
              required
              min={60}
              max={94}
              value={age}
              readOnly
            />
          </label>
          <label>
            CDC table
            <AnimatedSelect
              required
              value={group}
              onChange={(e) => G(e.target.value)}
            >
              <option value="">Choose</option>
              <option>Men</option>
              <option>Women</option>
            </AnimatedSelect>
          </label>
          <label>
            Observed stands
            <input
              required
              type="number"
              min={0}
              max={100}
              value={count}
              onChange={(e) => C(e.target.value)}
            />
          </label>
        </div>
        <p>
          Use the independent stopwatch and manual count. Include a final rise
          over halfway at 30 seconds. If arm support was required, stop and
          record zero separately. Do not confirm a nonstandard trial.
        </p>
        <label>
          <input type="checkbox" required />I verified the setup, timing,
          unaided rises and count against the CDC protocol.
        </label>
        <button disabled={cutoff === undefined}>Apply reference</button>
      </form>
    </details>
  );
}
function Trace({ t }: { t: Trial }) {
  const knees = t.task === "chair" || t.task === "bend";
  const low = knees ? 0 : Math.min(-0.2, t.range[0]),
    high = knees ? 180 : Math.max(0.25, t.range[1]);
  const x = (seconds: number) => 12 + (576 * seconds) / t.seconds;
  const y = (v: number) => 76 - (62 * (v - low)) / (high - low);
  return (
    <figure className="signal">
      <figcaption>
        {knees
          ? "Mean projected knee angle (°)"
          : t.task === "arms"
            ? "Lower wrist height relative to shoulder (torso lengths)"
            : "Knee height relative to hip (torso lengths)"}{" "}
        · Markers indicate detected actions
      </figcaption>
      <svg
        role="img"
        aria-label="Movement over time with detected events"
        viewBox="0 0 600 98"
      >
        {[14, 45, 76].map((y) => (
          <path key={y} d={`M12 ${y}H588`} stroke="currentColor" opacity=".2" />
        ))}
        <path
          fill="none"
          stroke="var(--a)"
          strokeWidth="1.9"
          strokeLinejoin="round"
          d={t.trace
            .map(
              ([time, value], i) =>
                (i && time - t.trace[i - 1][0] < 0.35 ? "L" : "M") +
                x(time) +
                " " +
                y(value),
            )
            .join(" ")}
        />
        {t.hits.map((time) => (
          <g key={time}>
            <line
              x1={x(time)}
              x2={x(time)}
              y1="8"
              y2="76"
              stroke="currentColor"
              strokeDasharray="3 3"
            />
            <circle cx={x(time)} cy="7" r="3" fill="currentColor" />
          </g>
        ))}
        {[0, 0.25, 0.5, 0.75, 1].map((n) => (
          <text
            key={n}
            textAnchor="middle"
            x={x(n * t.seconds)}
            y="92"
            fontSize="10"
            fill="currentColor"
          >
            {n * t.seconds}s
          </text>
        ))}
      </svg>
    </figure>
  );
}
export default function Report({
  person,
  api,
  refresh,
  active,
  rows,
  change,
  clear,
  timed,
}: {
  person: Person;
  api: Requester;
  refresh: (visit: Visit) => void;
  active: boolean;
  timed: boolean;
  rows: Trial[];
  change: (rows: Trial[]) => void;
  clear: () => void;
}) {
  const [notes, N] = useState<Notes>({
    distance: null,
    duration: null,
    steps: null,
    walking: "",
    posture: "",
    symptoms: "",
    notes: "",
    next: "",
  });
  const [session] = useState(() => crypto.randomUUID());
  const [saving, wait] = useState(false),
    [error, fail] = useState("");
  const data: LiveData = {
    version: "live-1",
    session,
    person,
    notes,
    trials: rows.map((t) => ({
      task: t.task,
      mode: t.mode,
      date: t.date,
      target: t.target,
      seconds: t.seconds,
      issue: t.issue,
      trace: t.issue ? [] : t.trace,
      hits: t.issue ? [] : t.hits,
      range: t.issue ? [] : t.range,
      review: t.review,
    })),
  };
  const invalid =
    [notes.distance, notes.duration, notes.steps].some(
      (x) => x !== null && (!Number.isFinite(x) || x < 0.01 || x > 10000),
    ) ||
    !!notes.distance !== !!notes.duration ||
    (!!notes.steps && (!notes.distance || !Number.isInteger(notes.steps)));
  async function save() {
    if (
      !window.confirm(
        "Save the current self-test and observations under " +
          person.label +
          " and end this session?",
      )
    )
      return;
    wait(true);
    fail("");
    try {
      refresh(await api<Visit>("/live-reports", "POST", data));
    } catch (e) {
      fail(
        e instanceof Error ? e.message : "Save failed. Keep this page open.",
      );
      wait(false);
    }
  }
  const cdc = rows.some((t) => t.mode === "CDC chair stand");
  return (
    <article id="results" className="paper">
      <div className="row">
        <small className="mr-auto">StrideGuard / Movement assessment</small>

        <button
          className="ghost"
          disabled={timed || saving}
          onClick={() => {
            if (confirm("Clear all trials and notes in this session?")) clear();
          }}
        >
          Clear session
        </button>
      </div>
      <h2>Session report</h2>
      <p>
        {person.label} · Age {person.age} · {person.operator},{" "}
        {person.profession}
      </p>
      <p>
        {person.goal} · {person.limits}
      </p>
      {compare(rows) && <p>{compare(rows)}</p>}
      {rows.map((t) => (
        <div className="trial" key={t.date}>
          <small>
            {t.mode} / {new Date(t.date).toLocaleTimeString()}
          </small>
          <h3>
            {tasks[t.task][0]}{" "}
            <span>{t.issue ? "Unscored" : t.hits.length + " detected"}</span>
          </h3>
          <div className="facts">
            <b>{t.seconds}s window</b>
            {t.mode !== "CDC chair stand" && <b>Target {t.target}</b>}
            {!t.issue &&
              t.range.length > 0 &&
              ["chair", "bend"].includes(t.task) && (
                <b>Knee angle range {t.range.map(Math.round).join("–")}°</b>
              )}
          </div>
          {!t.issue && <Trace t={t} />}
          <p>{interpret(t)}</p>
          {!t.issue && (
            <p className="stamp">
              Event times (s) · {t.hits.join(" / ") || "None"}
            </p>
          )}
          {t.mode === "CDC chair stand" && !t.issue && (
            <Review
              patientAge={person.age}
              trial={t}
              save={(v) => change(rows.map((x) => (x === t ? v : x)))}
            />
          )}
          {t.review && (
            <button
              className="ghost"
              onClick={() =>
                change(
                  rows.map((x) => (x === t ? { ...t, review: undefined } : x)),
                )
              }
            >
              Withdraw confirmation
            </button>
          )}
        </div>
      ))}
      <h3>Walking and posture</h3>
      <p>
        Optional separate supervised walk. Use a measured straight path and an
        independent stopwatch. Leave missing values blank. Do not enter a Timed
        Up and Go result here.
      </p>
      <fieldset disabled={saving} className="live-fields">
        {(["distance", "duration", "steps"] as const).map((key, i) => (
          <label key={key}>
            {["Distance (m)", "Walk time (s)", "Steps counted"][i]}
            <input
              type="number"
              name={key}
              min={key === "steps" ? 1 : 0.01}
              step={key === "steps" ? 1 : "any"}
              max={10000}
              value={notes[key] ?? ""}
              onChange={(e) =>
                N({
                  ...notes,
                  [key]: e.target.value === "" ? null : e.target.valueAsNumber,
                })
              }
            />
          </label>
        ))}
        {(["walking", "posture", "symptoms", "next", "notes"] as const).map(
          (key, i) => (
            <label key={key}>
              {
                [
                  "Gait observations",
                  "Posture observations",
                  "Symptoms and fatigue",
                  "Agreed follow-up",
                  "Clinician observations",
                ][i]
              }
              <textarea
                name={key}
                maxLength={key === "notes" ? 600 : 160}
                value={notes[key]}
                onChange={(e) => N({ ...notes, [key]: e.target.value })}
              />
            </label>
          ),
        )}
      </fieldset>
      {notes.distance && notes.duration ? (
        <label>
          <input
            type="checkbox"
            checked={!!notes.exampleWalk}
            onChange={(e) => N({ ...notes, exampleWalk: e.target.checked })}
          />{" "}
          Walking data are fictional examples
        </label>
      ) : null}
      {invalid ? (
        <p role="alert">
          Enter a positive distance and time together, and a whole step count if
          available. Maximum 10,000 per field.
        </p>
      ) : notes.distance && notes.duration ? (
        <p>
          Average walking speed · {(notes.distance / notes.duration).toFixed(2)}{" "}
          m/s
        </p>
      ) : null}
      <p>
        Self-test only. Consult your physician before acting on these results.
        The PDF includes participant and assessor details. Save only with
        permission.
      </p>
      <div className="row">
        <Book data={data} disabled={invalid || timed || saving} />
        <button disabled={active || invalid || timed || saving} onClick={save}>
          {saving ? "Saving…" : "Save to assessment history"}
        </button>
      </div>
      {active && <p>Stop the camera to save and close the session.</p>}
      {error && <p role="alert">{error}</p>}
      {cdc && (
        <a href={source} className="accent">
          CDC STEADI · 30-Second Chair Stand (2017)
        </a>
      )}
      <p className="no-print">
        Unsaved trials remain in this tab only. Save before leaving. Up to nine
        attempts per report.
      </p>
    </article>
  );
}
