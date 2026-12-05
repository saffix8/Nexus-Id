// NFT-021 (NFR-021) — a new Credential Issuer is addable without code changes.
//
// SRS Table 6.11: "Add a test issuer entry to the registry, then issue and
// verify a credential from it." Target: 0 code changes, and the credential is
// accepted after one registry entry.
//
// The whole point is that NOTHING here touches the product: the issuer is added
// with one SQL INSERT into issuer_registry, and the credential it signs then has
// to pass API-014 and ALG-002 unmodified. Two gates used to make that
// impossible, both now reading the registry's `category`:
//   • API-014 compared the category against a hardcoded map → CATEGORY_MISMATCH
//   • ALG-002 compared the issuer against PREDICATE_CATALOG → WRONG_ISSUER
//
// The test issuer row is removed again at the end, pass or fail.
//
// Usage: node scripts/nft/nft-021-registry-issuer.mjs [--issuer=test.example.pk]
//                                                     [--predicate=DEGREE_BACHELOR_OR_HIGHER]
//                                                     [--category=education]

import { execFileSync } from "node:child_process";
import {
  api,
  args,
  buildProof,
  createSession,
  credentialJti,
  heading,
  relay,
  requireStack,
  setupFixture,
  submitProof,
  pollOutcome,
  verdict,
  writeCsv,
  C,
} from "./lib.mjs";

const opts = args({
  issuer: "test.example.pk",
  predicate: "DEGREE_BACHELOR_OR_HIGHER",
  category: "education",
  name: "Test Issuer (NFT-021)",
});

heading(
  "NFT-021",
  "NFR-021 — a new Credential Issuer is addable without code changes",
  `Adds '${opts.issuer}' to the registry with one INSERT, then issues and verifies a credential from it.`,
);

const ROOT = new URL("../..", import.meta.url).pathname.replace(/\/$/, "");
const issuerLib = await import(`${ROOT}/packages/sd-jwt/dist/issuer.js`);

// ── psql, through the container, so nothing but SQL adds the issuer ──────────
// The SQL goes in over stdin rather than as -c: the issuer's public key is a
// PEM, and its newlines do not survive shell quoting.
const psql = (sql) =>
  execFileSync(
    "docker",
    [
      "exec",
      "-i",
      "nexusid-postgres",
      "sh",
      "-c",
      'psql -U "$POSTGRES_USER" -d nexusid_db -At -v ON_ERROR_STOP=1 -f -',
    ],
    { encoding: "utf8", input: sql },
  ).trim();

const removeIssuer = () => {
  try {
    psql(`DELETE FROM issuer_registry WHERE issuer_id = '${opts.issuer}'`);
  } catch {
    /* nothing to clean up */
  }
};

const rows = [];
const results = [];
function check(step, expected, observed, ok) {
  rows.push({ step, expected, observed, result: ok ? "PASS" : "FAIL" });
  results.push(ok);
  console.log(`  ${ok ? C.green("PASS") : C.red("FAIL")}  ${step}`);
  console.log(`        expected  ${expected}`);
  console.log(`        observed  ${observed}`);
  return ok;
}

await requireStack();
removeIssuer(); // in case a previous run was interrupted

// process.exit() does NOT run finally blocks, so the exit code is held here and
// the process exits after the cleanup has run.
let exitCode = 1;

