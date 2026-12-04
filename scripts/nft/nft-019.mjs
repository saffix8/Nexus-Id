// NFT-019 (NFR-019) — per-Service-Provider rate limit.
//
// SRS Table 6.11: "Send a burst of 120 requests in one minute with one Service
// Provider API key." Target: the first 60 requests are accepted and the rest
// are rejected.
//
// This is the one timed non-functional target that is fully conforming on this
// machine: NFR-019 names no device and no network condition, only a burst
// against one API key. The limiter is an in-memory sliding log keyed by the
// verifier the key resolved to, so a second provider is used to show one
// provider at its limit does not block another.
//
// Usage: node scripts/nft/nft-019.mjs [--requests=120] [--limit=60]

import {
  args,
  createSession,
  heading,
  printStats,
  progress,
  requireStack,
  setupFixture,
  stats,
  verdict,
  writeCsv,
  C,
} from "./lib.mjs";

const opts = args({ requests: 120, limit: 60 });

heading(
  "NFT-019",
  `NFR-019 — the first ${opts.limit} requests in a minute are accepted, the rest rejected`,
  `A burst of ${opts.requests} session creations with one API key, inside one 60 s window.`,
);

await requireStack();
const fixture = await setupFixture({ label: "019" });
const other = await setupFixture({ label: "019b" });

const rows = [];
const started = Date.now();
let accepted = 0;
let rejected = 0;
let unexpected = 0;
let firstRejectionAt = null;
const latencies = [];

for (let i = 1; i <= opts.requests; i++) {
  const t0 = performance.now();
  const res = await createSession(fixture);
  const latency = performance.now() - t0;
  latencies.push(latency);

  if (res.status === 201) {
    accepted++;
  } else if (res.status === 429) {
    rejected++;
    if (firstRejectionAt === null) firstRejectionAt = i;
  } else {
    unexpected++;
  }

  rows.push({
    request: i,
    status: res.status,
    outcome:
      res.status === 201
        ? "accepted"
        : res.status === 429
          ? "rejected"
          : "unexpected",
    latency_ms: latency.toFixed(1),
    ratelimit_limit: res.headers.get("x-ratelimit-limit") ?? "",
    ratelimit_remaining: res.headers.get("x-ratelimit-remaining") ?? "",
    retry_after_s: res.headers.get("retry-after") ?? "",
    elapsed_ms: Date.now() - started,
  });

  progress(i, opts.requests, `${accepted} accepted, ${rejected} rejected`);
}

const elapsedMs = Date.now() - started;
const withinOneMinute = elapsedMs <= 60_000;

// One provider at its limit must not block another (the key is per verifier).
const otherRes = await createSession(other);
const otherUnaffected = otherRes.status === 201;

// An unknown key is refused before the limiter counts anything.
const unknownKey = await createSession({
  ...fixture,
  apiKey: "nxk_not-a-real-key",
});

console.log("");
printStats("Session create latency during the burst", latencies);
console.log("");
console.log(
  `  burst duration         ${(elapsedMs / 1000).toFixed(1)} s ${withinOneMinute ? "" : C.yellow("(over 60 s — the window slid)")}`,
);
console.log(`  accepted               ${accepted}`);
console.log(`  rejected with 429      ${rejected}`);
console.log(`  first rejection at     request ${firstRejectionAt ?? "—"}`);
console.log(
  `  Retry-After present    ${rows.some((r) => r.retry_after_s) ? "yes" : C.yellow("no")}`,
);
console.log(
  `  other provider         ${otherUnaffected ? "unaffected (201)" : C.yellow(`affected (${otherRes.status})`)}`,
);
console.log(
  `  unknown key            HTTP ${unknownKey.status} ${unknownKey.status === 401 ? C.dim("(refused before the limiter)") : C.yellow("(expected 401)")}`,
);
if (unexpected > 0)
  console.log(C.yellow(`  unexpected statuses    ${unexpected}`));

const csv = writeCsv("nft-019-burst.csv", rows);

const pass =
  accepted === opts.limit &&
  rejected === opts.requests - opts.limit &&
  firstRejectionAt === opts.limit + 1 &&
  unexpected === 0 &&
  withinOneMinute &&
  otherUnaffected &&
  unknownKey.status === 401 &&
  rows.some((r) => r.retry_after_s);

const _ = verdict({
  id: "NFT-019",
  nfr: "NFR-019",
  target: `The first ${opts.limit} of ${opts.requests} requests in one minute are accepted, the rest rejected`,
  observed: `${accepted} accepted, ${rejected} rejected with 429; first rejection at request ${firstRejectionAt ?? "—"}, in ${(elapsedMs / 1000).toFixed(1)} s`,
  pass,
  csv,
  extra: {
    requests: opts.requests,
    limit: opts.limit,
    accepted,
    rejected,
    unexpected,
    first_rejection_at: firstRejectionAt,
    burst_duration_ms: elapsedMs,
    within_one_minute: withinOneMinute,
    retry_after_sent: rows.some((r) => r.retry_after_s),
    other_provider_unaffected: otherUnaffected,
    unknown_key_status: unknownKey.status,
    latency_ms: stats(latencies),
    conforming: true,
    conformance_note:
      "NFR-019 names no device and no network condition, so this run is in the specified environment.",
  },
});

process.exit(pass ? 0 : 1);
