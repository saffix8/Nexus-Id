// scripts/nft/lib.mjs
//
// Shared machinery for the SRS §6.5 non-functional measurement scripts
// (NFT-001, NFT-007, NFT-008, NFT-009, NFT-019, NFT-025).
//
// Each script drives the RUNNING stack over real HTTP — it measures the
// deployment, not a test double. Credentials are minted by the real HEC issuer
// service on :4002 and proofs are built by the shared SD-JWT holder, so the
// numbers come from the same code the demonstration uses.
//
// These scripts write to the DEVELOPMENT database, because that is what the
// running backend is attached to. Every account they create is prefixed `nft-`
// so `npm run demo:reset` clears them. They never touch the Jest test database.

import crypto from "node:crypto";
import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname.replace(/\/$/, "");

export const API = process.env.NEXUSID_API ?? "http://localhost:4000/api/v1";
export const BACKEND = API.replace(/\/api\/v1$/, "");
export const HEC = process.env.NEXUSID_HEC ?? "http://localhost:4002";
export const EVIDENCE = join(ROOT, "docs", "evidence", "nft");

const holder = await import(`${ROOT}/packages/sd-jwt/dist/holder.js`);

// ─── Console ─────────────────────────────────────────────────────────────────

const C = {
  dim: (s) => `\x1b[2m${s}\x1b[0m`,
  bold: (s) => `\x1b[1m${s}\x1b[0m`,
  green: (s) => `\x1b[32m${s}\x1b[0m`,
  red: (s) => `\x1b[31m${s}\x1b[0m`,
  yellow: (s) => `\x1b[33m${s}\x1b[0m`,
};
export { C };

export function heading(id, nfr, what) {
  console.log("");
  console.log(C.bold(`${id} — ${nfr}`));
  console.log(C.dim(what));
  console.log("");
}

let spinnerLast = 0;
export function progress(done, total, label = "") {
  const now = Date.now();
  if (now - spinnerLast < 120 && done < total) return;
  spinnerLast = now;
  const width = 28;
  const filled = Math.round((done / total) * width);
  process.stdout.write(
    `\r  [${"#".repeat(filled)}${".".repeat(width - filled)}] ${done}/${total} ${label}   `,
  );
  if (done >= total) process.stdout.write("\n");
}

// ─── HTTP ────────────────────────────────────────────────────────────────────

export async function api(method, path, { body, headers = {}, base } = {}) {
  const res = await fetch((base ?? API) + path, {
    method,
    headers: { "content-type": "application/json", ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let json = null;
  try {
    json = await res.json();
  } catch {
    /* non-JSON body; the status carries the meaning */
  }
  return { status: res.status, body: json, headers: res.headers };
}

/** Exits with a clear instruction if the stack this script needs is not up. */
export async function requireStack({ issuer = true } = {}) {
  const checks = [["backend", `${BACKEND}/health`]];
  if (issuer) checks.push(["HEC issuer", `${HEC}/health`]);

  for (const [name, url] of checks) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
    } catch (err) {
      console.error(
        C.red(`\n  ${name} is not reachable at ${url} (${err.message}).`),
      );
      console.error(
        `  Start the stack first:  ${C.bold("bash dev-start.sh")}\n`,
      );
      process.exit(2);
    }
  }
}

// ─── Statistics ──────────────────────────────────────────────────────────────

/** Percentile by nearest-rank on a sorted copy. */
export function percentile(samples, p) {
  if (samples.length === 0) return NaN;
  const sorted = [...samples].sort((a, b) => a - b);
  const rank = Math.ceil((p / 100) * sorted.length);
  return sorted[Math.min(Math.max(rank, 1), sorted.length) - 1];
}

export function stats(samples) {
  if (samples.length === 0) {
    return {
      n: 0,
      min: NaN,
      p50: NaN,
      p95: NaN,
      p99: NaN,
      max: NaN,
      mean: NaN,
    };
  }
  const sum = samples.reduce((a, b) => a + b, 0);
  return {
    n: samples.length,
    min: Math.min(...samples),
    p50: percentile(samples, 50),
    p95: percentile(samples, 95),
    p99: percentile(samples, 99),
    max: Math.max(...samples),
    mean: sum / samples.length,
  };
}

/** Share of samples at or under `limit`, as a percentage. */
export function shareWithin(samples, limit) {
  if (samples.length === 0) return 0;
  return (samples.filter((s) => s <= limit).length / samples.length) * 100;
}

const ms = (v) => (Number.isFinite(v) ? `${v.toFixed(0)} ms` : "—");

export function printStats(label, samples) {
  const s = stats(samples);
  console.log(`  ${label}`);
  console.log(
    `    n=${s.n}  min ${ms(s.min)}  p50 ${ms(s.p50)}  p95 ${ms(s.p95)}  p99 ${ms(s.p99)}  max ${ms(s.max)}  mean ${ms(s.mean)}`,
  );
}

// ─── Evidence files ──────────────────────────────────────────────────────────

export function writeCsv(name, rows) {
  if (rows.length === 0) return null;
  const columns = Object.keys(rows[0]);
  const escape = (v) => {
    const s = v === null || v === undefined ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = [
    columns.join(","),
    ...rows.map((r) => columns.map((c) => escape(r[c])).join(",")),
  ].join("\n");
  const path = join(EVIDENCE, name);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, csv + "\n");
  return path;
}

export function writeSummary(name, summary) {
  const path = join(EVIDENCE, name);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(summary, null, 2) + "\n");
  return path;
}

