// apps/demo-console/server.mjs — NexusID Demo Console (dev only, :3002)
//
// One page that shows what used to need a terminal, a log file, a DB query or
// DevTools during the demo:
//   A  demo values  NADRA sandbox OTP, extension pairing link, QR sign-in link, demo accounts
//   B  live data    sessions + results, used nonces, pairings, sign-ins, audit log,
//                   credentials (metadata only), users + device keys, fraud flags
//   C  stack        health of every service, issuer JWKS vs registry, log tails
//   D  tools        demo reset, SD-JWT decoder (latest proofs), test verification request
//
// Sources: Postgres (read-only Prisma queries), .dev-logs/*.log (written by dev-start.sh),
// the services' HTTP endpoints. The only writes are the two explicit actions
// (demo reset, test session through Shop A's API key), both behind a custom header.
//
// Listens on 127.0.0.1 only and refuses to start with NODE_ENV=production.

import http from "node:http";
import { readFile, readdir, open, stat } from "node:fs/promises";
import { createHash, createPublicKey } from "node:crypto";
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import * as mobile from "./mobile.mjs";

if (process.env.NODE_ENV === "production") {
  console.error("[demo-console] refuses to run with NODE_ENV=production");
  process.exit(1);
}

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../..");
const PUBLIC = path.join(HERE, "public");
const LOG_DIR = path.join(ROOT, ".dev-logs");

// DATABASE_URL comes from the backend's env file, loaded by this process only.
dotenv.config({ path: path.join(ROOT, "services/backend/.env"), quiet: true });

const HOST = "127.0.0.1";
const PORT = Number(process.env.DEMO_CONSOLE_PORT ?? 3002);
const BACKEND = (
  process.env.NEXUSID_BACKEND_URL ?? "http://localhost:4000"
).replace(/\/+$/, "");
const SHOP_A_API_KEY = process.env.SHOP_A_API_KEY ?? "nxk_shop_a_demo_key_2026";
const ALLOWED_HOSTS = new Set([`127.0.0.1:${PORT}`, `localhost:${PORT}`]);

const SERVICES = [
  {
    name: "backend",
    label: "Backend API",
    port: 4000,
    url: `${BACKEND}/health`,
  },
  {
    name: "web",
    label: "Web portal",
    port: 3000,
    url: "http://localhost:3000/",
  },
  {
    name: "shop-a",
    label: "Shop A",
    port: 3001,
    url: "http://localhost:3001/",
  },
  {
    name: "nadra",
    label: "NADRA issuer",
    port: 4001,
    url: "http://localhost:4001/health",
  },
  {
    name: "hec",
    label: "HEC issuer",
    port: 4002,
    url: "http://localhost:4002/health",
  },
  {
    name: "au",
    label: "Air University issuer",
    port: 4003,
    url: "http://localhost:4003/health",
  },
  {
    name: "linkedin",
    label: "LinkedIn issuer",
    port: 4004,
    url: "http://localhost:4004/health",
  },
  {
    name: "ml",
    label: "ML service",
    port: 5001,
    url: "http://localhost:5001/health",
  },
  {
    name: "metro",
    label: "Metro (mobile)",
    port: 8081,
    url: "http://localhost:8081/status",
    optional: true,
  },
];

// ─── Prisma (lazy, so the page still loads when Postgres is down) ─────────────

