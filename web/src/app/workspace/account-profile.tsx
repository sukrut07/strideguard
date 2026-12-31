"use client";
import { useState } from "react";
import type { User } from "@supabase/supabase-js";
import Link from "next/link";
import { cloud } from "./api";
import "./account.css";

const clinicians = [
  "Doctor",
  "Physiotherapist",
  "Private physiotherapist",
  "Consultant physician",
  "Diagnostician",
  "Occupational therapist",
  "Nurse",
  "Other clinician",
];
const choices = [
  ...clinicians,
  "Fitness trainer",
  "Gym trainer",
  "Posture coach",
  "Researcher",
  "Personal use",
  "Parent or guardian",
];
const fields = [
  ["full_name", "Full name", "name"],
  ["country", "Country", "country-name"],
  ["organization", "Hospital or clinic", "organization"],
  ["specialty", "Specialty or department", "organization-title"],
  ["licensing_body", "Licensing authority", "off"],
  ["registration_number", "Registration or licence number", "off"],
];
type Details = Record<string, string>;
function requiredFields(role: string) {
  if (role === "Personal use" || role === "Parent or guardian")
    return fields.slice(0, 2);
  if (
    ["Fitness trainer", "Gym trainer", "Posture coach", "Researcher"].includes(
      role,
    )
  )
    return fields.slice(0, 4);
  return fields;
}
export function readProfile(raw: Record<string, unknown> = {}) {
  const role =
    typeof raw.profession === "string" && choices.includes(raw.profession)
      ? raw.profession
      : "";
  const data: Details = { profession: role };
  for (const [key] of requiredFields(role)) {
    const value =
      key === "full_name" ? (raw.full_name ?? raw.name) : raw[key];
    data[key] = typeof value === "string" ? value.trim() : "";
  }
  return data;
}
const valid = (s: string) => s.length > 0 && s.length <= 100;
export function complete(raw: Record<string, unknown>) {
  return Object.values(readProfile(raw)).every(valid);
}

export function ProfileFields({
  initial = {},
}: {
  initial?: Record<string, unknown>;
}) {
  const [values, set] = useState(() => readProfile(initial));
  const role = values.profession;
  const entries = Object.values(readProfile(values));
  const count = entries.filter(valid).length;
  const percent = Math.round((count * 100) / entries.length);
  return (
    <fieldset className="profile-fields">
      <legend>Professional details</legend>
      <div className="completion">
        <span>Profile completion</span>
        <strong>{percent}%</strong>
        <progress
          aria-label="Profile completion"
          value={count}
          max={entries.length}
        />
        <span>
          {count} of {entries.length} fields complete
        </span>
      </div>
      <label>
        Profession or account type
        <select
          name="profession"
          required
          value={role}
          onChange={(e) => set({ ...values, profession: e.target.value })}
        >
          <option disabled value="">
            Select account type
          </option>
          {choices.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </label>
      {requiredFields(role).map(([name, label, auto]) => (
        <label key={name}>
          {name === "organization" && role && !clinicians.includes(role)
            ? "Organization"
            : label}
          <input
            name={name}
            autoComplete={auto}
            required
            maxLength={100}
            pattern=".*\S.*"
            value={values[name] ?? ""}
            onChange={(e) => set({ ...values, [name]: e.target.value })}
          />
        </label>
      ))}
    </fieldset>
  );
}

export function AccountProfile({
  user,
  logout,
  required = false,
  onSaved,
}: {
  user: User;
  logout: () => void;
  required?: boolean;
  onSaved?: (updated: User) => void;
}) {
  const [busy, wait] = useState(false),
    [message, say] = useState("");
  return (
    <section className="account-profile access-body">
      <div className="row">
        <h1>{required ? "Complete your profile" : "My profile"}</h1>
        <button className="ghost" onClick={logout}>
          Sign out
        </button>
      </div>
      <div className="profile-contact">
        <strong>{user.email}</strong>
        <span>
          {user.email_confirmed_at
            ? "Email verified"
            : "Email verification pending"}
        </span>
        {user.created_at && (
          <span>
            Member since {new Date(user.created_at).toLocaleDateString()}
          </span>
        )}
      </div>
      <p>
        {required ? "Complete the required fields to continue. " : ""}Clinical
        access requires separate approval.
      </p>
      <form
        onChange={() => say("")}
        onSubmit={async (e) => {
          e.preventDefault();
          if (!cloud || busy) return;
          const data = readProfile(
            Object.fromEntries(new FormData(e.currentTarget)),
          );
          if (!complete(data)) return say("Complete the required fields.");
          wait(true);
          try {
            const { data: updated, error } = await cloud.auth.updateUser({
              data,
            });
            if (error) throw error;
            say("Profile saved.");
            if (updated.user) onSaved?.(updated.user);
          } catch {
            say(
              "Could not save your profile. Check your connection and try again.",
            );
          } finally {
            wait(false);
          }
        }}
      >
        <ProfileFields initial={user.user_metadata} />
        {message && <p role="status">{message}</p>}
        <button disabled={busy}>
          {busy ? "Saving…" : required ? "Save and continue" : "Save changes"}
        </button>
      </form>
      <p>
        <Link href={required ? "/" : "/workspace"}>
          {required ? "Back to home" : "Back to workspace"}
        </Link>
      </p>
    </section>
  );
}
