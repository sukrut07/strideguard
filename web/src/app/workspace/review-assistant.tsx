"use client";
import { useState } from "react";
import { MessagesSquare, ClipboardList } from "lucide-react";
import { demo, type Requester, type Visit } from "./api";
import {
  answerReviewQuestion,
  buildObjectiveSummaryNote,
  defaultChecklist,
  formatChecklistNote,
  type ReviewChecklist,
} from "./review-qa";

type ChatEntry = {
  question: string;
  answer: string;
  source: string;
};

const QUICK_PROMPTS = [
  "Why isn't an automated diagnosis given?",
  "What should I confirm before diagnosing?",
  "Summarize measurements and screening eligibility",
  "Check camera tracking quality and limitations",
  "Compare with previous reviewed visits",
];

export default function ReviewAssistant({
  visit,
  api,
  canInsertNotes,
  onInsertNotes,
}: {
  visit: Visit;
  api: Requester;
  canInsertNotes: boolean;
  onInsertNotes: (text: string) => void;
}) {
  const [checklist, setChecklist] = useState<ReviewChecklist>(() =>
    defaultChecklist(visit),
  );
  const [question, setQuestion] = useState("");
  const [chat, setChat] = useState<ChatEntry[]>([]);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");

  async function ask(rawQuestion: string) {
    const trimmed = rawQuestion.trim();
    if (!trimmed || busy) return;
    let externalTool: string | undefined;
    let prefix = "On-device clinical rules";
    if (demo) {
      setBusy(true);
      try {
        const routed = await api<{ tool?: string; model?: string }>(
          "/coach",
          "POST",
          { question: trimmed },
        );
        if (typeof routed.tool === "string") externalTool = routed.tool;
        if (typeof routed.model === "string") prefix = routed.model;
      } catch {
        prefix = "On-device clinical rules";
      } finally {
        setBusy(false);
      }
    }
    const reply = answerReviewQuestion(
      trimmed,
      visit,
      checklist,
      externalTool,
    );
    setChat((prev) => [
      ...prev.slice(-11),
      {
        question: trimmed,
        answer: reply.answer,
        source: `${prefix} · ${reply.source}`,
      },
    ]);
    setQuestion("");
  }

  return (
    <details open className="panel mobility no-print">
      <summary>
        Diagnosis review Q&amp;A &amp; AI assistant (non-diagnostic)
      </summary>
      <p>
        Answer structured verification questions yourself or ask the review
        assistant to summarize recorded measurements and limitations before
        entering a clinician diagnosis below.
      </p>

      <div className="facts">
        <label>
          1. Clinical exam correlation
          <select
            value={checklist.examCorrelation}
            onChange={(e) =>
              setChecklist((c) => ({ ...c, examCorrelation: e.target.value }))
            }
          >
            <option>Needs independent clinical exam</option>
            <option>Correlated with independent physical exam</option>
            <option>Observation / research only (no diagnosis planned)</option>
          </select>
        </label>
        <label>
          2. Timing &amp; video verification
          <select
            value={checklist.timingVerification}
            onChange={(e) =>
              setChecklist((c) => ({
                ...c,
                timingVerification: e.target.value,
              }))
            }
          >
            <option>Stopwatch and replay cross-checked</option>
            <option>
              Provisional — verify stopwatch timing before relying on screen
            </option>
            <option>Unable to verify — camera tracking obscured</option>
            <option>Unable to verify — assessment incomplete or rejected</option>
          </select>
        </label>
        <label>
          3. Confounder impact (aid, pain, camera)
          <select
            value={checklist.confounderImpact}
            onChange={(e) =>
              setChecklist((c) => ({
                ...c,
                confounderImpact: e.target.value,
              }))
            }
          >
            <option>Minimal reported confounding</option>
            <option>Moderate — account for setup changes, aids, or symptoms</option>
            <option>Significant — do not compare across visits</option>
          </select>
        </label>
        <label>
          4. Safety or steadiness during trial
          <select
            value={checklist.safetyConcern}
            onChange={(e) =>
              setChecklist((c) => ({ ...c, safetyConcern: e.target.value }))
            }
          >
            <option>None observed during attempt</option>
            <option>Unsteadiness or physical assistance required</option>
            <option>Attempt paused or deferred for safety</option>
          </select>
        </label>
        <label>
          5. Follow-up &amp; diagnostic plan
          <select
            value={checklist.nextStep}
            onChange={(e) =>
              setChecklist((c) => ({ ...c, nextStep: e.target.value }))
            }
          >
            <option>Document clinical observations and plan follow-up</option>
            <option>Refer for physiotherapy / balance assessment</option>
            <option>Refer for specialist medical diagnostic evaluation</option>
            <option>
              Repeat with corrected camera view or enter verified manual measures
            </option>
          </select>
        </label>
        <label>
          Additional symptom / clinical context (optional)
          <input
            maxLength={300}
            value={checklist.contextNote}
            onChange={(e) =>
              setChecklist((c) => ({ ...c, contextNote: e.target.value }))
            }
            placeholder="e.g., Right knee stiffness on turn"
          />
        </label>
      </div>

      {canInsertNotes && (
        <div className="row">
          <button
            type="button"
            className="ghost"
            onClick={() => {
              onInsertNotes(formatChecklistNote(visit, checklist));
              setStatus(
                "Inserted Q&A summary into Clinician observations below.",
              );
            }}
          >
            <ClipboardList size={16} aria-hidden /> Insert Q&amp;A into
            observations
          </button>
          <button
            type="button"
            className="ghost"
            onClick={() => {
              onInsertNotes(buildObjectiveSummaryNote(visit));
              setStatus(
                "Inserted objective findings summary into Clinician observations.",
              );
            }}
          >
            Insert objective AI summary
          </button>
        </div>
      )}

      <div>
        <h4>
          <MessagesSquare size={16} aria-hidden /> Ask AI review assistant
        </h4>
        <div className="row">
          {QUICK_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              className="ghost"
              disabled={busy}
              onClick={() => void ask(prompt)}
            >
              {prompt}
            </button>
          ))}
        </div>
        <div
          role="log"
          aria-label="Assessment review assistant log"
          style={{ display: "grid", gap: "0.5rem", marginBlock: "0.6rem" }}
        >
          {chat.map((entry, idx) => (
            <div key={idx} className="panel">
              <strong>{entry.question}</strong>
              <p>{entry.answer}</p>
              <small>{entry.source}</small>
            </div>
          ))}
        </div>
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault();
            void ask(question);
          }}
        >
          <label style={{ flex: "1 1 220px" }}>
            Ask about this assessment or diagnosis limits
            <input
              maxLength={240}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="e.g., Are there quality issues affecting interpretation?"
            />
          </label>
          <button disabled={busy || !question.trim()}>
            {busy ? "Checking…" : demo ? "Ask AI assistant" : "Ask assistant"}
          </button>
        </form>
      </div>
      {status && <p role="status">{status}</p>}
    </details>
  );
}
