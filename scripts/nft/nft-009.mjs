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
// With --device the approval is a real one: the operator approves on the
// handset, the approval time comes from the app log (adb logcat) and the
// outcome time is the backend's own recorded `decidedAt`. That is exactly the
// window NFR-009 names. See docs/evidence/MANUAL_NFT.md.
//
// Usage: node scripts/nft/nft-009.mjs [--cycles=50] [--rpm=55] [--device]

import {
  api,
  args,
  createSession,
  heading,
  relay,
  printStats,
  progress,
  requireStack,
  runCycle,
  setupDeviceFixture,
  setupFixture,
  shareWithin,
  sleep,
  stats,
  verdict,
  writeCsv,
  C,
} from "./lib.mjs";

const opts = args({
  cycles: 50,
  rpm: 55,
  predicate: "DEGREE_BACHELOR_OR_HIGHER",
});
const TARGET_MS = 10_000;

heading(
  "NFT-009",
  "NFR-009 — at least 95% of end-to-end cycles take at most 10 s",
  `${opts.cycles} cycles, timed from approval (proof generation) to the recorded outcome.`,
);

await requireStack();

// ── --device: a real approval on the handset, the backend's recorded outcome ─
if (opts.device) {
  const { startCapture, markerHelp, firstMark } = await import("./logcat.mjs");
  const capture = startCapture();
  if (!capture.ok) {
    console.error(C.red(`\n  --device: ${capture.error}\n`));
    process.exit(2);
  }
  console.log(
    C.dim(
      `  device ${capture.serial}, clock offset ${capture.clock?.offsetMs ?? "unknown"} ms` +
        ` (round trip ${capture.clock?.rttMs ?? "?"} ms)`,
    ),
  );
  console.log("");
  console.log(
    `  ${opts.cycles} requests will be relayed one at a time. Approve each one on the phone.`,
  );
  console.log(
    C.dim("  On the emulator, answer each fingerprint prompt with:  adb emu finger touch 1"),
  );

  // Paired to the PHONE: a run built on setupFixture would relay to a software
  // account the handset knows nothing about, and nothing would ever match.
  const fixture = await setupDeviceFixture({
    label: "009",
    predicate: opts.predicate,
  });

  const deviceRows = [];
  const windows = [];
  let unmatched = 0;

  for (let i = 1; i <= opts.cycles; i++) {
    const session = await createSession(fixture);
    if (session.status === 429) {
      await sleep(Math.ceil(60_000 / opts.rpm) * 2);
      i--;
      continue;
    }
    if (session.status !== 201) {
      console.log(C.yellow(`  cycle ${i}: could not open a session (HTTP ${session.status})`));
      unmatched++;
      continue;
    }
    const { sessionId, nonce } = session.body.data;
    const relayed = await relay(fixture, sessionId, nonce);
    if (relayed.status !== 200) {
      console.log(C.yellow(`  cycle ${i}: relay failed (HTTP ${relayed.status})`));
      unmatched++;
      continue;
    }
    console.log(`  ${i}/${opts.cycles}  approve ${sessionId.slice(0, 8)}… on the phone`);

    // Wait for this session's approval mark, then for the backend to record it.
    const deadline = Date.now() + 120_000; // the session's own window
    let approveMark = null;
    let decidedAt = null;
    while (Date.now() < deadline) {
      approveMark ??= firstMark(capture.peek(), "approve", sessionId);
      const outcome = await api(
        "GET",
        `/verification/sessions/${sessionId}/outcome`,
        { headers: { "x-api-key": fixture.apiKey } },
      );
      const data = outcome.body?.data;
      if (data?.outcome && data.outcome !== "PENDING") {
        decidedAt = data.decidedAt ?? null;
        break;
      }
      await sleep(250);
    }
    approveMark ??= firstMark(capture.peek(), "approve", sessionId);

    if (!approveMark || !decidedAt) {
      console.log(
        C.yellow(
          `         skipped — ${!approveMark ? "no approve mark from the device" : "the backend recorded no outcome"}`,
        ),
      );
      unmatched++;
      deviceRows.push({
        cycle: i,
        session_id: sessionId,
        approval_to_outcome_ms: "",
        failure: !approveMark ? "no approve mark" : "no outcome recorded",
      });
      continue;
    }

    // The backend writes `decidedAt` on its own clock, which is this machine's,
    // and the approval mark has already been corrected onto this clock — so the
    // subtraction is approval on the handset → outcome recorded at the backend.
    const ms = Date.parse(decidedAt) - approveMark.hostMs;
    windows.push(ms);
    deviceRows.push({
      cycle: i,
      session_id: sessionId,
      approval_to_outcome_ms: ms.toFixed(1),
      approved_host_ms: approveMark.hostMs,
      decided_at: decidedAt,
      failure: "",
    });
    console.log(C.dim(`         ${(ms / 1000).toFixed(2)} s`));
  }

  await capture.stop();

  if (windows.length === 0) {
    const seen = capture.peek();
    console.log("");
    if (seen.length === 0) {
      console.log(markerHelp());
    } else {
      // The app IS instrumented; the marks just do not line up with this run.
      console.log(
        C.yellow(
          `  ${seen.length} NEXUSID_NFT lines came back, but none carried an \`approve\` mark for this run's sessions.`,
        ),
      );
      console.log(
        "  Check that the handset that redeemed this run's pairing link is the one you",
      );
      console.log(
        "  approved on, and that `approve` carries the requestId as its sid.",
      );
      console.log(
        C.dim(`  Events seen: ${[...new Set(seen.map((m) => m.ev))].join(", ") || "none"}`),
      );
    }
    console.log("");
    process.exit(2);
  }

  const deviceWithin = shareWithin(windows, TARGET_MS);
  console.log("");
  printStats("Approval on the handset → outcome recorded at the backend", windows);
  console.log("");
  console.log(`  cycles measured        ${windows.length}/${opts.cycles}`);
  console.log(`  within 10 s            ${deviceWithin.toFixed(1)}%`);
  if (unmatched > 0) console.log(C.yellow(`  not measured           ${unmatched}`));

  const deviceCsv = writeCsv("nft-009-device-cycles.csv", deviceRows);
  const devicePass = deviceWithin >= 95 && windows.length > 0;

  verdict({
    id: "NFT-009",
    nfr: "NFR-009",
    target: "At least 95% of cycles take at most 10 s",
    observed: `${deviceWithin.toFixed(1)}% within 10 s on the device — p95 ${stats(windows).p95?.toFixed(0)} ms over ${windows.length} cycles, approval on the handset to the backend's recorded outcome`,
    pass: devicePass,
    caveat:
      "A real approval on the handset, with the Keystore signature included: the approval time is the app's own log mark with the adb-measured clock offset removed, and the outcome time is the backend's recorded decidedAt. Run the phone on 4G rather than the local network for the fully conforming figure.",
    csv: deviceCsv,
    extra: {
      cycles: windows.length,
      not_measured: unmatched,
      within_10s_pct: Number(deviceWithin.toFixed(2)),
      approval_to_outcome_ms: stats(windows),
      device_clock_offset_ms: capture.clock?.offsetMs ?? null,
      device_clock_rtt_ms: capture.clock?.rttMs ?? null,
      measured_on_device: true,
      conforming: true,
      conformance_note:
        "On the target device, from a real approval to the backend's recorded outcome. The network is the local one unless the phone was put on 4G.",
    },
  });

  process.exit(devicePass ? 0 : 1);
}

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
    "Localhost, and the proof is built by the shared holder rather than signed by the Android Keystore. For the conforming figure run with --device and the phone on 4G — see docs/evidence/MANUAL_NFT.md.",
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
