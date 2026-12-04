// NFT-009 (NFR-009) — end-to-end cycle time.
//
// SRS Table 6.11: "Time 50 end-to-end cycles over 4G with a test Service
// Provider integration, from approval to the recorded outcome."
// Target: at least 95% of cycles take at most 10 s.
//
// Approval is the moment the End User authorises the request, so the window
// measured here is: build the proof (ALG-001) → submit it (API-035, which runs
// ALG-002) → the outcome is readable from the record. The hops before approval
// (session creation and relay) are reported separately, so the whole picture is
// in the CSV without being counted against this target.
//
// Usage: node scripts/nft/nft-009.mjs [--cycles=50] [--rpm=55]

import {
  args,
  heading,
  printStats,
  progress,
  requireStack,
  runCycle,
  setupFixture,
  shareWithin,
  sleep,
  stats,
  verdict,
  writeCsv,
  C,
} from "./lib.mjs";

const opts = args({ cycles: 50, rpm: 55 });
const TARGET_MS = 10_000;

heading(
  "NFT-009",
  "NFR-009 — at least 95% of end-to-end cycles take at most 10 s",
  `${opts.cycles} cycles, timed from approval (proof generation) to the recorded outcome.`,
);

await requireStack();
const fixture = await setupFixture({ label: "009" });

const minGapMs = Math.ceil(60_000 / opts.rpm);
const rows = [];
const approvalToOutcome = [];
const wholeCycle = [];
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
    rows.push({
      cycle: i,
      approval_to_outcome_ms: "",
      failure: result.failure,
    });
  } else {
    approvalToOutcome.push(result.approvalToOutcomeMs);
    wholeCycle.push(result.totalMs);
    rows.push({
      cycle: i,
      session_id: result.sessionId,
      approval_to_outcome_ms: result.approvalToOutcomeMs.toFixed(1),
      proof_ms: result.proofMs.toFixed(1),
      submit_ms: result.submitMs.toFixed(1),
      outcome_read_ms: result.outcomeReadMs.toFixed(1),
      before_approval_ms: (result.sessionMs + result.relayMs).toFixed(1),
      whole_cycle_ms: result.totalMs.toFixed(1),
      failure: "",
    });
  }

  progress(i, opts.cycles, `${approvalToOutcome.length} timed`);

  const elapsed = Date.now() - startedAt;
  if (i < opts.cycles && elapsed < minGapMs) await sleep(minGapMs - elapsed);
}

const within = shareWithin(approvalToOutcome, TARGET_MS);

console.log("");
printStats(
  "Approval → recorded outcome (the NFR-009 window)",
  approvalToOutcome,
);
printStats("Whole cycle, session create → recorded outcome", wholeCycle);
console.log("");
console.log(`  within 10 s            ${within.toFixed(1)}%`);
if (failures > 0) console.log(C.yellow(`  failures               ${failures}`));

const csv = writeCsv("nft-009-cycles.csv", rows);

const pass = within >= 95 && failures === 0;

const _ = verdict({
  id: "NFT-009",
  nfr: "NFR-009",
  target: "At least 95% of cycles take at most 10 s",
  observed: `${within.toFixed(1)}% within 10 s (p95 ${stats(approvalToOutcome).p95?.toFixed(0)} ms over ${approvalToOutcome.length} cycles)`,
  pass,
  caveat:
    "Localhost, and the proof is built by the shared holder rather than signed by the Android Keystore. Re-run over 4G with the phone for the conforming figure — see MANUAL-CHECKLIST.md.",
  csv,
  extra: {
    cycles: opts.cycles,
    timed: approvalToOutcome.length,
    failures,
    within_10s_pct: Number(within.toFixed(2)),
    approval_to_outcome_ms: stats(approvalToOutcome),
    whole_cycle_ms: stats(wholeCycle),
    conforming: false,
    conformance_note:
      "NFR-009 specifies 4G and the device. This run is localhost with a software signer. Indicative only.",
  },
});

process.exit(pass ? 0 : 1);