/**
 * Prints the verdict the way SRS Table 6.11 wants it (Target / Observed /
 * Status), writes the machine-readable summary, and sets the exit code.
 */
export function verdict({
  id,
  nfr,
  target,
  observed,
  pass,
  caveat,
  csv,
  extra = {},
}) {
  console.log("");
  console.log(`  ${C.bold("Target")}    ${target}`);
  console.log(`  ${C.bold("Observed")}  ${observed}`);
  console.log(
    `  ${C.bold("Status")}    ${pass ? C.green("PASS") : C.red("FAIL")}`,
  );
  if (caveat) console.log(`  ${C.yellow("Caveat")}    ${caveat}`);

  const summaryPath = writeSummary(`${id.toLowerCase()}-summary.json`, {
    test_case: id,
    requirement: nfr,
    target,
    observed,
    status: pass ? "PASS" : "FAIL",
    caveat: caveat ?? null,
    measured_at: new Date().toISOString(),
    api: API,
    ...extra,
  });

  console.log("");
  if (csv) console.log(C.dim(`  raw timings  ${rel(csv)}`));
  console.log(C.dim(`  summary      ${rel(summaryPath)}`));
  console.log("");
  return pass;
}

const rel = (p) => p.replace(ROOT + "/", "");

// ─── Fixture: a working End User, Service Provider and credential ────────────

const sign = (data, privateKeyPem) =>
  crypto
    .sign("sha256", Buffer.from(data, "utf8"), privateKeyPem)
    .toString("base64");

function keypair() {
  return crypto.generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });
}

function fail(what, res) {
  console.error(C.red(`\n  Setup failed: ${what}`));
  console.error(`  HTTP ${res.status} ${JSON.stringify(res.body)}\n`);
  process.exit(1);
}

/**
 * Builds everything one measurement run needs, against the live stack:
 * an End User with a real device key, a paired browser, a Service Provider
 * with an API key and a configured predicate, and a real HEC credential
 * carrying DEGREE_BACHELOR_OR_HIGHER.
 */
