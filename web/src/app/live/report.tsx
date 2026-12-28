"use client";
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

function Review({ trial, save }: { trial: Trial; save: (t: Trial) => void }) {
  const [group, G] = useState(trial.review?.group ?? ""),
    [age, A] = useState(trial.review?.age.toString() ?? ""),
    [count, C] = useState(trial.review?.count.toString() ?? "");
  const cutoff = threshold(Number(age), group);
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
              onChange={(e) => A(e.target.value)}
            />
          </label>
          <label>
            CDC table
            <select required value={group} onChange={(e) => G(e.target.value)}>
              <option value="">Choose</option>
              <option>Men</option>
              <option>Women</option>
            </select>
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
export default function Report({
  rows,
  change,
  clear,
}: {
  rows: Trial[];
  change: (rows: Trial[]) => void;
  clear: () => void;
}) {
  const [notes, N] = useState(""),
    [code, P] = useState(""),
    [doctor, D] = useState("");
  const cdc = rows.some((t) => t.mode === "CDC chair stand");
  return (
    <article id="results" className="paper">
      <div className="row">
        <small className="mr-auto">StrideGuard / Movement assessment</small>
        <button onClick={() => window.print()}>Print / Save PDF</button>
        <button
          className="ghost"
          onClick={() => {
            if (confirm("Clear all trials and notes in this session?")) clear();
          }}
        >
          Clear session
        </button>
      </div>
      <h2>Session report</h2>
      <div className="fields no-print">
        <label>
          Participant code
          <input
            value={code}
            placeholder="Test ID"
            maxLength={48}
            onChange={(e) => P(e.target.value)}
          />
        </label>
        <label>
          Reviewed by
          <input
            value={doctor}
            maxLength={64}
            onChange={(e) => D(e.target.value)}
          />
        </label>
      </div>
      <p className="hidden print:block">
        Participant {code || "Unassigned"} · Reviewer {doctor || "Unsigned"} ·{" "}
        {new Date(rows[0].date).toLocaleDateString()}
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
            <b>{t.coverage}% usable samples</b>
            {t.mode !== "CDC chair stand" && <b>Target {t.target}</b>}
            {!t.issue &&
              t.range.length > 0 &&
              ["chair", "bend"].includes(t.task) && (
                <b>Mean knee angle {t.range.map(Math.round).join("–")}°</b>
              )}
          </div>
          <p>{interpret(t)}</p>
          {!t.issue && (
            <p className="stamp">
              Event times (s) · {t.hits.join(" / ") || "None"}
            </p>
          )}
          {t.mode === "CDC chair stand" && !t.issue && (
            <Review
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
      <label className="no-print">
        Clinician observations
        <textarea
          rows={3}
          value={notes}
          maxLength={1500}
          onChange={(e) => N(e.target.value)}
          placeholder="Assistance, interruptions, medication timing or other context"
        />
      </label>
      <p className="hidden print:block whitespace-pre-wrap">
        Observations · {notes || "None entered"}
      </p>
      <p>
        Research prototype · MediaPipe Pose Full. Counts use projected joint
        positions. Limited visibility and camera perspective can change results.
        This report cannot diagnose disease or predict future illness.
      </p>
      {cdc && (
        <a href={source} className="accent">
          CDC STEADI · 30-Second Chair Stand (2017) ↗
        </a>
      )}
      <p className="no-print">
        Keep one participant per session. Reports remain in this tab until
        cleared or the page is left. Save a PDF before navigating away.
      </p>
    </article>
  );
}
