import { useState,useEffect } from "react";
import type { Reading } from "../workspace/detector";
import { reliable } from "../../components/pose/geometry";

type Range = { min: number; max: number; step: number };
type Controls = {
  zoom?: Range;
  exposureCompensation?: Range;
  torch?: boolean;
  focusMode?: string[];
};
function checks(r: Reading) {
  const p = r.points;
  const seen = (...ids: number[]) => ids.every((i) => reliable(p[i]));
  return [
    [r.status === "Full body visible", r.advice],
    [seen(0), "Include your head."],
    [seen(27, 28, 29, 30, 31, 32), "Step back to include both feet."],
    [
      seen(23, 24) && Math.abs((p[23][0] + p[24][0]) / 2 - 0.5) < 0.23,
      "Move toward the center.",
    ],
    [r.light >= 35 && r.light < 235, "Adjust lighting and avoid glare."],
    [r.rate >= 10, "Check frame rate or lower resolution."],
  ] as const;
}

export default function CameraSetup({
  track,
  samples,
  timed,view,
}: {
  track: MediaStreamTrack;
  samples: Reading[];
  timed: boolean;view:string;
}) {
  const [level,confirm]=useState(false);
  const [awake,keepAwake]=useState(false);
  const [period, setPeriod] = useState(1);
  const [notice, setNotice] = useState("");
  const [pending, wait] = useState(false);
  useEffect(()=>{
    if(!awake||!navigator.wakeLock)return;
    let disposed=false,lock:WakeLockSentinel|undefined;
    void navigator.wakeLock.request("screen").then(value=>{
      if(disposed){void value.release();return;}
      lock=value;
      value.addEventListener("release",()=>{if(!disposed)keepAwake(false)},{once:true});
    }).catch(()=>{if(!disposed){keepAwake(false);setNotice("Screen lock unavailable. Check power settings.")}});
    return ()=>{disposed=true;void lock?.release()};
  },[awake]);
  const settings = track.getSettings();
  const caps = (track.getCapabilities?.() ?? {}) as Controls;
  const last = samples.at(-1);
  const recent = last
    ? samples.filter((r) => r.ms >= last.ms - period * 1000 - 200)
    : [];
  const viewMismatch=(r:Reading)=>{
    if(!reliable(r.points[11])||!reliable(r.points[12]))return true;
    const span=Math.abs(r.points[11][0]-r.points[12][0]);
    return view==="Side view" ? span>.14 : span<.04;
  };
  const stable =
    !!last &&
    last.ms - recent[0].ms >= period * 1000 &&
    recent.every((r, i) => {
      const prev = recent[i - 1];
      return (
        !viewMismatch(r)&&checks(r).every(([ok]) => ok) &&
        (!prev ||
          (r.ms - prev.ms < 400 &&
            [11, 12, 23, 24].every((id) => {
              const a = r.points[id],
                b = prev.points[id];
              return (
                reliable(a) &&
                reliable(b) &&
                Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.05
              );
            })))
      );
    });
  async function apply(key: keyof Controls, value: number | string | boolean) {
    wait(true);
    try {
      await track.applyConstraints({
        advanced: [{ [key]: value } as MediaTrackConstraintSet],
      });
      setNotice(
        (track.getSettings() as Record<string, unknown>)[key] === value
          ? "Camera updated"
          : "Camera did not confirm this setting.",
      );
    } catch {
      setNotice("This setting is unavailable. Try another value.");
    } finally {
      wait(false);
    }
  }
  return (
    <section className="camera-check" aria-label="Camera setup">
      <strong
        data-level={
          stable && level
            ? "good"
            : last?.status === "Full body visible"
              ? "adjust"
              : "poor"
        }
      >
        {stable && level ? "Stable framing" : "Check framing"}
      </strong>
      <p>
        {settings.facingMode ?? "Lens unreported"} · {settings.width} ×{" "}
        {settings.height} · {settings.frameRate?.toFixed(1) ?? "—"} camera FPS
      </p>
      {last && (
        <>
          <p>
            {last.runtime} · Full · {last.rate} inference FPS ·{" "}
            {last.latency.toFixed(1)} ms · {last.visible}/33 joints ·{" "}
            {last.coverage}% coverage · {last.dropped ?? "—"} drops
          </p>
          {checks(last).map(([ok, tip], i) => !ok && <p key={i}>{tip}</p>)}
          {viewMismatch(last)&&<p>{view} required. Check shoulder alignment and camera angle.</p>}
          {!stable && <p>Hold still for {period} s with all required joints visible.</p>}
        </>
      )}
      <p>
        Keep the phone stationary and level. Check the required view before
        starting. Framing is not a clinical score.
      </p>
      <fieldset disabled={pending || timed}>
        <label><input type="checkbox" checked={level} onChange={e=>confirm(e.target.checked)}/> I checked the camera is level · {view}</label>
        {navigator.wakeLock&&<label><input type="checkbox" checked={awake} onChange={e=>keepAwake(e.target.checked)}/> Keep screen awake while setup is open</label>}
        <label>
          Stable seconds{" "}
          <select value={period} onChange={(e) => setPeriod(+e.target.value)}>
            {[1, 2, 3].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        {(["zoom", "exposureCompensation"] as const).map((key) => {
          const range = caps[key];
          if (!range || range.min === range.max) return null;
          return (
            <label key={key}>
              {key === "zoom" ? "Zoom" : "Exposure"}
              <input
                type="number"
                {...range}
                defaultValue={(settings as Record<string, number>)[key]}
                onBlur={(e) => {
                  if (e.target.value && e.target.validity.valid)
                    void apply(key, e.target.valueAsNumber);
                }}
              />
            </label>
          );
        })}
        {caps.torch && (
          <button
            type="button"
            onClick={() =>
              apply(
                "torch",
                !(track.getSettings() as { torch?: boolean }).torch,
              )
            }
          >
            Toggle torch
          </button>
        )}
        {!!caps.focusMode?.length && (
          <label>
            Lens focus{" "}
            <select
              defaultValue=""
              onChange={(e) => apply("focusMode", e.target.value)}
            >
              <option disabled value="">
                Choose focus
              </option>
              {caps.focusMode.map((f) => (
                <option key={f}>{f}</option>
              ))}
            </select>
          </label>
        )}
      </fieldset>
      <p role="status">{notice}</p>
    </section>
  );
}