try {
  // ── 1. A brand-new issuer identity, and its registry entry. No code. ──────
  const issuerKeys = await issuerLib.generateIssuerKeyPair();
  psql(
    `INSERT INTO issuer_registry (issuer_id, name, category, jwks_url, public_key, active)
     VALUES ('${opts.issuer}', '${opts.name}', '${opts.category}',
             'http://localhost:4099/.well-known/jwks.json',
             '${issuerKeys.publicKey.replace(/'/g, "''")}', true)`,
  );
  const registered = psql(
    `SELECT category FROM issuer_registry WHERE issuer_id = '${opts.issuer}'`,
  );
  check(
    "the issuer is in the registry, added by SQL alone",
    `one row with category '${opts.category}'`,
    registered ? `category '${registered}'` : "no row",
    registered === opts.category,
  );

  // The fixture gives us an End User, a device key, a pairing and a provider
  // configured for this predicate. Its own HEC credential is ignored below.
  const fixture = await setupFixture({ label: "021", predicate: opts.predicate });

  // ── 2. The new issuer signs a credential carrying the predicate ───────────
  const credential = await issuerLib.createCredential({
    claims: [
      { field: opts.predicate, value: true },
      { field: "awarding_body", value: opts.name },
    ],
    alwaysVisibleClaims: { credential_type: "degree", issuer_name: opts.name },
    issuerDID: opts.issuer,
    holderPublicKey: fixture.device.publicKey,
    issuerPrivateKey: issuerKeys.privateKey,
    keyId: `${opts.issuer}-key-1`,
    expiresInDays: 365,
  });
  // Point the fixture's cycle helpers at THIS credential.
  fixture.credential = credential;

  check(
    "the new issuer signs a credential carrying the predicate",
    `an SD-JWT with iss '${opts.issuer}' and ${opts.predicate} disclosable`,
    `iss '${opts.issuer}', disclosures: ${credential.disclosures
      .map((d) => JSON.parse(Buffer.from(d, "base64url").toString())[1])
      .join(", ")}`,
    credential.disclosures.some(
      (d) => JSON.parse(Buffer.from(d, "base64url").toString())[1] === opts.predicate,
    ),
  );

  // ── 3. API-014 — the gate that used to answer CATEGORY_MISMATCH ───────────
  const jti = credentialJti(credential);
  const record = await api("POST", "/credential-records", {
    body: {
      credential_id: jti,
      issuer_id: opts.issuer,
      category: opts.category,
      expires_at: credential.expires_at,
    },
    headers: { authorization: `Bearer ${fixture.deviceToken}` },
  });
  check(
    "API-014 accepts a record for the new issuer",
    "HTTP 201 (it used to be 422 CATEGORY_MISMATCH)",
    `HTTP ${record.status} ${record.body?.details?.code ?? record.body?.error ?? ""}`.trim(),
    record.status === 201,
  );

  // ── 4. ALG-002 — the gate that used to answer WRONG_ISSUER ────────────────
  const session = await createSession(fixture);
  if (session.status !== 201) {
    check(
      "a verification session opens",
      "HTTP 201",
      `HTTP ${session.status}`,
      false,
    );
  } else {
    const { sessionId, nonce } = session.body.data;
    const relayed = await relay(fixture, sessionId, nonce);
    const proof = await buildProof(fixture, nonce);
    const submitted = await submitProof(fixture, sessionId, proof);
    check(
      "ALG-002 accepts the proof",
      "HTTP 200 (it used to be 400 WRONG_ISSUER)",
      `HTTP ${submitted.status} ${submitted.body?.details?.code ?? submitted.body?.error ?? ""}`.trim(),
      submitted.status === 200,
    );

    const outcome = await pollOutcome(sessionId, relayed.body.data.pollSecret);
    check(
      "the recorded outcome is VERIFIED",
      "VERIFIED, with the new issuer named",
      `${outcome.body?.data?.outcome ?? `HTTP ${outcome.status}`}, issuer '${outcome.body?.data?.issuer ?? "—"}'`,
      outcome.body?.data?.outcome === "VERIFIED" &&
        outcome.body?.data?.issuer === opts.issuer,
    );
  }

  // ── 5. The category rule still holds (BR-010) ─────────────────────────────
  // This is the check that matters most: widening the rule from "one named
  // issuer per predicate" to "any issuer of the right category" must not let an
  // education issuer vouch for an identity predicate. So the education issuer
  // signs a credential that DOES carry AGE_OVER_18 — a claim it has no business
  // making — and the backend must still refuse it with WRONG_ISSUER.
  const bothConfigured = await api("PUT", "/verifiers/requirements", {
    body: { predicates: [opts.predicate, "AGE_OVER_18"] },
    headers: { authorization: `Bearer ${fixture.spToken}` },
  });
  if (bothConfigured.status !== 200) {
    check(
      "the provider can configure AGE_OVER_18 for the counter-check",
      "HTTP 200",
      `HTTP ${bothConfigured.status}`,
      false,
    );
  } else {
    const overreaching = await issuerLib.createCredential({
      claims: [{ field: "AGE_OVER_18", value: true }],
      alwaysVisibleClaims: {
        credential_type: "degree",
        issuer_name: opts.name,
      },
      issuerDID: opts.issuer,
      holderPublicKey: fixture.device.publicKey,
      issuerPrivateKey: issuerKeys.privateKey,
      keyId: `${opts.issuer}-key-1`,
      expiresInDays: 365,
    });

    const idSession = await createSession({ ...fixture, predicate: "AGE_OVER_18" });
    const { sessionId, nonce } = idSession.body.data;
    await relay(fixture, sessionId, nonce);
    const overreachingProof = await buildProof(
      { ...fixture, credential: overreaching, predicate: "AGE_OVER_18" },
      nonce,
    );
    const refused = await submitProof(fixture, sessionId, overreachingProof);
    const code = refused.body?.details?.code ?? "";
    check(
      "an education issuer still cannot vouch for an identity predicate",
      "rejected with WRONG_ISSUER — BR-010 still enforced, by category now",
      `HTTP ${refused.status} ${code || refused.body?.error || ""}`.trim(),
      refused.status >= 400 && code === "WRONG_ISSUER",
    );
  }

  const csv = writeCsv("nft-021-registry-issuer.csv", rows);
  const pass = results.every(Boolean);

  verdict({
    id: "NFT-021",
    nfr: "NFR-021",
    target:
      "0 code changes, and the new issuer's credentials accepted after one registry entry",
    observed: pass
      ? `${results.length}/${results.length} checks passed — '${opts.issuer}' was added by one INSERT and its credential verified`
      : `${results.filter(Boolean).length}/${results.length} checks passed`,
    pass,
    caveat:
      "The issuer is added by a single INSERT into issuer_registry and nothing else; the credential is signed by a key generated in this script, so the issuer identity is genuinely new. It runs as a simulated issuer rather than a separate service on its own port, which ADR-002 allows. BR-010 is still enforced, now by the registry's category rather than by a hardcoded issuer per predicate.",
    csv,
    extra: {
      issuer: opts.issuer,
      category: opts.category,
      predicate: opts.predicate,
      credential_jti: jti,
      code_changes: 0,
      checks: rows,
      conforming: true,
      conformance_note:
        "NFR-021 sets no network or device condition. Measured against the running deployment over real HTTP.",
    },
  });

  exitCode = pass ? 0 : 1;
} finally {
  removeIssuer();
  const left = psql(
    `SELECT COUNT(*) FROM issuer_registry WHERE issuer_id = '${opts.issuer}'`,
  );
  console.log(
    left === "0"
      ? C.dim(`  cleaned up: '${opts.issuer}' removed from the registry\n`)
      : C.red(
          `  WARNING: '${opts.issuer}' is still in the registry — remove it by hand.\n`,
        ),
  );
}

process.exit(exitCode);
