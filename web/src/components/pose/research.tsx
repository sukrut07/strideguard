import { useState, useRef, useEffect } from "react";
import type { Reading } from "../../app/workspace/detector";
import { projected } from "./geometry";
import model from "./exercise.json";
import { tracker } from "./network";

function Preview({ samples }: { samples: Reading[] }) {
  const [step] = useState(() => tracker(model));
  const output = useRef<HTMLElement>(null);
  const previous = useRef<Reading | undefined>(undefined);
  useEffect(() => {
    const start = previous.current ? samples.indexOf(previous.current) + 1 : 0;
    previous.current = samples.at(-1);
    for (const r of samples.slice(start)) {
      const angles = (side: number) =>
        r?.status === "Full body visible"
          ? [11, 13, 23, 25, 27].map(
              (id) =>
                projected(r.points, id + side, r.width, r.height, true) ?? NaN,
            )
          : [];
      const { phase, reps, match } = step(r?.ms ?? NaN, angles(0), angles(1));
      if (output.current)
        output.current.textContent =
          phase === "Unknown"
            ? "Waiting for a clear standing pose"
            : phase +
              " · " +
              (match === undefined
                ? "Gathering motion"
                : match
                  ? "Squat pattern"
                  : "No consistent match") +
              " · " +
              reps +
              " experimental cycles";
    }
  }, [samples, step]);
  return <strong ref={output} />;
}
export default function Research({ samples }: { samples: Reading[] }) {
  const [open, set] = useState(false);
  return (
    <details className="research" onToggle={(e) => set(e.currentTarget.open)}>
      <summary>Research preview · squat pattern</summary>
      <p>
        Begin standing. Keep both arms, legs and feet visible for 96
        observations. Cycle counts are unvalidated and excluded from screening
        and reports.
      </p>
      {open && samples.length > 0 && <Preview samples={samples} />}
      <p>
        Offline left-side test · 321 of 1,000 squat rows missed and 253 of 5,208
        other rows flagged. Live accuracy is unknown.
      </p>
    </details>
  );
}
