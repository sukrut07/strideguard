"use client";
import "@fontsource-variable/inter/index.css";
import Image from "next/image";
import { useRef, useState, useEffect, useMemo } from "react";
import {
  Settings,
  History,
  ChartSpline,
  FileText,
  Plus,
  MessagesSquare,
  LayoutDashboard,
  Users,
  ClipboardCheck,
  ScanLine,
  BookOpen,
  Search,
  PanelLeft,
  UserRound,
  ChevronRight,
} from "lucide-react";
import BranchedMenu from "@/components/BranchedMenu";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Records, Appearance } from "./records";
import Theme from "../theme";
import Brand from "../brand";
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
const Live = dynamic(() => import("../live/live"), {
  loading: () => <p role="status">Loading live tools…</p>,
});
function destination(label: string, Icon: typeof ScanLine) {
  return { value: label, label, icon: <Icon size={16} strokeWidth={1.8} /> };
}
const branches = [
  {
    label: "Workspace",
    children: [
      destination("Overview", LayoutDashboard),
      destination("Live Detection", ScanLine),
      destination("New Assessment", Plus),
      destination("Patients", Users),
    ],
  },
  {
    label: "Analysis & reports",
    children: [
      destination("Movement Analysis", ChartSpline),
      destination("Assessment History", History),
      destination("Clinical Reports", FileText),
      destination("Review queue", ClipboardCheck),
    ],
  },
  {
    label: "Tools",
    children: [
      destination("AI Assistant", MessagesSquare),
      destination("Settings", Settings),
      destination("Methodology", BookOpen),
    ],
  },
];
const destinations = branches.flatMap((group) => group.children);
const routes = destinations
  .map((item) => item.value)
  .filter((value) => value !== "Methodology");
