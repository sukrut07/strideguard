import { createClient } from "@supabase/supabase-js";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
export const cloud =
  url && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    ? createClient(url, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
    : null;
export const demo = !url && !cloud;
export type Patient = {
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
  id: string;
  created_at: string;
  patient: string;
  status: string;
  notes?: string;
  reviewed: boolean;
  screen?: boolean;
  metrics?: Record<string, number>;
  result?: {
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
export function client(token: string) {
  return async function request<T>(
    path: string,
    method = "GET",
    body?: object,
  ): Promise<T> {
    const form = body instanceof FormData;
    const response = await fetch(
      (process.env.NEXT_PUBLIC_API || "http://localhost:8000") + path,
      {
        method,
        cache: "no-store",
        headers: {
          ...(token ? { Authorization: "Bearer " + token } : {}),
          ...(form ? {} : { "Content-Type": "application/json" }),
        },
        body: form ? body : JSON.stringify(body),
      },
    );
    if (!response.ok) {
      const msg = await response.json().catch(() => ({}));
      throw Error(
        typeof msg.detail === "string"
          ? msg.detail
          : "Request failed. Check the fields and try again.",
      );
    }
    return path.endsWith("/video")
      ? (response.blob() as Promise<T>)
      : response.json();
  };
}
export type Requester = ReturnType<typeof client>;
