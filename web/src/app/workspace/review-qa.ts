import type { Visit } from "./api";

export type ReviewChecklist = {
  examCorrelation: string;
  timingVerification: string;
  confounderImpact: string;
  safetyConcern: string;
  nextStep: string;
  contextNote: string;
};

export type ReviewIntent =
  | "diagnosis"
  | "checklist"
  | "metrics"
  | "quality"
  | "comparison"
  | "overview";

export type ReviewAnswer = {
  intent: ReviewIntent;
  answer: string;
  source: string;
};

export function defaultChecklist(visit: Visit): ReviewChecklist {
  const ctx = visit.setup?.context;
  const info = visit.interpretation;
  const timingVerification =
    visit.status !== "complete"
      ? "Unable to verify — assessment incomplete or rejected"
      : info?.quality_status === "Obscured"
        ? "Unable to verify — camera tracking obscured"
        : ctx?.verified
          ? "Stopwatch and replay cross-checked"
          : "Provisional — verify stopwatch timing before relying on screen";
  return {
    examCorrelation: "Needs independent clinical exam",
    timingVerification,
    confounderImpact:
      ctx?.modifications || (info?.confounding_factors?.length ?? 0) > 0
        ? "Moderate — account for setup changes, aids, or symptoms"
        : "Minimal reported confounding",
    safetyConcern: "None observed during attempt",
    nextStep:
      visit.status === "complete"
        ? "Document clinical observations and plan follow-up"
        : "Repeat with corrected camera view or enter verified manual measures",
    contextNote: "",
  };
}

function summarizeMeasurements(visit: Visit): string {
  const info = visit.interpretation;
  const parts: string[] = [];
  if (info?.measured_values) {
    for (const [k, v] of Object.entries(info.measured_values)) {
      parts.push(`${k}: ${v}`);
    }
  }
  const metrics = info?.camera_estimates && Object.keys(info.camera_estimates).length
    ? info.camera_estimates
    : visit.result?.metrics;
  if (metrics) {
    for (const [k, v] of Object.entries(metrics)) {
      parts.push(`Camera ${k}: ${v}`);
    }
  }
  if (visit.result?.summary) {
    const s = visit.result.summary;
    parts.push(
      `Demo squat tracking: ${s.detected}/${s.samples} frames detected, knee ${s.low.toFixed(1)}°–${s.high.toFixed(1)}°, peak tilt ${s.tilt.toFixed(1)}°`,
    );
  }
  if (visit.setup?.guided) {
    const g = visit.setup.guided;
    const completed = g.steps.filter((s) => s.outcome === "completed").length;
    parts.push(
      `Guided steps: ${completed}/${g.steps.length} auto-confirmed (${g.plan.state.replaceAll("_", " ")})`,
    );
  }
  if (visit.result?.live) {
    parts.push(`Live self-test tasks recorded: ${visit.result.live.trials.length}`);
  }
  return parts.length
    ? parts.join("; ")
    : "No quantitative measurements available for this record.";
}

function summarizeTracking(visit: Visit): string {
  const info = visit.interpretation;
  const frames = visit.result?.frames;
  const frameStats = frames?.length
    ? `${frames.filter((f) => f.points?.length).length}/${frames.length} sampled frames tracked`
    : undefined;
  const bits = [
    `Status: ${visit.status}`,
    info ? `Quality: ${info.quality_status}` : undefined,
    info ? `Protocol: ${info.protocol_status}` : undefined,
    frameStats,
    visit.result?.reason ? `Reason: ${visit.result.reason}` : undefined,
  ].filter(Boolean);
  return bits.join(" · ");
}

