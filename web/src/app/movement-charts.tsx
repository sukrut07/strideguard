"use client";

function Ring({
  first,
  second,
  colors,
}: {
  first: number;
  second: number;
  colors: [string, string];
}) {
  const total = Math.max(1, first + second);
  const r = 27;
  const c = 2 * Math.PI * r;
  const firstLen = Math.max(0, (first / total) * c - 4);
  const secondLen = Math.max(0, (second / total) * c - 4);
  return (
    <svg width="72" height="72" viewBox="0 0 72 72" aria-hidden="true">
      <circle
        cx="36"
        cy="36"
        r={r}
        fill="none"
        stroke={colors[1]}
        strokeWidth="10"
        strokeDasharray={`${secondLen} ${c}`}
        strokeDashoffset={-(firstLen + 4)}
        strokeLinecap="round"
        transform="rotate(-90 36 36)"
      />
      <circle
        cx="36"
        cy="36"
        r={r}
        fill="none"
        stroke={colors[0]}
        strokeWidth="10"
        strokeDasharray={`${firstLen} ${c}`}
        strokeLinecap="round"
        transform="rotate(-90 36 36)"
      />
    </svg>
  );
}

const example = [5, 14, 18, 13, 7, 5, 14, 39, 60, 53, 28, 9, 5];

export function MovementPreview() {
  const w = 180;
  const h = 72;
  const padX = 4;
  const padTop = 10;
  const base = h - 7;
  const max = 62;
  const pts = example.map((v, i) => {
    const x = padX + ((w - padX * 2) * i) / (example.length - 1);
    const y = base - (v / max) * (base - padTop);
    return [x, y] as const;
  });
  const line = pts
    .map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`)
    .join(" ");
  const area = `${line} L${pts[pts.length - 1][0].toFixed(1)},${base} L${pts[0][0].toFixed(1)},${base} Z`;

  return (
    <div className="movement-preview" aria-hidden="true">
      <div>
        <Ring first={60} second={40} colors={["#10483d", "#f9ffe9"]} />
        60% stance
      </div>
      <div>
        <svg
          viewBox={`0 0 ${w} ${h}`}
          width="100%"
          height={h}
          preserveAspectRatio="none"
          aria-hidden="true"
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
          <path d={area} fill="url(#stride-lines)" />
          <path
            d={line}
            fill="none"
            stroke="#10483d"
            strokeWidth="3"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        </svg>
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
