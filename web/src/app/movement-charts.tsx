"use client";

import { Area, AreaChart, Pie, PieChart, ResponsiveContainer } from "recharts";

function Ring({
  first,
  second,
  colors,
}: {
  first: number;
  second: number;
  colors: [string, string];
}) {
  return (
    <PieChart width={72} height={72} accessibilityLayer={false}>
      <Pie
        data={[
          { value: first, fill: colors[0] },
          { value: second, fill: colors[1] },
        ]}
        dataKey="value"
        innerRadius={22}
        outerRadius={32}
        startAngle={90}
        endAngle={-270}
        paddingAngle={4}
        cornerRadius={3}
        stroke="none"
        isAnimationActive={false}
      />
    </PieChart>
  );
}

const example = [5, 14, 18, 13, 7, 5, 14, 39, 60, 53, 28, 9, 5].map(
  (angle) => ({ angle }),
);

export function MovementPreview() {
  return (
    <div className="movement-preview" aria-hidden="true">
      <div>
        <Ring first={60} second={40} colors={["#10483d", "#f9ffe9"]} />
        60% stance
      </div>
      <div>
        <ResponsiveContainer
          width="100%"
          height={72}
          initialDimension={{ width: 120, height: 72 }}
        >
          <AreaChart
            data={example}
            accessibilityLayer={false}
            margin={{ top: 10, bottom: 7, left: 2, right: 2 }}
          >
            <defs>
              <pattern
                id="stride-lines"
                width="5"
                height="5"
                patternUnits="userSpaceOnUse"
                patternTransform="rotate(35)"
              >
                <path d="M1 0V5" stroke="#10483d" strokeWidth="1.5" />
              </pattern>
            </defs>
            <Area
              type="monotone"
              dataKey="angle"
              stroke="#10483d"
              strokeWidth={3}
              fill="url(#stride-lines)"
              fillOpacity={1}
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
        Knee flexion (°)
      </div>
    </div>
  );
}

export function CoverageRing({
  tracked,
  total,
}: {
  tracked: number;
  total: number;
}) {
  if (!total) return null;
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 14,
        marginBottom: 12,
      }}
    >
      <div aria-hidden="true">
        <Ring
          first={tracked}
          second={total - tracked}
          colors={["#19b999", "#dd9841"]}
        />
      </div>
      <div>
        <strong>{Math.round((tracked / total) * 100)}% pose coverage</strong>
        <br />
        {tracked} of {total} frames with landmarks
      </div>
    </div>
  );
}
