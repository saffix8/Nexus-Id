// NFT-025 (NFR-025) — the timing targets under concurrent load.
//
// SRS Table 6.11: "Run a scripted load test with 50 concurrent sessions and
// measure the times of NFR-007 and NFR-009."
// Target: the targets of NFR-007 (3 s delivery) and NFR-009 (10 s cycle) are
// still met.
//
// 50 cycles are started at once, each with its own Service Provider so the
// per-provider rate limit (NFR-019) does not throttle the load and confound
// the timing. Every cycle runs the full path: session → relay → proof →
// submit → recorded outcome.
//
// Usage: node scripts/nft/nft-025.mjs [--concurrent=50]

import {
  api,
  args,
  createSession,
  heading,
  printStats,
  progress,
  relay,
  requireStack,
  setupFixture,
  shareWithin,
  buildProof,
  submitProof,
  pollOutcome,
  stats,
  verdict,
  writeCsv,
  C,
} from "./lib.mjs";

const opts = args({ concurrent: 50 });
const DELIVERY_TARGET_MS = 3000;
const CYCLE_TARGET_MS = 10_000;

heading(
  "NFT-025",
  "NFR-025 — the NFR-007 and NFR-009 targets still hold under load",
  `${opts.concurrent} concurrent verification cycles, each with its own Service Provider.`,
);

await requireStack();

// One End User and one paired browser are shared; each cycle gets its own
// provider, because the limiter is keyed per provider.
process.stdout.write(`  preparing ${opts.concurrent} fixtures `);
const fixtures = [];
for (let i = 0; i < opts.concurrent; i++) {
  fixtures.push(await setupFixture({ label: `025-${i}` }));
  if (i % 5 === 0) process.stdout.write(".");
}
console.log(" done");
console.log("");

/** One cycle, instrumented for both NFR-007 and NFR-009. */
async function loadCycle(fixture, index) {
  try {
    const session = await createSession(fixture);
    if (session.status !== 201) {
      return { index, failure: `session ${session.status}` };
    }
    const { sessionId, nonce } = session.body.data;

    const relayStart = performance.now();
    const relayed = await relay(fixture, sessionId, nonce);
    if (relayed.status !== 200)
      return { index, failure: `relay ${relayed.status}` };
    const { pollSecret } = relayed.body.data;

    // NFR-007 window: relay sent → readable by the device.
    let readableAt = null;
    for (let attempt = 0; attempt < 200; attempt++) {
      const pending = await api("GET", "/verification/pending", {
        headers: { authorization: `Bearer ${fixture.deviceToken}` },
      });
      if ((pending.body?.data ?? []).some((p) => p.requestId === sessionId)) {
        readableAt = performance.now();
        break;
      }
      await new Promise((r) => setTimeout(r, 25));
    }
    if (readableAt === null)
      return { index, failure: "never appeared in API-034" };
    const deliveryMs = readableAt - relayStart;

    // NFR-009 window: approval → recorded outcome.
    const approvalStart = performance.now();
    const proof = await buildProof(fixture, nonce);
    const submitted = await submitProof(fixture, sessionId, proof);
    if (submitted.status !== 200) {
      return {
        index,
        failure: `submit ${submitted.status}: ${submitted.body?.error ?? ""}`,
      };
    }
    const outcome = await pollOutcome(sessionId, pollSecret);
    if (outcome.body?.data?.outcome !== "VERIFIED") {
      return {
        index,
        failure: `outcome ${outcome.body?.data?.outcome ?? outcome.status}`,
      };
    }
    const cycleMs = performance.now() - approvalStart;

    return { index, sessionId, deliveryMs, cycleMs };
  } catch (err) {
    return { index, failure: err.message };
  }
}

let settled = 0;
const startedAt = performance.now();
const results = await Promise.all(
  fixtures.map((f, i) =>
    loadCycle(f, i + 1).then((r) => {
      progress(++settled, opts.concurrent, "settled");
      return r;
    }),
  ),
);
const wallClockMs = performance.now() - startedAt;

const ok = results.filter((r) => !r.failure);
const failures = results.filter((r) => r.failure);
const deliveries = ok.map((r) => r.deliveryMs);
const cycles = ok.map((r) => r.cycleMs);

const deliveryWithin = shareWithin(deliveries, DELIVERY_TARGET_MS);
const cycleWithin = shareWithin(cycles, CYCLE_TARGET_MS);

console.log("");
printStats("NFR-007 window — relay → readable by the device", deliveries);
printStats("NFR-009 window — approval → recorded outcome", cycles);
console.log("");
console.log(`  concurrency            ${opts.concurrent}`);
console.log(`  completed              ${ok.length}/${opts.concurrent}`);
console.log(`  wall clock             ${(wallClockMs / 1000).toFixed(2)} s`);
console.log(
  `  throughput             ${(ok.length / (wallClockMs / 1000)).toFixed(1)} cycles/s`,
);
console.log(`  NFR-007 within 3 s     ${deliveryWithin.toFixed(1)}%`);
console.log(`  NFR-009 within 10 s    ${cycleWithin.toFixed(1)}%`);

if (failures.length > 0) {
  console.log("");
  console.log(C.yellow(`  Failures (${failures.length}):`));
  for (const f of failures.slice(0, 10)) {
    console.log(`    cycle ${f.index}: ${f.failure}`);
  }
}

const csv = writeCsv(
  "nft-025-load.csv",
  results.map((r) => ({
    cycle: r.index,
    session_id: r.sessionId ?? "",
    delivery_ms: r.deliveryMs?.toFixed(1) ?? "",
    approval_to_outcome_ms: r.cycleMs?.toFixed(1) ?? "",
    failure: r.failure ?? "",
  })),
);

const pass = failures.length === 0 && deliveryWithin >= 95 && cycleWithin >= 95;

const _ = verdict({
  id: "NFT-025",
  nfr: "NFR-025",
  target:
    "With 50 concurrent sessions, NFR-007 (95% within 3 s) and NFR-009 (95% within 10 s) are still met",
  observed: `${ok.length}/${opts.concurrent} completed; NFR-007 ${deliveryWithin.toFixed(1)}% within 3 s (p95 ${stats(deliveries).p95?.toFixed(0)} ms), NFR-009 ${cycleWithin.toFixed(1)}% within 10 s (p95 ${stats(cycles).p95?.toFixed(0)} ms)`,
  pass,
  caveat:
    "Localhost, software signer, one backend process. The relative result — the targets hold under 50-way concurrency — is the point; the absolute figures are not the 4G-and-device numbers NFR-007 and NFR-009 specify.",
  csv,
  extra: {
    concurrent: opts.concurrent,
    completed: ok.length,
    failures: failures.length,
    wall_clock_ms: Number(wallClockMs.toFixed(1)),
    throughput_cycles_per_s: Number(
      (ok.length / (wallClockMs / 1000)).toFixed(2),
    ),
    nfr_007_within_3s_pct: Number(deliveryWithin.toFixed(2)),
    nfr_009_within_10s_pct: Number(cycleWithin.toFixed(2)),
    delivery_ms: stats(deliveries),
    cycle_ms: stats(cycles),
    failure_reasons: failures.slice(0, 50).map((f) => f.failure),
    conforming: false,
    conformance_note:
      "The load shape is as specified (50 concurrent sessions); the network and the signer are not.",
  },
});

process.exit(pass ? 0 : 1);