let prismaPromise = null;
function db() {
  if (!prismaPromise) {
    prismaPromise = import("@prisma/client").then((m) => {
      const { PrismaClient } = m.default ?? m;
      return new PrismaClient({ log: ["error"] });
    });
  }
  return prismaPromise;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

const ANSI = /\x1b\[[0-9;]*[A-Za-z]/g;
const stripAnsi = (s) => s.replace(ANSI, "");

/** JSON that survives BigInt (audit_logs.id) and Prisma Decimal (risk_score). */
function toJson(value) {
  return JSON.stringify(value, (_k, v) => {
    if (typeof v === "bigint") return v.toString();
    if (v && typeof v === "object" && v.constructor?.name === "Decimal")
      return v.toString();
    return v;
  });
}

function send(res, status, body, type = "application/json; charset=utf-8") {
  res.writeHead(status, {
    "content-type": type,
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    "referrer-policy": "no-referrer",
  });
  res.end(
    typeof body === "string" || Buffer.isBuffer(body) ? body : toJson(body),
  );
}

async function readBody(req, limit = 64 * 1024) {
  let size = 0;
  const chunks = [];
  for await (const c of req) {
    size += c.length;
    if (size > limit) throw new Error("Body too large");
    chunks.push(c);
  }
  if (!chunks.length) return {};
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

/** Last `bytes` of a log file, ANSI colours removed, split into lines. */
async function tailLines(name, bytes = 512 * 1024) {
  const file = path.join(LOG_DIR, `${name}.log`);
  let fh;
  try {
    const { size } = await stat(file);
    fh = await open(file, "r");
    const start = Math.max(0, size - bytes);
    const buf = Buffer.alloc(size - start);
    await fh.read(buf, 0, buf.length, start);
    const lines = stripAnsi(buf.toString("utf8")).split(/\r?\n/);
    if (start > 0) lines.shift(); // first line is probably cut
    return lines;
  } catch {
    return [];
  } finally {
    await fh?.close();
  }
}

const fingerprint = (s) =>
  s
    ? createHash("sha256")
        .update(s)
        .digest("hex")
        .slice(0, 16)
        .match(/.{4}/g)
        .join(":")
    : null;

async function timed(fn) {
  const t = Date.now();
  try {
    const value = await fn();
    return { ok: true, ms: Date.now() - t, value };
  } catch (err) {
    return {
      ok: false,
      ms: Date.now() - t,
      error: err?.message ?? String(err),
    };
  }
}

// ─── A: values parsed from the logs ───────────────────────────────────────────

const OTP_RE =
  /\[SANDBOX\] OTP for session ([0-9a-f-]{36}): (\d{4,8})(?: \(expires ([^)]+)\))?/;
const DEMO_RE = /\[DEMO\] (QR|PROOF) (\{.*\})\s*$/;
const firstSeen = new Map(); // OTP lines written before the expiry was logged

async function otps() {
  const lines = await tailLines("nadra", 256 * 1024);
  const out = [];
  for (const line of lines) {
    const m = OTP_RE.exec(line);
    if (!m) continue;
    const [, sessionId, otp, expires] = m;
    if (!firstSeen.has(sessionId)) firstSeen.set(sessionId, Date.now());
    out.push({
      sessionId,
      otp,
      expiresAt:
        expires ??
        new Date(firstSeen.get(sessionId) + 5 * 60_000).toISOString(),
      approximate: !expires,
    });
  }
  return out.reverse().slice(0, 8);
}

async function demoEvents() {
  const lines = await tailLines("backend", 2 * 1024 * 1024);
  const qr = [];
  const proofs = [];
  for (const line of lines) {
    const m = DEMO_RE.exec(line);
    if (!m) continue;
    try {
      const data = JSON.parse(m[2]);
      (m[1] === "QR" ? qr : proofs).push(data);
    } catch {
      /* partial line */
    }
  }
  return {
    qr: qr.reverse().slice(0, 12),
    proofs: proofs.reverse().slice(0, 10),
  };
}

// Shop A's configured predicates (FR-041): the test request may only ask for these.
const SHOP_A_DOMAIN = process.env.SHOP_A_DOMAIN ?? "shop-a.nexusid.demo";
async function shopAConfig() {
  const p = await db();
  const v = await p.verifier.findUnique({
    where: { domain: SHOP_A_DOMAIN },
    select: { id: true, displayName: true, requiredPredicates: true },
  });
  return v ? { id: v.id, name: v.displayName, predicates: v.requiredPredicates } : null;
}

// ─── B: database snapshot ─────────────────────────────────────────────────────

async function dbState() {
  const p = await db();
  const [
    sessions,
    nonces,
    pairings,
    signIns,
    audit,
    credentials,
    users,
    fraud,
    counts,
  ] = await Promise.all([
    p.verificationRequest.findMany({
      take: 30,
      orderBy: { createdAt: "desc" },
      include: {
        verifier: { select: { displayName: true, domain: true } },
        user: { select: { email: true } },
        result: true,
      },
    }),
    p.usedNonce.findMany({ take: 20, orderBy: { usedAt: "desc" } }),
    p.devicePairing.findMany({
      take: 20,
      orderBy: { createdAt: "desc" },
      include: { user: { select: { email: true } } },
    }),
    p.portalSignIn.findMany({
      take: 15,
      orderBy: { createdAt: "desc" },
      include: { user: { select: { email: true } } },
    }),
    p.auditLog.findMany({ take: 60, orderBy: { createdAt: "desc" } }),
    p.credential.findMany({
      take: 40,
      orderBy: { createdAt: "desc" },
      include: { user: { select: { email: true } } },
    }),
    p.user.findMany({
      take: 30,
      orderBy: { createdAt: "desc" },
      include: {
        _count: {
          select: {
            credentials: true,
            pairings: true,
            verificationRequests: true,
          },
        },
      },
    }),
    p.fraudFlag.findMany({ take: 20, orderBy: { createdAt: "desc" } }),
    Promise.all([
      p.verificationRequest.count(),
      p.verificationResult.count({ where: { outcome: "VERIFIED" } }),
      p.devicePairing.count({ where: { status: "paired" } }),
      p.credential.count(),
      p.user.count(),
      p.usedNonce.count(),
    ]),
  ]);

  // Pairing / sign-in status for the QR links, keyed by challenge ID.
  const challengeStatus = {};
  for (const r of pairings)
    challengeStatus[r.id] = { status: r.status, user: r.user?.email ?? null };
  for (const r of signIns)
    challengeStatus[r.id] = { status: r.status, user: r.user?.email ?? null };

  return {
    counts: {
      sessions: counts[0],
      verified: counts[1],
      activePairings: counts[2],
      credentials: counts[3],
      users: counts[4],
      usedNonces: counts[5],
    },
    challengeStatus,
    sessions: sessions.map((s) => ({
      id: s.id,
      verifier: s.verifier?.displayName ?? null,
      domain: s.verifier?.domain ?? null,
      user: s.user?.email ?? null,
      predicate: s.predicate,
      nonce: s.nonce,
      status: s.status,
      pageUrl: s.pageUrl,
      createdAt: s.createdAt,
      expiresAt: s.expiresAt,
      relayedAt: s.relayedAt,
      completedAt: s.completedAt,
      rejectedAt: s.rejectedAt,
      result: s.result && {
        outcome: s.result.outcome,
        condition: s.result.condition,
        issuer: s.result.issuer,
        proofHash: s.result.proofHash,
        verifiedAt: s.result.verifiedAt,
      },
    })),
    nonces,
    pairings: pairings.map((r) => ({
      id: r.id,
      user: r.user?.email ?? null,
      status: r.status,
      browserLabel: r.browserLabel,
      createdAt: r.createdAt,
      expiresAt: r.expiresAt,
      pairedAt: r.pairedAt,
      revokedAt: r.revokedAt,
    })),
    signIns: signIns.map((r) => ({
      id: r.id,
      user: r.user?.email ?? null,
      status: r.status,
      browserLabel: r.browserLabel,
      createdAt: r.createdAt,
      expiresAt: r.expiresAt,
      approvedAt: r.approvedAt,
      consumedAt: r.consumedAt,
    })),
    audit: audit.map((a) => ({
      id: a.id,
      eventType: a.eventType,
      requestId: a.requestId,
      verifierId: a.verifierId,
      metadata: a.metadata,
      createdAt: a.createdAt,
    })),
    // BR-015: the server holds metadata only. Show which fields exist, never values.
    credentials: credentials.map((c) => ({
      id: c.id,
      user: c.user?.email ?? null,
      issuerName: c.issuerName,
      issuerDid: c.issuerDid,
      credentialType: c.credentialType,
      status: c.status,
      jti: c.credentialJti,
      metadataKeys:
        c.metadata &&
        typeof c.metadata === "object" &&
        !Array.isArray(c.metadata)
          ? Object.keys(c.metadata)
          : [],
      issuedAt: c.issuedAt,
      expiresAt: c.expiresAt,
      revokedAt: c.revokedAt,
    })),
    users: users.map((u) => ({
      id: u.id,
      email: u.email,
      name: u.name,
      hasDeviceKey: Boolean(u.publicKey),
      keyFingerprint: fingerprint(u.publicKey),
      device:
        u.deviceInfo && typeof u.deviceInfo === "object"
          ? (u.deviceInfo.model ?? u.deviceInfo.platform ?? null)
          : null,
      hasPushToken: Boolean(u.pushToken),
      createdAt: u.createdAt,
      updatedAt: u.updatedAt,
      counts: u._count,
    })),
    fraud: fraud.map((f) => ({
      id: f.id,
      requestId: f.requestId,
      riskScore: f.riskScore,
      riskLevel: f.riskLevel,
      status: f.status,
      createdAt: f.createdAt,
    })),
  };
}

// ─── C: stack health and issuer keys ──────────────────────────────────────────

async function health() {
  const checks = SERVICES.map(async (s) => {
    const r = await timed(async () => {
      const res = await fetch(s.url, {
        signal: AbortSignal.timeout(6000),
        redirect: "manual",
      });
      if (res.status >= 500) throw new Error(`HTTP ${res.status}`);
      return res.status;
    });
    return {
      ...s,
      ok: r.ok,
      ms: r.ms,
      status: r.value ?? null,
      error: r.error ?? null,
    };
  });
  const pg = timed(async () => {
    const p = await db();
    await p.$queryRaw`SELECT 1`;
    return 200;
  }).then((r) => ({
    name: "postgres",
    label: "Postgres (nexusid-postgres)",
    port: 5432,
    ok: r.ok,
    ms: r.ms,
    status: r.ok ? 200 : null,
    error: r.error ? r.error.split("\n").filter(Boolean).pop() : null,
  }));
  return [await pg, ...(await Promise.all(checks))];
}

const spkiFingerprint = (key) =>
  createHash("sha256")
    .update(key.export({ type: "spki", format: "der" }))
    .digest("hex");

async function jwks() {
  const p = await db();
  const registry = await p.issuerRegistry.findMany({
    orderBy: { issuerId: "asc" },
  });
  return Promise.all(
    registry.map(async (r) => {
      let registryFp = null;
      try {
        registryFp = spkiFingerprint(createPublicKey(r.publicKey));
      } catch {
        /* not a PEM */
      }
      const live = await timed(async () => {
        const res = await fetch(r.jwksUrl, {
          signal: AbortSignal.timeout(2000),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const { keys = [] } = await res.json();
        const jwk =
          keys.find((k) => k.kty === "RSA" && (!k.use || k.use === "sig")) ??
          keys[0];
        if (!jwk) throw new Error("JWKS has no keys");
        const key = createPublicKey({ key: jwk, format: "jwk" });
        return {
          kid: jwk.kid ?? null,
          alg: jwk.alg ?? "RS256",
          bits: key.asymmetricKeyDetails?.modulusLength ?? null,
          fp: spkiFingerprint(key),
        };
      });
      const short = (fp) =>
        fp ? fp.slice(0, 16).match(/.{4}/g).join(":") : null;
      return {
        issuerId: r.issuerId,
        name: r.name,
        active: r.active,
        jwksUrl: r.jwksUrl,
        updatedAt: r.updatedAt,
        registrySeeded: Boolean(registryFp),
        registryFingerprint: short(registryFp),
        liveFingerprint: short(live.value?.fp),
        kid: live.value?.kid ?? null,
        alg: live.value?.alg ?? null,
        bits: live.value?.bits ?? null,
        reachable: live.ok,
        error: live.error ?? null,
        match: Boolean(live.ok && registryFp && registryFp === live.value.fp),
      };
    }),
  );
}

async function logNames() {
  try {
    return (await readdir(LOG_DIR))
      .filter((f) => f.endsWith(".log"))
      .map((f) => f.slice(0, -4))
      .sort();
  } catch {
    return [];
  }
}

// ─── D: actions ───────────────────────────────────────────────────────────────

let resetRunning = false;
function runDemoReset(dryRun) {
  return new Promise((resolve) => {
    const args = ["run", "demo:reset", "--", ...(dryRun ? ["--dry-run"] : [])];
    const child = spawn("npm", args, { cwd: ROOT, env: process.env });
    let out = "";
    const add = (d) => {
      out += d.toString();
      if (out.length > 200_000) out = out.slice(-200_000);
    };
    child.stdout.on("data", add);
    child.stderr.on("data", add);
    const timer = setTimeout(() => child.kill("SIGTERM"), 120_000);
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code, output: stripAnsi(out) });
    });
    child.on("error", (err) => {
      clearTimeout(timer);
      resolve({ code: -1, output: err.message });
    });
  });
}

