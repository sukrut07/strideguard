import AnimatedSelect from "@/components/AnimatedSelect";

import { Activity } from "lucide-react";
import { useState } from "react";
import { demo, type Visit, type Patient } from "./api";

function series(items: { created_at: string }[], days: number) {
  const end = new Date();
  return Array.from({ length: days }, (_, i) => {
    const date = new Date(
      end.getFullYear(),
      end.getMonth(),
      end.getDate() - days + i + 1,
    );
    const next = new Date(date);
    next.setDate(date.getDate() + 1);
    return {
      label: date.toLocaleDateString("en", { month: "short", day: "numeric" }),
      count: items.filter(
        (v) => new Date(v.created_at) >= date && new Date(v.created_at) < next,
      ).length,
    };
  });
}
function Trend({
  label,
  data,
}: {
  label: string;
  data: ReturnType<typeof series>;
}) {
  const max = Math.max(1, ...data.map((d) => d.count));
  const total = data.reduce((a, b) => a + b.count, 0);
  return (
    <div className="dashcard trend">
      <span>{label}</span>
      <strong>{total}</strong>
      <p>Last {data.length} days</p>
      <svg viewBox="0 0 300 58" preserveAspectRatio="none" aria-hidden="true">
        <polyline
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          points={data
            .map(({ count }, i) =>
              [(i * 300) / (data.length - 1), 54 - (count / max) * 48].join(
                ",",
              ),
            )
            .join(" ")}
        />
      </svg>
    </div>
  );
}
export default function Overview({
  people,
  visits,
  open,
  register,
}: {
  people: Patient[];
  visits: Visit[];
  open: (v: Visit) => void;
  register: () => void;
}) {
  const [days, set] = useState(7);
  const patients = series(people, days),
    assessments = series(visits, days);
  const max = Math.max(1, ...patients.concat(assessments).map((d) => d.count));
  const sample = demo && visits.find((v) => v.status === "pose only");
  const reviewed = visits.filter((v) => v.reviewed).length;
  const pending = visits.filter(
    (v) => v.status === "complete" && !v.reviewed,
  ).length;
  const part = (n: number) => (100 * n) / (visits.length || 1);
  return (
    <>
      <div className="dash-head">
        <div>
          <h2>Dashboard</h2>
          <p>Patient activity and assessment review</p>
        </div>
        <AnimatedSelect
          aria-label="Activity period"
          value={days}
          onChange={(e) => set(+e.target.value)}
        >
          {[7, 14, 30].map((n) => (
            <option key={n} value={n}>
              Last {n} days
            </option>
          ))}
        </AnimatedSelect>
      </div>
      <div className="totals">
        {Object.entries({
          Participants: people.length,
          "Completed visits": visits.filter((v) => v.status === "complete").length,
          "Awaiting review": pending,
          "Rejected / failed": visits.filter((v) =>
            ["rejected", "failed", "cancelled"].includes(v.status),
          ).length,
        }).map(([label, value]) => (
          <div className="panel" key={label}>
            {label}
            <strong>{value}</strong>
          </div>
        ))}
      </div>
      <div className="dash-top">
        <div className="dashcard startcard">
          <Activity size={140} aria-hidden="true" />
          <span>● &nbsp; {demo ? "Local demo" : "Clinical workspace"}</span>
          <h3>
            {demo
              ? "Start a timed movement assessment"
              : "Register a patient for assessment"}
          </h3>
          {demo ? (
            <a href="#Live-Detection">
              Start session
            </a>
          ) : (
            <button onClick={register}>Register patient</button>
          )}
        </div>
        <Trend label="New patients" data={patients} />
        <Trend label="Assessments added" data={assessments} />
      </div>
      <div className="dash-charts">
        <div className="dashcard">
          <h3>Activity</h3>
          <div className="key">
            <span>Patients</span>
            <span>Assessments</span>
          </div>
          <div
            className="bars"
            role="img"
            aria-label={`Daily activity over ${days} days: ${patients.reduce((s, d) => s + d.count, 0)} patients and ${assessments.reduce((s, d) => s + d.count, 0)} assessments. Expand Daily activity table below for exact counts.`}
          >
            {assessments.map((d, i) => (
              <div
                key={d.label}
                data-tip={
                  d.label +
                  " · " +
                  patients[i].count +
                  " patients / " +
                  d.count +
                  " assessments"
                }
              >
                <i style={{ height: (patients[i].count / max) * 100 + "%" }} />
                <i style={{ height: (d.count / max) * 100 + "%" }} />
              </div>
            ))}
          </div>
          <div className="axis">
            <span>{assessments[0].label}</span>
            <span>{assessments[Math.floor(days / 2)].label}</span>
            <span>{assessments.at(-1)?.label}</span>
          </div>
        </div>
        <div className="dashcard">
          <h3>All assessments</h3>
          <div
            className="donut"
            style={{
              background: `conic-gradient(var(--lime) ${part(reviewed)}%,var(--pine) 0 ${part(reviewed + pending)}%,var(--gray) 0)`,
            }}
          >
            <div>
              <strong>{visits.length}</strong>Total
            </div>
          </div>
          <div className="key">
            <span>Awaiting review {pending}</span>
            <span>Reviewed {reviewed}</span>
            <span>Other {visits.length - reviewed - pending}</span>
          </div>
        </div>
      </div>
      <details>
        <summary>Daily activity table</summary>
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Patients</th>
              <th>Assessments</th>
            </tr>
          </thead>
          <tbody>
            {patients.map((p, i) => (
              <tr key={p.label}>
                <td>{p.label}</td>
                <td>{p.count}</td>
                <td>{assessments[i].count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
      {visits.some((v) => v.notes) && (
        <div className="dashcard">
          <h3>Recent clinical observations</h3>
          {visits
            .filter((v) => v.notes)
            .slice(0, 3)
            .map((v) => (
              <button
                key={v.id}
                className="ghost visitrow"
                onClick={() => open(v)}
              >
                {people.find((p) => p.id === v.patient)?.label} ·{" "}
                {v.notes?.slice(0, 100)}
              </button>
            ))}
        </div>
      )}
      {sample && (
        <div className="dashcard samplebar">
          <div>
            <h3>Recorded demo</h3>
            <p>Explore squat angles and timestamped pose evidence.</p>
          </div>
          <button className="ghost" onClick={() => open(sample)}>
            View MediaPipe results
          </button>
        </div>
      )}
    </>
  );
}
