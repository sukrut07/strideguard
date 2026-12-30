"use client";
import type { ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { tasks, type Trial } from "./engine";

import { paperStyle } from "./paper-style";

export type Person = {
  patient: string;
  label: string;
  age: number;
  support: "cleared" | "seated" | "adult";
  operator: string;
  profession: string;
  organization: string;
  license: string;
  consultant: string;
  goal: string;
  limits: string;
  plan: "Mobility review" | "Seated review" | "Upper body";
  consent: true;
};
export type Notes = {
  distance: number | null;
  duration: number | null;
  steps: number | null;
  walking: string;
  exampleWalk?: boolean;
  posture: string;
  symptoms: string;
  notes: string;
  next: string;
};
export type Attempt = Omit<Trial, "coverage">;
export type LiveData = {
  person: Person;
  notes: Notes;
  trials: Attempt[];
  session: string;
  version: "live-1";
};
export type Section = {
  group: string;
  title: string;
  lead: string;
  facts: [string, string][];
  detail: string;
  question: string;
  graphic?: ReactNode;
  source?: string;
};
export function result(t: Attempt) {
  if (t.issue) return "Unscored · " + t.issue;
  if (t.review)
    return (
      t.review.count +
      " independently counted · " +
      (t.review.count < t.review.cutoff ? "below" : "at or above") +
      " the CDC reference of " +
      t.review.cutoff +
      " for " +
      t.review.group +
      ", age " +
      t.review.age +
      ". Review with your physician."
    );
  if (t.mode === "CDC chair stand") return "Independent manual count required";
  const diff = t.hits.length - t.target;
  return (
    t.hits.length +
    " observed · " +
    (diff === 0
      ? "at the session goal"
      : Math.abs(diff) + (diff < 0 ? " below" : " above") + " the session goal")
  );
}
function plot(t: Attempt) {
  if (t.issue || t.trace.length < 2) return;
  const [low, high] = t.range;
  const x = (n: number) => 24 + (560 * n) / t.seconds;
  const y = (n: number) => 116 - (90 * (n - low)) / Math.max(0.001, high - low);
  return (
    <svg viewBox="0 0 608 150" role="img" aria-label="Movement through time">
      <path d="M24 26H584M24 71H584M24 116H584" stroke="#bacfda" fill="none" />
      <path
        d={t.trace
          .map(
            ([s, v], i) =>
              (i && s - t.trace[i - 1][0] < 0.35 ? "L" : "M") +
              x(s) +
              " " +
              y(v),
          )
          .join(" ")}
        stroke="#00746c"
        strokeWidth="3"
        fill="none"
      />
      {t.hits.map((n) => (
        <circle key={n} cx={x(n)} cy="10" r="4" fill="#bd571e" />
      ))}
      {[0, 0.25, 0.5, 0.75, 1].map((f) => (
        <text
          key={f}
          x={x(t.seconds * f)}
          y="142"
          textAnchor="middle"
          fontSize="12"
        >
          {t.seconds * f}s
        </text>
      ))}
    </svg>
  );
}
export function trialSection(t: Attempt, i: number): Section {
  const knee = t.task === "bend" || t.task === "chair";
  const standard = t.mode === "CDC chair stand";
  return {
    group: "Movement record · Attempt " + (i + 1),
    title: tasks[t.task][0],
    lead: result(t),
    facts: [
      ["Planned time", t.seconds + " seconds"],
      [
        "Session goal",
        standard ? "Separate manual protocol" : t.target + " repetitions",
      ],
      [
        "Visible movement",
        t.issue
          ? "Withheld"
          : knee
            ? t.range.map(Math.round).join(" to ") + "° · average of both knees"
            : "Relative height over time",
      ],
      [
        "Event times",
        t.issue
          ? "Withheld"
          : t.hits.length
            ? t.hits.slice(0, 8).join(", ") +
              " s" +
              (t.hits.length > 8 ? " (first eight)" : "")
            : "None observed",
      ],
    ],
    graphic: plot(t),
    detail: t.issue
      ? "This trial cannot support a comparison. Check the reason for stopping before considering another attempt."
      : (knee
          ? "A higher line means straighter knees. Both legs contribute to this view, so it can hide differences between sides."
          : t.task === "arms"
            ? "A higher line means the lower of the two wrists rose relative to the shoulders."
            : "A higher line means the knee rose relative to the hip.") +
        " Orange dots show observed movements. Gaps indicate missing observations.",
    question: standard
      ? "Did a supervisor time and count the stands independently?"
      : "Was the same movement comfortable in daily life, with the same support?",
  };
}
export function Book({
  data,
  disabled = false,
}: {
  data: LiveData;
  disabled?: boolean;
}) {
  async function open() {
    const w = window.open("", "_blank");
    if (!w) {
      window.alert("Allow a new tab to preview the report.");
      return;
    }
    w.opener = null;
    const doc = w.document;
    doc.title = "StrideGuard · Movement self-test";
    doc.documentElement.lang = "en";
    const style = doc.createElement("style");
    style.textContent = paperStyle;
    doc.head.append(style);
    doc.body.textContent = "Preparing report…";
    try {
      const { pagesFor } = await import("./chapters");
      if (w.closed) return;
      const pages = pagesFor(data);
      const p = data.person;
      doc.body.replaceChildren();
      createRoot(doc.body).render(
        <>
          <button type="button" onClick={() => w.print()}>
            Print / Save PDF
          </button>
          {pages.map((s, i) => (
            <article
              key={i}
              className={
                s.lead.length > 240 || s.facts.some(([, v]) => v.length > 85)
                  ? "dense"
                  : ""
              }
            >
              <div className="band">
                <svg
                  className="hearts"
                  viewBox="0 0 1200 185"
                  aria-hidden="true"
                  fill="none"
                  stroke="#105561"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  {[0, 1, 2, 3, 4, 5].map((k) => (
                    <g key={k} transform={`translate(${k * 200} 0)`}>
                      <g transform="translate(16 128)">
                        <path d="M0 0C61 3 92-14 119-45C171-111 100-147 75-103C59-76 85-75 82-96C77-133 16-127 20-80C24-36 92 7 123 2C158-5 133-34 114-13C80 26 135 77 166 42" />
                        <circle cx="17" cy="-54" r="4" />
                        <path d="M21-54Q37-52 44-65L49-43L54-57L59-49L65-74L69-39L74-57L78-50L85-67L91-38L101-81L104-55L112-56" />
                      </g>
                    </g>
                  ))}
                </svg>
                <b>STRIDEGUARD &nbsp; / &nbsp; MOVEMENT</b>
                <span>
                  Self-test &nbsp; · &nbsp; {String(i + 1).padStart(2, "0")} /{" "}
                  {pages.length}
                </span>
              </div>
              <main>
                <small>{s.group}</small>
                <h1>{s.title}</h1>
                <p className="lead">{s.lead}</p>
                <dl>
                  {s.facts.map(([k, v]) => (
                    <div key={k}>
                      <dt>{k}</dt>
                      <dd>{v}</dd>
                    </div>
                  ))}
                </dl>
                {s.graphic}
                <p>{s.detail}</p>
                <aside>
                  <b>
                    {i === pages.length - 1
                      ? "Before you act"
                      : "Discuss at your next visit"}
                  </b>
                  {s.question}
                </aside>
                {s.source && <p className="cite">{s.source}</p>}
              </main>
              <footer>
                <span>
                  {p.label} · {data.trials[0].date.slice(0, 10)} UTC
                </span>
                <span>Personal copy · Self-test only</span>
              </footer>
            </article>
          ))}
        </>,
      );
    } catch {
      doc.body.textContent =
        "Unable to open the report. Check your connection and try again in the original tab.";
    }
  }
  return (
    <button type="button" disabled={disabled} onClick={open}>
      Preview report / PDF
    </button>
  );
}
