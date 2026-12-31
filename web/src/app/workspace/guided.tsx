"use client";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  useState,
  useEffect,
  useEffectEvent,
  useMemo,
  type ReactNode,
} from "react";
import {
  Activity,
  ArrowUpRight,
  Baby,
  Dumbbell,
  History,
  Microscope,
  Stethoscope,
  UserRound,
} from "lucide-react";
import {
  client,
  UnauthorizedError,
  type Requester,
  type Visit,
  type Patient,
} from "./api";
import type { Step, Camera } from "./studio";
import { library, type Action } from "./movements";
import "./guided.css";

const Studio = dynamic(() => import("./studio").then((m) => m.Studio), {
  loading: () => <p role="status">Opening session…</p>,
});
const ExerciseMenu = dynamic(() => import("./catalog").then((m) => m.Catalog));
const Research = dynamic(() => import("./research").then((m) => m.Research));
const roles = {
  clinical: [
    "Healthcare professional",
    "Supervised assessments and patient records",
    Stethoscope,
  ],
  personal: ["Personal movement", "My movement checks and progress", UserRound],
  trainer: [
    "Fitness professional",
    "Client sessions and exercise tracking",
    Dumbbell,
  ],
  guardian: [
    "Parent or guardian",
    "Record natural movement without filming",
    Baby,
  ],
  research: [
    "Researcher",
    "Review experimental methods and benchmarks",
    Microscope,
  ],
} as const;
type Role = keyof typeof roles;
type Identity = { clinical: boolean; research: boolean; roles: Role[] };
type Plan = { version: string; steps: Action[]; state: string; reason: string };
type Intake = {
  role: Role;
  label: string;
  goal: string;
  age: number;
  months: number;
  factors: string;
  restrictions: string;
  avoid: string[];
  modified: string;
  height: number | null;
  weight: number | null;
  pain: number | null;
  fatigue: number | null;
  occupation: string;
};
export type GuidedData = {
  intake: Intake;
  plan: Plan;
  camera: Camera;
  steps: Step[];
};
type Log = { id: string; created_at: string; data: GuidedData };
const goals = {
  upper: "Arm raises",
  seated: "Seated march",
  lower: "Chair rise and knee bend",
  posture: "Posture snapshot",
  observe: "Natural movement",
};
const message = (e: unknown) =>
  e instanceof Error ? e.message : "Please retry.";
