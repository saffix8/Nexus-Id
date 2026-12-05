// NFT-011, NFT-012, NFT-013 — the three proof-rejection cases of SRS Table 6.11.
//
//   NFT-011 (NFR-011)  Inspect 20 proofs for the nonce. Submit the same proof
//                      twice. Target: every proof carries the nonce and every
//                      replayed proof is rejected.
//   NFT-012 (NFR-012)  Inspect 20 proofs for the timestamp. Submit proofs aged
//                      59 s and 61 s. Target: 59 s accepted, 61 s rejected.
//   NFT-013 (NFR-013)  Revoke a credential, submit a proof for it. Target: it
//                      is rejected from the moment the entry is added.
//
// These are pass/fail assertions rather than percentiles, so the CSV is one row
// per case with the observed reason code; the exit code is the verdict.
//
// Usage: node scripts/nft/nft-011-012-013.mjs [--inspect=20] [--young=59] [--old=61]

import {
  api,
  args,
  buildProof,
  createSession,
  credentialJti,
  decodeKbJwt,
  heading,
  relay,
  requireStack,
  setupFixture,
  sleep,
  submitProof,
  pollOutcome,
  verdict,
  writeCsv,
  C,
} from "./lib.mjs";

const opts = args({ inspect: 20, young: 59, old: 61 });

heading(
  "NFT-011 / NFT-012 / NFT-013",
  "NFR-011 replay · NFR-012 proof age · NFR-013 revocation",
  "Replays one proof, submits proofs aged 59 s and 61 s, and submits a proof for a revoked credential.",
);

await requireStack();
const fixture = await setupFixture({ label: "011" });

const rows = [];
const results = [];

/** Records one assertion: what was expected, what happened, and the verdict. */
function check(testCase, step, expected, observed, ok, extra = {}) {
  rows.push({
    test_case: testCase,
    step,
    expected,
    observed,
    result: ok ? "PASS" : "FAIL",
    ...extra,
  });
  results.push({ testCase, step, ok });
  const mark = ok ? C.green("PASS") : C.red("FAIL");
  console.log(`  ${mark}  ${testCase} ${step}`);
  console.log(`        expected  ${expected}`);
  console.log(`        observed  ${observed}`);
  return ok;
}

/** The ALG-002 failure code the backend put in the response. */
const codeOf = (res) =>
  res.body?.details?.code ?? res.body?.code ?? `HTTP ${res.status}`;

/** Opens a session and relays it, so a proof can be submitted against it. */
async function openSession() {
  const session = await createSession(fixture);
  if (session.status !== 201) {
    console.error(
      C.red(`\n  Could not open a session: HTTP ${session.status}`),
      JSON.stringify(session.body),
    );
    process.exit(1);
  }
  const { sessionId, nonce } = session.body.data;
  const relayed = await relay(fixture, sessionId, nonce);
  if (relayed.status !== 200) {
    console.error(C.red(`\n  Could not relay the session: HTTP ${relayed.status}`));
    process.exit(1);
  }
  return { sessionId, nonce, pollSecret: relayed.body.data.pollSecret };
}

// ─── NFT-011 / NFT-012, first half: inspect the proofs ───────────────────────

console.log(C.bold(`\n  Inspecting ${opts.inspect} proofs for the nonce and the timestamp\n`));

let withNonce = 0;
let withTimestamp = 0;
let nonceMatched = 0;
const inspected = [];

for (let i = 1; i <= opts.inspect; i++) {
  const nonce = `nft-inspect-${i}-${Math.random().toString(36).slice(2, 10)}`;
  const proof = await buildProof(fixture, nonce);
  const kb = decodeKbJwt(proof);
  const hasNonce = typeof kb?.nonce === "string" && kb.nonce.length > 0;
  const hasIat = Number.isFinite(kb?.iat);
  if (hasNonce) withNonce++;
  if (hasIat) withTimestamp++;
  if (kb?.nonce === nonce) nonceMatched++;
  inspected.push({
    proof: i,
    nonce_present: hasNonce ? 1 : 0,
    nonce_is_the_requested_one: kb?.nonce === nonce ? 1 : 0,
    timestamp_present: hasIat ? 1 : 0,
    iat: kb?.iat ?? "",
    aud: kb?.aud ?? "",
  });
}

