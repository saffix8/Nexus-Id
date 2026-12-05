// NFT-008 (NFR-008) — proof generation time.
//
// SRS Table 6.11: "Time 50 proof generations on the target device, from
// successful authentication to the signed proof."
// Target: at least 95% of generations take at most 2 s.
//
// What this script measures
// -------------------------
// ALG-001 on this machine: selective disclosure, the sd_hash over the
// presentation, and the RS256 key-binding signature with a real RSA-2048 key.
// Both holder implementations are timed, because the phone runs the second one:
//   • packages/sd-jwt/holder   — jose + Node crypto (backend and web)
//   • apps/mobile/src/crypto/holder — pure-JS SHA-256 (@noble/hashes), the
//     Hermes-safe copy the phone actually uses
//
// It does NOT include the Android Keystore signature or the fingerprint prompt,
// which on a handset dominate this number. Treat the result as the software
// floor — the part of the 2 s budget the cryptography spends — and time the
// full path on the device (MANUAL-CHECKLIST.md, NFT-008).
//
// With --device it instead times the real thing: the operator approves requests
// on the handset and the script reads the NEXUSID_NFT marks from the app log,
// so the Keystore signature IS included. See docs/evidence/MANUAL_NFT.md.
//
// Usage: node scripts/nft/nft-008.mjs [--generations=50] [--device]

import crypto from "node:crypto";
import {
  args,
  createSession,
  heading,
  relay,
  setupDeviceFixture,
  sleep,
  printStats,
  progress,
  requireStack,
  setupFixture,
  shareWithin,
  stats,
  verdict,
  writeCsv,
  C,
} from "./lib.mjs";

const opts = args({
  generations: 50,
  predicate: "DEGREE_BACHELOR_OR_HIGHER",
});
const TARGET_MS = 2000;

heading(
  "NFT-008",
  "NFR-008 — at least 95% of proof generations take at most 2 s",
  `${opts.generations} timed ALG-001 runs with a real RSA-2048 device key, in both holder implementations.`,
);