export async function setupFixture({
  predicate = "DEGREE_BACHELOR_OR_HIGHER",
  label = "nft",
} = {}) {
  const run = Date.now();
  const device = keypair();

  // ── End User, device key, device session ──────────────────────────────────
  const reg = await api("POST", "/auth/register", {
    body: {
      name: "NFT Runner",
      email: `nft-user-${run}@nft.test`,
      password: "NftRunner#2026",
    },
  });
  if (reg.status !== 201) fail("register End User", reg);
  const portalToken = reg.body.data.token;

  const keyRes = await api("PUT", "/users/me/public-key", {
    body: { public_key: device.publicKey },
    headers: { authorization: `Bearer ${portalToken}` },
  });
  if (keyRes.status !== 200) fail("register device public key", keyRes);

  const userId =
    keyRes.body?.data?.user_id ??
    JSON.parse(Buffer.from(portalToken.split(".")[1], "base64url").toString())
      .sub;

  const challenge = `nft-${run}`;
  const login = await api("POST", "/users/login", {
    body: {
      user_id: userId,
      challenge,
      signature: sign(challenge, device.privateKey),
    },
  });
  if (login.status !== 200) fail("device login (ALG-007)", login);
  const deviceToken = login.body.data.token;

  // ── Paired browser (FR-003) ───────────────────────────────────────────────
  const qr = await api("POST", "/qr-challenges", {
    body: { purpose: "PAIRING" },
  });
  if (qr.status !== 201) fail("create pairing code", qr);
  const { challengeId, code, pairingToken } = qr.body.data;
  const redeem = await api("POST", "/qr-challenges/redeem", {
    body: {
      challengeId,
      code,
      signature: sign(
        `nexusid-qr:PAIRING:${challengeId}:${code}`,
        device.privateKey,
      ),
    },
    headers: { authorization: `Bearer ${deviceToken}` },
  });
  if (redeem.status !== 200) fail("redeem pairing code (ALG-006)", redeem);

  // ── Service Provider, API key, configured predicate ───────────────────────
  const sp = await api("POST", "/verifiers/register", {
    body: {
      email: `nft-sp-${run}@nft.test`,
      password: "NftShop#2026",
      displayName: `NFT ${label} Shop`,
      domain: `nft-${label}-${run}.test`,
    },
  });
  if (sp.status !== 201) fail("register Service Provider", sp);
  const apiKey = sp.body.data.apiKey;
  const verifierId = sp.body.data.verifier.id;
  const spToken = sp.body.data.token;

  const reqs = await api("PUT", "/verifiers/requirements", {
    body: { predicates: [predicate] },
    headers: { authorization: `Bearer ${spToken}` },
  });
  if (reqs.status !== 200) fail("configure requirements (FR-041)", reqs);

  // ── A real credential from the real HEC issuer service ────────────────────
  const issued = await api("POST", "/api/v1/credentials/hec/verify", {
    base: HEC,
    body: {
      degree_number: `NFT-${run}`,
      university: "Air University",
      student_name: "NFT Runner",
      user_public_key: device.publicKey,
    },
  });
  if (issued.status !== 200 || !issued.body?.data?.credential) {
    fail("mint a credential at the HEC issuer", issued);
  }
  const credential = issued.body.data.credential;

  const fields = credential.disclosures.map(
    (d) => JSON.parse(Buffer.from(d, "base64url").toString())[1],
  );
  if (!fields.includes(predicate)) {
    console.error(
      C.red(
        `\n  Setup failed: the HEC credential does not carry ${predicate}.\n  It carries: ${fields.join(", ")}\n`,
      ),
    );
    process.exit(1);
  }

  return {
    predicate,
    device,
    userId,
    deviceToken,
    portalToken,
    pairingToken,
    apiKey,
    verifierId,
    spToken,
    credential,
  };
}

// ─── One verification cycle ──────────────────────────────────────────────────

const spHeaders = (f) => ({ "x-api-key": f.apiKey });

export const createSession = (f) =>
  api("POST", "/verification/sessions", {
    body: { predicate: f.predicate },
    headers: spHeaders(f),
  });

export const relay = (f, sessionId, nonce) =>
  api("POST", "/verification/request", {
    body: { sessionId, nonce, pageUrl: "http://nft.test/checkout" },
    headers: { "x-pairing-token": f.pairingToken },
  });

/** ALG-001 through the shared holder, with the device key. */
export const buildProof = (f, nonce) =>
  holder.generateProof({
    credential: f.credential,
    requestedFields: [f.predicate],
    verifierId: f.verifierId,
    nonce,
    userPrivateKey: f.device.privateKey,
  });

export const submitProof = (f, sessionId, proof) =>
  api("POST", "/verification/submit-proof", {
    body: { verification_requestId: sessionId, proof },
    headers: { authorization: `Bearer ${f.deviceToken}` },
  });

/**
 * The extension's read of the recorded outcome (API-033). Used for the
 * per-cycle outcome read because it is not on the Service Provider's
 * rate-limited budget, and it reads the same record the provider does.
 */
export const pollOutcome = (sessionId, pollSecret) =>
  api("GET", `/verification/request/${sessionId}`, {
    headers: { "x-poll-secret": pollSecret },
  });

export const spOutcome = (f, sessionId) =>
  api("GET", `/verification/sessions/${sessionId}/outcome`, {
    headers: spHeaders(f),
  });

export const sleep = (msec) => new Promise((r) => setTimeout(r, msec));

/**
 * One full cycle, timed at each hop. `failure` is set when the cycle did not
 * reach a recorded VERIFIED outcome; `throttled` marks a 429, which is the
 * rate limiter doing its job (NFR-019) and not an internal failure.
 */
