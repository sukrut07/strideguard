"use client";
import { Inbox, Portal, Guided } from "./guided";
import { Intake, Profile, Examples } from "./mobility";
import type { Session } from "@supabase/supabase-js";
import { AccountProfile, complete, readProfile } from "./account-profile";
import { AccountForm } from "./account";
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
  PanelLeftClose,
  PanelLeftOpen,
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
import {
  cloud,
  client,
  demo,
  UnauthorizedError,
  ApprovalRequiredError,
  type Patient,
  type Visit,
} from "./api";

const Methodology = dynamic(() => import("./methodology"));
const Capture = dynamic(() => import("./capture"), {
  loading: () => <p role="status">Preparing capture…</p>,
});
const Report = dynamic(() => import("./report"), {
  loading: () => <p role="status">Opening evidence…</p>,
});

export default function Clinic({
  profileOnly = false,
}: { profileOnly?: boolean } = {}) {
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null),
    [authReady, setAuthReady] = useState(!cloud),
    [message, msg] = useState("");

  useEffect(() => {
    if (!cloud) return;
    // Only leave the workspace on a new login, never on session restoration or refresh.
    let signedOut = false;
    const { data } = cloud.auth.onAuthStateChange((event, next) => {
      if (signedOut && event === "SIGNED_IN" && next) {
        router.replace("/");
        return;
      }
      signedOut = !next;
      setSession(next);
      setAuthReady(true);
    });
    return () => data.subscription.unsubscribe();
  }, [router]);

  if (demo)
    return (
      <Portal token="" logout={() => location.reload()}>
        {(change) => <Workspace token="" change={change} />}
      </Portal>
    );
  if (!authReady) {
    return (
      <section className="narrow workspace-access">
        <small>StrideGuard / Clinicians</small>
        <h1>Clinical workspace</h1>
        <p role="status">Checking session…</p>
      </section>
    );
  }
  if (session) {
    const logout = () => {
      setSession(null);
      window.history.replaceState(null, "", "/workspace");
      msg("Session ended. Sign in again.");
      void cloud?.auth.signOut({ scope: "local" });
    };
    if (profileOnly || !complete(session.user.user_metadata)) {
      return (
        <AccountProfile
          key={session.user.id}
          user={session.user}
          logout={logout}
          required={!profileOnly}
          onSaved={(updated) => {
            if (!profileOnly) {
              setSession((prev) => (prev ? { ...prev, user: updated } : prev));
            }
          }}
        />
      );
    }
    return (
      <Portal
        key={session.user.id}
        token={session.access_token}
        logout={logout}
      >
        {(change) => (
          <Workspace
            token={session.access_token}
            profile={readProfile(session.user.user_metadata)}
            email={session.user.email}
            logout={logout}
            change={change}
          />
        )}
      </Portal>
    );
  }
  return <AccountForm notice={message} />;
}

const focusRoutes = ["Live Detection", "AI Assistant", "Guided", "Capture"];
const Live = dynamic(() => import("../live/intake"), {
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
      ...(!demo ? [destination("Profile", UserRound)] : []),
      destination("Settings", Settings),
      destination("Methodology", BookOpen),
    ],
  },
];
const destinations = branches.flatMap((group) => group.children);
const routes = destinations
  .map((item) => item.value)
  .filter((value) => value !== "Profile");
const parentRoute: Record<string, string> = {
  Patient: "Patients",
  "Register patient": "Patients",
  "Register and assess": "New Assessment",
  Report: "Clinical Reports",
  Guided: "New Assessment",
  Capture: "New Assessment",
};

