"use client";

import {
  AreaChart,
  Area,
  ReferenceDot,
  ResponsiveContainer,
  XAxis,
  YAxis,
  Tooltip,
} from "recharts";
import "./knee-grid.css";

type Sample = { t: number; left?: number; right?: number };

export function KneeGrid({
  data,
  current,
  live = false,
}: {
  data: Sample[];
  current: Sample;
  live?: boolean;
}) {
  return (
    <div className="knee-grid">
      {(["left", "right"] as const).map((side) => {
        const values = data.flatMap((row) =>
          row[side] == null ? [] : [row[side]],
        );
        const value = current[side];
        const color = side === "left" ? "#08665d" : "#594299";
        return (
          <section key={side} aria-label={side + " knee angle"}>
            <div>{side === "left" ? "Left" : "Right"} knee</div>
            <strong>{value == null ? "—" : value + "°"}</strong>
            {values.length ? (
              <>
                <ResponsiveContainer
                  width="100%"
                  height={78}
                  initialDimension={{ width: 220, height: 78 }}
                >
                  <AreaChart
                    data={data}
                    margin={{ top: 6, left: 5, right: 5, bottom: 4 }}
                  >
                    <XAxis
                      hide
                      dataKey="t"
                      type="number"
                      domain={["dataMin", "dataMax"]}
                    />
                    <YAxis hide domain={[0, 180]} />
                    <Tooltip
                      labelFormatter={(t) => Number(t).toFixed(2) + " s"}
                      contentStyle={{ background: "#fff", borderRadius: 10 }}
                    />
                    <Area
                      dataKey={side}
                      name="Angle"
                      unit="°"
                      type="linear"
                      strokeWidth={2}
                      stroke={color}
                      fill={color}
                      fillOpacity={0.14}
                      dot={values.length === 1}
                      isAnimationActive={false}
                    />
                    {value != null && (
                      <ReferenceDot
                        x={current.t}
                        y={value}
                        r={4}
                        fill={color}
                        stroke="white"
                        strokeWidth={2}
                      />
                    )}
                  </AreaChart>
                </ResponsiveContainer>
                <span>
                  {Math.min(...values)}° – {Math.max(...values)}°
                </span>
              </>
            ) : (
              <span>No usable samples</span>
            )}
          </section>
        );
      })}
      <small>
        2D hip–knee–ankle angles · {live ? "Recent" : "Recording"} min–max. Gaps
        indicate unavailable estimates. Camera angle affects results.
      </small>
    </div>
  );
}
