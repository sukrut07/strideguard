import { useState } from "react";
import { tasks } from "../live/engine";
import { library } from "./movements";

// Illustrative geometry only. None of these examples drive detector thresholds.
const figures = [
  [
    "Squat",
    "Side view · experimental classifier isolated from reports",
    "M56 24L39 50H70L64 80H77 M54 29L96 33",
    56,
    15,
  ],
  [
    "Reverse lunge",
    "Side view · split stance",
    "M52 23V50L82 49V80H94 M52 50L30 73L12 77 M52 29L35 40",
    52,
    14,
  ],
  [
    "Wall push-up",
    "Side view · hands at the wall",
    "M73 26L52 53L33 80H44 M73 30L86 41L103 25 M104 10V81",
    80,
    19,
  ],
  [
    "Plank",
    "Side view · forearms on the floor",
    "M87 46L49 53L12 61V70 M87 46L82 69H109",
    98,
    44,
  ],
  [
    "Glute bridge",
    "Side view · shoulders on the floor",
    "M32 71L60 47L85 33L96 71H109 M32 71H64",
    23,
    69,
  ],
  [
    "Hip hinge",
    "Side view · trunk inclination",
    "M79 35L42 50L49 81H64 M74 37L74 69",
    89,
    31,
  ],
  [
    "Calf raise",
    "Side view · elevated heel",
    "M55 22V51L54 75L68 81 M55 28L67 50",
    55,
    13,
  ],
  [
    "Yoga · Mountain pose",
    "Front view · standing",
    "M60 23V49L54 81 M60 49L66 81 M60 27L44 49 M60 27L76 49",
    60,
    14,
  ],
  [
    "Yoga · Tree pose",
    "Front view · single-leg balance",
    "M60 23V48L55 81 M60 48L82 59L58 63 M60 27L43 38L61 33L77 38L60 27",
    60,
    14,
  ],
  [
    "Yoga · Warrior II",
    "Front view · wide stance",
    "M61 23V51L29 51V80H16 M61 51L101 80H110 M12 29H108",
    61,
    14,
  ],
] as const;
export function Catalog({ start }: { start: (g: string) => void }) {
  const [q, search] = useState(""),
    [filter, choose] = useState("all");
  const matches = (s: string) =>
    s.toLowerCase().includes(q.trim().toLowerCase());
  const groups = [
    ["upper", "Arm raises", library.rightArm[1]],
    ["seated", "Seated march", tasks.left[1]],
    ["lower", "Chair rise and knee bend", tasks.chair[1]],
    ["posture", "Posture snapshot", library.posture[1]],
  ].filter(([, name]) => filter !== "demo" && matches(name));
  const demos = figures.filter(([name]) => filter !== "live" && matches(name));
  return (
    <details className="sg-box">
      <summary>Exercise and posture library</summary>
      <div className="sg-grid">
        <input
          type="search"
          aria-label="Find an exercise"
          placeholder="Search movements or yoga"
          value={q}
          onChange={(e) => search(e.target.value)}
        />
        <select
          aria-label="Tracking support"
          value={filter}
          onChange={(e) => choose(e.target.value)}
        >
          <option value="all">All movements</option>
          <option value="live">Guided tracking</option>
          <option value="demo">Illustrations only</option>
        </select>
      </div>
      {!groups.length && !demos.length && <p>No matching movements.</p>}
      <div className="sg-grid">
        {groups.map(([g, name, instruction]) => (
          <button className="sg-card" key={g} onClick={() => start(g)}>
            <small>
              {g === "lower" ? "Supervision required" : "Guided tracking"}
            </small>
            <strong>{name}</strong>
            <span>{instruction}</span>Review plan →
          </button>
        ))}
        {demos.map(([name, caption, path, x, y]) => (
          <div className="sg-box" key={name}>
            <small>Illustration only</small>
            <h3>{name}</h3>
            <svg
              aria-hidden="true"
              viewBox="0 0 120 94"
              width="100%"
              height="132"
              stroke="var(--a)"
              strokeWidth={4}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            >
              <path stroke="var(--border)" d="M6 84H114" />
              <circle cx={x} cy={y} r={6} />
              <path d={path} />
            </svg>
            <p>{caption}</p>
            <p>Live evaluation unavailable.</p>
          </div>
        ))}
      </div>
    </details>
  );
}
