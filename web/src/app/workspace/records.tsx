import { useState } from "react";
import type { Visit, Patient } from "./api";

export function Appearance() {
  return (
    <div className="panel">
      <h3>Display preferences</h3>
      <p>Saved in this browser across all pages.</p>
      {Object.entries({
        reduce: "Reduce motion",
        contrast: "High contrast",
        large: "Larger interface",
      }).map(([key, name]) => (
        <label key={key}>
          <input
            type="checkbox"
            defaultChecked={localStorage[key] === "on"}
            onChange={({ target }) => {
              document.documentElement.classList.toggle(key, target.checked);
              localStorage[key] = target.checked ? "on" : "off";
            }}
          />{" "}
          {name}
        </label>
      ))}
    </div>
  );
}
export function Records({
  list,
  people,
  open,
  progress,
}: {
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
  const rows = list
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
      <div className="row">
        <h3 className="mr-auto">Assessment history</h3>
        <select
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
        </select>
        <select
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
        </select>
      </div>
      {!rows.length && (
        <p>
          No matching assessments. Start a supervised assessment from a patient
          record.
        </p>
      )}
      {rows.slice(start, start + 8).map((v) => (
        <button className="ghost visitrow" onClick={() => open(v)} key={v.id}>
          <b>{label(v)}</b>
          <time>{new Date(v.created_at).toLocaleString()}</time>
          <span>{v.reviewed ? "Reviewed" : v.status}</span>
          <strong>
            {v.metrics?.["TUG (s)"] != null
              ? v.metrics["TUG (s)"] + " s"
              : "View"}{" "}
            ↗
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
    </>
  );
}
