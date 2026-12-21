// Authored by Hussain Abdullah
// apps/web/app/api/recovery/route.ts
//
// Server side of SCR-016 Account Recovery (FR-037, UC-007). Page JS never
// holds a NexusID token:
//   POST ?action=login    API-018 with email + password; the session sits in a
//                         short-lived httpOnly cookie scoped to this route, and
//                         the page gets back only the account ID (for the
//                         issuer confirmation) and the categories to re-verify.
//   POST ?action=confirm  API-028 with the issuers' signed confirmations. The
//                         QR poll token goes into its own httpOnly cookie.
//   POST ?action=status   API-024 poll of the recovery code.
// The re-verification itself never passes through here: the page sends the
// attribute values straight to each issuer (IF-001, lib/issuers.ts).

import { type NextRequest, NextResponse } from "next/server";
import { AUTH_COOKIE_OPTIONS } from "@/lib/auth";

const BACKEND_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";

const SESSION_COOKIE = "nexusid_recovery";
const POLL_COOKIE = "nexusid_recovery_poll";
const COOKIE = { ...AUTH_COOKIE_OPTIONS, path: "/api/recovery" };
/** Matches the backend's freshness limit on a recovery sign-in (15 min). */
const SESSION_MAX_AGE = 15 * 60;
/** The code lives 120 s; the poll continues while the phone re-issues. */
const POLL_MAX_AGE = 15 * 60;

function fail(message: string, status: number, code?: string): NextResponse {
  return NextResponse.json(
    { success: false, error: message, ...(code ? { code } : {}) },
    { status },
  );
}

async function backend(
  path: string,
  init: RequestInit & { token?: string; headers?: Record<string, string> } = {},
) {
  const { token, headers, ...rest } = init;
  const res = await fetch(`${BACKEND_URL}${path}`, {
    ...rest,
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
  });
  const data = await res.json().catch(() => null);
  return { res, data };
}

function subjectOf(token: string): string | null {
  try {
    const payload = JSON.parse(
      Buffer.from(token.split(".")[1] ?? "", "base64url").toString("utf8"),
    ) as { sub?: unknown };
    return typeof payload.sub === "string" ? payload.sub : null;
  } catch {
    return null;
  }
}

async function login(body: unknown): Promise<NextResponse> {
  const { email, password } = (body ?? {}) as {
    email?: unknown;
    password?: unknown;
  };
  if (typeof email !== "string" || typeof password !== "string") {
    return fail("Enter your email and password.", 400);
  }
  const { res, data } = await backend("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok || !data?.success) {
    // UC-007 3.E1 — the backend says "Invalid email or password".
    return fail(data?.error ?? "Invalid email or password", res.status);
  }
  const token: string = data.data.token;
  const accountId = subjectOf(token);
  if (!accountId) return fail("NexusID returned an unreadable session.", 502);

  const reqs = await backend("/recovery/requirements", { token });
  if (!reqs.res.ok || !reqs.data?.success) {
    return fail(
      reqs.data?.error ?? "Could not read what to re-verify.",
      reqs.res.status,
    );
  }

  const response = NextResponse.json({
    success: true,
    data: { accountId, required: reqs.data.data.required },
  });
  response.cookies.set(SESSION_COOKIE, token, {
    ...COOKIE,
    maxAge: SESSION_MAX_AGE,
  });
  return response;
}

async function confirm(
  request: NextRequest,
  body: unknown,
): Promise<NextResponse> {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (!token) {
    return fail(
      "Your recovery sign-in has ended. Enter your password again.",
      401,
      "PASSWORD_LOGIN_REQUIRED",
    );
  }
  const confirmations = (body as { confirmations?: unknown })?.confirmations;
  const { res, data } = await backend("/recovery/confirm", {
    method: "POST",
    token,
    body: JSON.stringify({ confirmations }),
  });
  if (!res.ok || !data?.success) {
    return fail(
      data?.error ?? "Recovery was refused.",
      res.status,
      data?.details?.code,
    );
  }
  const { recovery_challenge: c, categories } = data.data as {
    recovery_challenge: {
      challengeId: string;
      pollToken: string;
      qrPayload: string;
      expiresAt: string;
    };
    categories: string[];
  };
  const response = NextResponse.json({
    success: true,
    data: {
      challengeId: c.challengeId,
      qrPayload: c.qrPayload,
      expiresAt: c.expiresAt,
      categories,
    },
  });
  // Recovery ended every earlier session, this one included.
  response.cookies.set(SESSION_COOKIE, "", { ...COOKIE, maxAge: 0 });
  response.cookies.set(POLL_COOKIE, `${c.challengeId}.${c.pollToken}`, {
    ...COOKIE,
    maxAge: POLL_MAX_AGE,
  });
  return response;
}

async function status(
  request: NextRequest,
  body: unknown,
): Promise<NextResponse> {
  const challengeId = (body as { challengeId?: unknown })?.challengeId;
  const stored = request.cookies.get(POLL_COOKIE)?.value ?? "";
  const dot = stored.indexOf(".");
  if (
    typeof challengeId !== "string" ||
    dot < 0 ||
    stored.slice(0, dot) !== challengeId
  ) {
    return fail("This recovery code is no longer active.", 409);
  }
  const { res, data } = await backend(
    `/qr-challenges/${encodeURIComponent(challengeId)}`,
    { headers: { "x-challenge-token": stored.slice(dot + 1) } },
  );
  if (!res.ok || !data?.success) {
    return fail(
      data?.error ?? "Could not check the recovery code.",
      res.status,
    );
  }
  const { state, recovery } = data.data as {
    state: string;
    recovery?: {
      deviceLinked: boolean;
      credentialsExpected: number;
      credentialsReissued: number;
      completed: boolean;
    };
  };
  const response = NextResponse.json({
    success: true,
    data: { state, ...recovery },
  });
  if (recovery?.completed) {
    response.cookies.set(POLL_COOKIE, "", { ...COOKIE, maxAge: 0 });
  }
  return response;
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const action = new URL(request.url).searchParams.get("action");
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail("Invalid request body", 400);
  }
  try {
    switch (action) {
      case "login":
        return await login(body);
      case "confirm":
        return await confirm(request, body);
      case "status":
        return await status(request, body);
      default:
        return fail(`Unknown action: ${action ?? "(none)"}`, 400);
    }
  } catch {
    return fail(
      "Unable to reach NexusID. Check that the backend is running.",
      503,
    );
  }
}
