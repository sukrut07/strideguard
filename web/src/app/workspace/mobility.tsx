import { useState } from "react";
import type {
  Fields,
  Patient,
  Visit,
  Requester,
  Comparison,
  Interpretation,
} from "./api";
import "./mobility.css";

const conditions = [
  "Parkinson’s disease",
  "Previous stroke",
  "Multiple sclerosis",
  "Osteoarthritis",
  "Lower-limb injury",
  "Joint replacement",
  "Musculoskeletal condition",
  "Neurological condition",
  "Recent surgery",
  "Previous fracture",
  "Other",
  "None reported",
  "Unknown",
  "Declined",
];
const factors = [
  "Anatomical difference",
  "Limb length discrepancy",
  "Restricted joint mobility",
  "Prosthetic limb",
  "Orthotic device",
  "Walking aid",
  "Physical assistance",
  "None reported",
  "Unknown",
  "Declined",
];
const sides = ["Unknown", "Left", "Right", "Both", "Declined"];
const symptoms = {
  pain: "Pain (0–10)",
  fatigue: "Fatigue (0–10)",
  assistance: "Physical assistance",
  aid: "Mobility aid",
  footwear: "Footwear",
};
function rating(k: string, value = "Unknown", required = false) {
  return (
    <select name={k} defaultValue={value} required={required}>
      <option value="">Select a rating</option>
      {[
        "Unknown",
        "Declined",
        ...Array.from({ length: 11 }, (_, i) => String(i)),
      ].map((v) => (
        <option key={v}>{v}</option>
      ))}
    </select>
  );
}
function Summary({ data }: { data: Fields }) {
  return (
    <dl className="facts">
      {Object.entries(data)
        .filter(([, v]) => v !== null && String(v) !== "")
        .map(([k, v]) => (
          <div key={k}>
            <dt>{k.replaceAll("_", " ")}</dt>
            <dd>
              {typeof v === "boolean"
                ? v
                  ? "Yes"
                  : "No"
                : Array.isArray(v)
                  ? v.join(", ")
                  : v}
            </dd>
          </div>
        ))}
    </dl>
  );
}
function check(name: string, label: string, required = false, checked = false) {
  return (
    <label>
      <input
        type="checkbox"
        name={name}
        required={required}
        defaultChecked={checked}
      />
      {label}
    </label>
  );
}
function number(
  name: string,
  label: string,
  min = 0,
  step = 1,
  max?: number,
  value?: string,
  required = false,
) {
  return (
    <label>
      {label}
      <input
        type="number"
        name={name}
        min={min}
        step={step}
        max={max}
        defaultValue={value}
        required={required}
      />
    </label>
  );
}
function fields(d: FormData, numbers: string[], checks: string[]) {
  const obj: Fields = {};
  d.forEach((v, k) => {
    if (typeof v === "string" && k !== "file") obj[k] = v.trim();
  });
  for (const k of numbers) obj[k] = d.get(k) ? Number(d.get(k)) : null;
  for (const k of checks) obj[k] = d.has(k);
  return obj;
}
export function Intake({
  person,
  api,
  save,
}: {
  person?: Patient;
  api: Requester;
  save: (p: Patient) => void;
}) {
  const [step, next] = useState(0),
    [filter, search] = useState(""),
    [preview, set] = useState<Fields>({}),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const p = person?.profile || {};
  const val = (k: string) => String(p[k] ?? "");
  const [code] = useState(
    () =>
      person?.label || "SG-" + crypto.randomUUID().slice(0, 8).toUpperCase(),
  );
  const select = (k: string, label: string, items = sides) => (
    <label>
      {label}
      <select name={k} defaultValue={val(k) || "Unknown"}>
        {items.map((i) => (
          <option key={i}>{i}</option>
        ))}
      </select>
    </label>
  );
  const list = (k: string, items: string[]) =>
    items.map((i) => (
      <div
        key={i}
        hidden={
          k === "conditions" && !i.toLowerCase().includes(filter.toLowerCase())
        }
      >
        <label>
          <input
            type="checkbox"
            name={k}
            value={i}
            onChange={(e) => {
              const input = e.currentTarget;
              if (!input.checked) return;
              const single = ["None reported", "Declined", "Unknown"];
              input.form
                ?.querySelectorAll<HTMLInputElement>('input[name="' + k + '"]')
                .forEach((other) => {
                  if (
                    other !== input &&
                    (single.includes(input.value) ||
                      single.includes(other.value))
                  )
                    other.checked = false;
                });
            }}
            defaultChecked={Array.isArray(p[k]) && p[k].includes(i)}
          />
          {i}
        </label>
      </div>
    ));
  function read(form: HTMLFormElement) {
    const d = new FormData(form),
      data = fields(
        d,
        ["age", "height", "weight"],
        ["assessment_consent", "processing", "retention", "supervised"],
      );
    for (const k of ["conditions", "factors"])
      data[k] = d.getAll(k).map(String);
    return data;
  }
  return (
    <form
      autoComplete="off"
      className="panel mobility"
      onChange={(e) => set(read(e.currentTarget))}
      onSubmit={async (e) => {
        e.preventDefault();
        const data = read(e.currentTarget);
        fail("");
        if (data.age != null && !data.measured_on) {
          next(0);
          return fail("Enter the date age was measured.");
        }
        if (step < 3) {
          set(data);
          next(step + 1);
          return;
        }
        if (data.retention && !data.processing)
          return fail("Confirm video processing before retention.");
        const { history, ...profile } = data;
        if (!profile.measured_on) profile.measured_on = null;
        wait(true);
        try {
          save(
            await api<Patient>(
              person ? "/patients/" + person.id : "/patients",
              person ? "PATCH" : "POST",
              { label: code, history, profile },
            ),
          );
        } catch {
          fail("Could not save. Check your entries and database migration.");
        } finally {
          wait(false);
        }
      }}
    >
      <h2>{code}</h2>
      <div className="row">
        {["Personal", "History", "Limitations", "Consent"].map((v, i) => (
          <button
            type="button"
            key={v}
            className={step === i ? "" : "ghost"}
            aria-current={step === i ? "step" : undefined}
            onClick={(e) => {
              const form = e.currentTarget.form!;
              if (form.reportValidity()) {
                set(read(form));
                next(i);
              }
            }}
          >
            {i + 1} · {v}
          </button>
        ))}
      </div>
      <p>Use fictional data only. Leave unknown measurements blank.</p>
      <fieldset hidden={step !== 0}>
        <legend>Personal information</legend>
        <div className="facts">
          {number("age", "Completed years", 0, 1, 130, val("age"))}
          <label>
            Age measured on
            <input
              type="date"
              name="measured_on"
              defaultValue={val("measured_on")}
            />
          </label>
          <label>
            Gender identity (optional)
            <input name="gender" maxLength={80} defaultValue={val("gender")} />
          </label>
          {select("category", "Chair stand reference category (optional)", [
            "Unknown",
            "Men",
            "Women",
            "Declined",
          ])}
          {number("height", "Height (cm)", 0.1, 0.1, 300, val("height"))}
          {number("weight", "Weight (kg)", 0.1, 0.1, 1000, val("weight"))}
          {select("hand", "Dominant hand")}
          {select("leg", "Dominant leg")}
        </div>
        <output>
          BMI (20+ years) ·{" "}
          {Number(preview.age ?? p.age) >= 20 &&
          Number(preview.height ?? p.height) &&
          Number(preview.weight ?? p.weight)
            ? (
                Number(preview.weight ?? p.weight) /
                (Number(preview.height ?? p.height) / 100) ** 2
              ).toFixed(1)
            : "—"}
        </output>
      </fieldset>
      <fieldset hidden={step !== 1}>
        <legend>Reported history</legend>
        <label>
          Search conditions
          <input
            type="search"
            value={filter}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <div className="facts">{list("conditions", conditions)}</div>
        <label>
          History and mobility aids
          <textarea
            name="history"
            maxLength={4000}
            defaultValue={person?.history}
          />
        </label>
      </fieldset>
      <fieldset hidden={step !== 2}>
        <legend>Factors affecting movement</legend>
        <div className="facts">
          {list("factors", factors)}
          {select("side", "Affected side")}
          {Object.entries({
            ...symptoms,
            falls: "Recent falls",
            restrictions: "Restrictions",
            observations: "Clinician observations",
          }).map(([k, v]) => (
            <label key={k}>
              {v}
              {["pain", "fatigue"].includes(k) ? (
                rating(k, val(k) || "Unknown")
              ) : (
                <input
                  name={k}
                  maxLength={500}
                  defaultValue={val(k)}
                  placeholder="Unknown or declined"
                />
              )}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset hidden={step !== 3} disabled={step !== 3}>
        <legend>Review and consent</legend>
        <Summary data={preview} />
        <p>
          Use the steps above to edit. Records are private to this account.
          Retained video can be removed by withdrawing consent in the visit
          report.
        </p>
        {check(
          "assessment_consent",
          "Consent to assessment and record storage",
          true,
        )}
        {check("supervised", "Clinician supervision confirmed", true)}
        {check("processing", "Video processing permitted")}
        {check("retention", "Recording retention permitted")}
      </fieldset>
      {error && <p role="alert">{error}</p>}
      <div className="row">
        {step > 0 && (
          <button
            type="button"
            className="ghost"
            onClick={() => next(step - 1)}
          >
            Back
          </button>
        )}
        <button disabled={busy}>
          {step === 3 ? "Save patient" : "Continue"}
        </button>
      </div>
    </form>
  );
}

export function context(d: FormData, test = "TUG") {
  const o = fields(
    d,
    ["seconds", "age", "reps", "left", "right", "pauses"],
    [
      "left_obscured",
      "right_obscured",
      "arms",
      "partial",
      "confirmed",
      "verified",
      "processing",
      "retention",
      "supervised",
      "consent",
      "standard",
    ],
  );
  for (const k of Object.keys(o))
    if (
      ![
        "age",
        "seconds",
        "reps",
        "left",
        "right",
        "pauses",
        "left_obscured",
        "right_obscured",
        "arms",
        "partial",
        "confirmed",
        "verified",
        "processing",
        "retention",
        "supervised",
        "consent",
        "standard",
        ...Object.keys(symptoms),
        "camera",
        "quality",
        "changes",
        "modifications",
        "consistency",
      ].includes(k)
    )
      delete o[k];
  return { ...o, test, suitable: !d.has("defer") };
}
export function Conditions({
  test = "TUG",
  video = false,
}: {
  test?: string;
  video?: boolean;
}) {
  const chair = test === "Chair stand",
    tug = test === "TUG";
  return (
    <fieldset className="mobility">
      <legend>Visit review · {test}</legend>
      <p>
        Enter current conditions, or specify unknown or declined. Confirm
        suitability independently.
      </p>
      <div className="facts">
        {Object.entries({
          ...symptoms,
          changes: "Recent mobility changes",
          camera: "Camera position or manual only",
          modifications: "Protocol modifications",
          consistency: "Rhythm and consistency",
        }).map(([k, v]) => (
          <label key={k}>
            {v}
            {["pain", "fatigue"].includes(k) ? (
              rating(k, "", true)
            ) : (
              <input
                name={k}
                maxLength={500}
                required={!["modifications", "consistency"].includes(k)}
              />
            )}
          </label>
        ))}
        <label>
          Body and required landmarks
          <select name="quality" required>
            <option value="">Check visibility</option>
            {!video && <option>Manual only</option>}
            <option>Visible</option>
            <option>Obscured</option>
            <option>Uncertain</option>
          </select>
        </label>
        {number("age", "Age today (optional)", 0, 1, 130)}
        {!chair &&
          number(
            "seconds",
            tug ? "Go to seated · stopwatch (s)" : "Duration (s)",
            0.001,
            0.001,
            86400,
          )}
        {!tug &&
          number(
            "reps",
            chair ? "Full stands" : test === "Gait" ? "Steps" : "Repetitions",
          )}
        {!tug && !chair && (
          <>
            {number("left", "Left visible range (°)", 0, 0.1, 360)}
            {number("right", "Right visible range (°)", 0, 0.1, 360)}
            {number("pauses", "Pauses")}
            {check("left_obscured", "Left landmarks unreliable")}
            {check("right_obscured", "Right landmarks unreliable")}
          </>
        )}
      </div>
      {chair && (
        <>
          {check("arms", "Arms needed to rise · stop and score zero")}
          {check("partial", "Over halfway up at 30 s · add one to full stands")}
        </>
      )}
      {check(
        "standard",
        tug
          ? "Standard armchair, 3 m TUG, usual aid and footwear, normal pace, Go to seated"
          : chair
            ? "Standard 30 s from Go, straight 17-inch armless chair, feet flat, arms crossed, CDC stop rule"
            : "Standard protocol followed",
      )}
      {check(
        "verified",
        "Independently verified measurements, including stopwatch time or count where applicable",
      )}
      {!video && (
        <>
          {check("consent", "Consent to assessment and storage", true)}
          {check("supervised", "Clinician supervision confirmed", true)}
          {check("defer", "Defer assessment and save conditions only")}
        </>
      )}
      {video && (
        <>
          {check("processing", "Consent to video processing", true)}
          {check("retention", "Consent to private recording retention", true)}
        </>
      )}
      {check(
        "confirmed",
        "I confirmed patient, task, consent, visibility and suitability or decision to defer",
        true,
      )}
    </fieldset>
  );
}

export function Manual({
  patient,
  api,
  done,
}: {
  patient: string;
  api: Requester;
  done: (v: Visit) => void;
}) {
  const [test, choose] = useState("TUG"),
    [err, error] = useState(""),
    [busy, wait] = useState(false);
  return (
    <details className="panel mobility">
      <summary>Record a supervised assessment without video</summary>
      <label>
        Assessment
        <select value={test} onChange={(e) => choose(e.target.value)}>
          {[
            "TUG",
            "Chair stand",
            "Knee bend",
            "Arm raise",
            "Sit-to-stand",
            "Seated march",
            "Gait",
          ].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </label>
      <form
        key={test}
        onSubmit={async (e) => {
          e.preventDefault();
          wait(true);
          try {
            done(
              await api<Visit>(
                "/patients/" + patient + "/observations",
                "POST",
                context(new FormData(e.currentTarget), test),
              ),
            );
          } catch {
            error(
              "Check measurements and conditions. Verified TUG needs a stopwatch time. Chair stand needs a count or arm-use stop.",
            );
          } finally {
            wait(false);
          }
        }}
      >
        <Conditions test={test} />
        {err && <p role="alert">{err}</p>}
        <button disabled={busy}>Save observation</button>
      </form>
    </details>
  );
}
function Difference({ diff }: { diff: Comparison }) {
  return (
    <section>
      <h3>
        {new Date(diff.date).toLocaleString()} →{" "}
        {new Date(diff.current_date).toLocaleString()}
      </h3>
      <p>Changed conditions · {diff.changed.join(", ") || "None recorded"}</p>
      {!Object.keys(diff.metrics).length && (
        <p>Not comparable. Check protocol, verification and common measures.</p>
      )}
      {Object.entries(diff.metrics).map(([k, v]) => (
        <p key={k}>
          {k} · {v.previous} → {v.current} · Δ {v.delta}{" "}
          {v.percent !== null && "(" + v.percent + "%)"}
        </p>
      ))}
      <small>
        Numerical changes alone do not establish clinical improvement.
      </small>
    </section>
  );
}
export function Profile({
  person,
  list,
  api,
  save,
}: {
  person: Patient;
  list: Visit[];
  api: Requester;
  save: (p: Patient) => void;
}) {
  const [edit, toggle] = useState(false),
    [diff, show] = useState<Comparison | null>(),
    [measure, pick] = useState("");
  const rows = list.filter((v) => v.interpretation && v.reviewed);
  const measures = (v: Visit) => ({
    ...v.interpretation!.measured_values,
    ...Object.fromEntries(
      Object.entries(v.interpretation!.camera_estimates || {}).map(
        ([k, value]) => ["Video · " + k, value],
      ),
    ),
  });
  const keys = [
    ...new Set(
      rows.flatMap((v) =>
        Object.keys(measures(v)).map(
          (k) => v.interpretation!.assessment_type + " · " + k,
        ),
      ),
    ),
  ];
  const series = rows
    .map((v) => ({
      v,
      value: Object.entries(measures(v)).find(
        ([k]) =>
          v.interpretation!.assessment_type + " · " + k ===
          (measure || keys[0]),
      )?.[1],
    }))
    .filter((r) => r.value !== undefined);
  return (
    <section className="mobility">
      <button className="ghost" onClick={() => toggle(!edit)}>
        {edit ? "Cancel editing" : "Edit patient"}
      </button>
      {edit ? (
        <Intake
          person={person}
          api={api}
          save={(p) => {
            save(p);
            toggle(false);
          }}
        />
      ) : (
        <Summary
          data={
            person.profile || {
              intake: "Legacy record · consent must be reconfirmed",
            }
          }
        />
      )}
      {rows.length > 0 && (
        <details open className="panel">
          <summary>Reviewed visits · measurement and tracking history</summary>
          <label>
            Measurement
            <select onChange={(e) => pick(e.target.value)}>
              {keys.map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          {series.map(({ v, value }) => (
            <p key={v.id}>
              {new Date(v.created_at).toLocaleString()} ·{" "}
              {v.interpretation!.quality_status} ·{" "}
              {v.interpretation!.protocol_status}{" "}
              <meter
                min={Math.min(0, ...series.map((r) => r.value!))}
                max={Math.max(1, ...series.map((r) => r.value!))}
                value={value!}
              />{" "}
              {value}
            </p>
          ))}
          {rows.length > 1 && (
            <form
              className="row"
              onChange={() => show(undefined)}
              onSubmit={async (e) => {
                e.preventDefault();
                const d = new FormData(e.currentTarget);
                try {
                  show(
                    await api<Comparison | null>(
                      "/visits/" +
                        d.get("current") +
                        "/compare/" +
                        d.get("previous"),
                    ),
                  );
                } catch {
                  show(null);
                }
              }}
            >
              {["previous", "current"].map((k, i) => (
                <label key={k}>
                  {i ? "Current" : "Previous"}
                  <select name={k} defaultValue={rows[1 - i].id}>
                    {rows.map((v) => (
                      <option value={v.id} key={v.id}>
                        {v.interpretation!.assessment_type} ·{" "}
                        {new Date(v.created_at).toLocaleString()}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
              <button>Compare visits</button>
            </form>
          )}
          {diff ? (
            <Difference diff={diff} />
          ) : (
            diff === null && <p>Choose the same task in chronological order.</p>
          )}
        </details>
      )}
    </section>
  );
}
export function Findings({ visit }: { visit: Visit }) {
  const i = visit.interpretation,
    p = visit.setup?.snapshot;
  if (!i) return null;
  return (
    <section className="mobility">
      <label className="no-print">
        <input type="checkbox" className="include-private" />
        Include profile, conditions and notes in print
      </label>
      <h3>
        {i.assessment_type} · {i.applicability.replaceAll("_", " ")}
      </h3>
      <p>
        {i.measurement_source} · {i.protocol_status} protocol · Tracking{" "}
        {i.quality_status} ·{" "}
        {visit.reviewed ? "Signed " + visit.reviewed_at : i.review_status}
      </p>
      <h3>Automated observations</h3>
      <p>{i.purpose}</p>
      {i.observations
        .filter((t) => t !== i.reference_observation)
        .map((t) => (
          <p key={t}>{t}</p>
        ))}
      <h3>Reference comparison</h3>
      {i.reference_observation && <p>{i.reference_observation}</p>}
      {!i.reference_source && (
        <p>Standard comparison withheld. See limitations.</p>
      )}
      {i.reference_source && (
        <a href={i.reference_source}>CDC {i.reference_version}</a>
      )}
      <h3>Measurement limitations</h3>
      {i.limitations.length ? (
        i.limitations.map((t) => <p key={t}>{t}</p>)
      ) : (
        <p>No additional limitations recorded.</p>
      )}
      {i.previous_visit_comparison && (
        <Difference diff={i.previous_visit_comparison} />
      )}
      <div className="private-fields">
        <h3>Patient at assessment · {p?.label}</h3>
        <Summary data={{ ...p?.profile, history: p?.history || "" }} />
        <h3>Assessment conditions</h3>
        <Summary data={visit.setup?.context || {}} />
      </div>
    </section>
  );
}
export function Examples({ api }: { api: Requester }) {
  const [samples, load] = useState<
    { profile: Fields; interpretation: Interpretation }[]
  >([]);
  const [err, fail] = useState(false);
  const examples = [
    [
      "Standard supervised TUG",
      "Verified 11 s at age 72 falls below the 12 s screen after review.",
    ],
    [
      "Usual cane",
      "A usual aid can be documented during standard TUG. Compare aid changes.",
    ],
    [
      "Reported knee osteoarthritis",
      "Modified chair height · 8 stands recorded without a standard comparison.",
    ],
    [
      "Prosthetic limb",
      "Verified stopwatch time retained. Obscured ankle angle withheld.",
    ],
    ["Manual review", "Unconfirmed Go cue · verify timing before comparison."],
    [
      "Insufficient tracking",
      "Feet outside frame · reposition camera or enter independent measures.",
    ],
  ];
  const [idx, set] = useState(0);
  return (
    <details
      className="panel mobility"
      onToggle={async (e) => {
        if (e.currentTarget.open && !samples.length) {
          try {
            load(await api("/mobility/examples"));
            fail(false);
          } catch {
            fail(true);
          }
        }
      }}
    >
      <summary>Explore fictional patients · read only</summary>
      <label>
        Example patient
        <select onChange={(e) => set(Number(e.target.value))}>
          {examples.map(([v], i) => (
            <option key={v} value={i}>
              Demo {i + 1} · {v}
            </option>
          ))}
        </select>
      </label>
      <p>{examples[idx][1]}</p>
      {err && <p role="alert">Example results unavailable.</p>}
      {samples[idx] && (
        <>
          <Summary data={samples[idx].profile} />
          <strong>{samples[idx].interpretation.applicability}</strong>
          {[
            ...samples[idx].interpretation.observations,
            ...samples[idx].interpretation.limitations,
          ].map((v) => (
            <p key={v}>{v}</p>
          ))}
        </>
      )}
    </details>
  );
}
