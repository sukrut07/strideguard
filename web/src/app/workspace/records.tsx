import AnimatedSelect from "@/components/AnimatedSelect";
import { useState } from "react";
import type { Visit, Patient } from "./api";

import {
  Monitor,
  Camera,
  Accessibility,
  ChartSpline,
  ClipboardCheck,
} from "lucide-react";
import { choices, preference } from "../preferences";

export function Appearance() {
  function toggle(key: string, label: string, initial = false) {
    return (
      <label className="pref-switch">
        {label}
        <input
          type="checkbox"
          defaultChecked={
            localStorage[key] ? localStorage[key] === "on" : initial
          }
          onChange={({ target }) => {
            if (!key.startsWith("sg."))
              document.documentElement.classList.toggle(key, target.checked);
            localStorage[key] = target.checked ? "on" : "off";
          }}
        />
      </label>
    );
  }
  function dropdown(key: keyof typeof choices, label: string) {
    return (
      <label>
        {label}
        <AnimatedSelect
          aria-label={label}
          defaultValue={preference(key)}
          onChange={(e) => localStorage.setItem("sg." + key, e.target.value)}
        >
          {choices[key].map((value) => (
            <option key={value} value={value}>
              {value}
              {key === "playback" ? "×" : ""}
            </option>
          ))}
        </AnimatedSelect>
      </label>
    );
  }
  return (
    <>
      <p>
        Saved in this browser. Camera and replay defaults apply next time you
        open them.
      </p>
      <div className="pref-grid">
        <div className="panel">
          <h3>
            <Monitor />
            Workspace
          </h3>
          {toggle("plain", "Hide background pattern")}
          {toggle("sg.mirror", "Mirror live preview", true)}
          {dropdown("panel", "Opening live panel")}
        </div>
        <div className="panel">
          <h3>
            <Accessibility />
            Accessibility
          </h3>
          {toggle("reduce", "Reduce motion")}
          {toggle("contrast", "High contrast")}
          {toggle("large", "Larger interface")}
        </div>
        <div className="panel">
          <h3>
            <Camera />
            Live camera
          </h3>
          {toggle("sg.labels", "Joint labels")}
          {toggle("sg.guide", "Framing guide")}
          {dropdown("overlay", "Camera overlay")}
        </div>
        <div className="panel">
          <h3>
            <ChartSpline />
            Report replay
          </h3>
          {dropdown("playback", "Playback speed")}
          {dropdown("signal", "Default chart")}
        </div>
      </div>
    </>
  );
}
const typeOf = (v: Visit) =>
  v.interpretation?.assessment_type ||
  (v.setup?.liveVersion
    ? "Live movement review"
    : v.setup?.guided
      ? "Guided session"
      : "Recording");
