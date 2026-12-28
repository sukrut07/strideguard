import { useState } from "react";
import type { Reading } from "../../app/workspace/detector";
import { projected } from "./geometry";
import model from "./exercise.json";
import { predict } from "./network";

function classify(r?: Reading) {
  if (r?.status !== "Full body visible") return;
  const sides = [0, 1].map((side) =>
    predict(
      [11, 13, 23, 25, 27].map(
        (id) => projected(r.points, id + side, r.width, r.height) ?? NaN,
      ),
      model,
    ),
  );
  if (sides.some((v) => v === undefined)) return;
  if (sides.every((v) => v! >= model.threshold))
    return "Both sides resemble training squat frames.";
  if (sides.every((v) => v! < model.threshold))
    return "Neither side matched the squat pattern.";
  return "Sides disagree. No consistent match.";
}
export default function Research({ reading }: { reading?: Reading }) {
  const [open, set] = useState(false);
  return (
    <details onToggle={(e) => set(e.currentTarget.open)}>
      <summary>Research preview · squat pattern</summary>
      <p>
        Experimental frame comparison only. On exercise data it missed 384 of
        1,000 squat frames and flagged 907 of 5,208 other frames. Excluded from
        counting, screening and reports.
      </p>
      {open && (
        <strong>
          {classify(reading) ??
            "Waiting for both arms, legs and feet to be visible."}
        </strong>
      )}
    </details>
  );
}
