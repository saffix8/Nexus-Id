// NFT-010 (NFR-010) — capture what a Service Provider actually receives.
//
// SRS Table 6.11: "Inspect the outcome responses, the database and the logs
// after 20 verifications." Target: zero claim values anywhere.
//
// The claim in NFR-010 is about the RESPONSE BODIES, so they have to be kept
// rather than described. This runs N real cycles and writes every Service
// Provider outcome body (API-031) to docs/evidence/nft/nft-010-outcomes.json,
// then checks each one for the fixture's known claim values.
//
// Usage: node scripts/nft/nft-010-outcomes.mjs [--cycles=20]

import {
  args,
  heading,
  progress,
  requireStack,
  runCycle,
  setupFixture,
  sleep,
  spOutcome,
  verdict,
  writeSummary,
  C,
} from "./lib.mjs";

const opts = args({ cycles: 20, rpm: 55 });

heading(
  "NFT-010",
  "NFR-010 — no claim value is ever returned or stored",
  `${opts.cycles} real cycles, keeping every Service Provider outcome body for inspection.`,
);

await requireStack();
const fixture = await setupFixture({ label: "010" });

// What the fixture put into the credential. If any of these reaches an outcome
// body, NFR-010 is broken. The predicate name is deliberately NOT here: a
// condition name is what BR-015 says the response MAY carry.
const claimValues = [
  "NFT Runner",            // the holder's name
  fixture.credential.id,   // the issuer's own credential id
];
const degreeNumber = /NFT-\d{10,}/; // the degree number the issuer signed

const minGapMs = Math.ceil(60_000 / opts.rpm);
const outcomes = [];
let failures = 0;

for (let i = 1; i <= opts.cycles; i++) {
  const startedAt = Date.now();
  let result = await runCycle(fixture, { index: i });
  if (result.throttled) {
    await sleep(minGapMs * 2);
    result = await runCycle(fixture, { index: i });
  }
  if (result.failure) {
    failures++;
  } else {
    // The Service Provider's own read (API-031) — the body NFR-010 is about.
    const res = await spOutcome(fixture, result.sessionId);
    outcomes.push({
      cycle: i,
      session_id: result.sessionId,
      http_status: res.status,
      body: res.body,
    });
  }
  progress(i, opts.cycles, `${outcomes.length} captured`);
  const elapsed = Date.now() - startedAt;
  if (i < opts.cycles && elapsed < minGapMs) await sleep(minGapMs - elapsed);
}

// ── Inspect every captured body ─────────────────────────────────────────────
const hits = [];
for (const o of outcomes) {
  const text = JSON.stringify(o.body);
  for (const value of claimValues) {
    if (value && text.includes(value)) {
      hits.push({ cycle: o.cycle, found: value });
    }
  }
  const m = degreeNumber.exec(text);
  if (m) hits.push({ cycle: o.cycle, found: m[0] });
}

const keys = new Set();
for (const o of outcomes) {
  for (const k of Object.keys(o.body?.data ?? {})) keys.add(k);
}

console.log("");
console.log(`  outcome bodies captured  ${outcomes.length}/${opts.cycles}`);
if (failures > 0) console.log(C.yellow(`  cycles that failed       ${failures}`));
console.log(`  fields present in data   ${[...keys].sort().join(", ")}`);
console.log(`  claim values found       ${hits.length}`);
if (hits.length > 0) {
  for (const h of hits.slice(0, 10)) {
    console.log(C.red(`    cycle ${h.cycle}: ${h.found}`));
  }
}
console.log("");
console.log(
  C.dim(
    "  A condition name such as DEGREE_BACHELOR_OR_HIGHER is permitted by BR-015\n" +
      "  and is not a claim value. The values searched for are the holder's name,\n" +
      "  the degree number and the issuer's credential id.",
  ),
);

const path = writeSummary("nft-010-outcomes.json", {
  test_case: "NFT-010",
  requirement: "NFR-010",
  captured_at: new Date().toISOString(),
  cycles: opts.cycles,
  captured: outcomes.length,
  searched_for: [...claimValues, "a degree number matching /NFT-\\d{10,}/"],
  claim_values_found: hits,
  fields_in_data: [...keys].sort(),
  outcomes,
});
console.log(C.dim(`  outcome bodies  ${path}`));

const pass = hits.length === 0 && outcomes.length > 0;

verdict({
  id: "NFT-010",
  nfr: "NFR-010",
  target: "Zero claim values in the outcome responses, the database and the logs",
  observed: `${hits.length} claim values in ${outcomes.length} captured outcome bodies; fields returned: ${[...keys].sort().join(", ")}`,
  pass,
  caveat:
    "This covers the RESPONSE bodies only. The database and the log halves of NFR-010 are the queries in docs/evidence/MANUAL_NFT.md §1, which this run's data is the input to.",
  extra: {
    captured: outcomes.length,
    failures,
    claim_values_found: hits,
    fields_in_data: [...keys].sort(),
    conforming: true,
    conformance_note:
      "NFR-010 sets no network or device condition. The bodies are the real API-031 responses from the running backend.",
  },
});

process.exit(pass ? 0 : 1);
