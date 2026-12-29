import { KneeGrid } from "./knee-grid";
import type { Reading } from "../../app/workspace/detector";
import { projected, reliable } from "../pose/geometry";
import { Spark, Metrics, deg } from "../pose/inspector";

export function Checks({
  r,
  connected,
  ready,
}: {
  r?: Reading;
  connected: boolean;
  ready: boolean;
}) {
  const seen = (...ids: number[]) => ids.every((id) => reliable(r?.points[id]));
  const checks = {
    "Camera connected": connected,
    "Model ready": ready,
    "One participant": !!r?.points.length,
    "Head landmarks": seen(0, 2, 5),
    Shoulders: seen(11, 12),
    Hips: seen(23, 24),
    Knees: seen(25, 26),
    Ankles: seen(27, 28),
    "Heels and toes": seen(29, 30, 31, 32),
    Lighting: !!r && r.light >= 35,
  };
  return (
    <details>
      <summary>
        Calibration · {Object.values(checks).filter(Boolean).length} / 10
        signals
      </summary>
      {Object.entries(checks).map(([name, ok]) => (
        <div className="checkline" key={name}>
          {name}
          <span>{ok ? "Verified" : "Check"}</span>
        </div>
      ))}
      <label>
        <input type="checkbox" />I verified camera stability
      </label>
      <label>
        <input type="checkbox" />I checked the path and chair where applicable
      </label>
    </details>
  );
}

export function Signals({
  samples,
  quality,
}: {
  samples: Reading[];
  quality: boolean;
}) {
  const r = samples.at(-1);
  if (!r) return <p>Enable the camera to collect a signal.</p>;
  const angle = (id: number) => deg(projected(r.points, id, r.width, r.height));
  const displacement = (id: number) => {
    const a = samples[0].points[id],
      b = r.points[id];
    if (!reliable(a) || !reliable(b)) return;
    return (
      Math.round(
        Math.hypot((a[0] - b[0]) * r.width, (a[1] - b[1]) * r.height),
      ) + " px"
    );
  };
  return quality ? (
    <>
      <Metrics
        items={{
          Runtime: r.runtime + " · Pose Full",
          Resolution: r.width + " × " + r.height,
          "Inference latency": r.latency.toFixed(1) + " ms",
          "Frames analysed": r.frames,
          "Browser drops": r.dropped,
          "Usable samples": r.coverage + "%",
          "Tracking losses": r.interruptions,
          "Mean brightness": r.light + " / 255",
        }}
      />
      <Spark label="Visible points" values={samples.map((s) => s.visible)} />
      <Spark label="Inference ms" values={samples.map((s) => s.latency)} />
      <p>
        Browser drops exclude intentional inference throttling. Missing
        telemetry is unavailable. Visibility cannot establish clinical accuracy.
      </p>
    </>
  ) : (
    <>
      <KneeGrid
        live
        data={samples.map((s) => ({ t: s.ms / 1000, ...knees(s) }))}
        current={{ t: r.ms / 1000, ...knees(r) }}
      />
      <Metrics
        items={{
          "Left / right knee": [deg(r.left), deg(r.right)]
            .map((v) => v ?? "—")
            .join(" / "),
          "Left hip": angle(23),
          "Right hip": angle(24),
          Trunk: deg(r.tilt),
          "Left arm elevation": angle(11),
          "Right arm elevation": angle(12),
          "Left hip travel": displacement(23),
          "Right hip travel": displacement(24),
          "Left ankle travel": displacement(27),
          "Right ankle travel": displacement(28),
        }}
      />
      <Spark
        label="Left shoulder height (% frame)"
        values={samples.map((f) =>
          reliable(f.points[11]) ? (1 - f.points[11][1]) * 100 : undefined,
        )}
      />
      <Spark
        label="Left knee lift (% torso)"
        values={samples.map((f) =>
          f.leftLift === undefined ? undefined : f.leftLift * 100,
        )}
      />
      <Spark
        label="Right knee lift (% torso)"
        values={samples.map((f) =>
          f.rightLift === undefined ? undefined : f.rightLift * 100,
        )}
      />
      <p>
        Travel is displacement since the first buffered sample in image pixels.
        Low visibility suppresses angles. Walking metrics require calibrated TUG
        review.
      </p>
    </>
  );
}

function knees(s: Reading) {
  if (s.status === "Multiple people visible" || s.light < 35) return {};
  return {
    left: projected(s.points, 25, s.width, s.height),
    right: projected(s.points, 26, s.width, s.height),
  };
}
