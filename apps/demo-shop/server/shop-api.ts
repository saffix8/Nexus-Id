/**
 * Meridian's own server routes (Node side only — loaded by vite.config.ts, never
 * imported by anything under src/, so the API keys cannot reach the browser
 * bundle).
 *
 *   POST /shop-api/session              → API-030, body { scenario, predicate }
 *   GET  /shop-api/session/:id/outcome  → API-031, ?scenario=<id>
 *   POST /shop-api/complete             → re-checks API-031 server-side, then
 *                                         accepts the order / application / claim
 *
 * Each Meridian site is its own NexusID Service Provider with its own API key
 * (seeded by `npm run seed:demo`). The browser only names a scenario; the key
 * and the allowed predicates come from the table below. The page events from
 * the extension (`nexusid:result`) are only a hint: a request is accepted only
 * when this server reads VERIFIED from API-031 with the right key (FR-045).
 */

import type { IncomingMessage, ServerResponse } from "node:http";
import type { Connect } from "vite";

interface Scenario {
  /** Shown on the phone and in the extension; must match the seeded provider. */
  platform: string;
  /** Predicates this site may request (the backend enforces its own list too). */
  predicates: readonly string[];
  /** Server-side only. Defaults are the keys created by `npm run seed:demo`. */
  apiKey: string;
  /** Prefix of the reference number returned on success. */
  refPrefix: string;
}

const env = process.env;

const SCENARIOS: Record<string, Scenario> = {
  marketplace: {
    platform: "Meridian Marketplace",
    predicates: ["AGE_OVER_18", "AGE_OVER_21"],
    apiKey: env.SHOP_A_API_KEY ?? "nxk_shop_a_demo_key_2026",
    refPrefix: "MM",
  },
  academy: {
    platform: "Meridian Academy",
    predicates: ["DEGREE_BACHELOR_OR_HIGHER"],
    apiKey: env.MERIDIAN_ACADEMY_API_KEY ?? "nxk_meridian_academy_demo_2026",
    refPrefix: "AC",
  },
  scholars: {
    platform: "Meridian Scholars",
    predicates: ["CGPA_AT_LEAST_2_0", "CGPA_AT_LEAST_3_0", "CGPA_AT_LEAST_3_5"],
    apiKey: env.MERIDIAN_SCHOLARS_API_KEY ?? "nxk_meridian_scholars_demo_2026",
    refPrefix: "SC",
  },
  campus: {
    platform: "Meridian Campus",
    predicates: ["ENROLLED_CURRENT"],
    apiKey: env.MERIDIAN_CAMPUS_API_KEY ?? "nxk_meridian_campus_demo_2026",
    refPrefix: "CP",
  },
  credit: {
    platform: "Meridian Credit",
    predicates: ["EMPLOYMENT_ACTIVE"],
    apiKey: env.MERIDIAN_CREDIT_API_KEY ?? "nxk_meridian_credit_demo_2026",
    refPrefix: "CR",
  },
  citizen: {
    platform: "Meridian Citizen",
    predicates: ["NATIONALITY_PAKISTANI"],
    apiKey: env.MERIDIAN_CITIZEN_API_KEY ?? "nxk_meridian_citizen_demo_2026",
    refPrefix: "CZ",
  },
};

const NEXUSID_API_URL = (
  env.NEXUSID_API_URL ?? "http://localhost:4000/api/v1"
).replace(/\/+$/, "");

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Sessions already used: one verification completes one action. */
const usedSessions = new Set<string>();

interface BackendEnvelope<T> {
  success: boolean;
  data?: T;
  error?: string;
}

interface SessionData {
  sessionId: string;
  nonce: string;
  predicate: string;
  predicateLabel: string;
  expiresAt: string;
}

interface OutcomeData {
  status: string;
  outcome: "PENDING" | "VERIFIED" | "DECLINED" | "EXPIRED" | "FAILED";
  predicate: string;
  predicateLabel: string;
  expiresAt?: string;
  decidedAt?: string;
  issuer?: string | null;
}

class UpstreamError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

function scenarioOf(id: unknown): Scenario {
  const s = typeof id === "string" ? SCENARIOS[id] : undefined;
  if (!s) throw new UpstreamError("Unknown scenario", 422);
  return s;
}

