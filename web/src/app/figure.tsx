const poses = [
  [
    [124, 91],
    [115, 151],
    [102, 254],
    [133, 252],
    [81, 205],
    [45, 241],
    [169, 187],
    [209, 205],
    [73, 321],
    [56, 402],
    [170, 329],
    [207, 398],
  ],
  [
    [232, 80],
    [225, 139],
    [209, 241],
    [243, 241],
    [213, 201],
    [187, 250],
    [261, 193],
    [280, 221],
    [225, 319],
    [206, 403],
    [291, 301],
    [248, 369],
  ],
  [
    [347, 68],
    [331, 132],
    [305, 241],
    [345, 240],
    [271, 188],
    [216, 220],
    [389, 188],
    [449, 156],
    [264, 326],
    [204, 392],
    [401, 309],
    [452, 402],
  ],
];
export default function Figure() {
  return (
    <svg
      className="figure"
      viewBox="0 0 560 480"
      role="img"
      aria-label="Illustration of three successive walking poses"
    >
      <defs>
        <pattern id="grid" width="28" height="28" patternUnits="userSpaceOnUse">
          <path
            d="M28 0H0V28"
            fill="none"
            stroke="currentColor"
            opacity=".13"
          />
        </pattern>
        <filter id="glow">
          <feGaussianBlur stdDeviation="5" />
        </filter>
      </defs>
      <rect width="560" height="448" fill="url(#grid)" />
      <g fill="none" stroke="currentColor" opacity=".6">
        <path d="M1 24V1H24M536 1H559V24M559 424V447H536M24 447H1V424M20 415H540" />
        <path strokeDasharray="3 6" d="M10 241H547M331 22V432" />
      </g>
      {poses.map((p, i) => (
        <g key={i} opacity={[0.18, 0.38, 1][i]}>
          {[28, 2].map((w) => (
            <g
              key={w}
              stroke="currentColor"
              strokeWidth={w}
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity={w === 28 ? 0.13 : 1}
              fill="none"
            >
              <circle cx={p[0][0]} cy={p[0][1]} r={w === 28 ? 15 : 29} />
              {[
                [0, 1, 2, 3, 1, 4, 5],
                [1, 6, 7],
                [2, 8, 9],
                [3, 10, 11],
              ].map((ids, j) => (
                <polyline
                  key={j}
                  points={ids.map((id) => p[id].join(",")).join(" ")}
                />
              ))}
              {[9, 11].map((id) => (
                <path key={id} d={`M${p[id]} l27 10`} />
              ))}
            </g>
          ))}
          {p.slice(1).map(([x, y], j) => (
            <g key={j}>
              <circle
                cx={x}
                cy={y}
                r={11}
                fill="currentColor"
                filter="url(#glow)"
              />
              <circle
                cx={x}
                cy={y}
                r={6}
                stroke="currentColor"
                fill="#072634"
                strokeWidth={2}
              />
              <circle cx={x} cy={y} r={2.5} fill="white" />
            </g>
          ))}
        </g>
      ))}
      <g
        fill="currentColor"
        fontFamily="monospace"
        fontSize="12"
        letterSpacing="1.5"
      >
        <text x="21" y="32">
          01 / GAIT CYCLE
        </text>
        <text x="410" y="435">
          SIDE VIEW
        </text>
        <text x="23" y="435">
          ILLUSTRATION
        </text>
      </g>
      <path
        d="M345 240H501V96H388M384 289Q369 316 410 330"
        stroke="currentColor"
        fill="none"
        strokeDasharray="4 4"
      />
    </svg>
  );
}
