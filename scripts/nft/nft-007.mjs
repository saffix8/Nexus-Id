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
// With --device it also reads the handset's own arrival timestamps from the app
// log (adb logcat), which is the measurement NFR-007 actually specifies. That
// needs the NEXUSID_NFT markers in the app; without them the script says what
// to add and falls back to the figure above.
//
// Usage: node scripts/nft/nft-007.mjs [--requests=50] [--rpm=55] [--device]

import {
  api,
  args,
  heading,
  printStats,
  progress,
  relay,
  requireStack,
  setupDeviceFixture,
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

// --device: the handset's own clock, which is what NFR-007 specifies.
let capture = null;
if (opts.device) {
  const { startCapture } = await import("./logcat.mjs");
  capture = startCapture();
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
  console.log(C.dim("  Approve nothing — this test only needs the requests to arrive."));
}
const TARGET_MS = 3000;

heading(
  "NFT-007",
  "NFR-007 — at least 95% of request notifications arrive within 3 s",
  `${opts.requests} timed relays: relay accepted (API-032) → readable by the device (API-034).`,
);

await requireStack();
// A device run must be paired to the PHONE, or the relays go to a software
// account the handset knows nothing about and no marker can ever match.
const fixture = capture
  ? await setupDeviceFixture({ label: "007", predicate: opts.predicate })
  : await setupFixture({ label: "007" });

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
  const relayHostMs = Date.now();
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
    relay_accepted_host_ms: relayHostMs,
    failure: "",
  });

  progress(i, opts.requests, `${deliveries.length} delivered`);

  const elapsed = Date.now() - startedAt;
  if (i < opts.requests && elapsed < minGapMs) await sleep(minGapMs - elapsed);
}

// ── The device's own arrival times, when --device was asked for ─────────────
let device = null;
if (capture) {
  const { firstMark, markerHelp } = await import("./logcat.mjs");
  const { marks, clock } = await capture.stop();
  if (marks.length === 0) {
    // No marker lines at all: the app does not emit them yet.
    console.log("");
    console.log(markerHelp());
    console.log("");
  } else {
    const samples = [];
    for (const row of rows) {
      if (!row.session_id || !row.relay_accepted_host_ms) continue;
      const mark = firstMark(marks, "arrive", row.session_id);
      if (!mark) continue;
      const ms = mark.hostMs - row.relay_accepted_host_ms;
      row.device_arrive_ms = ms.toFixed(1);
      samples.push(ms);
    }
    if (samples.length === 0) {
      // Markers exist, so the app is instrumented — they just belong to other
      // sessions. Saying "add the markers" here would send the reader in
      // circles.
      console.log("");
      console.log(
        C.yellow(
          `  ${marks.length} ${"NEXUSID_NFT"} lines came back, but none carried a session from this run.`,
        ),
      );
      console.log(
        "  The phone is logging, so check that it is the handset that redeemed this run's",
      );
      console.log(
        "  pairing link, and that `arrive` carries the requestId as its sid.",
      );
      console.log(
        C.dim(`  Events seen: ${[...new Set(marks.map((m) => m.ev))].join(", ") || "none"}`),
      );
      console.log("");
    }
    device = {
      samples,
      within: shareWithin(samples, TARGET_MS),
      clock,
      matched: samples.length,
    };
  }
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

if (device) {
  console.log("");
  printStats("Relay accepted → arrived on the device (handset clock)", device.samples);
  console.log("");
  console.log(`  matched to markers     ${device.matched}/${opts.requests}`);
  console.log(`  within 3 s on device   ${device.within.toFixed(1)}%`);
  console.log(
    C.dim(
      `  device clock offset    ${device.clock?.offsetMs ?? "unknown"} ms (removed from every figure above)`,
    ),
  );
}

const csv = writeCsv("nft-007-deliveries.csv", rows);

// When the device's own timestamps are available they are the measurement
// NFR-007 specifies, so they decide the verdict.
const headline = device && device.matched > 0 ? device.within : within;
const pass = headline >= 95 && failures === 0;

const _ = verdict({
  id: "NFT-007",
  nfr: "NFR-007",
  target: "At least 95% of notifications arrive within 3 s",
  observed:
    device && device.matched > 0
      ? `${device.within.toFixed(1)}% within 3 s on the handset clock (p95 ${stats(device.samples).p95?.toFixed(0)} ms over ${device.matched} relays); backend hops ${within.toFixed(1)}% within 3 s`
      : `${within.toFixed(1)}% within 3 s (p95 ${stats(deliveries).p95?.toFixed(0)} ms over ${deliveries.length} relays)`,
  pass,
  caveat:
    device && device.matched > 0
      ? "Measured against the handset's own clock, with the adb-measured clock offset removed. FCM is not configured in this deployment, so delivery is the 3 s poll of API-034 — a 3 s poll against a 3 s target is a tight margin, and the panel will ask about it."
      : "Backend hops only, on localhost: relay accepted → readable by the device (API-034), which is this deployment's delivery path because FCM is not configured. The handset-clock measurement over 4G still needs the physical device — see docs/evidence/MANUAL_NFT.md.",
  csv,
  extra: {
    requests: opts.requests,
    delivered: deliveries.length,
    failures,
    push_dispatched: pushDispatched,
    within_3s_pct: Number(within.toFixed(2)),
    delivery_ms: stats(deliveries),
    device_measured: device ? true : false,
    device_within_3s_pct: device ? Number(device.within.toFixed(2)) : null,
    device_arrive_ms: device ? stats(device.samples) : null,
    device_clock_offset_ms: device?.clock?.offsetMs ?? null,
    device_marks_matched: device?.matched ?? null,
    conforming: false,
    conformance_note: device
      ? "The device's own arrival timestamps, clock-corrected. Still on the local network rather than 4G, and delivery is the API-034 poll because FCM is not configured."
      : "NFR-007 specifies 4G and the device's own timestamp; this run is localhost and the backend's. Indicative only.",
  },
});

process.exit(pass ? 0 : 1);
