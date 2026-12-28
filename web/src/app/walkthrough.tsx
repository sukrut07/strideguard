"use client";
import { useState } from "react";
const steps = [
  [
    "Prepare",
    "Measure three metres from a standard armchair to a visible line. Keep the path clear and stay beside the participant.",
  ],
  [
    "Rise",
    "Start seated. On the word Go, start the stopwatch and rise from the chair.",
  ],
  [
    "Walk",
    "Walk at a normal pace to the measured line, using the usual walking aid if needed.",
  ],
  [
    "Turn",
    "Turn at the marker and walk back to the chair. Stop if assistance is needed.",
  ],
  [
    "Sit",
    "Stop timing when seated again. Check the recording against the independent stopwatch.",
  ],
];
export default function Walkthrough() {
  const [step, set] = useState(0);
  return (
    <div className="walkthrough">
      <div className="row">
        {steps.map(([name], i) => (
          <button
            key={name}
            className={step === i ? "" : "ghost"}
            aria-pressed={step === i}
            onClick={() => set(i)}
          >
            {i + 1}. {name}
          </button>
        ))}
      </div>
      <p aria-live="polite">{steps[step][1]}</p>
    </div>
  );
}
