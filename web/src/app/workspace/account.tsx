"use client";

import { ProfileFields, readProfile, complete } from "./account-profile";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Eye,
  EyeOff,
  ShieldCheck,
  ArrowRight,
  Mail,
  LockKeyhole,
  Activity,
} from "lucide-react";
import { cloud, demo, startGoogleLogin } from "./api";
import "./account.css";

const registration = process.env.NEXT_PUBLIC_ALLOW_SIGNUP !== "false";

function safeNextPath(raw: string | null): string | null {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\"))
    return null;
  return raw;
}

function readAuthUrlError(): string {
  if (typeof window === "undefined") return "";
  const query = new URLSearchParams(window.location.search);
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  const desc = query.get("error_description") || hash.get("error_description");
  const code = query.get("error") || hash.get("error");
  if (!desc && !code) return "";
  if (code === "access_denied") return "Sign-in was cancelled. Try again when ready.";
  return desc || "Authentication link expired or failed. Request a new one or sign in below.";
}

function formatAuthError(err: unknown): { message: string; unconfirmed: boolean } {
  const raw = err instanceof Error ? err.message : "Unable to connect. Try again.";
  const lower = raw.toLowerCase();
  if (lower.includes("email not confirmed")) {
    return {
      message: "Confirm your email address from the link we sent before signing in.",
      unconfirmed: true,
    };
  }
  if (lower.includes("invalid login credentials")) {
    return {
      message: "Incorrect email or password. Check both fields or reset your password.",
      unconfirmed: false,
    };
  }
  return { message: raw, unconfirmed: false };
}

function useSignedIn() {
  const [active, setActive] = useState<boolean | null>(cloud ? null : demo);
  useEffect(() => {
    if (!cloud) return;
    let mounted = true;
    const { data } = cloud.auth.onAuthStateChange((_, session) =>
      setActive(Boolean(session)),
    );
    void cloud.auth
      .getSession()
      .then(({ data: initial }) => {
        if (mounted)
          setActive((prev) => (prev === null ? Boolean(initial.session) : prev));
      })
      .catch(() => {
        if (mounted) setActive((prev) => (prev === null ? false : prev));
      });
    return () => {
      mounted = false;
      data.subscription.unsubscribe();
    };
  }, []);
  return active;
}

export function AccountLinks({ mobile = false }: { mobile?: boolean }) {
  const active = useSignedIn();
  const workspace = active !== false || demo;
  const create = !workspace && registration;
  return (
    <>
      <Link
        className={mobile ? undefined : "ghost btn"}
        href={workspace ? "/workspace" : "/login"}
      >
        {workspace ? "Launch workspace" : "Sign in"}
      </Link>
      <Link
        className={mobile ? undefined : "btn"}
        href={create ? "/signup" : "/workspace#Live-Detection"}
      >
        {create ? "Sign up" : "Try live detection"}
      </Link>
    </>
  );
}

export function AccountPage({ signup = false }: { signup?: boolean }) {
  const active = useSignedIn();
  const router = useRouter();
  const [urlNotice, setUrlNotice] = useState("");
  useEffect(() => {
    const err = readAuthUrlError();
    if (err) {
      queueMicrotask(() => setUrlNotice(err));
      const clean = new URL(window.location.href);
      ["error", "error_code", "error_description"].forEach((k) =>
        clean.searchParams.delete(k),
      );
      window.history.replaceState(
        null,
        "",
        clean.pathname + (clean.search || ""),
      );
    }
  }, []);
  useEffect(() => {
    if (!active) return;
    const next =
      typeof window !== "undefined"
        ? safeNextPath(new URLSearchParams(window.location.search).get("next"))
        : null;
    router.replace(next || "/");
  }, [active, router]);
  if (active !== false) return <p role="status">Checking session…</p>;
  return <AccountForm signup={signup} notice={urlNotice} />;
}