// ── --device: the handset's own proof generations (what NFR-008 specifies) ───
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
  console.log(
    C.dim(
      "  On the emulator, answer each fingerprint prompt with:  adb emu finger touch 1",
    ),
  );

  // This test has to CREATE the requests it times. Waiting for approvals
  // without relaying anything would simply hang, and the proof generations it
  // is timing only happen when the phone has a request to approve.
  const fixture = await setupDeviceFixture({
    label: "008",
    predicate: opts.predicate,
  });

  console.log(
    `  Relaying ${opts.generations} requests one at a time. Approve each on the phone.`,
  );
  console.log("");

  let relayed = 0;
  for (let i = 1; i <= opts.generations; i++) {
    const session = await createSession(fixture);
    if (session.status === 429) {
      await sleep(1200);
      i--;
      continue;
    }
    if (session.status !== 201) {
      console.log(C.yellow(`  request ${i}: session failed (HTTP ${session.status})`));
      continue;
    }
    const { sessionId, nonce } = session.body.data;
    const sent = await relay(fixture, sessionId, nonce);
    if (sent.status !== 200) {
      console.log(C.yellow(`  request ${i}: relay failed (HTTP ${sent.status})`));
      continue;
    }
    relayed++;
    console.log(`  ${i}/${opts.generations}  approve ${sessionId.slice(0, 8)}… on the phone`);

    // Wait for this one to be signed before relaying the next, so the marks
    // stay in step with the requests and one slow approval cannot be blamed on
    // the wrong request.
    const deadline = Date.now() + 120_000;
    let done = false;
    while (Date.now() < deadline) {
      if (capture.peek().some((m) => m.ev === "proof_done" && m.sid === nonce)) {
        done = true;
        break;
      }
      await sleep(400);
    }
    if (!done) {
      console.log(C.yellow("         no proof_done mark for it within the session window"));
    }
  }

  const { marks } = await capture.stop();

  if (marks.length === 0) {
    console.log("");
    console.log(markerHelp());
    console.log("");
    process.exit(2);
  }
  if (!marks.some((m) => m.ev === "proof_done")) {
    console.log("");
    console.log(
      C.yellow(
        `  ${marks.length} NEXUSID_NFT lines came back, but none was a \`proof_done\`.`,
      ),
    );
    console.log(
      C.dim(`  Events seen: ${[...new Set(marks.map((m) => m.ev))].join(", ")}`),
    );
    console.log(
      "  The signing marks are the three this test needs: sign_start, sign_done, proof_done.",
    );
    console.log("");
    process.exit(2);
  }

  // NFR-008 is "from successful authentication to the signed proof".
  // react-native-biometrics fuses authentication and signing in one native
  // call (createSignature), so the prompt cannot be separated from the
  // signature in JS. sign_start → proof_done therefore INCLUDES the time the
  // person spent at the prompt: it is an upper bound on the interval the
  // requirement names, and if the upper bound is inside 2 s the real interval
  // is too. sign_done → proof_done is reported as the lower bound.
  // All three NFR-008 events carry the request's NONCE as their sid, because
  // generateProofForVerification has no requestId in scope — so the join is on
  // the nonce, not the requestId.
  const deviceRows = [];
  const upper = [];
  const lower = [];
  for (const done of marks.filter((m) => m.ev === "proof_done")) {
    const start = firstMark(marks, "sign_start", done.sid);
    const signed = firstMark(marks, "sign_done", done.sid);
    const upperMs = start ? done.hostMs - start.hostMs : null;
    const lowerMs = signed ? done.hostMs - signed.hostMs : null;
    if (upperMs !== null) upper.push(upperMs);
    if (lowerMs !== null) lower.push(lowerMs);
    deviceRows.push({
      sid: done.sid ?? "",
      prompt_to_proof_ms: upperMs === null ? "" : upperMs.toFixed(1),
      signature_to_proof_ms: lowerMs === null ? "" : lowerMs.toFixed(1),
      createsignature_ms: signed?.ms ?? "",
    });
  }

  console.log("");
  printStats("Keystore prompt raised → proof assembled (upper bound)", upper);
  if (lower.length > 0) {
    printStats("Signature returned → proof assembled (lower bound)", lower);
  }

  const deviceWithin = shareWithin(upper, TARGET_MS);
  console.log("");
  console.log(`  generations measured   ${upper.length}`);
  console.log(`  within 2 s             ${deviceWithin.toFixed(1)}%`);

  const deviceCsv = writeCsv("nft-008-device-generations.csv", deviceRows);
  const devicePass = deviceWithin >= 95 && upper.length > 0;

  verdict({
    id: "NFT-008",
    nfr: "NFR-008",
    target: "At least 95% of proof generations take at most 2 s",
    observed: `${deviceWithin.toFixed(1)}% within 2 s on the device — p95 ${stats(upper).p95?.toFixed(0)} ms over ${upper.length} generations, Keystore signing included`,
    pass: devicePass,
    caveat:
      "Measured on the handset with the Keystore signature included. react-native-biometrics fuses authentication and signing in one native call, so the interval reported is the Keystore prompt being raised through to the assembled proof — an UPPER bound that still contains the time the person spent at the prompt. The requirement's own interval is no longer than this.",
    csv: deviceCsv,
    extra: {
      generations: upper.length,
      within_2s_pct: Number(deviceWithin.toFixed(2)),
      prompt_to_proof_ms: stats(upper),
      signature_to_proof_ms: lower.length > 0 ? stats(lower) : null,
      device_clock_offset_ms: capture.clock?.offsetMs ?? null,
      device_clock_rtt_ms: capture.clock?.rttMs ?? null,
      requests_relayed: relayed,
      measured_on_device: true,
      conforming: true,
      conformance_note:
        "On the target device, Keystore signing included. The reported interval is an upper bound because authentication and signing are one native call.",
    },
  });

  process.exit(devicePass ? 0 : 1);
}

await requireStack();
const fixture = await setupFixture({ label: "008" });

const ROOT = new URL("../..", import.meta.url).pathname.replace(/\/$/, "");
const sharedHolder = await import(`${ROOT}/packages/sd-jwt/dist/holder.js`);

