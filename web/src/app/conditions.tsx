"use client";

import AnimatedSelect from "@/components/AnimatedSelect";
import { useState } from "react";
import {
  HeartPulse,
  ChartNoAxesColumn,
  Timer,
  Pause,
  Accessibility,
  Footprints,
  HandHelping,
  Armchair,
  Activity,
  RotateCw,
  BatteryMedium,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import "./conditions.css";

const topics = [
  {
    label: "Parkinson’s disease",
    visits: [2.6, 2.3, 2.5, 2.2, 2.3, 2.1],
    unit: "s",
    measure: "Time spent turning",
    term: "Parkinson Disease",
    guide: "parkinsons-disease/treatment",
    page: "parkinsons-follow-up",
    checks: [
      [RotateCw, "Turn time"],
      [Pause, "Pauses"],
      [Accessibility, "Walking aid"],
    ] as const,
    question: "What could help with turning?",
  },
  {
    label: "Stroke recovery",
    visits: [2.4, 2.5, 2.2, 2.3, 2.1, 2.0],
    unit: "s",
    measure: "Time to rise",
    term: "Stroke",
    guide: "stroke/recovery",
    page: "rehabilitation",
    checks: [
      [Timer, "Rise time"],
      [Footprints, "First steps"],
      [HandHelping, "Support"],
    ] as const,
    question: "Which movement should I practise?",
  },
  {
    label: "Knee or hip osteoarthritis",
    visits: [9, 10, 10, 11, 10, 12],
    unit: "stands",
    measure: "Repetitions in 30 seconds",
    term: "Osteoarthritis",
    guide: "osteoarthritis/treatment",
    page: "chair-stand",
    checks: [
      [Armchair, "Chair height"],
      [Timer, "Stand count"],
      [Activity, "Pain notes"],
    ] as const,
    question: "What exercises suit my symptoms?",
  },
  {
    label: "Multiple sclerosis",
    visits: [0.8, 0.7, 0.8, 0.6, 0.7, 0.6],
    unit: "s",
    measure: "Time between steps",
    term: "Multiple Sclerosis",
    guide: "multiple-sclerosis",
    page: "gait-analysis",
    checks: [
      [Footprints, "Step timing"],
      [RotateCw, "Turns"],
      [BatteryMedium, "Fatigue"],
    ] as const,
    question: "How should I track fatigue?",
  },
];

function VisitTrend({ visits, unit, measure }: (typeof topics)[number]) {
  const min = Math.min(...visits);
  const range = Math.max(...visits) - min || 1;
  const points = visits.map((value, i) => ({
    x: 6 + (208 * i) / (visits.length - 1),
    y: 46 - ((value - min) / range) * 36,
    value,
  }));
  const line = points.map(({ x, y }) => [x, y].join(",")).join(" ");
  return (
    <div className="visit-trend">
      <svg
        viewBox="0 0 220 56"
        role="img"
        aria-label={`Example ${measure.toLowerCase()} across six visits in ${unit === "s" ? "seconds" : unit}: ${visits.join(", ")}`}
      >
        <defs>
          <pattern
            id="condition-trend-hatch"
            width="5"
            height="5"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(35)"
          >
            <path d="M0 0V5" stroke="#08716f" strokeWidth="2" opacity=".35" />
          </pattern>
        </defs>
        <path
          d="M6 10H214 M6 28H214 M6 46H214"
          stroke="currentColor"
          strokeDasharray="3 4"
          opacity=".22"
        />
        <polygon
          points={`6,54 ${line} 214,54`}
          fill="url(#condition-trend-hatch)"
        />
        <polyline
          points={line}
          stroke="#10555d"
          strokeWidth="2.5"
          strokeLinejoin="round"
          fill="none"
        />
        {points.map(({ x, y, value }, i) => (
          <circle
            key={i}
            cx={x}
            cy={y}
            r={i === points.length - 1 ? 5 : 3.5}
            fill={i === points.length - 1 ? "#ffdf83" : "#effffe"}
            stroke="#10555d"
            strokeWidth="2"
          >
            <title>{`Visit ${i + 1} · ${value} ${unit}`}</title>
          </circle>
        ))}
      </svg>
      <div>
        <span>
          Visit 1 · {visits[0]} {unit}
        </span>
        <span>Visit {visits.length}</span>
      </div>
    </div>
  );
}

export default function Conditions() {
  const [index, select] = useState(0);
  const topic = topics[index];
  return (
    <div id="conditions">
      <div className="review-tile condition-picker">
        <small>
          <HeartPulse aria-hidden size={20} />
          Health conditions
        </small>
        <h2>
          <label htmlFor="condition-topic">Explore a condition</label>
        </h2>

        <AnimatedSelect
          id="condition-topic"
          value={index}
          onChange={(e) => select(Number(e.target.value))}
        >
          {topics.map(({ label }, i) => (
            <option value={i} key={label}>
              {label}
            </option>
          ))}
        </AnimatedSelect>
        <div className="visit-art">
          <Image
            src="/guide/results-illustration.png"
            alt=""
            width={114}
            height={114}
          />
        </div>
      </div>
      <aside
        className="review-tile reminder"
        aria-live="polite"
        aria-atomic="true"
      >
        <small>
          <ChartNoAxesColumn aria-hidden size={20} />
          Sample visits
        </small>
        <div>
          <strong>
            {topic.visits.at(-1)?.toFixed(topic.unit === "s" ? 1 : 0)}{" "}
            {topic.unit}
          </strong>
          {topic.measure}
        </div>
        <VisitTrend {...topic} />
      </aside>
      <div
        className="review-tile review-notes"
        aria-live="polite"
        aria-atomic="true"
      >
        <strong>What to review</strong>
        <div className="check-icons">
          {topic.checks.map(([Icon, name]) => (
            <span key={name}>
              <Icon aria-hidden />
              {name}
            </span>
          ))}
        </div>
        <strong>Ask your care team</strong>
        <p>{topic.question}</p>
        <div className="review-links">
          <Link href={"/" + topic.page}>Movement guide</Link>
          <a href={"https://www.nhs.uk/conditions/" + topic.guide + "/"}>
            NHS guide
          </a>
          <a
            href={
              "https://clinicaltrials.gov/search?cond=" +
              encodeURIComponent(topic.term)
            }
          >
            Find studies
          </a>
        </div>
      </div>
    </div>
  );
}
