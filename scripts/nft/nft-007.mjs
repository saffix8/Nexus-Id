// NFT-007 (NFR-007) — verification request delivery time.
//
// SRS Table 6.11: "Relay 50 timed requests over 4G. Compare backend and device
// timestamps." Target: at least 95% of notifications arrive within 3 s.
//
// What this script can and cannot measure
// ---------------------------------------
// It measures the two hops the backend owns, end to end over real HTTP:
//   relay accepted (API-032)  →  the request is readable by the device (API-034)
// In this deployment that IS the delivery path: FCM needs a Firebase project
// (`google-services.json`) which the demonstration does not have, so the phone
// learns about a request by polling GET /verification/pending every 3 s
// (see the Phase 6 entry in docs/STATUS.md).
//
// It cannot measure the last hop on a real phone over 4G — the handset's clock
// against the backend's. That needs the device and is listed in the manual
// checklist (docs/evidence/nft/MANUAL-CHECKLIST.md).
//
// Usage: node scripts/nft/nft-007.mjs [--requests=50] [--rpm=55]

import {
  api,
  args,
  heading,
  printStats,
  progress,
  relay,
  requireStack,
  setupFixture,
  shareWithin,
  sleep,
  createSession,
  stats,
  verdict,
  writeCsv,
  C,
} from "./lib.mjs";

const opts = args({ requests: 50, rpm: 55 });
const TARGET_MS = 3000;

heading(
  "NFT-007",
  "NFR-007 — at least 95% of request notifications arrive within 3 s",
  `${opts.requests} timed relays: relay accepted (API-032) → readable by the device (API-034).`,
);

await requireStack();
const fixture = await setupFixture({ label: "007" });

const minGapMs = Math.ceil(60_000 / opts.rpm);
const rows = [];
const deliveries = [];
let pushDispatched = 0;
let failures = 0;

for (let i = 1; i <= opts.requests; i++) {
  const startedAt = Date.now();

  const session = await createSession(fixture);
  if (session.status === 429) {
    await sleep(minGapMs * 2);
    i--;
    continue;
  }
  if (session.status !== 201) {
    failures++;
    rows.push({
      request: i,
      delivery_ms: "",
      failure: `session ${session.status}`,
    });
    continue;
  }
  const { sessionId, nonce } = session.body.data;

  const t0 = performance.now();
  const relayed = await relay(fixture, sessionId, nonce);
  const relayAccepted = performance.now();
  if (relayed.status !== 200) {
    failures++;
    rows.push({
      request: i,
      delivery_ms: "",
      failure: `relay ${relayed.status}`,
    });
    continue;
  }
  if (relayed.body.data.notification_sent) pushDispatched++;

  // The device's read: the request must be in its pending list.
  let readableAt = null;
  for (let attempt = 0; attempt < 40; attempt++) {
    const pending = await api("GET", "/verification/pending", {
      headers: { authorization: `Bearer ${fixture.deviceToken}` },
    });
    const found = (pending.body?.data ?? []).some(
      (p) => p.requestId === sessionId,
    );
    if (found) {
      readableAt = performance.now();
      break;
    }
    await sleep(25);
  }

  if (readableAt === null) {
    failures++;
    rows.push({
      request: i,
      delivery_ms: "",
      failure: "never appeared in API-034",
    });
    continue;
  }

  const deliveryMs = readableAt - t0;
  deliveries.push(deliveryMs);
  rows.push({
    request: i,
    session_id: sessionId,
    delivery_ms: deliveryMs.toFixed(1),
    relay_ms: (relayAccepted - t0).toFixed(1),
    push_dispatched: relayed.body.data.notification_sent ? 1 : 0,
    failure: "",
  });

  progress(i, opts.requests, `${deliveries.length} delivered`);

  const elapsed = Date.now() - startedAt;
  if (i < opts.requests && elapsed < minGapMs) await sleep(minGapMs - elapsed);
}

const within = shareWithin(deliveries, TARGET_MS);

console.log("");
printStats("Relay accepted → readable by the device", deliveries);
console.log("");
console.log(`  delivered              ${deliveries.length}/${opts.requests}`);
console.log(`  within 3 s             ${within.toFixed(1)}%`);
console.log(
  `  push dispatched        ${pushDispatched}/${opts.requests} ${C.dim(
    pushDispatched === 0
      ? "(no Firebase project in this deployment — the phone polls API-034 instead)"
      : "",
  )}`,
);
if (failures > 0) console.log(C.yellow(`  failures               ${failures}`));

const csv = writeCsv("nft-007-deliveries.csv", rows);

const pass = within >= 95 && failures === 0;

const _ = verdict({
  id: "NFT-007",
  nfr: "NFR-007",
  target: "At least 95% of notifications arrive within 3 s",
  observed: `${within.toFixed(1)}% within 3 s (p95 ${stats(deliveries).p95?.toFixed(0)} ms over ${deliveries.length} relays)`,
  pass,
  caveat:
    "Backend hops only, on localhost: relay accepted → readable by the device (API-034), which is this deployment's delivery path because FCM is not configured. The handset-clock measurement over 4G still needs the physical device — see MANUAL-CHECKLIST.md.",
  csv,
  extra: {
    requests: opts.requests,
    delivered: deliveries.length,
    failures,
    push_dispatched: pushDispatched,
    within_3s_pct: Number(within.toFixed(2)),
    delivery_ms: stats(deliveries),
    conforming: false,
    conformance_note:
      "NFR-007 specifies 4G and the device's own timestamp; this run is localhost and the backend's. Indicative only.",
  },
});

process.exit(pass ? 0 : 1);
