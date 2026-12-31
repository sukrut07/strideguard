"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { cloud } from "../workspace/api";
export default function Reset() {
  const [owner, set] = useState<string | null>();
  useEffect(() => {
    const listener = cloud?.auth.onAuthStateChange((_, s) =>
      set(s?.user.id ?? null),
    );
    return () => listener?.data.subscription.unsubscribe();
  }, []);
  if (!cloud || owner === undefined)
    return (
      <p role="status">
        {cloud ? "Checking session…" : "Authentication unavailable"}
      </p>
    );
  // A change of account must discard input, pending feedback and submission state.
  return <RecoveryForm key={owner ?? "signed-out"} active={owner !== null} />;
}

function RecoveryForm({ active }: { active: boolean }) {
  const [busy, wait] = useState(false),
    [status, say] = useState("");
  return (
    <section className="narrow">
      <h1>{active ? "Change password" : "Reset password"}</h1>
      <form
        className="panel"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!cloud || busy) return;
          wait(true);
          say("");
          const form = e.currentTarget;
          const value = String(new FormData(e.currentTarget).get("value"));
          try {
            const result = active
              ? await cloud.auth.updateUser({ password: value })
              : await cloud.auth.resetPasswordForEmail(value, {
                  redirectTo: location.origin + "/reset",
                });
            if (result.error) throw result.error;
            if (active) form.reset();
            say(
              active
                ? "Password updated."
                : "Check your email for a recovery link if this account exists.",
            );
          } catch {
            say(
              "Could not complete this request. Check your details and retry.",
            );
          } finally {
            wait(false);
          }
        }}
      >
        <label>
          {active ? "New password (at least 10 characters)" : "Account email"}
          <input
            name="value"
            readOnly={busy}
            type={active ? "password" : "email"}
            autoComplete={active ? "new-password" : "email"}
            required
            minLength={active ? 10 : undefined}
          />
        </label>
        <button disabled={busy}>
          {active ? "Update password" : "Send recovery link"}
        </button>
        <p role="status">{status}</p>
        <Link href="/login">Return to sign in</Link>
      </form>
    </section>
  );
}
