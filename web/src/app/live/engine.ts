import type { Reading } from "../workspace/detector";

export const tasks = {
  chair: [
    "Chair stands",
    "Start seated, rise fully and sit again. Use a side view.",
  ],
  arms: [
    "Bilateral arm raise",
    "Face the camera. Start with both arms down, then lift both wrists above shoulder level and lower.",
  ],
  left: [
    "Left seated march",
    "Face the camera while seated. Start with feet down. Lift the left knee, then lower it.",
  ],
  right: [
    "Right seated march",
    "Face the camera while seated. Start with feet down. Lift the right knee, then lower it.",
  ],
  bend: [
    "Knee bends",
    "Start standing side-on. Bend both knees, then return to standing. Sitting and rising can look the same to the camera. Confirm the movement yourself.",
  ],
};
export type Task = keyof typeof tasks;
export const modes = {
  "Seated review": ["left", "right"],
  "Upper body": ["arms"],
  "Mobility review": ["chair", "arms", "bend"],
  "Parkinson’s follow-up": ["left", "right", "arms"],
  "Stroke recovery": ["arms", "left", "right"],
  "Knee or hip osteoarthritis": ["chair", "bend"],
  "Multiple sclerosis": ["left", "right"],
  "CDC chair stand": ["chair"],
} satisfies Record<string, Task[]>;
export type Mode = keyof typeof modes;
export const source =
  "https://www.cdc.gov/steadi/media/pdfs/steadi-assessment-30sec-508.pdf";
export type Trial = {
  task: Task;
  mode: Mode;
  seconds: number;
  date: string;
  hits: number[];
  trace: [number, number][];
  coverage: number;
  issue: string;
  range: number[];
  target: number;
  review?: { age: number; group: string; count: number; cutoff: number };
};
// Trials retain the target agreed for that attempt. Only scored trials count.
export function achieved(row: Trial) {
  return (
    !row.issue &&
    row.hits.length > 0 &&
    (row.mode === "CDC chair stand"
      ? !!row.review
      : row.hits.length >= row.target)
  );
}

export function progress(mode: Mode, current: Task, rows: Trial[]) {
  const plan: Task[] = modes[mode];
  const completed = new Set(
    rows
      .filter((row) => row.mode === mode && achieved(row))
      .map((row) => row.task),
  );
  const index = plan.indexOf(current);
  const next = [...plan.slice(index + 1), ...plan.slice(0, index)].find(
    (id) => !completed.has(id),
  );
  return { plan, completed, next };
}

export function threshold(age: number, group: string) {
  if (
    !Number.isInteger(age) ||
    age < 60 ||
    age > 94 ||
    !["Men", "Women"].includes(group)
  )
    return;
  return (
    group === "Men" ? [14, 12, 12, 11, 10, 8, 7] : [12, 11, 10, 10, 9, 8, 4]
  )[Math.floor((age - 60) / 5)];
}
function observed(value: number | undefined): value is number {
  return value !== undefined && Number.isFinite(value);
}