async function shopA(pathname, init = {}) {
  const res = await fetch(`${BACKEND}/api/v1${pathname}`, {
    ...init,
    headers: {
      "content-type": "application/json",
      "x-api-key": SHOP_A_API_KEY,
    },
    signal: AbortSignal.timeout(8000),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok || !body?.success) {
    const err = new Error(body?.error ?? `Backend answered HTTP ${res.status}`);
    err.status = res.status >= 400 && res.status < 500 ? res.status : 502;
    throw err;
  }
  return body.data;
}

// ─── Router ───────────────────────────────────────────────────────────────────

const STATIC = {
  "/": ["index.html", "text/html; charset=utf-8"],
  "/app.js": ["app.js", "text/javascript; charset=utf-8"],
  "/style.css": ["style.css", "text/css; charset=utf-8"],
  "/favicon.svg": ["favicon.svg", "image/svg+xml"],
};

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PREDICATES = new Set([
  "AGE_OVER_18",
  "AGE_OVER_21",
  "NATIONALITY_PAKISTANI",
  "DEGREE_BACHELOR_OR_HIGHER",
  "CGPA_AT_LEAST_2_0",
  "CGPA_AT_LEAST_3_0",
  "CGPA_AT_LEAST_3_5",
  "ENROLLED_CURRENT",
  "EMPLOYMENT_ACTIVE",
]);

async function handle(req, res) {
  // DNS-rebinding guard: only answer to our own host names.
  if (!ALLOWED_HOSTS.has(req.headers.host ?? ""))
    return send(res, 421, { error: "Wrong host" });

  const url = new URL(req.url, `http://${req.headers.host}`);
  const p = url.pathname;

  if (req.method === "GET" && STATIC[p]) {
    const [file, type] = STATIC[p];
    try {
      return send(res, 200, await readFile(path.join(PUBLIC, file)), type);
    } catch {
      return send(res, 404, "Not found", "text/plain");
    }
  }

  if (req.method === "GET" && p === "/api/state") {
    const [logs, data, shop] = await Promise.all([
      Promise.all([otps(), demoEvents()]),
      timed(dbState),
      timed(shopAConfig),
    ]);
    const [otpList, events] = logs;
    return send(res, 200, {
      now: new Date().toISOString(),
      otps: otpList,
      qr: events.qr,
      proofs: events.proofs,
      db: data.ok ? data.value : null,
      dbError: data.ok ? null : data.error.split("\n").filter(Boolean).pop(),
      shopA: shop.ok ? shop.value : null,
    });
  }

  if (req.method === "GET" && p === "/api/health")
    return send(res, 200, await health());

  if (req.method === "GET" && p === "/api/jwks") {
    const r = await timed(jwks);
    return r.ok ? send(res, 200, r.value) : send(res, 503, { error: r.error });
  }

  // ── Phone / emulator ──
  if (req.method === "GET" && p === "/api/mobile") {
    const [st, metro] = await Promise.all([
      mobile.status(),
      fetch("http://localhost:8081/status", { signal: AbortSignal.timeout(1500) })
        .then((r) => r.ok)
        .catch(() => false),
    ]);
    return send(res, 200, { ...st, metro, appId: mobile.APP_ID });
  }

  if (req.method === "GET" && p === "/api/mobile/screen.png") {
    try {
      const png = await mobile.screenshot();
      return send(res, 200, png, "image/png");
    } catch (err) {
      return send(res, err.status ?? 503, { error: err.message });
    }
  }

  if (req.method === "GET" && p === "/api/logs") {
    const names = await logNames();
    if (mobile.adbAvailable()) names.push("phone");
    const name = url.searchParams.get("name") ?? "";
    if (name === "phone") {
      try {
        return send(res, 200, { names, lines: await mobile.logcat(600) });
      } catch (err) {
        return send(res, 200, { names, lines: [`(no phone log: ${err.message})`] });
      }
    }
    if (!name) return send(res, 200, { names, lines: [] });
    if (!names.includes(name)) return send(res, 404, { error: "Unknown log" });
    const n = Math.min(
      Math.max(Number(url.searchParams.get("lines")) || 300, 20),
      2000,
    );
    const lines = (await tailLines(name, 1024 * 1024)).filter(
      (l) => l.trim() !== "",
    );
    return send(res, 200, { names, lines: lines.slice(-n) });
  }

  if (req.method === "GET" && p.startsWith("/api/session/")) {
    const id = p.slice("/api/session/".length);
    if (!UUID_RE.test(id))
      return send(res, 422, { error: "Invalid session ID" });
    try {
      return send(
        res,
        200,
        await shopA(`/verification/sessions/${id}/outcome`),
      );
    } catch (err) {
      return send(res, err.status ?? 502, { error: err.message });
    }
  }

  if (req.method === "POST") {
    // CSRF guard: a cross-site form cannot set this header, and fetch would need CORS we never grant.
    if (req.headers["x-demo-console"] !== "1")
      return send(res, 403, { error: "Missing x-demo-console header" });
    const origin = req.headers.origin;
    if (origin && !ALLOWED_HOSTS.has(origin.replace(/^https?:\/\//, ""))) {
      return send(res, 403, { error: "Cross-origin request refused" });
    }
    let body;
    try {
      body = await readBody(req);
    } catch {
      return send(res, 400, { error: "Invalid JSON body" });
    }

    if (p === "/api/actions/reset") {
      if (resetRunning)
        return send(res, 409, { error: "A reset is already running" });
      resetRunning = true;
      try {
        return send(res, 200, await runDemoReset(Boolean(body.dryRun)));
      } finally {
        resetRunning = false;
      }
    }

    if (p === "/api/actions/session") {
      const predicate = String(body.predicate ?? "AGE_OVER_18");
      if (!PREDICATES.has(predicate))
        return send(res, 422, { error: "Unknown predicate code" });
      const shop = await timed(shopAConfig);
      if (shop.ok && shop.value && !shop.value.predicates.includes(predicate)) {
        return send(res, 422, {
          error: `Shop A is not configured to ask for ${predicate}. Enable it in the SP portal → Requirements, or pick ${shop.value.predicates.join(", ") || "a configured predicate"}.`,
        });
      }
      try {
        const s = await shopA("/verification/sessions", {
          method: "POST",
          body: JSON.stringify({ predicate }),
        });
        return send(res, 201, s);
      } catch (err) {
        return send(res, err.status ?? 502, { error: err.message });
      }
    }

    if (p === "/api/mobile/action") {
      try {
        return send(res, 200, await mobile.action(body));
      } catch (err) {
        return send(res, err.status ?? 502, { error: err.message });
      }
    }

    if (p === "/api/mobile/start") {
      const name = String(body.name ?? "");
      const port = name === "metro" ? 8081 : null;
      try {
        if (name === "emulator" && (await mobile.status()).device?.emulator)
          return send(res, 409, { error: "An emulator is already running" });
        if (port && (await fetch(`http://localhost:${port}/status`, { signal: AbortSignal.timeout(1000) }).then(() => true).catch(() => false)))
          return send(res, 409, { error: "Metro is already running" });
        return send(res, 200, mobile.startDetached(name, ROOT));
      } catch (err) {
        return send(res, err.status ?? 500, { error: err.message });
      }
    }
  }

  return send(res, 404, { error: "Not found" });
}

const server = http.createServer((req, res) => {
  handle(req, res).catch((err) => {
    console.error("[demo-console]", err);
    if (!res.headersSent) send(res, 500, { error: "Internal error" });
  });
});

server.listen(PORT, HOST, () => {
  console.log(
    `[demo-console] NexusID Demo Console on http://localhost:${PORT} (127.0.0.1 only, dev only)`,
  );
});
