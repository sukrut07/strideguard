import type { Requester } from "./api";
import { useState, useRef } from "react";
import Link from "next/link";

type Group = {
  group: string;
  total: number;
  missing: number;
  correct: number;
  participants: number;
};
type Row = {
  participant: string;
  recording: string;
  split: string;
  group: string;
  expected: string;
  observed: string | null;
};
function analyze(rows: Row[]): Group[] {
  if (!Array.isArray(rows) || !rows.length)
    throw Error("Choose a nonempty JSON array.");
  const participants = new Map<string, string>(),
    recordings = new Map<string, string>(),
    groups = new Map<string, Row[]>();
  for (const r of rows) {
    if (
      !r ||
      ![r.participant, r.recording, r.split, r.group, r.expected].every(
        (k) => typeof k === "string" && k.trim(),
      ) ||
      !(
        r.observed === null ||
        (typeof r.observed === "string" && r.observed.trim())
      ) ||
      !["train", "validation", "test"].includes(r.split)
    )
      throw Error("Missing fields or invalid split.");
    for (const [key, map] of [
      [r.participant, participants],
      [r.recording, recordings],
    ] as const) {
      if (map.has(key) && map.get(key) !== r.split)
        throw Error(
          "Split overlap. Keep each participant and recording in one split.",
        );
      map.set(key, r.split);
    }
    if (r.split !== "test") continue;
    if (!groups.has(r.group)) groups.set(r.group, []);
    groups.get(r.group)!.push(r);
  }
  if (!groups.size) throw Error("No held-out test rows.");
  return [...groups.entries()].map(([group, list]) => ({
    group,
    total: list.length,
    missing: list.filter((r) => r.observed === null).length,
    correct: list.filter((r) => r.expected === r.observed).length,
    participants: new Set(list.map((r) => r.participant)).size,
  }));
}
type Counts = Pick<Group, "total" | "missing" | "correct">;
type Summary = {
  calibration: string;
  observations: { metric: string; value: number; sources: string[] }[];
};
export function Research({ api }: { api: Requester }) {
  const version = useRef(0);
  const [previous, remember] = useState<Counts>();
  const [result, display] = useState<Summary>();
  const [busy, wait] = useState(false);
  function clear() {
    version.current++;
    set([]);
    display(undefined);
    error("");
    wait(false);
  }
  const [report, set] = useState<Group[]>([]),
    [err, error] = useState("");
  return (
    <div className="sg-box">
      <h1>Research workspace</h1>
      <p>
        Check held-out action recognition by supplied subgroup. Use licensed,
        pseudonymous observations with permission for comparison. No images or
        patient records.
      </p>
      <Link href="/testing">Published model evaluation</Link> ·{" "}
      <Link href="/methodology">Methods</Link>
      <h2>Evaluate a local prediction file</h2>
      <p>
        Use one JSON array with participant, recording, split (train, validation
        or test), group, expected and observed. Use null for a missed detection.
        Files stay in this tab.
      </p>
      <label>
        Prediction file · JSON up to 5 MB
        <input
          type="file"
          accept=".json"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            clear();
            const request = version.current;
            if (!file) return;
            try {
              if (file.size > 5000000) throw Error("File too large.");
              const rows = analyze(JSON.parse(await file.text()));
              if (request === version.current) set(rows);
            } catch (e) {
              if (request !== version.current) return;
              error(
                e instanceof SyntaxError
                  ? "Invalid JSON."
                  : e instanceof Error
                    ? e.message
                    : "Cannot load this file.",
              );
            }
          }}
        />
      </label>
      {err && <p role="alert">{err}</p>}
      {report.length > 0 && (
        <>
          <p>
            Exact label matches out of all test rows, including missed
            detections. Small or imbalanced samples can mislead.
          </p>
          <div className="sg-grid">
            {report.map((r) => (
              <div key={r.group} className="sg-box">
                <h3>{r.group}</h3>
                <meter
                  value={r.correct}
                  max={r.total}
                  aria-label="Correct labels"
                />
                <p>
                  {r.correct} / {r.total} correct · {r.missing} missing ·{" "}
                  {r.participants} participants
                </p>
              </div>
            ))}
          </div>
          {process.env.NEXT_PUBLIC_RESEARCH_SUMMARY === "true" && (
            <section>
              <h2>Research summary</h2>
              <p>
                Send only total, missing and correct counts to the research API.
                Compare files only when labels and protocols match.
              </p>
              {previous && !result && (
                <p>
                  Previous totals · {previous.total} rows · {previous.missing}{" "}
                  missing · {previous.correct} correct
                </p>
              )}
              <button
                onClick={async () => {
                  const request = version.current;
                  const current = report.reduce(
                    (a, r) => ({
                      total: a.total + r.total,
                      missing: a.missing + r.missing,
                      correct: a.correct + r.correct,
                    }),
                    { total: 0, missing: 0, correct: 0 },
                  );
                  wait(true);
                  error("");
                  try {
                    const summary = await api<Summary>(
                      "/research/summary",
                      "POST",
                      { current, previous },
                    );
                    if (request === version.current) {
                      display(summary);
                      remember(current);
                    }
                  } catch {
                    if (request === version.current)
                      error(
                        "Summary unavailable. Check research access and retry.",
                      );
                  } finally {
                    if (request === version.current) wait(false);
                  }
                }}
                disabled={busy || !!result}
              >
                {busy ? "Checking…" : "Send counts for summary"}
              </button>
              {result && (
                <div role="status">
                  <p>{result.calibration}</p>
                  {result.observations.map((f) => (
                    <p key={f.metric}>
                      {f.metric.replaceAll("_", " ")} · {f.value} (
                      {f.sources.join(", ")})
                    </p>
                  ))}
                </div>
              )}
            </section>
          )}
          <button
            onClick={() => {
              clear();
              remember(undefined);
            }}
          >
            Clear comparison
          </button>
        </>
      )}
    </div>
  );
}
