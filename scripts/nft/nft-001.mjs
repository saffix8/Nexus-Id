// NFT-001 (NFR-001) — reliability of the verification cycle.
//
// SRS Table 6.11: "Run 100 scripted verification cycles with a test Service
// Provider integration. Count internal failures from the logs."
// Target: at least 98% of cycles complete.
//
// Usage: node scripts/nft/nft-001.mjs [--cycles=100] [--rpm=55]

import {
  args,
  heading,
  progress,
  printStats,
  requireStack,
  logFailuresSince,
  logOffset,
  runCycle,
  setupFixture,
  sleep,
  shareWithin,
  stats,
  verdict,
  writeCsv,
  C,
} from "./lib.mjs";

const opts = args({ cycles: 100, rpm: 55 });

heading(
  "NFT-001",
  "NFR-001 — at least 98% of verification cycles complete",
  `${opts.cycles} scripted cycles against the running stack: session → relay → proof → submit → outcome.`,
);

await requireStack();
const fixture = await setupFixture({ label: "001" });

// One cycle spends one request on the Service Provider's rate-limited budget
// (the session create). The outcome is read with the extension's poll secret,
// which is off that budget, so pacing to --rpm keeps NFR-019 from counting as
// a cycle failure. A 429 is a correct refusal, not an internal failure.
const minGapMs = Math.ceil(60_000 / opts.rpm);

// SRS Table 6.11 counts internal failures "from the logs", so the backend log
// is read over exactly this run's window as well as the driver's own results.
const logStart = logOffset();

const rows = [];
let completed = 0;
let throttled = 0;
const failures = [];

for (let i = 1; i <= opts.cycles; i++) {
  const startedAt = Date.now();
  let result = await runCycle(fixture, { index: i });

  // Back off and retry once if the limiter refused the session.
  if (result.throttled) {
    throttled++;
    await sleep(minGapMs * 2);
    result = await runCycle(fixture, { index: i });
  }

  if (result.failure) {
    failures.push({
      cycle: i,
      reason: result.failure,
      detail: result.detail ?? "",
    });
  } else {
    completed++;
  }

  rows.push({
    cycle: i,
    completed: result.failure ? 0 : 1,
    failure: result.failure ?? "",
    total_ms: result.totalMs?.toFixed(1) ?? "",
    session_ms: result.sessionMs?.toFixed(1) ?? "",
    relay_ms: result.relayMs?.toFixed(1) ?? "",
    proof_ms: result.proofMs?.toFixed(1) ?? "",
    submit_ms: result.submitMs?.toFixed(1) ?? "",
    outcome_read_ms: result.outcomeReadMs?.toFixed(1) ?? "",
  });

  progress(i, opts.cycles, `${completed} completed`);

  const elapsed = Date.now() - startedAt;
  if (i < opts.cycles && elapsed < minGapMs) await sleep(minGapMs - elapsed);
}

const serverFaults = logFailuresSince(logStart);

const totals = rows
  .filter((r) => r.completed === 1)
  .map((r) => Number(r.total_ms));
const rate = (completed / opts.cycles) * 100;

console.log("");
printStats("Whole cycle, session create to recorded outcome", totals);
console.log("");
console.log(`  completed              ${completed}/${opts.cycles}`);
console.log(`  internal failures      ${failures.length}`);
console.log(
  `  rate-limit refusals    ${throttled} ${C.dim("(NFR-019 working; retried, not counted as failures)")}`,
);
console.log(
  `  server faults in log   ${
    serverFaults.available
      ? `${serverFaults.count} ${C.dim("(5xx or thrown, from .dev-logs/backend.log over this run)")}`
      : C.yellow("log not readable — counted from the HTTP results only")
  }`,
);

if (serverFaults.count > 0) {
  console.log("");
  console.log(C.yellow("  Server faults:"));
  for (const line of serverFaults.lines.slice(0, 10)) {
    console.log(`    ${line.slice(0, 160)}`);
  }
}

if (failures.length > 0) {
  console.log("");
  console.log(C.yellow("  Failures:"));
  for (const f of failures.slice(0, 10)) {
    console.log(`    cycle ${f.cycle}: ${f.reason} ${C.dim(f.detail)}`);
  }
  if (failures.length > 10) {
    console.log(C.dim(`    … and ${failures.length - 10} more (see the CSV)`));
  }
}

const csv = writeCsv("nft-001-cycles.csv", rows);

const pass = verdict({
  id: "NFT-001",
  nfr: "NFR-001",
  target: "At least 98% of cycles complete",
  observed: `${rate.toFixed(1)}% (${completed}/${opts.cycles} completed, ${failures.length} internal failures${
    serverFaults.available ? `, ${serverFaults.count} server faults in the log` : ""
  })`,
  pass: rate >= 98,
  caveat:
    "Run on localhost against the development deployment, not over 4G. NFR-001 sets no network condition, so this is the stated environment.",
  csv,
  extra: {
    cycles: opts.cycles,
    completed,
    internal_failures: failures.length,
    rate_limit_refusals: throttled,
    log_server_faults: serverFaults.available ? serverFaults.count : null,
    log_server_fault_lines: serverFaults.lines.slice(0, 20),
    log_read: serverFaults.available,
    completion_rate_pct: Number(rate.toFixed(2)),
    cycle_ms: stats(totals),
    share_within_10s_pct: Number(shareWithin(totals, 10_000).toFixed(2)),
    failures: failures.slice(0, 50),
    // NFR-001 names no network condition, so the development deployment over
    // localhost is the environment the requirement states.
    conforming: true,
    conformance_note:
      "NFR-001 sets no network or device condition: it asks that the verification cycle complete. Measured against the running deployment over real HTTP, with internal failures counted from the backend log as well as the driver's results.",
    failures_detail_note:
      "A 429 is counted as back-pressure, not an internal failure: the rate limiter refusing is NFR-019 working.",
  },
});

process.exit(pass ? 0 : 1);