function summarizeConfounders(visit: Visit): string {
  const ctx = visit.setup?.context;
  if (!ctx) return "No intake condition snapshot attached.";
  const fields = [
    ["Aid", ctx.aid],
    ["Pain", ctx.pain],
    ["Fatigue", ctx.fatigue],
    ["Footwear", ctx.footwear],
    ["Assistance", ctx.assistance],
    ["Changes", ctx.changes],
    ["Modifications", ctx.modifications],
    ["Camera", ctx.camera],
  ]
    .filter(([, value]) => value !== undefined && value !== null && String(value).trim() !== "")
    .map(([label, value]) => `${label}: ${value}`);
  return fields.length ? fields.join(" · ") : "No confounders recorded.";
}

function pendingChecks(visit: Visit): string[] {
  const checks: string[] = [];
  const info = visit.interpretation;
  const ctx = visit.setup?.context;
  if (visit.status !== "complete") {
    checks.push("Confirm why the capture did not complete (" + (visit.result?.reason || visit.status) + ") before interpreting any estimate.");
  }
  if (ctx && !ctx.verified) {
    checks.push("Cross-check an independent stopwatch time or rep count against playback.");
  }
  if (info?.quality_status && info.quality_status !== "Visible") {
    checks.push(`Tracking status is ${info.quality_status}; verify joint positions on video replay or re-record.`);
  }
  if (info?.protocol_status === "Modified") {
    checks.push("Protocol was modified, so standard screening references are withheld.");
  }
  if (info?.reference_observation) {
    checks.push(`Reference note: ${info.reference_observation}`);
  } else if (info && !info.reference_eligibility) {
    checks.push("Verify whether standard reference eligibility criteria (task, verified protocol, age) apply.");
  }
  if (!visit.reviewed) {
    checks.push("Correlate with independent clinical exam before checking 'sign this conclusion' or entering a diagnosis.");
  }
  return checks;
}

export function formatChecklistNote(
  visit: Visit,
  checklist: ReviewChecklist,
): string {
  const lines = [
    `Pre-diagnosis review Q&A (${visit.interpretation?.assessment_type || "Assessment"}):`,
    `- Exam correlation: ${checklist.examCorrelation}`,
    `- Timing & replay verification: ${checklist.timingVerification}`,
    `- Confounders / setup impact: ${checklist.confounderImpact}`,
    `- Safety / steadiness during attempt: ${checklist.safetyConcern}`,
    `- Planned next step: ${checklist.nextStep}`,
  ];
  if (checklist.contextNote.trim()) {
    lines.push(`- Operator review context: ${checklist.contextNote.trim()}`);
  }
  return lines.join("\n");
}

export function buildObjectiveSummaryNote(visit: Visit): string {
  const info = visit.interpretation;
  const lines = [
    `Objective session summary (non-diagnostic · ${visit.interpretation?.assessment_type || visit.status}):`,
    `- Tracking & protocol: ${summarizeTracking(visit)}`,
    `- Measurements: ${summarizeMeasurements(visit)}`,
  ];
  if (info?.reference_observation) {
    lines.push(`- Reference comparison: ${info.reference_observation}`);
  }
  if (info?.limitations?.length) {
    lines.push(`- Recorded limitations: ${info.limitations.join(" | ")}`);
  }
  return lines.join("\n");
}

export function classifyReviewQuestion(
  question: string,
  externalTool?: string,
): ReviewIntent {
  const q = question.toLowerCase();
  if (
    /diagnos|condition|parkinson|stroke|disease|medicat|treat|predict|fall risk|do i have|prognos/.test(
      q,
    ) ||
    externalTool === "unsupported"
  ) {
    return "diagnosis";
  }
  if (
    /question|checklist|before signing|confirm|what should i check|verify/.test(q) ||
    externalTool === "protocol"
  ) {
    return "checklist";
  }
  if (
    /compar|previous|prior|baseline|change|trend|asymmetr|left.*right/.test(q) ||
    externalTool === "comparison"
  ) {
    return "comparison";
  }
  if (
    /quality|track|obscur|uncertain|limit|reject|fail|why.*unavail|frame|visib|camera/.test(
      q,
    ) ||
    externalTool === "tracking" ||
    externalTool === "framing"
  ) {
    return "quality";
  }
  if (
    /metric|tug|second|time|steadi|cdc|count|score|angle|knee|tilt|result|summar/.test(
      q,
    ) ||
    externalTool === "results" ||
    externalTool === "angles"
  ) {
    return "metrics";
  }
  return "overview";
}

