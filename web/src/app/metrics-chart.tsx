"use client";

import {
  ResponsiveContainer,
  ComposedChart,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  Bar,
  Line,
} from "recharts";

export default function MetricsChart({
  chartKey,
  data,
  unit,
  hasLabels,
  isKnee,
  animate,
}: {
  chartKey: string;
  data: { label: string; Before: number; After: number }[];
  unit: string;
  hasLabels: boolean;
  isKnee: boolean;
  animate: boolean;
}) {
  return (
    <ResponsiveContainer
      width="100%"
      height={195}
      initialDimension={{ width: 280, height: 195 }}
    >
      <ComposedChart
        key={chartKey}
        data={data}
        margin={{ top: 14, right: 14, left: 0, bottom: 0 }}
      >
        <defs>
          <pattern
            id="visit-stripes"
            width="6"
            height="6"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(35)"
          >
            <path d="M1 0V6" stroke="var(--before)" strokeWidth="2" />
          </pattern>
          <pattern
            id="visit-dots"
            width="6"
            height="6"
            patternUnits="userSpaceOnUse"
          >
            <circle cx="3" cy="3" r="1.5" fill="var(--after)" />
          </pattern>
        </defs>
        <CartesianGrid
          vertical={false}
          stroke="var(--border)"
          strokeDasharray="4 5"
        />
        <XAxis
          dataKey="label"
          tickLine={false}
          axisLine={false}
          fontSize={11}
          stroke="currentColor"
          minTickGap={3}
        />
        <YAxis
          width={32}
          fontSize={11}
          tickLine={false}
          axisLine={false}
          stroke="currentColor"
          domain={isKnee ? [100, 180] : [0, "auto"]}
        />
        <Tooltip
          cursor={{ fill: "var(--blue)", opacity: 0.09 }}
          contentStyle={{
            background: "var(--surface)",
            borderRadius: 12,
            borderColor: "var(--border)",
          }}
        />
        {["Before", "After"].map((name, i) => {
          const color = i ? "var(--after)" : "var(--before)";
          const props = {
            dataKey: name,
            unit,
            animationDuration: 850,
            animationBegin: i * 110,
            isAnimationActive: animate,
          };
          return hasLabels ? (
            <Bar
              key={name}
              {...props}
              fill={i ? "url(#visit-dots)" : "url(#visit-stripes)"}
              stroke={color}
              radius={[5, 5, 0, 0]}
              maxBarSize={30}
            />
          ) : (
            <Line
              key={name}
              {...props}
              type="monotone"
              stroke={color}
              strokeWidth={3}
              strokeDasharray={i ? "6 5" : undefined}
              dot={{ r: 3, fill: i ? "var(--surface)" : color }}
            />
          );
        })}
      </ComposedChart>
    </ResponsiveContainer>
  );
}