export async function runCycle(f, { index = 0 } = {}) {
  const t = {};
  const mark = (k) => (t[k] = performance.now());

  mark("start");
  const session = await createSession(f);
  mark("afterSession");
  if (session.status === 429) {
    return { index, throttled: true, failure: "rate limited (429)" };
  }
  if (session.status !== 201) {
    return {
      index,
      failure: `session create HTTP ${session.status}`,
      detail: JSON.stringify(session.body),
    };
  }
  const { sessionId, nonce } = session.body.data;

  const relayed = await relay(f, sessionId, nonce);
  mark("afterRelay");
  if (relayed.status !== 200) {
    return { index, sessionId, failure: `relay HTTP ${relayed.status}` };
  }
  const { pollSecret, notification_sent: notificationSent } = relayed.body.data;

  const proof = await buildProof(f, nonce);
  mark("afterProof");

  const submitted = await submitProof(f, sessionId, proof);
  mark("afterSubmit");
  if (submitted.status !== 200) {
    return {
      index,
      sessionId,
      failure: `submit HTTP ${submitted.status}`,
      detail: submitted.body?.error ?? "",
    };
  }

  const outcome = await pollOutcome(sessionId, pollSecret);
  mark("afterOutcome");
  if (outcome.body?.data?.outcome !== "VERIFIED") {
    return {
      index,
      sessionId,
      failure: `outcome ${outcome.body?.data?.outcome ?? `HTTP ${outcome.status}`}`,
    };
  }

  return {
    index,
    sessionId,
    notificationSent: Boolean(notificationSent),
    // NFR-009: approval to the recorded outcome — proof build, submit, read.
    approvalToOutcomeMs: t.afterOutcome - t.afterRelay,
    // The hop the backend owns for NFR-007: relay accepted and routed.
    relayMs: t.afterRelay - t.afterSession,
    sessionMs: t.afterSession - t.start,
    proofMs: t.afterProof - t.afterRelay,
    submitMs: t.afterSubmit - t.afterProof,
    outcomeReadMs: t.afterOutcome - t.afterSubmit,
    totalMs: t.afterOutcome - t.start,
  };
}

/** Parsed `--flag=value` and `--flag` arguments. */
export function args(defaults = {}) {
  const out = { ...defaults };
  for (const arg of process.argv.slice(2)) {
    const m = /^--([^=]+)(?:=(.*))?$/.exec(arg);
    if (!m) continue;
    const [, key, value] = m;
    out[key] =
      value === undefined ? true : /^\d+$/.test(value) ? Number(value) : value;
  }
  return out;
}

// ─── Backend log inspection (NFT-001 "count internal failures from the logs") ─

const BACKEND_LOG = join(ROOT, ".dev-logs", "backend.log");

/**
 * The current size of the backend log, to be passed to `logFailuresSince` after
 * a run. Returns null when the log is absent — the backend may be running in
 * the foreground rather than under `dev-start.sh`.
 */
export function logOffset(path = BACKEND_LOG) {
  if (!existsSync(path)) return null;
  try {
    return statSync(path).size;
  } catch {
    return null;
  }
}