export function Portal({
  token,
  logout,
  children,
}: {
  token: string;
  logout: () => void;
  children: (change: () => void) => ReactNode;
}) {
  const api = useMemo(() => client(token), [token]);
  const [access, set] = useState<Identity>(),
    [role, select] = useState<Role>(),
    [pending, request] = useState<Role>(),
    [err, error] = useState(""),
    [busy, wait] = useState(false);
  const expireSession = useEffectEvent(logout);
  useEffect(() => {
    let live = true;
    const controller = new AbortController();
    api<Identity>("/identity", "GET", undefined, undefined, controller.signal)
      .then((a) => {
        if (!live) return;
        set(a);
        select(
          (previous) =>
            previous ??
            (a.clinical
              ? "clinical"
              : a.roles?.find((r) => r !== "clinical" && r !== "research")),
        );
      })
      .catch((e) => {
        if (!live) return;
        if (token && e instanceof UnauthorizedError) expireSession();
        else error(message(e));
      });
    return () => {
      live = false;
      controller.abort();
    };
  }, [api, token]);
  function change() {
    history.replaceState(null, "", "/workspace");
    select(undefined);
    request(undefined);
    error("");
  }
  async function choose(r: Role, details = "") {
    if (!access) return;
    const locked =
      (r === "clinical" && !access.clinical) ||
      (r === "research" && !access.research);
    if (locked && !details) {
      request(r);
      return;
    }
    wait(true);
    error("");
    try {
      if (
        (!access.roles.includes(r) &&
          !(r === "clinical" || r === "research")) ||
        locked
      ) {
        await api("/identity", "POST", { role: r, details });
        set({ ...access, roles: [...access.roles, r] });
      }
      if (!locked) select(r);
    } catch (e) {
      error(message(e));
    } finally {
      wait(false);
    }
  }
  if (role === "clinical" && access?.clinical) return children(change);
  return (
    <div className="sg-home">
      <div className="row no-print">
        <small>StrideGuard / {role ? roles[role][0] : "Workspace"}</small>
        {(role || pending) && (
          <button className="ghost" onClick={change}>
            Switch workspace
          </button>
        )}
        {token && <Link href="/profile">Profile</Link>}
        <button className="ghost" onClick={logout}>
          Sign out
        </button>
      </div>
      {err && (
        <p role="alert">
          {err} <button onClick={() => location.reload()}>Retry</button>
        </p>
      )}
      {!role && access && (
        <details className="sg-box">
          <summary>Account settings</summary>
          <p>
            Deleting your account permanently removes personal sessions, grants
            and role requests. Delete clinical records separately first.
          </p>
          <Link href="/reset">Change password</Link>
          <button
            className="ghost"
            onClick={async () => {
              if (
                prompt(
                  "Type DELETE to permanently remove this account and its records.",
                ) !== "DELETE"
              )
                return;
              try {
                await api("/identity", "DELETE", undefined, {
                  "x-confirm-delete": "delete",
                });
                logout();
              } catch (e) {
                error(message(e));
              }
            }}
          >
            Delete account
          </button>
        </details>
      )}
      {!access ? (
        !err && <p role="status">Loading workspace…</p>
      ) : pending ? (
        <div className="sg-box">
          <h2>{roles[pending][0]}</h2>
          {access.roles.includes(pending) ? (
            <>
              <p>
                Approval pending. Your administrator must verify your
                credentials before access is granted.
              </p>
              <button onClick={() => location.reload()}>Check again</button>
            </>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void choose(
                  pending,
                  Array.from(new FormData(e.currentTarget).values()).join(
                    " · ",
                  ),
                );
              }}
            >
              {[
                "Full name",
                "Profession and specialty",
                "Organization",
                "Country",
                "Licensing authority or research supervisor",
                "Registration or project ID",
              ].map((k) => (
                <label key={k}>
                  {k}
                  <input name={k} required pattern=".*\S.*" maxLength={70} />
                </label>
              ))}
              <button disabled={busy}>Request approval</button>
            </form>
          )}
        </div>
      ) : role === "research" && access.research ? (
        <Research api={api} />
      ) : role ? (
        <Home key={role} role={role} api={api} />
      ) : (
        <>
          <h1>How would you like to use StrideGuard?</h1>
          <p>
            Choose a workspace. You can switch later. Professional clinical and
            research access requires approval.
          </p>
          <div className="sg-grid">
            {(Object.keys(roles) as Role[]).map((k) => {
              const [label, text, Icon] = roles[k];
              return (
                <button
                  className="sg-card"
                  key={k}
                  disabled={busy}
                  onClick={() => choose(k)}
                >
                  <Icon />
                  <strong>{label}</strong>
                  <span>{text}</span>
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
export function Actions({
  start,
  history,
  label = "Run new assessment",
  subtitle = "Select a patient, review current conditions and start a session.",
}: {
  start: () => void;
  history: () => void;
  label?: string;
  subtitle?: string;
}) {
  return (
    <div className="sg-grid no-print">
      <button className="sg-card primary" onClick={start}>
        <Activity />
        <strong>{label}</strong>
        <span>{subtitle}</span>
        <ArrowUpRight />
      </button>
      <button className="sg-card" onClick={history}>
        <History />
        <strong>Previous assessments</strong>
        <span>Open a report or compare movement across visits.</span>
        <ArrowUpRight />
      </button>
    </div>
  );
}
function Home({ role, api }: { role: Role; api: Requester }) {
  const [template, reuse] = useState<Intake>();
  const [logs, set] = useState<Log[]>([]),
    [page, go] = useState("home"),
    [selected, pick] = useState<Log>(),
    [err, error] = useState(""),
    [filter, search] = useState(""),
    [goal, select] = useState("upper");
  const guardian = role === "guardian",
    trainer = role === "trainer";
  useEffect(() => {
    let live = true;
    if (role !== "guardian")
      api<Log[]>("/guided/" + role)
        .then((rows) => {
          if (live) set(rows);
        })
        .catch((e) => {
          if (live) error(message(e));
        });
    return () => {
      live = false;
    };
  }, [api, role]);
  const directory = [...new Set(logs.map((v) => v.data.intake.label))];
  return (
    <>
      {err && <p role="alert">{err}</p>}
      {page !== "home" && (
        <button
          className="ghost no-print"
          onClick={() => {
            go("home");
            pick(undefined);
          }}
        >
          Back to dashboard
        </button>
      )}
      {page === "start" ? (
        <Guided
          api={api}
          role={role}
          template={template}
          labels={directory}
          initial={goal}
          done={(v) => {
            const row = v as Log;
            set([row, ...logs]);
            pick(row);
            go("report");
          }}
        />
      ) : page === "report" && selected ? (
        <>
          <p>{new Date(selected.created_at).toLocaleString()}</p>
          <label className="no-print">
            <input className="include-private" type="checkbox" /> Include
            details and notes in print
          </label>
          <Summary
            data={selected.data}
            previous={logs.filter((r) => r.created_at < selected.created_at)}
          />
          {role === "personal" && <Share api={api} id={selected.id} />}
          <div className="row no-print">
            {!guardian && (
              <button
                className="ghost"
                onClick={() => {
                  reuse(selected.data.intake);
                  select(selected.data.intake.goal);
                  go("start");
                }}
              >
                Repeat with this profile
              </button>
            )}
            <button onClick={() => window.print()}>Print / PDF</button>
            <button
              className="ghost"
              onClick={async () => {
                if (!confirm("Withdraw consent and delete this session?"))
                  return;
                try {
                  if (!guardian)
                    await api("/guided/" + role + "/" + selected.id, "DELETE");
                  set(logs.filter((v) => v !== selected));
                  pick(undefined);
                  go("history");
                } catch (e) {
                  error(message(e));
                }
              }}
            >
              Delete session
            </button>
          </div>
        </>
      ) : (
        <>
          <h1>
            {guardian
              ? "Child observations"
              : trainer
                ? "Training dashboard"
                : "My movement"}
          </h1>
          {guardian && (
            <p>
              Observation only. Nothing is uploaded. History clears when you
              leave this workspace.
            </p>
          )}
          {page === "home" && (
            <>
              <Actions
                start={() => {
                  reuse(undefined);
                  select("upper");
                  go("start");
                }}
                history={() => go("history")}
                label={
                  guardian
                    ? "Record an observation"
                    : trainer
                      ? "New client session"
                      : "Start movement check"
                }
                subtitle={
                  guardian
                    ? "Document spontaneous activity without directing a child."
                    : "Choose a movement goal and review your camera setup."
                }
              />
              {!guardian && (
                <ExerciseMenu
                  start={(g) => {
                    reuse(undefined);
                    select(g);
                    go("start");
                  }}
                />
              )}
            </>
          )}
          <h2>
            {page === "history" ? "Previous assessments" : "Recent sessions"} ·{" "}
            {logs.length}
          </h2>
          <label>
            Find a session
            <input
              type="search"
              placeholder="Code or movement"
              value={filter}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          {trainer && (
            <div className="row">
              {directory.map((code) => (
                <button
                  className="ghost"
                  key={code}
                  onClick={() => search(code)}
                >
                  {code}
                </button>
              ))}
            </div>
          )}
          {!guardian && logs.length > 0 && (
            <details className="sg-box">
              <summary>Tracking history</summary>
              <p>
                Usable frames by session. This chart describes camera coverage
                only.
              </p>
              {logs
                .filter((l) =>
                  l.data.intake.label
                    .toLowerCase()
                    .includes(filter.toLowerCase()),
                )
                .map((l) => {
                  const total = l.data.steps.reduce((a, b) => a + b.frames, 0),
                    usable = l.data.steps.reduce((a, b) => a + b.valid, 0);
                  return (
                    <p key={l.id}>
                      {l.data.intake.label} ·{" "}
                      {new Date(l.created_at).toLocaleDateString()} ·{" "}
                      {library[l.data.steps[0].task][0]} ·{" "}
                      {total ? (
                        <>
                          <meter
                            aria-label="Usable frames"
                            value={usable}
                            max={total}
                          />{" "}
                          {usable}/{total}
                        </>
                      ) : (
                        "No camera samples"
                      )}
                    </p>
                  );
                })}
            </details>
          )}
          {!logs.length && <p>No sessions yet.</p>}
          {logs
            .filter((r) =>
              (
                r.data.intake.label +
                " " +
                r.data.steps.map((s) => library[s.task][0]).join(" ")
              )
                .toLowerCase()
                .includes(filter.toLowerCase()),
            )
            .map((l) => (
              <button
                className="ghost sg-log"
                key={l.id}
                onClick={() => {
                  pick(l);
                  go("report");
                }}
              >
                {l.data.intake.label} · {library[l.data.steps[0].task][0]} ·{" "}
                {new Date(l.created_at).toLocaleString()}{" "}
                <ArrowUpRight size={16} />
              </button>
            ))}
        </>
      )}
    </>
  );
}
export function Guided({
  api,
  role,
  person,
  template,
  labels = [],
  initial = "upper",
  done,
}: {
  api: Requester;
  role: Role;
  person?: Patient;
  template?: Intake;
  labels?: string[];
  initial?: string;
  done: (v: Visit | Log) => void;
}) {
  const [plan, set] = useState<Plan>(),
    [intake, remember] = useState<Intake>(),
    [live, start] = useState(false),
    [result, review] = useState<GuidedData>(),
    [busy, wait] = useState(false),
    [err, error] = useState(""),
    [metric, units] = useState(true);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [live, plan, result]);
  const child = role === "guardian",
    profile =
      person?.profile ??
      ((template
        ? {
            age: template.age,
            height: template.height,
            weight: template.weight,
            restrictions: template.restrictions,
          }
        : undefined) as Patient["profile"]);
  async function prepare(form: HTMLFormElement) {
    const d = new FormData(form);
    const num = (k: string) => (d.get(k) ? Number(d.get(k)) : null);
    const body = {
      ...Object.fromEntries(d),
      avoid: d.getAll("avoid"),
      role,
      label:
        person?.label ||
        (role === "personal" ? "Self" : String(d.get("label"))),
      patient: person?.id,
      age: Number(d.get("age")),
      months: num("months") || 0,
      height: num("height")
        ? Number(d.get("height")) * (metric ? 1 : 2.54)
        : null,
      weight: num("weight")
        ? Number(d.get("weight")) * (metric ? 1 : 0.45359237)
        : null,
      pain: num("pain"),
      fatigue: num("fatigue"),
      consent: true,
      authorized: true,
      goal: child ? "observe" : String(d.get("goal")),
    } as unknown as Intake;
    wait(true);
    error("");
    try {
      const p = child
        ? {
            version: "guardian-1",
            steps: ["observe" as Action],
            state: "OBSERVATION_ONLY",
            reason:
              "Natural observation only. No video or automatic developmental interpretation.",
          }
        : await api<Plan>("/guided/plan", "POST", body);
      remember(body);
      set(p);
    } catch (e) {
      error(message(e));
    } finally {
      wait(false);
    }
  }
  async function submit(data: GuidedData) {
    wait(true);
    error("");
    try {
      if (child)
        done({
          id: crypto.randomUUID(),
          created_at: new Date().toISOString(),
          data,
        });
      else
        done(
          await api<Visit | Log>("/guided", "POST", {
            intake: data.intake,
            camera: data.camera,
            confirmed: true,
            steps: data.steps,
          }),
        );
    } catch (e) {
      error(message(e));
    } finally {
      wait(false);
    }
  }
  return (
    <div className="sg-flow">
      <small>
        {result
          ? "04 / Review"
          : live
            ? "03 / Live session"
            : plan
              ? "02 / Plan"
              : "01 / Participant"}
      </small>
      {err && <p role="alert">{err}</p>}
      <form
        autoComplete="off"
        hidden={!!plan}
        onSubmit={(e) => {
          e.preventDefault();
          void prepare(e.currentTarget);
        }}
      >
        <h2>
          {person?.label || (child ? "Child observation" : "Session details")}
        </h2>
        <p>
          Use fictional profiles in this prototype. Enter only information
          authorized for this workspace.
        </p>
        {template && (
          <p>
            Profile copied from a prior visit. Recheck age, restrictions and
            measurements. Enter current conditions and consent again.
          </p>
        )}
        {person && (
          <details open>
            <summary>Reported history and restrictions</summary>
            <p>
              {person.history} {String(profile?.conditions || "")}{" "}
              {String(profile?.factors || "")} {profile?.restrictions}{" "}
              {profile?.observations}
            </p>
          </details>
        )}
        <div className="sg-grid">
          {(child || role === "trainer") && (
            <label>
              {child ? "Child" : "Client"} code
              <input
                name="label"
                defaultValue={template?.label}
                list="codes"
                required
                maxLength={60}
              />
              <datalist id="codes">
                {labels.map((l) => (
                  <option key={l}>{l}</option>
                ))}
              </datalist>
            </label>
          )}
          <label>
            Completed years
            <input
              name="age"
              required
              type="number"
              min={0}
              max={child ? 17 : 130}
              defaultValue={String(profile?.age ?? "")}
            />
          </label>
          {child ? (
            <label>
              Additional months
              <input type="number" required name="months" min={0} max={11} />
            </label>
          ) : (
            <>
              <label>
                Movement goal
                <select name="goal" defaultValue={initial}>
                  {Object.entries(goals)
                    .filter(([g]) => g !== "observe")
                    .map(([g, label]) => (
                      <option key={g} value={g}>
                        {label}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                Measurements
                <select
                  value={metric ? "metric" : "imperial"}
                  onChange={(e) => units(e.target.value === "metric")}
                >
                  <option value="metric">Centimetres / kg</option>
                  <option value="imperial">Inches / lb</option>
                </select>
              </label>
              {["height", "weight", "pain", "fatigue"].map((k, n) => (
                <label key={k}>
                  {["Height", "Weight", "Pain (0–10)", "Fatigue (0–10)"][n]}
                  <input
                    key={n < 2 ? String(metric) : k}
                    type="number"
                    step={n < 2 ? "any" : 1}
                    name={k}
                    min={n < 2 ? 0.1 : 0}
                    max={n < 2 ? undefined : 10}
                    placeholder="Unknown"
                    defaultValue={
                      n < 2 && metric ? String(profile?.[k] ?? "") : ""
                    }
                  />
                </label>
              ))}
              <label>
                Occupation and experience
                <input
                  name="occupation"
                  defaultValue={template?.occupation}
                  maxLength={120}
                />
              </label>
            </>
          )}
          <label>
            {child
              ? "Observation setting and support"
              : "Posture, assistance, footwear and changes"}
            <textarea required name="factors" maxLength={500} />
          </label>
          <label>
            {child ? "Guardian observations" : "Reported restrictions or none"}
            <textarea
              required
              name="restrictions"
              maxLength={500}
              defaultValue={String(profile?.restrictions ?? "")}
            />
          </label>
          {!child && (
            <>
              <label>
                Protocol changes, if needed
                <input name="modified" maxLength={300} />
              </label>
              <label>
                Readiness
                <select required name="clearance" defaultValue="">
                  <option value="">Review current limitations</option>
                  <option value="review">Needs professional review</option>
                  <option value="defer">Defer</option>
                  <option value="proceed">Reviewed · proceed with plan</option>
                </select>
              </label>
            </>
          )}
        </div>
        {!child && (
          <fieldset>
            <legend>Movements to exclude based on current restrictions</legend>
            <div className="sg-grid">
              {(
                [
                  "standing",
                  "leftArm",
                  "rightArm",
                  "chair",
                  "bend",
                  "left",
                  "right",
                ] as const
              ).map((k) => (
                <label key={k}>
                  <input
                    type="checkbox"
                    name="avoid"
                    defaultChecked={template?.avoid?.includes(k)}
                    value={k}
                  />{" "}
                  {k === "standing" ? "Standing tasks" : library[k][0]}
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <label>
          <input type="checkbox" required />{" "}
          {child
            ? "I am the authorized guardian and consent to this local observation."
            : "I have permission to process movement and save session results. Video is not retained."}
        </label>
        <label>
          <input type="checkbox" required />{" "}
          {role === "clinical"
            ? "I confirm suitability and will supervise this session."
            : role === "trainer"
              ? "I have the client's consent for these details and will supervise."
              : child
                ? "I will document spontaneous activity only."
                : "This is my own movement check. I have reviewed current restrictions."}
        </label>
        <button disabled={busy}>Review plan</button>
      </form>
      {plan &&
        intake &&
        (result ? (
          <>
            <Summary data={result} />
            <div className="row">
              <button disabled={busy} onClick={() => submit(result)}>
                {child ? "Keep in this tab" : "Confirm and save report"}
              </button>
              <button
                className="ghost"
                disabled={busy}
                onClick={() => review(undefined)}
              >
                Repeat session
              </button>
            </div>
          </>
        ) : live ? (
          <>
            <Studio
              api={api}
              steps={plan.steps}
              finish={(steps, camera) =>
                review({ steps, camera, plan, intake })
              }
            />
            <button className="ghost" onClick={() => start(false)}>
              Stop and discard attempt
            </button>
          </>
        ) : (
          <>
            <h2>{plan.state.replaceAll("_", " ")}</h2>
            <p>{plan.reason}</p>
            <ol>
              {plan.steps.map((t) => (
                <li key={t}>
                  <strong>{library[t][0]}</strong> · {library[t][1]}
                </li>
              ))}
            </ol>
            <div className="row">
              <button className="ghost" onClick={() => set(undefined)}>
                Edit details
              </button>
              {!!plan.steps.length && (
                <button onClick={() => start(true)}>
                  {child ? "Continue" : "Confirm plan and set up camera"}
                </button>
              )}
            </div>
          </>
        ))}
    </div>
  );
}
export function Summary({
  data,
  previous = [],
}: {
  data: GuidedData;
  previous?: Log[];
}) {
  const i = data.intake;
  const prior = previous.find(
    (v) =>
      v.data.intake.label === i.label &&
      v.data.intake.goal === i.goal &&
      v.data.plan.version === data.plan.version &&
      v.data.camera === data.camera &&
      v.data.intake.modified === i.modified &&
      v.data.intake.factors === i.factors &&
      v.data.intake.restrictions === i.restrictions &&
      JSON.stringify(v.data.intake.avoid) === JSON.stringify(i.avoid),
  );
  return (
    <div className="sg-flow">
      <h2>Movement summary</h2>
      <p>
        {data.plan.state.replaceAll("_", " ")} · {data.plan.version} ·{" "}
        {data.camera} ·{" "}
        {data.steps.filter((s) => s.outcome === "completed").length}{" "}
        automatically confirmed
      </p>
      <div className="private-fields">
        <strong>
          {i.label} · {i.age} years {i.months ? i.months + " months" : ""}
        </strong>
        <p>
          {i.height && i.weight && i.age >= 20
            ? "BMI " +
              (i.weight / Math.pow(i.height / 100, 2)).toFixed(1) +
              " · "
            : ""}
          {i.factors} · {i.restrictions} {i.modified}
        </p>
        <p>
          {i.height ? i.height.toFixed(1) + " cm · " : ""}
          {i.weight ? i.weight.toFixed(1) + " kg · " : ""}
          {i.occupation} · Pain {i.pain ?? "unknown"} · Fatigue{" "}
          {i.fatigue ?? "unknown"}
        </p>
        <p>
          Precautions recorded by the operator · {i.restrictions}{" "}
          {i.avoid
            ?.map((k) =>
              k === "standing" ? "Standing" : library[k as Action][0],
            )
            .join(", ")}
        </p>
      </div>
      <p>{data.plan.reason}</p>
      {previous.length > 0 && !prior && (
        <p>
          No matching earlier session with equivalent setup and reported
          conditions.
        </p>
      )}
      {data.steps.map((s) => {
        const old = prior?.data.steps.find(
          (o) => o.task === s.task && o.outcome === "completed",
        );
        return (
          <div key={s.task} className="sg-box">
            <h3>
              {library[s.task][0]} · {s.outcome}
            </h3>
            {s.clinical && <p>{s.clinical}</p>}
            <p>
              {s.plain || s.outcome}{" "}
              <span className="private-fields">{s.note}</span>
            </p>
            {s.frames > 0 && (
              <small>
                {s.valid} / {s.frames} usable samples · {s.seconds} s observed{" "}
                {s.tilt != null ? " · " + s.tilt + "°" : ""}
              </small>
            )}
            {old?.tilt != null && s.tilt != null && prior && (
              <p>
                Previous angle on{" "}
                {new Date(prior.created_at).toLocaleDateString()} · {old.tilt}°
                · Change {(s.tilt - old.tilt).toFixed(1)}°
              </p>
            )}
          </div>
        );
      })}
      <p>
        Observations only. Camera angle and missing landmarks can affect
        results. No standard comparison or diagnosis. Review concerns with a
        qualified clinician.
      </p>
    </div>
  );
}

function Share({ id, api }: { id: string; api: Requester }) {
  const [text, say] = useState("");
  return (
    <details className="sg-box no-print">
      <summary>Share with a clinician</summary>
      <p>
        This shares the entire saved report including measurements, conditions
        and private notes. Confirm the recipient ID directly with your
        clinician.
      </p>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const recipient = String(
            new FormData(e.currentTarget).get("recipient"),
          );
          try {
            await api("/guided/share/" + id + "/" + recipient, "POST");
            say("Shared with " + recipient);
          } catch (err) {
            say(message(err));
          }
        }}
      >
        <label>
          Clinician sharing ID
          <input name="recipient" required pattern="[a-fA-F0-9\-]{36}" />
        </label>
        <label>
          <input type="checkbox" required /> I consent to sharing this report.
        </label>
        <button>Share full report</button>
      </form>
      <button
        className="ghost"
        onClick={async () => {
          try {
            await api("/guided/share/" + id + "/all", "DELETE");
            say("Sharing revoked");
          } catch (e) {
            say(message(e));
          }
        }}
      >
        Revoke all access
      </button>
      <p role="status">{text}</p>
    </details>
  );
}
export function Inbox({ api }: { api: Requester }) {
  const [box, set] = useState<{ id: string; items: Log[] }>(),
    [error, fail] = useState("");
  return (
    <details
      className="sg-box no-print"
      onToggle={async (e) => {
        if (!e.currentTarget.open) {
          set(undefined);
          return;
        }
        try {
          set(await api("/inbox"));
          fail("");
        } catch (err) {
          fail(message(err));
        }
      }}
    >
      <summary>Shared personal reports</summary>
      {error && <p role="alert">{error}</p>}
      {box?.id ? (
        <>
          <p>Your sharing ID · {box.id}</p>
          {box.items.map((row) => (
            <details key={row.id}>
              <summary>
                Shared {new Date(row.created_at).toLocaleString()}
              </summary>
              <Summary data={row.data} />
            </details>
          ))}
        </>
      ) : (
        <p>Sharing requires a registered clinician account.</p>
      )}
    </details>
  );
}