function Workspace({
  profile = {},
  change,
  token,
  email,
  logout,
}: {
  profile?: Record<string, string>;
  change?: () => void;
  token: string;
  email?: string;
  logout?: () => void;
}) {
  const [access, setAccess] = useState<
    "initial" | "checking" | "approved" | "pending" | "error"
  >(demo ? "approved" : "initial");
  const api = useMemo(() => client(token), [token]);
  const [people, P] = useState<Patient[]>([]),
    [visits, V] = useState<Visit[]>([]),
    [selected, S] = useState(""),
    [visit, R] = useState(""),
    [mode, M] = useState("Overview"),
    [err, E] = useState(""),
    [rev, B] = useState(0),
    [loading, L] = useState(true),
    [deleting, setDeleting] = useState(false);

  const [updated, synced] = useState<Date>();
  const overview = mode === "Overview";
  const pending = visits.some((v) =>
    ["queued", "processing"].includes(v.status),
  );

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let busy = false;
    const controller = new AbortController();
    const read = <T,>(path: string) =>
      api<T>(path, "GET", undefined, undefined, controller.signal);
    function refresh() {
      if (busy || !active) return;
      clearTimeout(timer);
      busy = true;
      Promise.all([read<Patient[]>("/patients"), read<Visit[]>("/visits")])
        .then(([p, v]) => {
          if (active) {
            setAccess("approved");
            synced(new Date());
            P(p);
            V(v);
            E("");
          }
        })
        .catch((e) => {
          if (!active) return;
          if (e instanceof UnauthorizedError && logout) {
            logout();
            return;
          }
          if (!demo) {
            if (e instanceof ApprovalRequiredError) {
              P([]);
              V([]);
              setAccess("pending");
            } else {
              setAccess((previous) =>
                previous === "approved" ? previous : "error",
              );
            }
          }
          E(e instanceof Error ? e.message : String(e));
        })
        .finally(() => {
          busy = false;
          if (!active) return;
          L(false);
          if (pending || overview)
            timer = setTimeout(resume, pending ? 3500 : 15000);
        });
    }
    function resume() {
      if (!document.hidden && navigator.onLine) refresh();
    }
    refresh();
    if (overview || pending) {
      document.addEventListener("visibilitychange", resume);
      window.addEventListener("online", resume);
    }
    return () => {
      active = false;
      controller.abort();
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("online", resume);
    };
  }, [api, rev, pending, logout, overview]);

  const [query, search] = useState("");
  const [paletteQuery, setPaletteQuery] = useState("");
  const live = mode === "Live Detection" || mode === "AI Assistant";
  const person = people.find((p) => p.id === selected);
  const pendingForPerson =
    !!person &&
    visits.some(
      (v) =>
        v.patient === selected && ["queued", "processing"].includes(v.status),
    );
  const router = useRouter();
  const activeRoute = parentRoute[mode] ?? mode;
  const [collapsed, toggle] = useState(false);
  const immersive = focusRoutes.includes(mode);
  const palette = useRef<HTMLDialogElement>(null);
  const userMenu = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    function sync() {
      const [name, id = "", report = ""] = location.hash.slice(1).split("/");
      const modeName = name.replaceAll("-", " ");
      const detail = ["Guided", "Capture", "Patient", "Report"].includes(
        modeName,
      );
      toggle(
        narrow.matches ||
          focusRoutes.includes(modeName) ||
          localStorage["sg.sidebar"] === "closed",
      );
      M(
        detail ||
          routes.includes(modeName) ||
          modeName === "Register patient" ||
          modeName === "Register and assess"
          ? modeName
          : "Overview",
      );
      S(detail ? id : "");
      R(modeName === "Report" ? report : "");
      search("");
    }
    function shortcut(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (palette.current && !palette.current.open) {
          setPaletteQuery("");
          palette.current.showModal();
        }
      } else if (e.key === "Escape" && userMenu.current?.open) {
        userMenu.current.open = false;
      }
    }
    function closeUserMenu(e: PointerEvent) {
      if (
        userMenu.current?.open &&
        !userMenu.current.contains(e.target as Node)
      ) {
        userMenu.current.open = false;
      }
    }
    const narrow = window.matchMedia("(max-width: 1000px)");
    const adapt = () =>
      toggle(
        narrow.matches ||
          focusRoutes.includes(
            location.hash.slice(1).split("/")[0].replaceAll("-", " "),
          ) ||
          localStorage["sg.sidebar"] === "closed",
      );
    narrow.addEventListener("change", adapt);
    queueMicrotask(sync);
    window.addEventListener("hashchange", sync);
    window.addEventListener("keydown", shortcut);
    document.addEventListener("pointerdown", closeUserMenu);
    return () => {
      narrow.removeEventListener("change", adapt);
      window.removeEventListener("hashchange", sync);
      window.removeEventListener("keydown", shortcut);
      document.removeEventListener("pointerdown", closeUserMenu);
    };
  }, []);

  const directory = useMemo(() => {
    if (mode !== "Patients") return [];
    const activity = new Map<string, { count: number; latest: number }>();
    for (const visit of visits) {
      if (!visit.patient) continue;
      const previous = activity.get(visit.patient);
      activity.set(visit.patient, {
        count: (previous?.count ?? 0) + 1,
        latest: Math.max(
          previous?.latest ?? 0,
          Date.parse(visit.created_at) || 0,
        ),
      });
    }
    return people
      .filter((p) => p.label.toLowerCase().includes(query.trim().toLowerCase()))
      .map((p) => ({ ...p, ...activity.get(p.id) }))
      .sort((a, b) => (b.latest ?? 0) - (a.latest ?? 0));
  }, [mode, people, visits, query]);

  const reportDirectory =
    mode === "Clinical Reports" || mode === "Assessment History";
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

  function go(nextMode: string, id = "", report = "") {
    toggle(
      window.matchMedia("(max-width: 1000px)").matches ||
        focusRoutes.includes(nextMode) ||
        localStorage["sg.sidebar"] === "closed",
    );
    palette.current?.close();
    if (userMenu.current) userMenu.current.open = false;
    window.history.pushState(
      null,
      "",
      "#" +
        [nextMode.replaceAll(" ", "-"), id, report].filter(Boolean).join("/"),
    );
    search("");
    setPaletteQuery("");
    M(nextMode);
    S(id);
    R(report);
    E("");
  }

  function open(v: Visit) {
    go("Report", v.patient, v.id);
  }

  // Portal has verified clinical access. Show navigation while records load.
  if (access !== "approved" && access !== "initial") {
    return (
      <section className="narrow workspace-access">
        <small>StrideGuard / Clinicians</small>
        <h1>
          {access === "pending" ? "Approval pending" : "Clinical workspace"}
        </h1>
        <div className="panel">
          <strong style={{ overflowWrap: "anywhere" }}>{email}</strong>
          <p role="status">
            {access === "checking"
              ? "Checking your access…"
              : access === "pending"
                ? "Confirm your email and ask your administrator to approve this clinician account. Once approved, check again to open your records."
                : err || "Could not verify access."}
          </p>
          <div className="row">
            {access !== "checking" && (
              <button
                onClick={() => {
                  setAccess("checking");
                  B((n) => n + 1);
                }}
              >
                Check again
              </button>
            )}
            <button className="ghost" onClick={logout}>
              Sign out
            </button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className={"clinic spark" + (collapsed ? " collapsed" : "")}>
      <aside id="workspace-rail" className="rail no-print">
        <Link className="dashlogo" href="/">
          <Brand />
        </Link>
        <BranchedMenu
          items={branches}
          defaultOpen={[0, 1, 2]}
          activeValue={activeRoute}
          onSelect={(value: string) =>
            value === "Profile" ? router.push("/profile") : go(value)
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
      </aside>
      <div className={live ? "records live-records" : "records"}>
        <div className="dash-toolbar no-print">
          <button
            className="ghost"
            aria-label={
              collapsed
                ? "Show sidebar · Toggle sidebar"
                : "Hide sidebar · Toggle sidebar"
            }
            aria-expanded={!collapsed}
            aria-controls="workspace-rail"
            title={collapsed ? "Show sidebar" : "Hide sidebar"}
            onClick={() => {
              if (
                !immersive &&
                window.matchMedia("(min-width: 1001px)").matches
              )
                localStorage["sg.sidebar"] = collapsed ? "open" : "closed";
              toggle(!collapsed);
            }}
          >
            {collapsed ? (
              <PanelLeftOpen size={18} />
            ) : (
              <PanelLeftClose size={18} />
            )}
            <span className="rail-toggle-label">
              {collapsed ? "Show sidebar" : "Hide sidebar"}
            </span>
          </button>
          {!["Register patient", "Register and assess"].includes(mode) && (
            <button
              onClick={() =>
                go(
                  mode === "New Assessment"
                    ? "Register and assess"
                    : "Register patient",
                )
              }
            >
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
            aria-label="⌘ K · Command palette"
            onClick={() => {
              if (palette.current && !palette.current.open) {
                setPaletteQuery("");
                palette.current.showModal();
              }
            }}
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
              <input
                value={paletteQuery}
                onChange={(e) => setPaletteQuery(e.target.value)}
              />
            </label>
            {people
              .filter((p) =>
                p.label.toLowerCase().includes(paletteQuery.toLowerCase()),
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
          <details ref={userMenu}>
            <summary
              title={
                demo
                  ? "Doctor · Local demo"
                  : [profile.full_name, email].filter(Boolean).join(" · ") ||
                    "Clinician"
              }
            >
              <UserRound size={17} aria-hidden />
              {demo ? (
                "Doctor · Local demo"
              ) : (
                <strong
                  style={{
                    display: "block",
                    maxWidth: "24ch",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                    fontWeight: 650,
                  }}
                >
                  {profile.full_name || email || "Clinician"}
                </strong>
              )}
            </summary>
            {!demo && email && (
              <small
                className="private-fields"
                style={{
                  display: "block",
                  padding: "4px 10px 8px",
                  overflowWrap: "anywhere",
                }}
              >
                {email}
              </small>
            )}
            {!demo && (
              <button onClick={() => router.push("/profile")}>Profile</button>
            )}
            <button onClick={() => go("Settings")}>Preferences</button>
            {logout && (
              <button
                onClick={() => {
                  if (userMenu.current) userMenu.current.open = false;
                  logout();
                }}
              >
                Sign out
              </button>
            )}
          </details>
        </div>
        <nav className="no-print" aria-label="Breadcrumb">
          <a href="#Overview">Workspace</a> / {mode}{" "}
          {change && (
            <button className="ghost" onClick={change}>
              Switch workspace
            </button>
          )}
        </nav>
        {err && (
          <div className="row" role="alert">
            <span>{err}</span>
            <button
              type="button"
              className="ghost"
              onClick={() => {
                L(true);
                B((n) => n + 1);
              }}
            >
              Retry
            </button>
          </div>
        )}
        {mode === "Methodology" ? (
          <Methodology />
        ) : live ? (
          <Live
            assistant={mode === "AI Assistant"}
            navigate={go}
            people={people}
            profile={profile}
            api={api}
            switchRole={change}
            registered={(p) => P((old) => [p, ...old])}
            refresh={(v) => {
              V((old) => [v, ...old.filter((item) => item.id !== v.id)]);
              open(v);
              B((n) => n + 1);
            }}
          />
        ) : loading ? (
          <p role="status">Loading records…</p>
        ) : person ? (
          <>
            <div className="row">
              <h2 className="mr-auto private-fields">{person.label}</h2>
              {mode === "Patient" ? (
                <>
                  <button onClick={() => go("Guided", selected)}>
                    Guided assessment
                  </button>
                  <button onClick={() => go("Capture", selected)}>
                    New assessment
                  </button>
                </>
              ) : (
                <button
                  className="ghost"
                  onClick={() => go("Patient", selected)}
                >
                  Patient history
                </button>
              )}
            </div>
            {mode === "Patient" && (
              <>
                <p className="whitespace-pre-wrap">{person.history}</p>
                <details className="sg-box">
                  <summary>Previous diagnoses</summary>
                  {!list.some((v) => v.diagnosis && v.reviewed) && (
                    <p>No signed diagnoses recorded.</p>
                  )}
                  {list
                    .filter((v) => v.diagnosis && v.reviewed)
                    .map((v) => (
                      <button
                        className="ghost"
                        key={v.id}
                        onClick={() => open(v)}
                      >
                        {v.reviewed_at} · {v.diagnosis}
                      </button>
                    ))}
                </details>
                <Profile
                  key={selected}
                  person={person}
                  list={list}
                  api={api}
                  save={(p) =>
                    P(people.map((old) => (old.id === p.id ? p : old)))
                  }
                />
              </>
            )}
            {visit && !list.some((v) => v.id === visit) ? (
              <p role="status">No matching report for this participant.</p>
            ) : visit ? (
              <Report
                key={visit}
                id={visit}
                api={api}
                previous={list}
                changed={() => B((n) => n + 1)}
                deleted={() => {
                  go("Patient", selected);
                  B((n) => n + 1);
                }}
              />
            ) : mode === "Guided" ? (
              <Guided
                key={selected}
                api={api}
                person={person}
                role="clinical"
                done={(row) => {
                  const v = row as Visit;
                  V((old) => [v, ...old]);
                  B((n) => n + 1);
                  open(v);
                }}
              />
            ) : mode === "Capture" ? (
              <Capture
                key={selected}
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
                  <p>Choose a patient below or start with a new patient.</p>
                  <div className="assessment-links">
                    <button onClick={() => go("Register and assess")}>
                      <Plus size={18} />
                      Start new assessment
                    </button>
                    <button onClick={() => go("Assessment History")}>
                      <History size={18} />
                      Assessment logs ({visits.length})
                    </button>
                  </div>
                </div>
                <Image
                  src="/guide/setup-illustration.png"
                  width={185}
                  height={185}
                  alt=""
                />
              </div>
            )}
            {(reportDirectory || mode === "Movement Analysis") && (
              <div className="motion-heading">
                <h2>{mode}</h2>
                <div className="row">
                  {reportDirectory &&
                    (mode === "Clinical Reports" ? (
                      <button
                        className="ghost"
                        onClick={() => go("Review queue")}
                      >
                        <ClipboardCheck size={17} />
                        Review queue ({queue.length})
                      </button>
                    ) : (
                      <button
                        className="ghost"
                        onClick={() => go("Clinical Reports")}
                      >
                        <FileText size={17} />
                        Clinical reports
                      </button>
                    ))}
                  <button onClick={() => go("New Assessment")}>
                    <Plus size={17} />
                    New assessment
                  </button>
                </div>
              </div>
            )}
            {!reportDirectory &&
              ![
                "Overview",
                "Patients",
                "New Assessment",
                "Movement Analysis",
              ].includes(mode) && <h2>{mode}</h2>}
            {mode === "Settings" && <Appearance />}
            {["Register patient", "Register and assess"].includes(mode) && (
              <Intake
                api={api}
                save={(p) => {
                  P([p, ...people]);
                  go(
                    mode === "Register and assess" ? "Guided" : "Patient",
                    p.id,
                  );
                }}
              />
            )}
            {overview && !query && (
              <>
                <Overview
                  people={people}
                  visits={visits}
                  open={open}
                  go={go}
                  updated={updated}
                  stale={!!err}
                  refresh={() => B((n) => n + 1)}
                />
                <Inbox api={api} />
              </>
            )}
            {mode === "Patients" && (
              <>
                <div className="assessment-intro roster-banner">
                  <div>
                    <h1>Patients</h1>
                    <p>Open a record or start a supervised assessment.</p>
                    <div className="assessment-links">
                      <button onClick={() => go("Register patient")}>
                        <Plus size={18} />
                        Add patient
                      </button>
                      <button onClick={() => go("Assessment History")}>
                        <History size={18} />
                        Assessment logs ({visits.length})
                      </button>
                    </div>
                  </div>
                  <Image
                    src="/guide/team-680.webp"
                    width={340}
                    height={200}
                    alt=""
                  />
                </div>
                <section className="patient-directory roster">
                  <h3>
                    <Users size={20} aria-hidden />
                    Patient directory{" "}
                    <span aria-live="polite">{directory.length}</span>
                  </h3>
                  {directory.map((p) => (
                    <div className="roster-line" key={p.id}>
                      <button
                        className="ghost roster-person"
                        onClick={() => go("Patient", p.id)}
                      >
                        <UserRound size={19} />
                        <span>{p.label}</span>
                        <ChevronRight size={16} />
                      </button>
                      <small>
                        {p.count
                          ? p.count +
                            (p.count === 1 ? " assessment" : " assessments")
                          : "No assessments yet"}
                        {!!p.latest &&
                          " · Last on " +
                            new Date(p.latest).toLocaleDateString()}
                      </small>
                      <button
                        className="ghost"
                        aria-label={"Start assessment for " + p.label}
                        onClick={() => go("Guided", p.id)}
                      >
                        <Plus size={16} />
                        Start assessment
                      </button>
                    </div>
                  ))}
                  {!directory.length && (
                    <div className="roster-empty">
                      <Users size={32} aria-hidden />
                      {people.length ? (
                        <>
                          <strong>No matching patient codes</strong>
                          <button className="ghost" onClick={() => search("")}>
                            Clear search
                          </button>
                        </>
                      ) : (
                        <>
                          <strong>No patients yet</strong>
                          <p>
                            Add your first patient to keep their assessments and
                            reports together.
                          </p>
                          <button onClick={() => go("Register and assess")}>
                            Register and start assessment
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </section>
                <div className="roster-demo">
                  <Examples api={api} />
                </div>
              </>
            )}
            {((overview && query) || mode === "New Assessment") && (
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
                            mode === "New Assessment" ? "Guided" : "Patient",
                            p.id,
                          )
                        }
                      >
                        <UserRound size={18} aria-hidden />
                        <span>{p.label}</span>
                        {mode === "New Assessment" && (
                          <b className="start-existing">Start assessment</b>
                        )}
                        <ChevronRight size={17} aria-hidden />
                      </button>
                    ))}
                  {!people.length && (
                    <p>
                      {mode === "New Assessment"
                        ? "Start a new assessment to register your first patient. Confirm and save the report to add it to Assessment logs."
                        : "Register a patient to start a supervised assessment."}
                    </p>
                  )}
                </div>
              </div>
            )}
          </>
        )}
        {!live &&
          (!overview || !!query) &&
          !visit &&
          ![
            "Settings",
            "Patients",
            "New Assessment",
            "Guided",
            "Capture",
            "Register patient",
            "Register and assess",
          ].includes(mode) && (
            <>
              {!reportDirectory && mode !== "Movement Analysis" && <hr />}
              <Records
                analysis={mode === "Movement Analysis" || reportDirectory}
                directory={
                  reportDirectory
                    ? mode === "Clinical Reports"
                      ? "reports"
                      : "history"
                    : undefined
                }
                searching={!!query}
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
                  {pendingForPerson && (
                    <p role="status">
                      Cancel or wait for queued/processing visits before
                      deleting this patient.
                    </p>
                  )}
                  <button
                    className="ghost"
                    disabled={deleting || pendingForPerson}
                    onClick={async () => {
                      if (
                        confirm(
                          "Permanently delete this patient, all recordings and reports?",
                        )
                      ) {
                        setDeleting(true);
                        try {
                          await api("/patients/" + selected, "DELETE");
                          go("Patients");
                          B((n) => n + 1);
                        } catch (e) {
                          E(e instanceof Error ? e.message : String(e));
                        } finally {
                          setDeleting(false);
                        }
                      }
                    }}
                  >
                    {deleting
                      ? "Deleting patient…"
                      : "Delete patient and recordings"}
                  </button>
                </>
              )}
            </>
          )}
      </div>
    </section>
  );
}