export function Records({
  list,
  people,
  open,
  progress,
  analysis = false,
  directory,
  searching,
}: {
  analysis?: boolean;
  directory?: "reports" | "history";
  searching?: boolean;
  list: Visit[];
  people: Patient[];
  open: (v: Visit) => void;
  progress: boolean;
}) {
  const [status, filter] = useState(""),
    [order, sort] = useState("Newest"),
    [offset, page] = useState(0);
  const label = (v: Visit) =>
    people.find((p) => p.id === v.patient)?.label ?? "Unknown";
  const reports = directory === "reports";
  const [kind, setKind] = useState("");

  const rows = list
    .filter((v) => !kind || typeOf(v) === kind)
    .filter((v) => !status || (v.reviewed ? "Reviewed" : v.status) === status)
    .sort((a, b) =>
      order === "Patient"
        ? label(a).localeCompare(label(b))
        : a.created_at.localeCompare(b.created_at) *
          (order === "Newest" ? -1 : 1),
    );
  const start = offset >= rows.length ? 0 : offset;
  const series = list
    .filter((v) => v.reviewed && v.metrics?.["TUG (s)"] != null)
    .reverse();
  const max = Math.max(1, ...series.map((v) => v.metrics!["TUG (s)"]));
  return (
    <>
      {analysis && <MovementSummary rows={rows} reports={reports} />}
      {progress && (
        <div className="dashcard">
          <h3>Reviewed TUG duration</h3>
          {series.length < 2 ? (
            <p>Two reviewed TUG assessments are needed for a comparison.</p>
          ) : (
            series.map((v) => (
              <button
                className="ghost visitrow"
                key={v.id}
                onClick={() => open(v)}
              >
                <time>{new Date(v.created_at).toLocaleDateString()}</time>
                <i
                  style={{
                    background: "var(--a)",
                    height: 6,
                    width: (v.metrics!["TUG (s)"] / max) * 100 + "%",
                  }}
                />
                {v.metrics!["TUG (s)"]} s
              </button>
            ))
          )}
        </div>
      )}
      <div className={directory ? "report-index" : undefined}>
        <div className="row">
          <h3 className="mr-auto">
            {directory ? (
              <>
                {reports ? "Report directory" : "Assessment log"}{" "}
                <small aria-live="polite">{rows.length}</small>
              </>
            ) : (
              "Assessment history"
            )}
          </h3>
          {directory && (
            <AnimatedSelect
              aria-label="Assessment type"
              value={kind}
              onChange={(e) => {
                setKind(e.target.value);
                page(0);
              }}
            >
              <option value="">All types</option>
              {Array.from(new Set(list.map(typeOf)))
                .sort()
                .map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
            </AnimatedSelect>
          )}
          {!reports && (
            <AnimatedSelect
              aria-label="Assessment status"
              value={status}
              onChange={(e) => {
                filter(e.target.value);
                page(0);
              }}
            >
              <option value="">All statuses</option>
              {Array.from(
                new Set(list.map((v) => (v.reviewed ? "Reviewed" : v.status))),
              ).map((s) => (
                <option key={s}>{s}</option>
              ))}
            </AnimatedSelect>
          )}
          <AnimatedSelect
            aria-label="Order assessments"
            value={order}
            onChange={(e) => {
              sort(e.target.value);
              page(0);
            }}
          >
            {["Newest", "Oldest", "Patient"].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </AnimatedSelect>
        </div>
        {directory && !rows.length && (
          <div className="roster-empty">
            <ClipboardCheck size={32} />
            {searching || status || kind ? (
              <strong>
                No matches. Try a different patient code or filter.
              </strong>
            ) : reports ? (
              <>
                <strong>No reviewed reports yet</strong>
                <p>
                  Save a review in the review queue to make the report available
                  here for printing.
                </p>
              </>
            ) : (
              <>
                <strong>No assessments yet</strong>
                <p>
                  Start a new assessment and save the report to add it here.
                </p>
              </>
            )}
          </div>
        )}
        {!directory && !rows.length && (
          <p>
            No matching assessments. Start a supervised assessment from a
            patient record.
          </p>
        )}
        {rows.slice(start, start + 8).map((v) => (
          <button className="ghost visitrow" onClick={() => open(v)} key={v.id}>
            <b>
              {label(v)} · {typeOf(v)}
            </b>
            <time dateTime={v.created_at}>
              {directory && "Assessed "}
              {new Date(v.created_at).toLocaleString()}
            </time>
            <span>{v.reviewed ? "Reviewed" : v.status}</span>
            <strong>
              {directory
                ? v.reviewed
                  ? "Open report →"
                  : "View details →"
                : v.metrics?.["TUG (s)"] != null
                  ? v.metrics["TUG (s)"] + " s"
                  : "View"}
            </strong>
          </button>
        ))}
        {rows.length > 8 && (
          <div className="row">
            <button disabled={!start} onClick={() => page(start - 8)}>
              Previous
            </button>
            {start + 1}–{Math.min(rows.length, start + 8)} of {rows.length}
            <button
              disabled={start + 8 >= rows.length}
              onClick={() => page(start + 8)}
            >
              Next
            </button>
          </div>
        )}
      </div>
    </>
  );
}

function MovementSummary({
  rows,
  reports,
}: {
  rows: Visit[];
  reports: boolean;
}) {
  const today = new Date();
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = new Date(today);
    date.setDate(today.getDate() - 6 + i);
    return { date, count: 0 };
  });
  let reviewed = 0,
    total = 0;
  for (const row of rows) {
    const key = new Date(row.created_at).toDateString();
    const day = days.find((d) => d.date.toDateString() === key);
    if (day) {
      day.count++;
      total++;
      if (row.reviewed) reviewed++;
    }
  }
  const step = Math.ceil(Math.max(4, ...days.map((d) => d.count)) / 4);
  return (
    <div className="motion-summary">
      <section>
        <h3>
          <ChartSpline size={20} />
          {reports ? "Reviewed assessments" : "Assessment activity"}
        </h3>
        <small>
          {reports ? "By assessment date · " : ""}Last 7 days · {total}{" "}
          {total === 1 ? "assessment" : "assessments"}
        </small>
        <div className="motion-grid">
          {[4, 3, 2, 1, 0].map((i) => (
            <div
              key={i}
              aria-hidden
              className="motion-tick"
              style={{ bottom: i * 25 + "%" }}
            >
              <span>{i * step}</span>
            </div>
          ))}
          {days.map(({ date, count }) => (
            <div
              key={date.getTime()}
              role="img"
              aria-label={date.toDateString() + ", assessments: " + count}
              className="motion-day"
            >
              <div style={{ height: (count / (step * 4)) * 100 + "%" }}>
                {count > 0 && <b>{count}</b>}
              </div>
              <span>{date.toLocaleDateString("en", { weekday: "short" })}</span>
            </div>
          ))}
          {!total && <strong>No assessments in 7 days</strong>}
        </div>
      </section>
      {reports ? (
        <section>
          <h3>
            <ClipboardCheck size={20} />
            Report overview
          </h3>
          <small>All matching reviewed assessments</small>
          <dl className="report-counts">
            <div>
              <dt>Reports</dt>
              <dd>{rows.length}</dd>
            </div>
            <div>
              <dt>Patients</dt>
              <dd>{new Set(rows.map((v) => v.patient)).size}</dd>
            </div>
            <div>
              <dt>Assessment types</dt>
              <dd>{new Set(rows.map(typeOf)).size}</dd>
            </div>
          </dl>
        </section>
      ) : (
        <section>
          <h3>
            <ClipboardCheck size={20} />
            Review progress
          </h3>
          <small>Assessments from the last 7 days</small>
          <div
            className="motion-ring"
            style={{
              background:
                "conic-gradient(var(--a) " +
                (total ? (reviewed / total) * 360 : 0) +
                "deg, var(--border) 0)",
            }}
          >
            <div>
              <strong>
                {reviewed} / {total}
              </strong>
              <small>Reviewed</small>
            </div>
          </div>
          <div className="motion-key">
            <span>Reviewed {reviewed}</span>
            <span>Unreviewed {total - reviewed}</span>
          </div>
        </section>
      )}
    </div>
  );
}