export function answerReviewQuestion(
  question: string,
  visit: Visit,
  checklist: ReviewChecklist,
  externalTool?: string,
): ReviewAnswer {
  const intent = classifyReviewQuestion(question, externalTool);
  const info = visit.interpretation;
  const checks = pendingChecks(visit);

  if (intent === "diagnosis") {
    return {
      intent,
      source: "Clinical safety boundary",
      answer: [
        "StrideGuard cannot make a medical diagnosis, determine fall risk independently, predict progression, or recommend treatment.",
        "Only a qualified clinician may record an established diagnosis in 'Clinician-entered diagnosis, if established' after independent physical evaluation.",
        `Recorded evidence: ${summarizeTracking(visit)}. ${summarizeMeasurements(visit)}`,
        checks.length
          ? "Check before signing: " + checks.join(" ")
          : "All protocol gates appear recorded; correlate findings clinically.",
      ].join(" "),
    };
  }

  if (intent === "checklist") {
    return {
      intent,
      source: "Review checklist guide",
      answer: [
        `Current Q&A status: Exam = ${checklist.examCorrelation}; Verification = ${checklist.timingVerification}; Confounders = ${checklist.confounderImpact}.`,
        checks.length
          ? "Remaining verification items: " + checks.join(" ")
          : "No unresolved protocol blockers flagged for this record.",
        `Confounders: ${summarizeConfounders(visit)}.`,
      ].join(" "),
    };
  }

  if (intent === "quality") {
    const limits = info?.limitations?.length
      ? info.limitations.join(" ")
      : "No extra quality limitations recorded.";
    return {
      intent,
      source: "Tracking & limitations",
      answer: `${summarizeTracking(visit)}. ${limits} Note: 2D MediaPipe projections depend on camera angle and continuous joint visibility.`,
    };
  }

  if (intent === "comparison") {
    const comp = info?.previous_visit_comparison;
    if (!comp) {
      return {
        intent,
        source: "Longitudinal check",
        answer:
          "No comparable reviewed prior visit is attached. Ensure prior visits share the same task, verified standard protocol, and compatible conditions.",
      };
    }
    const diffs = Object.entries(comp.metrics).map(
      ([k, v]) =>
        `${k}: ${v.previous} → ${v.current} (Δ ${v.delta}${v.percent !== null ? `, ${v.percent}%` : ""})`,
    );
    return {
      intent,
      source: "Visit comparison",
      answer: [
        `Compared against ${new Date(comp.date).toLocaleDateString()}.`,
        diffs.length ? diffs.join(" · ") : "No equivalent metrics matched.",
        `Changed conditions: ${comp.changed.join(", ") || "None recorded"}. Numerical changes alone do not confirm clinical change.`,
      ].join(" "),
    };
  }

  if (intent === "metrics") {
    const events = visit.result?.events
      ? " Events: " +
        Object.entries(visit.result.events)
          .map(([k, v]) => `${k} ${v.toFixed(2)} s`)
          .join(", ") +
        "."
      : "";
    const ref = info?.reference_observation
      ? ` Reference comparison: ${info.reference_observation}`
      : " Standard screening reference is withheld unless standard protocol, age, and verified review gates are met.";
    return {
      intent,
      source: "Measured findings",
      answer: `${summarizeMeasurements(visit)}.${events}${ref}`,
    };
  }

  return {
    intent: "overview",
    source: "Assessment overview",
    answer: `${summarizeTracking(visit)}. ${summarizeMeasurements(visit)}. Confounders: ${summarizeConfounders(visit)}.${info?.reference_observation ? " " + info.reference_observation : ""} Review observations and sign only after clinical correlation.`,
  };
}