const ANSI = /\x1b\[[0-9;]*m/g;

/**
 * SRS Table 6.11 asks for NFT-001's internal failures to be counted "from the
 * logs", not only from the HTTP responses the driver sees. This reads the
 * backend log written since `offset` and returns the lines that record a
 * server-side fault: a 5xx access-log line, or an unhandled error.
 *
 * A 4xx is NOT a fault — a 429 is the rate limiter working (NFR-019) and a 400
 * is ALG-002 correctly refusing a bad proof. Only 5xx and thrown errors mean
 * the deployment itself failed.
 */
export function logFailuresSince(offset, path = BACKEND_LOG) {
  if (offset === null || !existsSync(path)) {
    return { available: false, lines: [], count: 0, bytes: 0 };
  }
  let text = "";
  try {
    const size = statSync(path).size;
    if (size <= offset) return { available: true, lines: [], count: 0, bytes: 0 };
    const length = size - offset;
    const buf = Buffer.alloc(length);
    const fd = openSync(path, "r");
    try {
      readSync(fd, buf, 0, length, offset);
    } finally {
      closeSync(fd);
    }
    text = buf.toString("utf8");
  } catch {
    return { available: false, lines: [], count: 0, bytes: 0 };
  }

  const lines = text
    .split("\n")
    .map((l) => l.replace(ANSI, "").trim())
    .filter(Boolean)
    .filter((l) => {
      // morgan access lines: "GET /path 500 1.234 ms - 56"
      if (/\s[5]\d\d\s+[\d.]+\s*ms\b/.test(l)) return true;
      // thrown errors and unhandled rejections
      if (/\b(UnhandledPromiseRejection|unhandledRejection|uncaughtException)\b/.test(l))
        return true;
      if (/^\s*(Error|TypeError|RangeError|PrismaClient\w*Error)\b/.test(l)) return true;
      return false;
    });

  return { available: true, lines, count: lines.length, bytes: text.length };
}

// ─── Proof inspection (NFT-011 / NFT-012 "inspect 20 proofs") ────────────────

/**
 * The decoded key-binding JWT payload of a proof built by ALG-001 — where the
 * nonce (NFR-011) and the timestamp (NFR-012) live.
 */
export function decodeKbJwt(proof) {
  const kb = proof?.key_binding ?? null;
  if (typeof kb !== "string" || !kb.includes(".")) return null;
  try {
    return JSON.parse(Buffer.from(kb.split(".")[1], "base64url").toString());
  } catch {
    return null;
  }
}

/** The `jti` the issuer signed into the credential — the ID the registry uses. */
export function credentialJti(credential) {
  try {
    const payload = JSON.parse(
      Buffer.from(credential.sd_jwt.split(".")[1], "base64url").toString(),
    );
    return typeof payload.jti === "string" ? payload.jti : null;
  } catch {
    return null;
  }
}

// ─── Fixture for a run driven by the real phone (--device) ───────────────────

/**
 * The setup a `--device` run needs, which is NOT `setupFixture`.
 *
 * `setupFixture` registers its own End User and pairs a browser with a software
 * key it holds itself. Relays then go to that account's pending list — never to
 * the account signed in on the handset — so a device run built on it would
 * never see a single marker and would look like a missing-marker problem.
 *
 * This instead keeps only the Service Provider side and has the PHONE redeem
 * the pairing, so every relay reaches the handset. The credential has to be one
 * the phone already holds: pass `--predicate` to match it.
 */
export async function setupDeviceFixture({
  predicate = "DEGREE_BACHELOR_OR_HIGHER",
  label = "device",
  portal = process.env.NEXUSID_PORTAL ?? "http://localhost:3000",
  timeoutMs = 300_000,
} = {}) {
  const run = Date.now();

  // ── Service Provider, API key, configured predicate ───────────────────────
  const sp = await api("POST", "/verifiers/register", {
    body: {
      email: `nft-sp-${run}@nft.test`,
      password: "NftShop#2026",
      displayName: `NFT ${label} Shop`,
      domain: `nft-${label}-${run}.test`,
    },
  });
  if (sp.status !== 201) fail("register Service Provider", sp);
  const apiKey = sp.body.data.apiKey;
  const verifierId = sp.body.data.verifier.id;
  const spToken = sp.body.data.token;

  const reqs = await api("PUT", "/verifiers/requirements", {
    body: { predicates: [predicate] },
    headers: { authorization: `Bearer ${spToken}` },
  });
  if (reqs.status !== 200) fail("configure requirements (FR-041)", reqs);

  // ── A pairing the PHONE redeems (FR-003, ALG-006) ─────────────────────────
  const qr = await api("POST", "/qr-challenges", { body: { purpose: "PAIRING" } });
  if (qr.status !== 201) fail("create pairing code", qr);
  const { challengeId, code, pairingToken } = qr.body.data;

  // The payload the phone's scanner accepts (apps/mobile/src/lib/pairing.ts):
  // a portal link carrying the challenge in its fragment.
  const link = `${portal}/pair#p=${encodeURIComponent(challengeId)}&c=${encodeURIComponent(code)}`;

  console.log("");
  console.log(C.bold("  Pair the phone with this run"));
  console.log("");
  console.log(`    ${C.bold(link)}`);
  console.log("");
  console.log(
    C.dim(
      "  Scan it in the app, or use Scan → paste the link (the same payload as\n" +
        "  the extension's “Copy code”). Waiting for the phone to redeem it…",
    ),
  );

  const deadline = Date.now() + timeoutMs;
  let paired = false;
  while (Date.now() < deadline) {
    const state = await api("GET", `/qr-challenges/${challengeId}`, {
      headers: { "x-pairing-token": pairingToken },
    });
    if (state.body?.data?.state === "REDEEMED") {
      paired = true;
      break;
    }
    await sleep(1000);
  }
  if (!paired) {
    console.error(
      C.red(`\n  The phone did not redeem the pairing within ${timeoutMs / 1000} s.\n`),
    );
    process.exit(2);
  }
  console.log(C.green("  paired\n"));

  return { predicate, apiKey, verifierId, spToken, pairingToken, challengeId, link };
}
