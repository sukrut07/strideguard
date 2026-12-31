import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
export const cloud = url && anonKey ? createClient(url, anonKey) : null;
export async function startGoogleLogin() {
  if (!cloud || !url || !anonKey) throw new Error("Authentication unavailable");
  const settings = await fetch(url + "/auth/v1/settings", {
    headers: { apikey: anonKey },
    signal: AbortSignal.timeout(15000),
    cache: "no-store",
  });
  if (!settings.ok) throw new Error("Cannot load providers");
  if (!(await settings.json()).external?.google) return false;
  const { error } = await cloud.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: window.location.origin + "/login" },
  });
  if (error) throw error;
  return true;
}
const demoOptIn = process.env.NEXT_PUBLIC_DEMO_MODE === "true";
export const demo =
  demoOptIn &&
  !url &&
  !cloud &&
  (typeof window === "undefined" ||
    ["localhost", "127.0.0.1", "::1"].includes(window.location.hostname));

export const apiBase = process.env.NEXT_PUBLIC_API || "/api";

export type Patient = {
  profile?: Fields;
  created_at: string;
  id: string;
  label: string;
  history: string;
};
export type Frame = {
  t: number;
  knee?: number;
  tilt?: number;
  points?: number[][];
};
export type Visit = {
  interpretation?: Interpretation;
  setup?: {
    liveVersion?: string;
    guided?: import("./guided").GuidedData;
    snapshot?: Patient;
    context?: Fields;
  };
  id: string;
  created_at: string;
  patient: string;
  status: string;
  notes?: string;
  diagnosis?: string;
  follow_up?: string;
  revisions?: { notes: string; diagnosis: string; reviewed_at: string }[];
  reviewed: boolean;
  reviewed_by?: string | null;
  reviewed_at?: string | null;
  cancelled_at?: string | null;
  retention_until?: string | null;
  playback_token?: string;
  screen?: boolean;
  metrics?: Record<string, number>;
  result?: {
    live?: import("../live/book").LiveData;
    summary?: {
      samples: number;
      detected: number;
      usable: number;
      low: number;
      high: number;
      tilt: number;
    };
    frames?: Frame[];
    reason?: string;
    metrics?: Record<string, number>;
    events?: Record<string, number>;
  };
};

export class ApprovalRequiredError extends Error {}

export class UnauthorizedError extends Error {
  constructor(message = "Session expired. Sign in again.") {
    super(message);
    this.name = "UnauthorizedError";
  }
}

export function client(token: string) {
  return async function request<T>(
    path: string,
    method = "GET",
    body?: object,
    extraHeaders?: Record<string, string>,
    signal?: AbortSignal,
  ): Promise<T> {
    const form = body instanceof FormData;
    // Limit interactive reads. Uploads, video and writes have separate lifecycles.
    const timeout =
      method === "GET" && !path.endsWith("/video")
        ? AbortSignal.timeout(15000)
        : undefined;
    const requestSignal =
      signal && timeout
        ? AbortSignal.any([signal, timeout])
        : (signal ?? timeout);
    try {
      const response = await fetch(apiBase + path, {
        method,
        signal: requestSignal,
        cache: "no-store",
        headers: {
          ...(token ? { Authorization: "Bearer " + token } : {}),
          ...(form ? {} : { "Content-Type": "application/json" }),
          ...extraHeaders,
        },
        body: form
          ? body
          : body !== undefined
            ? JSON.stringify(body)
            : undefined,
      });
      if (!response.ok) {
        const msg = await response.json().catch(() => ({}));
        const detail =
          typeof msg.detail === "string"
            ? msg.detail
            : "Request failed. Check the fields and try again.";
        if (
          response.status === 403 &&
          detail === "Verified clinician account required"
        )
          throw new ApprovalRequiredError(detail);
        if (response.status === 401) throw new UnauthorizedError(detail);
        throw Error(detail);
      }
      return await (path.endsWith("/video")
        ? response.blob()
        : response.json());
    } catch (error) {
      if (timeout?.aborted)
        throw new Error("Loading timed out. Check your connection and retry.");
      throw error;
    }
  };
}
export type Requester = ReturnType<typeof client>;

export type Fields = Record<
  string,
  string | number | boolean | string[] | null
>;
export type Comparison = {
  current_date: string;
  date: string;
  changed: string[];
  metrics: Record<
    string,
    { previous: number; current: number; delta: number; percent: number | null }
  >;
};
export type Interpretation = {
  purpose: string;
  review_status: string;
  measurement_source: string;
  camera_estimates: Record<string, number>;
  assessment_type: string;
  measured_values: Record<string, number>;
  applicability: string;
  protocol_status: string;
  quality_status: string;
  observations: string[];
  limitations: string[];
  reference_observation?: string | null;
  reference_eligibility?: boolean;
  reference_source: string | null;
  reference_version: string;
  confounding_factors?: string[];
  previous_visit_comparison?: Comparison;
};