const parentRoute: Record<string, string> = {
  Patient: "Patients",
  "Register patient": "Patients",
  Report: "Clinical Reports",
  Capture: "New Assessment",
};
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
  const live = mode === "Live Detection" || mode === "AI Assistant";
  const person = people.find((p) => p.id === selected);
  const router = useRouter();
  const activeRoute = parentRoute[mode] ?? mode;
  const [collapsed, toggle] = useState(false);
  const palette = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    function sync() {
      const [name, id = "", report = ""] = location.hash.slice(1).split("/");
      const mode = name.replaceAll("-", " ");
      const detail = ["Capture", "Patient", "Report"].includes(mode);
      M(
        detail || routes.includes(mode) || mode === "Register patient"
          ? mode
          : "Overview",
      );
      S(detail ? id : "");
      R(mode === "Report" ? report : "");
      search("");
    }
    function shortcut(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        palette.current?.showModal();
      }
    }
    const narrow = window.matchMedia("(max-width: 1000px)");
    const adapt = () => toggle(narrow.matches);
    narrow.addEventListener("change", adapt);
    queueMicrotask(() => {
      adapt();
      sync();
    });
    window.addEventListener("hashchange", sync);
    window.addEventListener("keydown", shortcut);
    return () => {
      narrow.removeEventListener("change", adapt);
      window.removeEventListener("hashchange", sync);
      window.removeEventListener("keydown", shortcut);
    };
  }, []);
  const queue = visits.filter((v) => v.status === "complete" && !v.reviewed);
  const list = person
    ? visits.filter((v) => v.patient === selected)
    : mode === "Review queue"
      ? queue
      : mode === "Clinical Reports"
        ? visits.filter((v) => v.reviewed)
        : mode === "Movement Analysis"
          ? visits.filter((v) =>
              ["complete", "pose only", "rejected"].includes(v.status),
            )
          : visits;
  function go(mode: string, id = "", report = "") {
    if (window.matchMedia("(max-width: 1000px)").matches) toggle(true);
    palette.current?.close();
    window.history.pushState(
      null,
      "",
      "#" + [mode.replaceAll(" ", "-"), id, report].filter(Boolean).join("/"),
    );
    search("");
    M(mode);
    S(id);
    R(report);
    E("");
  }
  function open(v: Visit) {
    go("Report", v.patient, v.id);
  }
  return (
    <section className={"clinic spark" + (collapsed ? " collapsed" : "")}>
      <aside className="rail no-print">
        <Link className="dashlogo" href="/">
          <Brand />
        </Link>
        {collapsed ? (
          destinations.map((item) =>
            item.value === "Methodology" ? (
              <Link
                href="/methodology"
                key={item.value}
                title={item.label}
                aria-label={item.label}
              >
                {item.icon}
              </Link>
            ) : (
              <button
                key={item.value}
                title={item.label}
                aria-label={item.label}
                aria-pressed={activeRoute === item.value}
                onClick={() => go(item.value)}
              >
                {item.icon}
              </button>
            ),
          )
        ) : (
          <BranchedMenu
            items={branches}
            defaultOpen={[0, 1, 2]}
            activeValue={activeRoute}
            onSelect={(value: string) =>
              value === "Methodology" ? router.push("/methodology") : go(value)
            }
            color="var(--text)"
            accentColor="var(--a)"
            lineColor="var(--branch-line)"
            indent={25}
            trunk={7}
            radius={9}
            rowHeight={40}
            fontSize={13}
          />
        )}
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
          {[
            "Overview",
            "Patients",
            "New Assessment",
            "Assessment History",
            "Clinical Reports",
            "Movement Analysis",
            "Review queue",
          ].includes(mode) && (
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
          <button
            className="ghost"
            aria-label="Command palette"
            onClick={() => palette.current?.showModal()}
          >
            ⌘ K
          </button>
          <dialog
            className="panel commands"
            aria-label="Command palette"
            ref={palette}
          >
            <form method="dialog">
              <button>Close</button>
            </form>
            <h3>Go to</h3>
            {routes.map((r) => (
              <button className="ghost" key={r} onClick={() => go(r)}>
                {r}
              </button>
            ))}
            <label>
              Find a patient
              <input value={query} onChange={(e) => search(e.target.value)} />
            </label>
            {people
              .filter((p) =>
                p.label.toLowerCase().includes(query.toLowerCase()),
              )
              .slice(0, 8)
              .map((p) => (
                <button
                  className="ghost"
                  key={p.id}
                  onClick={() => go("Patient", p.id)}
                >
                  {p.label}
                </button>
              ))}
          </dialog>
          <Theme />
          <details>
            <summary>
              <UserRound size={17} />
              {demo ? "Doctor · Local demo" : "Clinician"}
            </summary>
            <button onClick={() => go("Settings")}>Preferences</button>
            {logout && <button onClick={logout}>Sign out</button>}
          </details>
        </div>
        <nav className="no-print" aria-label="Breadcrumb">
          <a href="#Overview">Workspace</a> / {mode}
        </nav>
        {err && <p role="alert">{err}</p>}
        {live ? (
          <Live assistant={mode === "AI Assistant"} />
        ) : loading ? (
          <p>Loading records…</p>
        ) : person ? (
          <>
            <div className="row">
              <h2 className="mr-auto">{person.label}</h2>
              {mode === "Patient" ? (
                <button onClick={() => go("Capture", selected)}>
                  New assessment
                </button>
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
            {visit && !list.some((v) => v.id === visit) ? (
              <p role="status">No matching report for this participant.</p>
            ) : visit ? (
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
                  V((old) => [v, ...old.filter((item) => item.id !== v.id)]);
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
            {selected && (
              <p>Record unavailable. Choose a patient from the directory.</p>
            )}
            {mode === "New Assessment" && (
              <div className="assessment-intro">
                <div>
                  <h1>New Assessment</h1>
                  <p>Choose a patient or register someone new to begin.</p>
                  <ol aria-label="Assessment workflow">
                    {["Patient", "Consent", "Recording", "Review"].map(
                      (step, i) => (
                        <li
                          key={step}
                          aria-current={i === 0 ? "step" : undefined}
                        >
                          <span>{i + 1}</span>
                          {step}
                        </li>
                      ),
                    )}
                  </ol>
                </div>
                <Image
                  src="/guide/setup-illustration.png"
                  width={185}
                  height={185}
                  alt=""
                />
              </div>
            )}
            {mode === "Movement Analysis" && (
              <p>
                Open a recording to explore joint angles and tracking over time.
              </p>
            )}
            {mode === "Clinical Reports" && (
              <p>Reviewed assessments ready to print.</p>
            )}
            {mode !== "Overview" && mode !== "New Assessment" && (
              <h2>{mode}</h2>
            )}
            {mode === "Settings" && <Appearance />}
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
            {["Overview", "Patients", "New Assessment"].includes(mode) && (
              <div className="patient-directory">
                <h3>
                  <Users size={20} aria-hidden />
                  Patient directory <span>{people.length}</span>
                </h3>
                {query &&
                  people.length > 0 &&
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
                        onClick={() =>
                          go(
                            mode === "New Assessment" ? "Capture" : "Patient",
                            p.id,
                          )
                        }
                      >
                        <UserRound size={18} aria-hidden />
                        <span>{p.label}</span>
                        <ChevronRight size={17} aria-hidden />
                      </button>
                    ))}
                  {!people.length && (
                    <p>Register a patient to start a supervised assessment.</p>
                  )}
                </div>
              </div>
            )}
          </>
        )}
        {!live &&
          !visit &&
          ![
            "Settings",
            "New Assessment",
            "Capture",
            "Register patient",
          ].includes(mode) && (
            <>
              <hr />
              <Records
                key={mode + selected + query}
                progress={!!person}
                people={people}
                open={open}
                list={list.filter(
                  (v) =>
                    !query ||
                    people.some(
                      (p) =>
                        p.id === v.patient &&
                        p.label.toLowerCase().includes(query.toLowerCase()),
                    ),
                )}
              />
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
