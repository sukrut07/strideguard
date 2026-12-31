import AnimatedSelect from "@/components/AnimatedSelect";

import "./overview.css";
import {
  Activity,
  Users,
  ClipboardCheck,
  RefreshCw,
  History,
  Plus,
  CalendarDays,
  ArrowUpRight,
  CheckCircle2,
  MessagesSquare,
} from "lucide-react";
import { useState, useMemo } from "react";
import { demo, type Visit, type Patient } from "./api";

function series(items: { created_at: string }[], days: number, end: Date) {
  const counts = new Map<number, number>();
  for (const item of items) {
    const day = new Date(item.created_at).setHours(0, 0, 0, 0);
    counts.set(day, (counts.get(day) ?? 0) + 1);
  }
  const format = new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
  });
  return Array.from({ length: days }, (_, i) => {
    const date = new Date(
      end.getFullYear(),
      end.getMonth(),
      end.getDate() - days + i + 1,
    );
    return { label: format.format(date), count: counts.get(+date) ?? 0 };
  });
}

export default function Overview({
  people,
  visits,
  open,
  go,
  updated,
  stale,
  refresh,
}: {
  people: Patient[];
  visits: Visit[];
  open: (v: Visit) => void;
  go: (mode: string) => void;
  updated?: Date;
  stale: boolean;
  refresh: () => void;
}) {
  const [days, set] = useState(7);
  const [all, expand] = useState(false);
  const end = new Date();
  const today = +new Date(end.getFullYear(), end.getMonth(), end.getDate());
  const patients = useMemo(
    () => series(people, days, new Date(today)),
    [people, days, today],
  );
  const assessments = useMemo(
    () => series(visits, days, new Date(today)),
    [visits, days, today],
  );
  const max = Math.max(1, ...patients.concat(assessments).map((d) => d.count));
  const emptyPeriod = !patients.concat(assessments).some((d) => d.count);
  const sample = demo && visits.find((v) => v.status === "pose only");
  const labels = new Map(people.map((p) => [p.id, p.label]));
  const queue = visits.filter((v) => v.status === "complete" && !v.reviewed);
  const running = visits.filter((v) =>
    ["queued", "processing"].includes(v.status),
  );
  const follow = visits
    .filter((v) => v.follow_up && v.reviewed)
    .sort((a, b) => a.follow_up!.localeCompare(b.follow_up!));
  const scheduled = new Set(follow.map((v) => v.follow_up));
  const week = Array.from({ length: 7 }, (_, i) => {
    const date = new Date(end.getFullYear(), end.getMonth(), end.getDate() + i);
    const key = [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, "0"),
      String(date.getDate()).padStart(2, "0"),
    ].join("-");
    return { date, key };
  });
  const reviewed = visits.filter((v) => v.reviewed).length;
  const failed = visits.filter((v) =>
    ["rejected", "failed", "cancelled"].includes(v.status),
  ).length;
  const recent = [...visits].sort(
    (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at),
  );
  const cards = [
    {
      name: "Patients",
      value: people.length,
      Icon: Users,
      route: "Patients",
      hint: "Registered",
    },
    {
      name: "Assessments",
      value: visits.length,
      Icon: Activity,
      route: "Assessment History",
      hint: visits.filter((v) => v.status === "complete").length + " completed",
    },
    {
      name: "Awaiting review",
      value: queue.length,
      Icon: ClipboardCheck,
      route: "Review queue",
      hint: "Open review queue",
    },
    {
      name: "Reviewed",
      value: reviewed,
      Icon: CheckCircle2,
      route: "Clinical Reports",
      hint: "Clinical reports",
    },
  ];
  function row(v: Visit, date = false) {
    return (
      <button
        key={v.id}
        className="ghost pulse-row private-fields"
        onClick={() => open(v)}
      >
        <span>{labels.get(v.patient) || "Patient record"}</span>
        <time>
          {date
            ? new Date(v.follow_up + "T00:00:00").toLocaleDateString(
                undefined,
                { month: "short", day: "numeric", year: "numeric" },
              )
            : new Date(v.created_at).toLocaleDateString()}
        </time>
        {!date && (
          <em>
            {v.reviewed
              ? "Reviewed"
              : v.status === "complete"
                ? "Awaiting review"
                : v.status}
          </em>
        )}
        <ArrowUpRight size={15} />
      </button>
    );
  }
  const syncLabel = [
    stale
      ? "Update failed · Last synced"
      : demo
        ? "Local demo · Updated"
        : "Updated",
    updated?.toLocaleTimeString(),
    "· 15s refresh",
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <div className="pulse-board">
      <div className="pulse-head">
        <div>
          <h2>Dashboard</h2>
          <button
            className="ghost pulse-sync"
            onClick={refresh}
            aria-label={syncLabel + " · Refresh dashboard"}
            title="Refresh dashboard"
          >
            <RefreshCw size={14} />
            {syncLabel}
          </button>
        </div>
        <div className="pulse-actions">
          <button className="ghost" onClick={() => go("Assessment History")}>
            <History size={17} />
            Previous assessments
          </button>
          <button onClick={() => go("New Assessment")}>
            <Plus size={18} />
            Run new assessment
          </button>
        </div>
      </div>
      <div className="pulse-focus">
        <div>
          <strong>
            {queue.length
              ? queue.length + " awaiting review"
              : running.length
                ? running.length + " processing"
                : people.length
                  ? "Review queue clear"
                  : "Welcome to StrideGuard"}
          </strong>
          <small>
            {follow.length
              ? "Earliest scheduled follow-up · " + follow[0].follow_up
              : people.length
                ? "No follow-ups scheduled"
                : "Register a fictional patient or explore camera setup with the assistant."}
          </small>
        </div>
        <button className="ghost" onClick={() => go("AI Assistant")}>
          <MessagesSquare size={18} />
          Ask AI Assistant
        </button>
      </div>
      <div className="pulse-stats">
        {cards.map(({ name, value, Icon, route, hint }) => (
          <button key={name} className="ghost" onClick={() => go(route)}>
            <Icon size={20} />
            <span>{name}</span>
            <strong>{value}</strong>
            <small>{hint}</small>
          </button>
        ))}
      </div>
      <div className="pulse-grid">
        <div className="dashcard">
          <div className="pulse-head">
            <h3>
              <Activity size={19} />
              Activity
            </h3>
            <div className="pulse-period">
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
          </div>
          <div className="key">
            <span>
              New patients · {patients.reduce((n, d) => n + d.count, 0)}
            </span>
            <span>
              Assessments · {assessments.reduce((n, d) => n + d.count, 0)}
            </span>
          </div>{" "}
          <div
            className={emptyPeriod ? "bars zero-period" : "bars"}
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
          {emptyPeriod && (
            <div className="row">
              No activity in the last {days} days.
              <button
                className="ghost"
                onClick={() =>
                  go(people.length ? "New Assessment" : "Register patient")
                }
              >
                {people.length ? "Start assessment" : "Add your first patient"}
              </button>
            </div>
          )}
        </div>
        <div className="dashcard">
          <div className="pulse-head">
            <h3>Follow-up calendar</h3>
            <span className="pulse-month">
              {end.toLocaleDateString("en", {
                month: "short",
                year: "numeric",
              })}
            </span>
          </div>
          <div className="pulse-week">
            {week.map(({ date, key }, i) => (
              <time
                key={key}
                dateTime={key}
                aria-current={i === 0 ? "date" : undefined}
                data-booked={scheduled.has(key)}
                aria-label={
                  date.toDateString() +
                  (scheduled.has(key) ? ", follow-up scheduled" : "")
                }
              >
                {date.toLocaleDateString("en", { weekday: "short" })}
                <strong>{date.getDate()}</strong>
              </time>
            ))}
          </div>
          {follow.length ? (
            <>
              {follow.slice(0, all ? undefined : 4).map((v) => row(v, true))}
              {follow.length > 4 && (
                <button className="ghost" onClick={() => expand(!all)}>
                  {all ? "Show less" : "Show all (" + follow.length + ")"}
                </button>
              )}
            </>
          ) : (
            <div className="pulse-empty">
              <CalendarDays />
              No follow-ups scheduled.
              <span>Dates from signed reports appear here.</span>
            </div>
          )}
        </div>
        <div className="dashcard">
          <div className="pulse-head">
            <h3>
              <History size={19} />
              Recent assessments
            </h3>
            <button className="ghost" onClick={() => go("Assessment History")}>
              View history
            </button>
          </div>
          {recent.length ? (
            recent.slice(0, 5).map((v) => row(v))
          ) : (
            <p>Start an assessment to see its progress here.</p>
          )}
        </div>
        <div className="dashcard">
          <h3>
            <ClipboardCheck size={19} />
            Review queue
          </h3>
          {queue.length ? (
            queue.slice(0, 3).map((v) => row(v))
          ) : (
            <p>No assessments awaiting review.</p>
          )}
          <button
            className="ghost pulse-row"
            onClick={() => go("Assessment History")}
          >
            {running.length} active · {failed} rejected, failed or cancelled{" "}
            <ArrowUpRight size={16} />
          </button>
        </div>
      </div>{" "}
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
    </div>
  );
}