writeCsv("nft-011-012-proof-inspection.csv", inspected);

check(
  "NFT-011",
  "the nonce is in every proof",
  `${opts.inspect}/${opts.inspect} key-binding payloads carry the nonce`,
  `${withNonce}/${opts.inspect} carry it, ${nonceMatched}/${opts.inspect} carry exactly the requested nonce`,
  withNonce === opts.inspect && nonceMatched === opts.inspect,
);

check(
  "NFT-012",
  "the timestamp is in every proof",
  `${opts.inspect}/${opts.inspect} key-binding payloads carry iat`,
  `${withTimestamp}/${opts.inspect} carry it`,
  withTimestamp === opts.inspect,
);

// ─── NFT-011, second half: the same proof submitted twice ────────────────────

console.log(C.bold("\n  NFT-011 — replaying a proof\n"));

const s1 = await openSession();
const p1 = await buildProof(fixture, s1.nonce);

const first = await submitProof(fixture, s1.sessionId, p1);
check(
  "NFT-011",
  "the proof is accepted once",
  "HTTP 200 and a VERIFIED outcome",
  `HTTP ${first.status} ${first.status === 200 ? "" : codeOf(first)}`.trim(),
  first.status === 200,
  { session: s1.sessionId },
);

// (a) the same proof, the same session — the session is closed (BR-005, UT-015)
const replaySameSession = await submitProof(fixture, s1.sessionId, p1);
check(
  "NFT-011",
  "the same proof replayed into the same session",
  "rejected — the session is closed and its nonce cannot be used again",
  `HTTP ${replaySameSession.status} ${codeOf(replaySameSession)}`,
  replaySameSession.status >= 400 &&
    /SESSION_CLOSED|SESSION_NOT_OPEN|REQUEST_EXPIRED/.test(codeOf(replaySameSession)),
  { session: s1.sessionId },
);

// (b) the captured proof, a fresh session — the nonce does not match (SEC-001)
const s2 = await openSession();
const replayOtherSession = await submitProof(fixture, s2.sessionId, p1);
check(
  "NFT-011",
  "the captured proof replayed into a new session",
  "rejected — NONCE_MISMATCH",
  `HTTP ${replayOtherSession.status} ${codeOf(replayOtherSession)}`,
  replayOtherSession.status >= 400 &&
    /NONCE_MISMATCH|REPLAY/.test(codeOf(replayOtherSession)),
  { session: s2.sessionId },
);

// The first session must still hold exactly its one VERIFIED outcome (FR-045).
const s1Outcome = await pollOutcome(s1.sessionId, s1.pollSecret);
check(
  "NFT-011",
  "the replay left the first outcome untouched",
  "the first session still reads VERIFIED",
  `outcome ${s1Outcome.body?.data?.outcome ?? `HTTP ${s1Outcome.status}`}`,
  s1Outcome.body?.data?.outcome === "VERIFIED",
  { session: s1.sessionId },
);

// ─── NFT-012, second half: proofs aged 59 s and 61 s ─────────────────────────

console.log(
  C.bold(`\n  NFT-012 — proofs aged ${opts.young} s and ${opts.old} s\n`),
);
console.log(
  C.dim(
    `  Both proofs are built now and submitted when each reaches its age, so the\n` +
      `  wait is about ${opts.old} s rather than ${opts.young + opts.old} s. The session window is 120 s,\n` +
      `  so neither submission races session expiry.`,
  ),
);

const sYoung = await openSession();
const sOld = await openSession();
const pYoung = await buildProof(fixture, sYoung.nonce);
const pOld = await buildProof(fixture, sOld.nonce);

