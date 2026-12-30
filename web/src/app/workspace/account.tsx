"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Eye, EyeOff, ShieldCheck } from "lucide-react";
import { cloud, demo } from "./api";
import "./account.css";

const registration = process.env.NEXT_PUBLIC_ALLOW_SIGNUP !== "false";

function useSignedIn() {
  const [active, setActive] = useState<boolean | null>(cloud ? null : demo);
  useEffect(() => {
    if (!cloud) return;
    const { data } = cloud.auth.onAuthStateChange((_, session) =>
      setActive(Boolean(session)),
    );
    return () => data.subscription.unsubscribe();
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
  useEffect(() => {
    if (active) router.replace("/workspace");
  }, [active, router]);
  if (active !== false) return <p role="status">Checking session…</p>;
  return <AccountForm signup={signup} />;
}

const fields = [
  ["full_name", "Full name", "name"],
  ["specialty", "Specialty or department", "organization-title"],
  ["organization", "Hospital or clinic", "organization"],
  ["country", "Country of practice", "country-name"],
  ["licensing_body", "Licensing authority", "off"],
  ["registration_number", "Registration or licence number", "off"],
];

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
  const create = signup && registration;
  const title = sent
    ? "Check your email"
    : create
      ? "Create a clinician account"
      : "Clinician sign in";
  return (
    <section className="clinician-access">
      <div className="access-art">
        <strong>StrideGuard / Clinical workspace</strong>
        <Image src="/guide/team.png" width={520} height={520} alt="" />
        <p>
          <ShieldCheck size={22} /> Each clinician has a separate patient list,
          assessment history and review notes.
        </p>
      </div>
      <div className="access-body">
        <h1>{title}</h1>
        {!cloud ? (
          <p role="alert">
            Authentication is unavailable. Contact the workspace administrator.
          </p>
        ) : sent ? (
          <p role="status">
            If your address is eligible, you’ll receive a confirmation link.
            Confirm your email, then ask your administrator to verify your
            professional registration before signing in.
          </p>
        ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!cloud || busy) return;
              const data = new FormData(e.currentTarget);
              const value = (key: string) => String(data.get(key) ?? "").trim();
              const email = value("email"),
                password = String(data.get("password"));
              setError("");
              if (create && password !== data.get("confirmation"))
                return setError("The passwords do not match.");
              const profile: Record<string, string> = {};
              if (create) {
                for (const [key, label] of fields) {
                  if (!value(key))
                    return setError("Enter your " + label.toLowerCase() + ".");
                  profile[key] = value(key);
                }
                profile.profession = value("profession");
              }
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
                if (create && !result.data.session) setSent(true);
              } catch (err) {
                setError(
                  err instanceof Error
                    ? err.message
                    : "Unable to connect. Try again.",
                );
              } finally {
                setBusy(false);
              }
            }}
          >
            <p>
              {create
                ? "Enter your professional details for administrator review. All fields are required."
                : "Use your work email to access your records."}
            </p>
            {create && (
              <fieldset>
                <legend>Professional details</legend>
                <label>
                  Profession
                  <select name="profession" required defaultValue="">
                    <option disabled value="">
                      Select profession
                    </option>
                    {[
                      "Doctor",
                      "Physiotherapist",
                      "Occupational therapist",
                      "Nurse",
                      "Other clinician",
                    ].map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                </label>
                {fields.map(([name, label, auto]) => (
                  <label key={name}>
                    {label}
                    <input
                      name={name}
                      autoComplete={auto}
                      required
                      maxLength={100}
                    />
                  </label>
                ))}
              </fieldset>
            )}
            <label>
              Work email
              <input
                type="email"
                name="email"
                autoComplete="email"
                required
                maxLength={254}
              />
            </label>
            <label>
              Password{create && " (at least 10 characters)"}
              <span className="access-password">
                <input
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
              <p role="alert">{error}</p>
            ) : (
              notice && <p role="status">{notice}</p>
            )}
            <button disabled={busy}>
              {busy ? "Please wait…" : create ? "Create account" : "Sign in"}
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