export function signal(task: Task, r: Reading) {
  if (r.status !== "Full body visible") return;
  if (task === "arms")
    return observed(r.leftArm) && observed(r.rightArm)
      ? Math.min(r.leftArm, r.rightArm)
      : undefined;
  if (task === "left" || task === "right") {
    const lift = task === "left" ? r.leftLift : r.rightLift;
    return observed(lift) ? lift : undefined;
  }
  // Both lower-body tasks require a measured hip displacement from rest.
  if (observed(r.hip) && observed(r.left) && observed(r.right))
    return (r.left + r.right) / 2;
}
export function posture(task: Task, r: Reading) {
  const v = signal(task, r);
  if (v === undefined) return "Unclear";
  if (task === "chair" || task === "bend")
    return v >= 155 ? "Extended" : v <= 120 ? "Flexed" : "Transition";
  if (task === "arms")
    return v > 0.08
      ? "Raised"
      : Math.max(r.leftArm!, r.rightArm!) < -0.4
        ? "Lowered"
        : "Transition";
  return v > 0.19 ? "Lifted" : v < 0.06 ? "Lowered" : "Transition";
}
export class Counter {
  task: Task;
  hits: number[] = [];
  trace: [number, number][] = [];
  samples = 0;
  valid = 0;
  last = -1;
  maxGap = 0;
  candidate = "";
  since = 0;
  armed = false;
  baseHip = 0;
  min = Infinity;
  max = -Infinity;
  conflict = false;
  pending = false;
  fullCycle: boolean;
  constructor(task: Task, fullCycle = false) {
    this.fullCycle = fullCycle;
    this.task = task;
  }
  measurement(r: Reading) {
    return signal(this.task, r);
  }
  position(r: Reading) {
    return posture(this.task, r);
  }
  feed(t: number, r: Reading) {
    this.samples++;
    if (r.status === "Multiple people visible") this.conflict = true;
    const v = this.measurement(r);
    if (v === undefined) {
      if (this.fullCycle) {
        this.pending = false;
        this.armed = false;
      }
      this.candidate = "";
      return;
    }
    this.valid++;
    if (!this.trace.length || t - this.trace[this.trace.length - 1][0] >= 0.1)
      this.trace.push([t, v]);
    const gap = t - Math.max(0, this.last);
    if (gap > 0.4) {
      this.armed = false;
      this.pending = false;
      this.candidate = "";
    }
    this.maxGap = Math.max(this.maxGap, gap);
    this.last = t;
    this.min = Math.min(this.min, v);
    this.max = Math.max(this.max, v);
    const phase = this.position(r);
    if (phase !== this.candidate) {
      this.candidate = phase;
      this.since = t;
      return;
    }
    if (t - this.since < 0.14 || phase === "Transition") return;
    const rest =
      this.task === "chair"
        ? "Flexed"
        : this.task === "bend"
          ? "Extended"
          : "Lowered";
    if (phase === rest) {
      if (this.pending) {
        this.hits.push(Number(this.since.toFixed(2)));
        this.pending = false;
      }
      if (!this.armed && observed(r.hip)) this.baseHip = r.hip;
      this.armed = true;
    } else if (this.armed) {
      if (
        this.task === "chair" &&
        (!observed(r.hip) || this.baseHip - r.hip < 0.04)
      )
        return;
      if (
        this.task === "bend" &&
        (!observed(r.hip) || r.hip - this.baseHip < 0.035)
      )
        return;
      if (this.fullCycle) this.pending = true;
      else this.hits.push(Number(this.since.toFixed(2)));
      this.armed = false;
    }
  }
  finish(mode: Mode, seconds: number, target: number, stopped = false): Trial {
    const coverage = this.valid / Math.max(1, this.samples);
    const issue = stopped
      ? "Stopped early"
      : this.conflict
        ? "Multiple people detected"
        : coverage < 0.85 ||
            this.valid < seconds * 4 ||
            Math.max(this.maxGap, seconds - this.last) > 0.6
          ? "Insufficient continuous tracking"
          : "";
    return {
      mode,
      seconds,
      target,
      task: this.task,
      date: new Date().toISOString(),
      hits: this.hits,
      trace: this.trace,
      coverage: Math.floor(coverage * 100),
      issue,
      range: this.valid ? [this.min, this.max] : [],
    };
  }
}
export function interpret(t: Trial) {
  if (t.issue)
    return (
      t.issue + ". No performance comparison. Repeat only when appropriate."
    );
  const n = t.hits.length;
  const event =
    n === 0
      ? "No complete movement detected. Check the starting posture and visibility."
      : n +
        " movement" +
        (n === 1 ? "" : "s") +
        " detected in " +
        t.seconds +
        " s.";
  if (t.review) {
    const { count, cutoff, age, group } = t.review;
    return (
      event +
      " Clinician count " +
      count +
      " (" +
      age +
      " years, " +
      group +
      "). " +
      (count < cutoff
        ? "Below the CDC reference of " +
          cutoff +
          ". Review fall risk with the clinician."
        : "At or above the CDC reference of " +
          cutoff +
          ". Falls remain possible.")
    );
  }
  if (t.mode === "CDC chair stand")
    return (
      event +
      " Confirm the protocol and manual count before comparing with CDC reference values."
    );
  return (
    event +
    " " +
    (n >= t.target
      ? "Clinician target met."
      : t.target - n + " short of the clinician target.") +
    " This target is specific to this session."
  );
}

// Guided unilateral trials reuse temporal gates only. Keep the bilateral
// detector unchanged and never infer the missing wrist from its opposite.
export class SingleArmCounter extends Counter {
  side: "rightArm" | "leftArm";
  constructor(side: "rightArm" | "leftArm") {
    super("arms", true);
    this.side = side;
  }
  measurement(r: Reading) {
    if (r.status !== "Full body visible") return;
    const other = this.side === "rightArm" ? r.leftArm : r.rightArm;
    if (!observed(other) || other >= -0.4) return;
    const value = r[this.side];
    return observed(value) ? value : undefined;
  }
  position(r: Reading) {
    const value = this.measurement(r);
    return value === undefined
      ? "Unclear"
      : value > 0.08
        ? "Raised"
        : value < -0.4
          ? "Lowered"
          : "Transition";
  }
}