// The age the backend measures is `now - iat`, and `iat` is whole seconds, so
// the wait is anchored to iat rather than to the local build time: sleeping a
// flat 59 s from here can land past 60 s and fail for the wrong reason.
const iatYoung = decodeKbJwt(pYoung)?.iat;
const iatOld = decodeKbJwt(pOld)?.iat;
if (!Number.isFinite(iatYoung) || !Number.isFinite(iatOld)) {
  console.error(C.red("\n  The built proofs carry no iat — cannot age them.\n"));
  process.exit(1);
}

/** Waits until the proof's own timestamp is `seconds` old, then returns the age. */
async function submitAtAge(session, proof, iat, seconds) {
  const dueAt = iat * 1000 + seconds * 1000 + 150; // 150 ms inside the second
  const tty = process.stdout.isTTY;
  if (!tty) console.log(`  waiting for the ${seconds} s proof to reach its age…`);
  let remaining = dueAt - Date.now();
  while (remaining > 0) {
    if (tty) {
      process.stdout.write(
        `\r  waiting ${(remaining / 1000).toFixed(1)} s for the ${seconds} s proof   `,
      );
    }
    await sleep(Math.min(remaining, 500));
    remaining = dueAt - Date.now();
  }
  if (tty) process.stdout.write("\r" + " ".repeat(60) + "\r");
  const res = await submitProof(fixture, session.sessionId, proof);
  const ageMs = Date.now() - iat * 1000;
  return { res, ageMs };
}

const young = await submitAtAge(sYoung, pYoung, iatYoung, opts.young);
check(
  "NFT-012",
  `a proof aged ${opts.young} s`,
  "accepted — HTTP 200, inside the 60 s window",
  `HTTP ${young.res.status} ${young.res.status === 200 ? "" : codeOf(young.res)} at an age of ${(young.ageMs / 1000).toFixed(2)} s`.trim(),
  young.res.status === 200,
  { measured_age_s: (young.ageMs / 1000).toFixed(2), session: sYoung.sessionId },
);

const old = await submitAtAge(sOld, pOld, iatOld, opts.old);
check(
  "NFT-012",
  `a proof aged ${opts.old} s`,
  "rejected — PROOF_TOO_OLD",
  `HTTP ${old.res.status} ${codeOf(old.res)} at an age of ${(old.ageMs / 1000).toFixed(2)} s`,
  old.res.status >= 400 && /PROOF_TOO_OLD/.test(codeOf(old.res)),
  { measured_age_s: (old.ageMs / 1000).toFixed(2), session: sOld.sessionId },
);

// ─── NFT-013: a proof for a revoked credential ───────────────────────────────
// Last, because revoking the fixture credential ends its usefulness.

console.log(C.bold("\n  NFT-013 — a proof for a revoked credential\n"));

const jti = credentialJti(fixture.credential);
if (!jti) {
  console.error(C.red("\n  The fixture credential carries no jti.\n"));
  process.exit(1);
}

// The registry keys on the signed `jti`, so the credential needs its record
// first (API-014, FR-007) — the same call the wallet makes after issuance.
const record = await api("POST", "/credential-records", {
  body: {
    credential_id: jti,
    issuer_id: "hec.gov.pk",
    category: "education",
    expires_at: fixture.credential.expires_at,
  },
  headers: { authorization: `Bearer ${fixture.deviceToken}` },
});
if (record.status !== 201) {
  console.error(
    C.red(`\n  Could not register the credential record: HTTP ${record.status}`),
    JSON.stringify(record.body),
  );
  process.exit(1);
}

// A session and a proof made BEFORE the revocation, so the test measures the
// registry taking effect rather than the wallet refusing to build the proof.
const sRevoked = await openSession();
const pRevoked = await buildProof(fixture, sRevoked.nonce);

const invalidatedAt = Date.now();
const invalidate = await api("POST", `/credential-records/${jti}/invalidate`, {
  body: {},
  headers: { authorization: `Bearer ${fixture.deviceToken}` },
});
check(
  "NFT-013",
  "the credential is added to the revocation registry",
  "HTTP 200 and a revoked_at time (API-016, FR-013)",
  `HTTP ${invalidate.status} ${invalidate.body?.data?.revoked_at ?? codeOf(invalidate)}`,
  invalidate.status === 200,
  { credential_jti: jti },
);