// The phone's holder is TypeScript. Compile it in memory with esbuild if it is
// available, so the number comes from the code the handset runs; otherwise the
// run still reports the shared holder and says the phone copy was skipped.
let mobileHolder = null;
let mobileSkipReason = null;
try {
  const esbuild = await import("esbuild");
  const built = await esbuild.build({
    entryPoints: [`${ROOT}/apps/mobile/src/crypto/holder.ts`],
    bundle: true,
    format: "esm",
    platform: "node",
    write: false,
    // Bundle @noble/hashes in too: the module is loaded from a data: URL,
    // which cannot resolve a bare specifier.
    logLevel: "silent",
  });
  const code = built.outputFiles[0].text;
  mobileHolder = await import(
    `data:text/javascript;base64,${Buffer.from(code).toString("base64")}`
  );
} catch (err) {
  const first = String(err.message).split("\n")[0].slice(0, 160);
  mobileSkipReason = /Cannot find package 'esbuild'/.test(err.message)
    ? "esbuild is not installed; run `npm i -D esbuild` to time the phone's holder too"
    : first;
}

const rs256 = (input) =>
  crypto
    .sign("sha256", Buffer.from(input, "utf8"), fixture.device.privateKey)
    .toString("base64");

const rows = [];
const shared = [];
const mobile = [];

for (let i = 1; i <= opts.generations; i++) {
  // A fresh nonce each time, as a real session would give.
  const nonce = crypto.randomBytes(32).toString("base64url");

  const s0 = performance.now();
  await sharedHolder.generateProof({
    credential: fixture.credential,
    requestedFields: [fixture.predicate],
    verifierId: fixture.verifierId,
    nonce,
    userPrivateKey: fixture.device.privateKey,
  });
  const sharedMs = performance.now() - s0;
  shared.push(sharedMs);

  let mobileMs = null;
  if (mobileHolder) {
    const m0 = performance.now();
    await mobileHolder.generateProof({
      credential: fixture.credential,
      requestedFields: [fixture.predicate],
      verifierId: fixture.verifierId,
      nonce,
      sign: async (input) => rs256(input),
    });
    mobileMs = performance.now() - m0;
    mobile.push(mobileMs);
  }

  rows.push({
    generation: i,
    shared_holder_ms: sharedMs.toFixed(2),
    mobile_holder_ms: mobileMs === null ? "" : mobileMs.toFixed(2),
  });
  progress(i, opts.generations, "generated");
}

console.log("");
printStats("packages/sd-jwt holder (jose + Node crypto)", shared);
if (mobile.length > 0) {
  printStats("apps/mobile holder (pure-JS SHA-256, the phone's copy)", mobile);
} else {
  console.log(C.yellow(`  phone holder skipped — ${mobileSkipReason}`));
}

// The phone's copy is the one the requirement is about, when it is available.
const primary = mobile.length > 0 ? mobile : shared;
const primaryName =
  mobile.length > 0 ? "apps/mobile holder" : "packages/sd-jwt holder";
const within = shareWithin(primary, TARGET_MS);

console.log("");
console.log(`  within 2 s             ${within.toFixed(1)}% (${primaryName})`);

const csv = writeCsv("nft-008-generations.csv", rows);

const pass = within >= 95;

const _ = verdict({
  id: "NFT-008",
  nfr: "NFR-008",
  target: "At least 95% of proof generations take at most 2 s",
  observed: `${within.toFixed(1)}% within 2 s — ${primaryName} p95 ${stats(primary).p95?.toFixed(1)} ms over ${primary.length} generations`,
  pass,
  caveat:
    "Cryptography only, on this machine. The Android Keystore signature and the fingerprint prompt are NOT included and dominate the figure on a handset. This is the software floor; for the conforming figure run with --device, or follow docs/evidence/MANUAL_NFT.md.",
  csv,
  extra: {
    generations: opts.generations,
    within_2s_pct: Number(within.toFixed(2)),
    shared_holder_ms: stats(shared),
    mobile_holder_ms: mobile.length > 0 ? stats(mobile) : null,
    mobile_holder_skipped: mobileSkipReason,
    conforming: false,
    conformance_note:
      "NFR-008 is 'on the target device, from successful authentication to the signed proof'. This run excludes Keystore signing and the biometric prompt. Indicative only.",
  },
});

process.exit(pass ? 0 : 1);