export function AccountForm({
  signup = false,
  notice = "",
}: {
  signup?: boolean;
  notice?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [visible, show] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const [pendingEmail, setPendingEmail] = useState("");
  const [unconfirmed, setUnconfirmed] = useState(false);
  const [resent, setResent] = useState("");
  const [googleBusy, setGoogleBusy] = useState(false);
  const [googleError, setGoogleError] = useState("");
  useEffect(() => {
    const reset = () => setGoogleBusy(false);
    window.addEventListener("pageshow", reset);
    return () => window.removeEventListener("pageshow", reset);
  }, []);
  async function googleLogin() {
    if (busy || googleBusy) return;
    setError("");
    setGoogleError("");
    setGoogleBusy(true);
    try {
      if (await startGoogleLogin()) return;
      setGoogleError(
        "Google sign-in hasn’t been enabled yet. Use your work email instead.",
      );
    } catch {
      setGoogleError(
        "Couldn’t start Google sign-in. Try again or use your work email.",
      );
    }
    setGoogleBusy(false);
  }
  const create = signup && registration;
  const title = sent
    ? "Check your email"
    : create
      ? "Create your account"
      : "Sign in";
  return (
    <section className="clinician-access">
      <div className="access-art">
        <div>
          <strong>
            <Activity size={19} /> StrideGuard
          </strong>
          <h2>Movement workspace</h2>
          <p>
            Review movement, follow progress and keep each session in context.
          </p>
        </div>
        <Image src="/guide/team-1635.webp" width={1635} height={962} alt="" />
        <p>
          <ShieldCheck size={22} /> Clinical records require approval.
        </p>
      </div>
      <div className="access-body">
        <small>
          <Activity size={17} /> Movement workspace
        </small>
        <h1>{title}</h1>
        {!cloud ? (
          <p role="alert">
            Authentication is unavailable. Contact the workspace administrator.
          </p>
        ) : sent ? (
          <p role="status">
            If your address is eligible, you’ll receive a confirmation link.
            Confirm your email, then sign in.
          </p>
        ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!cloud || busy || googleBusy) return;
              setGoogleError("");
              const data = new FormData(e.currentTarget);
              const value = (key: string) => String(data.get(key) ?? "").trim();
              const email = value("email"),
                password = String(data.get("password"));
              setError("");
              setUnconfirmed(false);
              setResent("");
              if (create && password !== data.get("confirmation"))
                return setError("The passwords do not match.");
              const profile = create
                ? readProfile(Object.fromEntries(data))
                : {};
              if (create && !complete(profile))
                return setError("Complete all profile fields.");
              setBusy(true);
              try {
                // Self-reported details only. Access is granted by the backend's clinician check.
                const result = create
                  ? await cloud.auth.signUp({
                      email,
                      password,
                      options: {
                        data: profile,
                        emailRedirectTo: window.location.origin + "/login",
                      },
                    })
                  : await cloud.auth.signInWithPassword({ email, password });
                if (result.error) throw result.error;
                if (create && !result.data.session) {
                  setPendingEmail(email);
                  setSent(true);
                }
              } catch (err) {
                const parsed = formatAuthError(err);
                setPendingEmail(email);
                setUnconfirmed(parsed.unconfirmed);
                setError(parsed.message);
              } finally {
                setBusy(false);
              }
            }}
          >
            <>
              <button
                type="button"
                className="google-login"
                disabled={busy || googleBusy}
                onClick={googleLogin}
              >
                <svg
                  aria-hidden="true"
                  width="20"
                  height="20"
                  viewBox="0 0 48 48"
                >
                  <path
                    fill="#EA4335"
                    d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8A23 23 0 0 0 24 0 24 24 0 0 0 2.6 13.2l7.9 6.1A14.3 14.3 0 0 1 24 9.5Z"
                  />
                  <path
                    fill="#4285F4"
                    d="M47 24.5c0-1.6-.1-3.2-.4-4.5H24v9h12.9a11 11 0 0 1-4.8 7.2l7.7 6C44.4 38 47 32 47 24.5Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M10.5 28.7a14.6 14.6 0 0 1 0-9.4l-7.9-6.1a24 24 0 0 0 0 21.6Z"
                  />
                  <path
                    fill="#34A853"
                    d="M24 48c6.5 0 11.9-2.1 15.8-5.8l-7.7-6a14.6 14.6 0 0 1-21.6-7.5l-7.9 6.1A24 24 0 0 0 24 48Z"
                  />
                </svg>
                {googleBusy ? "Opening Google…" : "Continue with Google"}
              </button>
              {googleError && <p role="alert">{googleError}</p>}
              {create && (
                <p>
                  With Google, complete your profile on your first workspace
                  visit.
                </p>
              )}
              <div className="email-divider">or use your email</div>
            </>
            {create && <ProfileFields />}
            <label>
              Work email
              <span className="access-password">
                <Mail size={18} />
                <input
                  placeholder="name@clinic.org"
                  type="email"
                  name="email"
                  autoComplete="email"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  required
                  maxLength={254}
                />
              </span>
            </label>
            <label>
              Password{create && " (at least 10 characters)"}
              <span className="access-password">
                <LockKeyhole size={18} />
                <input
                  placeholder={
                    create ? "Create a password" : "Enter your password"
                  }
                  type={visible ? "text" : "password"}
                  name="password"
                  autoComplete={create ? "new-password" : "current-password"}
                  required
                  minLength={create ? 10 : undefined}
                />
                <button
                  type="button"
                  aria-label={visible ? "Hide password" : "Show password"}
                  onClick={() => show(!visible)}
                >
                  {visible ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </span>
            </label>
            {create && (
              <label>
                Confirm password
                <input
                  type={visible ? "text" : "password"}
                  name="confirmation"
                  autoComplete="new-password"
                  required
                />
              </label>
            )}
            {error ? (
              <div role="alert">
                <p>{error}</p>
                {unconfirmed && pendingEmail && (
                  <button
                    type="button"
                    className="ghost"
                    disabled={busy}
                    onClick={async () => {
                      if (!cloud || busy) return;
                      setBusy(true);
                      setResent("");
                      try {
                        const { error: resendErr } = await cloud.auth.resend({
                          type: "signup",
                          email: pendingEmail,
                          options: {
                            emailRedirectTo: window.location.origin + "/login",
                          },
                        });
                        if (resendErr) throw resendErr;
                        setResent("Confirmation email sent. Check your inbox.");
                      } catch {
                        setResent("Could not resend link right now. Try again shortly.");
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    Resend confirmation email
                  </button>
                )}
                {resent && <p role="status">{resent}</p>}
              </div>
            ) : (
              notice && <p role="status">{notice}</p>
            )}
            {!create && <Link href="/reset">Forgot password?</Link>}
            <button className="access-submit" disabled={busy || googleBusy}>
              {busy ? "Please wait…" : create ? "Create account" : "Sign in"}{" "}
              <ArrowRight size={18} />
            </button>
          </form>
        )}
        {create ? (
          <p>
            Already registered? <Link href="/login">Sign in</Link>
          </p>
        ) : (
          registration && (
            <p>
              New to StrideGuard? <Link href="/signup">Sign up</Link>
            </p>
          )
        )}
      </div>
    </section>
  );
}
