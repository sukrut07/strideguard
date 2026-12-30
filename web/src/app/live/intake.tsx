"use client";
import { useState } from "react";
import type { Patient, Requester, Visit } from "../workspace/api";
import type { Person } from "./book";
import Studio from "./live";
import "./intake.css";

type Props = {
  people: Patient[];
  profile: Record<string, string>;
  api: Requester;
  assistant: boolean;
  navigate: (route: string) => void;
  switchRole?: () => void;
  registered: (patient: Patient) => void;
  refresh: (visit: Visit) => void;
};

export default function Session(props: Props) {
  const { people, profile, api } = props;
  const [person, set] = useState<Person>();
  const [id, select] = useState("");
  const [age, years] = useState("");
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  const patient = people.find((p) => p.id === id);
  const child =
    (age !== "" && +age < 18) ||
    (patient?.profile?.age != null && Number(patient.profile.age) < 18);
  const [support, setSupport] = useState("");
  const [restriction, restrict] = useState("");
  if (person)
    return (
      <Studio
        {...props}
        person={person}
        resetPerson={() => {
          set(undefined);
          years("");
          select("");
          restrict("");
          setSupport("");
        }}
      />
    );
  const older = Number(age) >= 65;
  return (
    <form
      className="live-intake"
      onSubmit={async (e) => {
        e.preventDefault();
        if (
          child ||
          busy ||
          !restriction ||
          restriction === "defer" ||
          (older &&
            (!support ||
              support === "defer" ||
              (support === "seated" && restriction === "Mobility review")))
        )
          return;
        const data = new FormData(e.currentTarget);
        const value = (key: string) => String(data.get(key) ?? "").trim();
        wait(true);
        fail("");
        try {
          if (
            !["operator", "profession", "goal", "limits"].every((k) =>
              value(k),
            ) ||
            (!patient && !value("code"))
          )
            throw Error("Complete the required details.");
          const record =
            patient ??
            (await api<Patient>("/patients", "POST", { label: value("code") }));
          if (!record.id) throw Error("Could not register this patient.");
          if (!patient) props.registered(record);
          set({
            patient: record.id,
            label: record.label,
            age: +age,
            support: older
              ? support === "seated"
                ? "seated"
                : "cleared"
              : "adult",
            operator: value("operator"),
            profession: value("profession"),
            organization: value("organization"),
            consultant: value("consultant"),
            license: value("license"),
            goal: value("goal"),
            limits: value("limits"),
            consent: true,
            plan: restriction as Person["plan"],
          });
        } catch (err) {
          fail(err instanceof Error ? err.message : "Unable to start session.");
        } finally {
          wait(false);
        }
      }}
    >
      <small>Live detection · Before the camera starts</small>
      <h1>Who is taking this assessment?</h1>
      <p>
        Use fictional details only. One participant per session. Registration
        stores the patient code. Confirm the finished report separately to save
        it in Assessment History.
      </p>
      <div className="live-fields">
        <label>
          Patient record
          <select
            value={id}
            onChange={(e) => {
              select(e.target.value);
              years("");
              restrict("");
              setSupport("");
            }}
          >
            <option value="">New patient</option>
            {people.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label} · {p.id.slice(0, 6)}
              </option>
            ))}
          </select>
        </label>
        {!patient && (
          <label>
            Patient code
            <input name="code" required maxLength={80} placeholder="DEMO-01" />
          </label>
        )}
        <label>
          Age today in completed years
          <input
            required
            type="number"
            min={0}
            max={130}
            value={age}
            onChange={(e) => {
              years(e.target.value);
              restrict("");
              setSupport("");
            }}
          />
        </label>
      </div>
      {child ? (
        <div role="status">
          <h2>Guardian observations only</h2>
          <p>
            Do not run adult tasks or camera scoring for children. Record age in
            months and natural movement in the guardian workspace. Discuss any
            loss of skills with a pediatrician.
          </p>
          <button type="button" onClick={props.switchRole}>
            Switch workspace
          </button>
        </div>
      ) : (
        <>
          <h2>Assessment team</h2>
          <p>
            Confirm the operator and any consulting professional. These details
            identify contributors and do not certify credentials.
          </p>
          <div className="live-fields">
            {[
              ["operator", "Assessor name", "full_name"],
              ["profession", "Professional role", "profession"],
              ["organization", "Clinic or practice", "organization"],
              ["license", "Registration number", "registration_number"],
              ["consultant", "Consultant or diagnostician, if involved", ""],
            ].map(([key, label, field], i) => (
              <label key={key}>
                {label}
                <input
                  name={key}
                  defaultValue={profile[field] ?? ""}
                  required={i < 2}
                  maxLength={100}
                />
              </label>
            ))}
          </div>
          <h2>Today’s plan</h2>
          {patient?.profile && (
            <p>
              Recorded restrictions ·{" "}
              {String(patient.profile.restrictions || "None recorded")} ·
              Support · {String(patient.profile.aid || "Not recorded")}
            </p>
          )}
          <p>
            {older
              ? "For adults 65 and over, review falls, support needs and fatigue first. Consider seated tasks only if individually approved."
              : "Check present symptoms, support, restrictions and the purpose of testing. Age alone does not establish safety."}
          </p>
          <div className="live-fields">
            <label>
              Everyday goal
              <input required name="goal" maxLength={100} />
            </label>
            <label>
              Restrictions and support, or none
              <input name="limits" required maxLength={100} />
            </label>
            {older && (
              <label>
                Fall and support review
                <select
                  required
                  value={support}
                  onChange={(e) => {
                    setSupport(e.target.value);
                    restrict("");
                  }}
                >
                  <option value="">Confirm with supervisor</option>
                  <option value="seated">Seated movements only</option>
                  <option value="cleared">Standing assessed and cleared</option>
                  <option value="defer">Uncertain · defer testing</option>
                </select>
              </label>
            )}
            <label>
              Approved movements
              <select
                required
                value={restriction}
                onChange={(e) => restrict(e.target.value)}
              >
                <option value="">Select after review</option>
                <option value="defer">
                  Defer · symptoms or suitability unclear
                </option>
                {!older && (
                  <option value="Mobility review">
                    General adult movement review
                  </option>
                )}
                <option value="Seated review">Seated marches only</option>
                {support !== "seated" && (
                  <option value="Upper body">Arm raises only</option>
                )}
                {older && support === "cleared" && (
                  <option value="Mobility review">
                    Standing and other tasks individually cleared
                  </option>
                )}
              </select>
            </label>
          </div>
          {restriction === "defer" || support === "defer" ? (
            <p>
              Keep the camera off. Ask the responsible clinician to review
              suitability.
            </p>
          ) : (
            <>
              <label>
                <input
                  key={[id, age, restriction, support].join("-")}
                  type="checkbox"
                  required
                />{" "}
                I confirmed identity, consent for assessment and storage,
                supervision and suitability of the selected movements.
              </label>
              <button disabled={busy}>
                {busy ? "Opening…" : "Continue to live session"}
              </button>
            </>
          )}
          {error && <p role="alert">{error}</p>}
        </>
      )}
    </form>
  );
}
