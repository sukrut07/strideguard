"use client";
import { useState, useEffect, useMemo } from "react";
import {
  LayoutDashboard,
  Users,
  ClipboardCheck,
  ScanLine,
  BookOpen,
  Search,
  Activity,
  PanelLeft,
  UserRound,
} from "lucide-react";
import Link from "next/link";
import Theme from "../theme";
import Overview from "./overview";
import dynamic from "next/dynamic";
import { cloud, client, demo, type Patient, type Visit } from "./api";
const Capture = dynamic(() => import("./capture"), {
  loading: () => <p>Preparing capture…</p>,
});
const Report = dynamic(() => import("./report"), {
  loading: () => <p>Opening evidence…</p>,
});
export default function Clinic() {
  const [account, accountChanged] = useState("demo"),
    [token, set] = useState(""),
    [message, msg] = useState(""),
    [busy, wait] = useState(false);
  useEffect(() => {
    const listener = cloud?.auth.onAuthStateChange((_, s) => {
      accountChanged(s?.user.id || "demo");
      set(s?.access_token || "");
    });
    return () => listener?.data.subscription.unsubscribe();
  }, []);
  if (demo) return <Workspace token="" />;
  if (token)
    return (
      <Workspace
        key={account}
        token={token}
        logout={() => {
          set("");
          msg("");
          void cloud?.auth.signOut();
        }}
      />
    );
  return (
    <section className="narrow">
      <small>StrideGuard / Clinicians</small>
      <h1>Clinical workspace</h1>
      {!cloud && !demo ? (
        <p>
          Authentication is unavailable. Configure the Supabase environment
          before signing in.
        </p>
      ) : (
        <form
          className="panel"
          onSubmit={async (e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget),
              password = String(data.get("password")),
              email = String(data.get("email"));
            wait(true);
            msg("");
            try {
              if (cloud) {
                const create =
                  (e.nativeEvent as SubmitEvent).submitter?.getAttribute(
                    "value",
                  ) === "create";
                const { error } = await (create
                  ? cloud.auth.signUp({ email, password })
                  : cloud.auth.signInWithPassword({ email, password }));
                if (error) throw error;
                if (create) msg("Check your inbox to confirm your account.");
              }
            } catch (err) {
              msg(String(err));
            } finally {
              wait(false);
            }
          }}
        >
          <label>
            Work email
            <input name="email" type="email" required />
          </label>
          <label>
            Password
            <input name="password" type="password" required />
          </label>
          <div className="row">
            <button disabled={busy}>Sign in</button>
            {cloud && (
              <button className="ghost" disabled={busy} value="create">
                Create account
              </button>
            )}
          </div>
          <p role="status">{message}</p>
        </form>
      )}
    </section>
  );
}
function Workspace({ token, logout }: { token: string; logout?: () => void }) {
  const api = useMemo(() => client(token), [token]);
  const [people, P] = useState<Patient[]>([]),
    [visits, V] = useState<Visit[]>([]),
    [selected, S] = useState(""),
    [visit, R] = useState(""),
    [mode, M] = useState("Overview"),
    [err, E] = useState(""),
    [rev, B] = useState(0),
    [loading, L] = useState(true);
  const pending = visits.some((v) =>
    ["queued", "processing"].includes(v.status),
  );
  useEffect(() => {
    let active = true;
    Promise.all([api<Patient[]>("/patients"), api<Visit[]>("/visits")])
      .then(([p, v]) => {
        if (active) {
          P(p);
          V(v);
          E("");
        }
      })
      .catch((e) => {
        if (active) E(String(e));
      })
      .finally(() => {
        if (active) L(false);
      });
    const timer = pending ? setTimeout(() => B((n) => n + 1), 3500) : undefined;
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [api, rev, pending]);
  const [query, search] = useState("");
  const person = people.find((p) => p.id === selected);
  const [collapsed, toggle] = useState(false);
  const queue = visits.filter((v) => v.status === "complete" && !v.reviewed);
  const list = person
    ? visits.filter((v) => v.patient === selected)
    : mode === "Review queue"
      ? queue
      : visits;
  function go(mode: string, id = "") {
    search("");
    M(mode);
    S(id);
    R("");
    E("");
  }
  function open(v: Visit) {
    go("Report", v.patient);
    R(v.id);
  }
  return (
    <section className={"clinic spark" + (collapsed ? " collapsed" : "")}>
      <aside className="rail no-print">
        <Link className="dashlogo" href="/">
          <Activity />
          StrideGuard
        </Link>
        <small>Menu</small>
        {["Overview", "Patients", "Review queue"].map((m, i) => {
          const Icon = [LayoutDashboard, Users, ClipboardCheck][i];
          return (
            <button key={m} aria-pressed={mode === m} onClick={() => go(m)}>
              <Icon size={18} />
              {m}
            </button>
          );
        })}
        <small>Tools</small>
        {demo && (
          <Link href="/live">
            <ScanLine size={18} />
            Live detector
          </Link>
        )}
        <Link href="/methodology">
          <BookOpen size={18} />
          Methodology
        </Link>
        {logout && <button onClick={logout}>Sign out</button>}
      </aside>
      <div className="records">
        <div className="dash-toolbar no-print">
          <button
            className="ghost"
            aria-label="Toggle sidebar"
            aria-expanded={!collapsed}
            onClick={() => toggle(!collapsed)}
          >
            <PanelLeft size={18} />
          </button>
          {mode !== "Register patient" && (
            <button onClick={() => go("Register patient")}>
              Register patient
            </button>
          )}
          {["Overview", "Patients"].includes(mode) && (
            <label className="find">
              <Search size={16} />
              <input
                aria-label="Search patient codes"
                placeholder="Search patients"
                value={query}
                onChange={(e) => search(e.target.value)}
              />
            </label>
          )}
          <Theme />
          <span>
            <UserRound size={17} />
            {demo ? "Doctor · Local demo" : "Clinician"}
          </span>
        </div>
        {err && <p role="alert">{err}</p>}
        {loading ? (
          <p>Loading records…</p>
        ) : person ? (
          <>
            <div className="row">
              <h2 className="mr-auto">{person.label}</h2>
              {mode === "Patient" ? (
                <button onClick={() => M("Capture")}>New assessment</button>
              ) : (
                <button
                  className="ghost"
                  onClick={() => go("Patient", selected)}
                >
                  Patient history
                </button>
              )}
            </div>
            <p className="whitespace-pre-wrap">{person.history}</p>
            {visit ? (
              <Report
                key={visit}
                id={visit}
                api={api}
                previous={list}
                changed={() => B((n) => n + 1)}
              />
            ) : mode === "Capture" ? (
              <Capture
                api={api}
                patient={selected}
                done={(v) => {
                  B((n) => n + 1);
                  open(v);
                }}
              />
            ) : (
              <>
                <h3>Progress across visits</h3>
                <p>
                  Compare reviewed timings under similar conditions. Unconfirmed
                  times remain provisional.
                </p>
              </>
            )}
          </>
        ) : (
          <>
            {mode !== "Overview" && <h2>{mode}</h2>}
            {mode === "Register patient" && (
              <form
                className="panel"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const form = e.currentTarget;
                  const b = form.querySelector("button")!;
                  b.disabled = true;
                  try {
                    const patient = await api<Patient>(
                      "/patients",
                      "POST",
                      Object.fromEntries(new FormData(form)),
                    );
                    P([patient, ...people]);
                    go("Patient", patient.id);
                  } catch (error) {
                    E(String(error));
                  } finally {
                    b.disabled = false;
                  }
                }}
              >
                <label>
                  Patient code
                  <input name="label" required maxLength={80} />
                </label>
                <label>
                  History and mobility aids
                  <textarea name="history" maxLength={4000} />
                </label>
                <button>Save patient</button>
              </form>
            )}
            {mode === "Overview" && !query && (
              <Overview
                people={people}
                visits={visits}
                open={open}
                register={() => go("Register patient")}
              />
            )}
            {["Overview", "Patients"].includes(mode) && (
              <>
                <h3>Patient directory</h3>
                {query &&
                  !people.some((p) =>
                    p.label.toLowerCase().includes(query.toLowerCase()),
                  ) && <p>No matching patients.</p>}
                <div className="row">
                  {people
                    .filter((p) =>
                      p.label.toLowerCase().includes(query.toLowerCase()),
                    )
                    .map((p) => (
                      <button
                        className="ghost"
                        key={p.id}
                        onClick={() => go("Patient", p.id)}
                      >
                        {p.label} →
                      </button>
                    ))}
                  {!people.length && (
                    <p>Register a patient to start a supervised assessment.</p>
                  )}
                </div>
              </>
            )}
          </>
        )}
        {!visit && !["Capture", "Register patient"].includes(mode) && (
          <>
            <hr />
            <h3>Assessment history</h3>
            {!list.length && <p>No assessments here yet.</p>}
            {list
              .filter(
                (v) =>
                  !query ||
                  people.some(
                    (p) =>
                      p.id === v.patient &&
                      p.label.toLowerCase().includes(query.toLowerCase()),
                  ),
              )
              .map((v) => (
                <button
                  className="ghost visitrow"
                  onClick={() => open(v)}
                  key={v.id}
                >
                  <b>{people.find((p) => p.id === v.patient)?.label}</b>
                  <time>{new Date(v.created_at).toLocaleString()}</time>
                  <span>{v.reviewed ? "Reviewed" : v.status}</span>
                  <strong>
                    {v.metrics ? v.metrics["TUG (s)"] + " s" : "View"} ↗
                  </strong>
                </button>
              ))}
            {person && (
              <>
                <hr />
                <button
                  className="ghost"
                  onClick={async () => {
                    if (
                      confirm(
                        "Permanently delete this patient, all recordings and reports?",
                      )
                    )
                      try {
                        await api("/patients/" + selected, "DELETE");
                        go("Patients");
                        B((n) => n + 1);
                      } catch (e) {
                        E(String(e));
                      }
                  }}
                >
                  Delete patient and recordings
                </button>
              </>
            )}
          </>
        )}
      </div>
    </section>
  );
}
