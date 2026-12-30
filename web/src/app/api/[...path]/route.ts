import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const FORWARD_REQUEST_HEADERS = [
  "accept",
  "authorization",
  "content-length",
  "content-type",
  "idempotency-key",
  "x-confirm-delete",
  "range",
  "x-request-id",
];

const FORWARD_RESPONSE_HEADERS = [
  "accept-ranges",
  "cache-control",
  "content-disposition",
  "content-length",
  "content-range",
  "content-type",
  "etag",
  "x-request-id",
  "x-robots-tag",
  "x-total-count",
];

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

function resolveBackendBase(): string {
  const bound = process.env.BACKEND_URL?.trim();
  if (bound) return bound;
  if (process.env.VERCEL === "1") return "";
  const internalApi = process.env.API_URL?.trim();
  if (internalApi) return internalApi;
  return "http://127.0.0.1:8000";
}

function isAllowedOrigin(request: NextRequest, originHeader: string): boolean {
  if (originHeader === request.nextUrl.origin) return true;
  if (process.env.VERCEL_ENV === "production") return false;
  try {
    const reqOrigin = new URL(request.nextUrl.origin);
    const hdrOrigin = new URL(originHeader);
    return (
      hdrOrigin.protocol === reqOrigin.protocol &&
      hdrOrigin.port === reqOrigin.port &&
      LOOPBACK_HOSTS.has(hdrOrigin.hostname) &&
      LOOPBACK_HOSTS.has(reqOrigin.hostname)
    );
  } catch {
    return false;
  }
}

async function proxyRequest(
  request: NextRequest,
  segments: string[],
): Promise<Response> {
  if (!segments.length) {
    return NextResponse.json({ detail: "Not found" }, { status: 404 });
  }
  if (
    segments.some(
      (seg) => !seg || seg === "." || seg === ".." || seg.includes("/") || seg.includes("\\"),
    )
  ) {
    return NextResponse.json({ detail: "Invalid path" }, { status: 400 });
  }

  const originHeader = request.headers.get("origin");
  if (
    originHeader &&
    MUTATING_METHODS.has(request.method.toUpperCase()) &&
    !isAllowedOrigin(request, originHeader)
  ) {
    return NextResponse.json({ detail: "Cross-origin request blocked" }, { status: 403 });
  }

  const backendBase = resolveBackendBase();
  if (!backendBase) {
    return NextResponse.json(
      { detail: "Internal backend service binding unavailable" },
      { status: 503 },
    );
  }

  let baseUrl: URL;
  let targetUrl: URL;
  try {
    baseUrl = new URL(backendBase.endsWith("/") ? backendBase : backendBase + "/");
    const encodedPath = segments.map((seg) => encodeURIComponent(seg)).join("/");
    targetUrl = new URL(encodedPath + request.nextUrl.search, baseUrl);
  } catch {
    return NextResponse.json(
      { detail: "Invalid backend service URL" },
      { status: 502 },
    );
  }
  if (targetUrl.origin !== baseUrl.origin) {
    return NextResponse.json({ detail: "Invalid proxy target" }, { status: 400 });
  }

  const headers = new Headers();
  for (const name of FORWARD_REQUEST_HEADERS) {
    const value = request.headers.get(name);
    if (value !== null) headers.set(name, value);
  }

  const method = request.method.toUpperCase();
  const hasBody = method !== "GET" && method !== "HEAD";
  const init: RequestInit & { duplex?: "half" } = {
    method,
    headers,
    cache: "no-store",
    redirect: "manual",
  };
  if (hasBody && request.body) {
    init.body = request.body;
    init.duplex = "half";
  }

  let upstream: Response;
  try {
    upstream = await fetch(targetUrl, init);
  } catch {
    return NextResponse.json(
      { detail: "Backend service unavailable" },
      { status: 502 },
    );
  }

  const responseHeaders = new Headers();
  for (const name of FORWARD_RESPONSE_HEADERS) {
    const value = upstream.headers.get(name);
    if (value !== null) responseHeaders.set(name, value);
  }
  if (!responseHeaders.has("cache-control")) {
    responseHeaders.set("cache-control", "private, no-store");
  }
  responseHeaders.set("x-robots-tag", "noindex, nofollow");

  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: responseHeaders,
  });
}

type Context = { params: Promise<{ path: string[] }> };

async function handle(request: NextRequest, context: Context) {
  const { path } = await context.params;
  return proxyRequest(request, path);
}

export const GET = handle;
export const POST = handle;
export const PATCH = handle;
export const PUT = handle;
export const DELETE = handle;
export const HEAD = handle;
