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
// Usage: node scripts/nft/nft-008.mjs [--generations=50]

import crypto from "node:crypto";
import {
  args,
  heading,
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

const opts = args({ generations: 50 });
const TARGET_MS = 2000;

heading(
  "NFT-008",
  "NFR-008 — at least 95% of proof generations take at most 2 s",
  `${opts.generations} timed ALG-001 runs with a real RSA-2048 device key, in both holder implementations.`,
);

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
    "Cryptography only, on this machine. The Android Keystore signature and the fingerprint prompt are NOT included and dominate the figure on a handset. This is the software floor; time the full path on the device — see MANUAL-CHECKLIST.md.",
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