async function nexusid<T>(
  scenario: Scenario,
  path: string,
  init: RequestInit = {},
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${NEXUSID_API_URL}${path}`, {
      ...init,
      headers: {
        "content-type": "application/json",
        "x-api-key": scenario.apiKey,
        ...(init.headers ?? {}),
      },
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    throw new UpstreamError(
      `Cannot reach NexusID at ${NEXUSID_API_URL}. Is the backend running?`,
      502,
    );
  }

  let body: BackendEnvelope<T> | null = null;
  try {
    body = (await res.json()) as BackendEnvelope<T>;
  } catch {
    /* non-JSON error page */
  }

  if (!res.ok || !body?.success || body.data === undefined) {
    const message = body?.error ?? `NexusID returned HTTP ${res.status}`;
    throw new UpstreamError(message, res.status >= 400 ? res.status : 502);
  }
  return body.data;
}

function send(res: ServerResponse, status: number, payload: unknown): void {
  res.statusCode = status;
  res.setHeader("content-type", "application/json; charset=utf-8");
  res.setHeader("cache-control", "no-store");
  res.end(JSON.stringify(payload));
}

function sendError(res: ServerResponse, err: unknown): void {
  if (err instanceof UpstreamError) {
    send(res, err.status, { error: err.message });
  } else {
    console.error("[shop-api]", err);
    send(res, 500, { error: "Meridian server error" });
  }
}

async function readJson(
  req: IncomingMessage,
): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > 4096) throw new UpstreamError("Request body too large", 413);
    chunks.push(chunk as Buffer);
  }
  if (chunks.length === 0) return {};
  try {
    const parsed: unknown = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    return parsed && typeof parsed === "object"
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    throw new UpstreamError("Invalid JSON body", 400);
  }
}

async function createSession(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  const body = await readJson(req);
  const scenario = scenarioOf(body.scenario);
  const predicate = typeof body.predicate === "string" ? body.predicate : "";
  if (!scenario.predicates.includes(predicate)) {
    throw new UpstreamError("This site cannot request that condition", 422);
  }

  const s = await nexusid<SessionData>(scenario, "/verification/sessions", {
    method: "POST",
    body: JSON.stringify({ predicate }),
  });
  // Only what the page needs for the FR-032 snippet. No API key.
  send(res, 201, {
    sessionId: s.sessionId,
    nonce: s.nonce,
    platform: scenario.platform,
    condition: s.predicate,
    conditionLabel: s.predicateLabel,
    expiresAt: s.expiresAt,
  });
}

async function readOutcome(
  res: ServerResponse,
  scenario: Scenario,
  sessionId: string,
): Promise<void> {
  const o = await nexusid<OutcomeData>(
    scenario,
    `/verification/sessions/${sessionId}/outcome`,
  );
  send(res, 200, {
    outcome: o.outcome,
    conditionLabel: o.predicateLabel,
    expiresAt: o.expiresAt ?? null,
    decidedAt: o.decidedAt ?? null,
  });
}

async function complete(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  const body = await readJson(req);
  const scenario = scenarioOf(body.scenario);
  const sessionId = typeof body.sessionId === "string" ? body.sessionId : "";
  if (!UUID_RE.test(sessionId)) {
    send(res, 422, { error: "Missing or invalid sessionId" });
    return;
  }
  if (usedSessions.has(sessionId)) {
    send(res, 409, {
      error:
        "This verification was already used. Verify again to continue once more.",
    });
    return;
  }

  // The trust anchor: Meridian's server asks NexusID itself (FR-045).
  const o = await nexusid<OutcomeData>(
    scenario,
    `/verification/sessions/${sessionId}/outcome`,
  );
  if (o.outcome !== "VERIFIED") {
    send(res, 403, {
      error: `Not verified (session is ${o.outcome}).`,
    });
    return;
  }
  if (!scenario.predicates.includes(o.predicate)) {
    send(res, 403, { error: "This verification does not match the request." });
    return;
  }

  usedSessions.add(sessionId);
  const reference = `${scenario.refPrefix}-${Date.now().toString(36).toUpperCase().slice(-6)}`;
  send(res, 201, { reference });
}

/** Connect middleware mounted by vite.config.ts for `vite` and `vite preview`. */
export const shopApi: Connect.NextHandleFunction = (req, res, next) => {
  const url = new URL(req.url ?? "/", "http://meridian.local");
  if (!url.pathname.startsWith("/shop-api/")) {
    next();
    return;
  }

  const outcomeMatch = url.pathname.match(
    /^\/shop-api\/session\/([^/]+)\/outcome$/,
  );

  let handler: Promise<void> | null = null;
  if (req.method === "POST" && url.pathname === "/shop-api/session") {
    handler = createSession(req, res);
  } else if (req.method === "GET" && outcomeMatch) {
    const id = decodeURIComponent(outcomeMatch[1] ?? "");
    if (!UUID_RE.test(id)) {
      send(res, 422, { error: "Invalid session ID" });
      return;
    }
    handler = Promise.resolve().then(() =>
      readOutcome(res, scenarioOf(url.searchParams.get("scenario")), id),
    );
  } else if (req.method === "POST" && url.pathname === "/shop-api/complete") {
    handler = complete(req, res);
  }

  if (!handler) {
    send(res, 404, { error: "Not found" });
    return;
  }
  handler.catch((err) => sendError(res, err));
};