const afterRevoke = await submitProof(fixture, sRevoked.sessionId, pRevoked);
const rejectedAfterMs = Date.now() - invalidatedAt;
check(
  "NFT-013",
  "a proof for the revoked credential",
  "rejected — REVOKED",
  `HTTP ${afterRevoke.status} ${codeOf(afterRevoke)} ${rejectedAfterMs} ms after the entry was added`,
  afterRevoke.status >= 400 && /REVOKED/.test(codeOf(afterRevoke)),
  { session: sRevoked.sessionId, rejected_after_ms: rejectedAfterMs },
);

// And a freshly built proof is refused too — the registry, not one stale proof.
const sRevoked2 = await openSession();
const pRevoked2 = await buildProof(fixture, sRevoked2.nonce);
const afterRevoke2 = await submitProof(fixture, sRevoked2.sessionId, pRevoked2);
check(
  "NFT-013",
  "a proof built after the revocation",
  "rejected — REVOKED",
  `HTTP ${afterRevoke2.status} ${codeOf(afterRevoke2)}`,
  afterRevoke2.status >= 400 && /REVOKED/.test(codeOf(afterRevoke2)),
  { session: sRevoked2.sessionId },
);

// ─── Verdict ─────────────────────────────────────────────────────────────────

const csv = writeCsv("nft-011-012-013-cases.csv", rows);

const byCase = (id) => results.filter((r) => r.testCase === id);
const passed = (id) => byCase(id).every((r) => r.ok);
const summary = (id) =>
  `${byCase(id).filter((r) => r.ok).length}/${byCase(id).length} checks passed`;

const allPass = results.every((r) => r.ok);

const pass = verdict({
  id: "NFT-011-012-013",
  nfr: "NFR-011, NFR-012, NFR-013",
  target: `Every proof carries a nonce and a timestamp; a replayed proof is rejected; a ${opts.young} s proof is accepted and a ${opts.old} s proof is rejected; a proof for a revoked credential is rejected`,
  observed: [
    `NFT-011 ${passed("NFT-011") ? "PASS" : "FAIL"} (${summary("NFT-011")})`,
    `NFT-012 ${passed("NFT-012") ? "PASS" : "FAIL"} (${summary("NFT-012")})`,
    `NFT-013 ${passed("NFT-013") ? "PASS" : "FAIL"} (${summary("NFT-013")})`,
  ].join("; "),
  pass: allPass,
  caveat:
    "NFR-013 also covers a revoked DEVICE KEY, which only the FR-037 recovery flow adds to the registry; that half is covered by UT-013 and is listed in docs/evidence/MANUAL_NFT.md. The proofs here are built by the shared holder rather than signed by the Android Keystore, which does not affect any of these three rejections.",
  csv,
  extra: {
    cases: {
      "NFT-011": { status: passed("NFT-011") ? "PASS" : "FAIL", checks: byCase("NFT-011").length },
      "NFT-012": { status: passed("NFT-012") ? "PASS" : "FAIL", checks: byCase("NFT-012").length },
      "NFT-013": { status: passed("NFT-013") ? "PASS" : "FAIL", checks: byCase("NFT-013").length },
    },
    proofs_inspected: opts.inspect,
    nonce_present: withNonce,
    timestamp_present: withTimestamp,
    young_age_s: Number((young.ageMs / 1000).toFixed(2)),
    old_age_s: Number((old.ageMs / 1000).toFixed(2)),
    revoked_credential_jti: jti,
    revocation_to_rejection_ms: rejectedAfterMs,
    // None of these three rejections depends on the network or on the Keystore:
    // they are decisions ALG-002 makes from the proof and the registry, so the
    // run is in a conforming environment as it stands.
    conforming: true,
    conformance_note:
      "NFR-011, NFR-012 and NFR-013 set no network or device condition — each is a rejection ALG-002 makes from the proof's own nonce and timestamp and from the revocation registry. Measured against the running deployment over real HTTP.",
    checks: rows,
  },
});

process.exit(pass ? 0 : 1);
