// scripts/nft/logcat.mjs
//
// Device-side timings for NFT-007, NFT-008 and NFT-009, read from the app's own
// logs with `adb logcat`.
//
// NFR-007 and NFR-009 are specified against the HANDSET's clock, not the
// backend's, and NFR-008 is specified on the device. The scripts here drive the
// stack from the laptop, so the device's side of each interval has to come from
// the device itself. The app emits one line per event; this module reads those
// lines, converts the device clock to the host clock, and hands back the marks.
//
// The marker is a single line, carrying no claim values (NFR-010):
//
//   NEXUSID_NFT ev=<event> sid=<requestId|nonce> t=<Date.now()>
//
// React Native's console.log lands under the `ReactNativeJS` logcat tag, which
// is what this module filters on.

import { spawn, execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { C } from "./lib.mjs";

export const MARKER = "NEXUSID_NFT";
export const LOGCAT_TAG = "ReactNativeJS";

/** The events the app is expected to emit, and what each one means. */
export const EVENTS = {
  arrive: "the API-034 poll first saw this requestId (NFR-007)",
  approve: "the user approved on the consent sheet (NFR-009)",
  sign_start: "the Keystore prompt was raised (NFR-008)",
  sign_done: "createSignature returned a signature (NFR-008)",
  proof_done: "the proof was assembled and ready to send (NFR-008)",
};

/**
 * `adb` is often not on the PATH on this machine — the SDK lives under
 * ~/Android/Sdk. ADB_PATH overrides, then the PATH, then the usual SDK homes.
 */
function adbBinary() {
  if (process.env.ADB_PATH) return process.env.ADB_PATH;
  const candidates = [
    process.env.ANDROID_HOME,
    process.env.ANDROID_SDK_ROOT,
    join(homedir(), "Android", "Sdk"),
    join(homedir(), "Android", "sdk"),
    "/usr/lib/android-sdk",
  ]
    .filter(Boolean)
    .map((sdk) => join(sdk, "platform-tools", "adb"));

  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  return "adb"; // let the PATH answer, and report ENOENT if it cannot
}

export const ADB = adbBinary();

function adb(cmdArgs, { timeout = 8000 } = {}) {
  return execFileSync(ADB, cmdArgs, {
    encoding: "utf8",
    timeout,
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

/** Is there exactly one usable device, and is adb on the PATH? */
export function deviceReady() {
  let out;
  try {
    out = adb(["devices"]);
  } catch (err) {
    return {
      ok: false,
      error: `adb is not usable at ${ADB} (${err.message.split("\n")[0]}). Set ADB_PATH or ANDROID_HOME.`,
    };
  }
  const devices = out
    .split("\n")
    .slice(1)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => l.split(/\s+/))
    .filter(([, state]) => state === "device");

  if (devices.length === 0) {
    return { ok: false, error: "no device or emulator is attached (`adb devices` is empty)" };
  }
  if (devices.length > 1) {
    return {
      ok: false,
      error: `more than one device is attached (${devices.map((d) => d[0]).join(", ")}); set ANDROID_SERIAL`,
    };
  }
  return { ok: true, serial: devices[0][0] };
}

/**
 * The device clock minus the host clock, in milliseconds.
 *
 * Every cross-machine interval (a relay timed on the laptop against an `arrive`
 * timed on the phone) is wrong by this offset, and on a handset that has not
 * just synced it is not small. It is sampled several times and the sample with
 * the smallest round trip is kept, because that is the one whose midpoint is
 * closest to the true device time.
 */
export function clockOffsetMs({ samples = 7 } = {}) {
  const taken = [];
  for (let i = 0; i < samples; i++) {
    const before = Date.now();
    let deviceMs;
    try {
      deviceMs = Number(adb(["shell", "date", "+%s%3N"]));
    } catch {
      continue;
    }
    const after = Date.now();
    if (!Number.isFinite(deviceMs)) continue;
    const rtt = after - before;
    taken.push({ offset: deviceMs - (before + after) / 2, rtt });
  }
  if (taken.length === 0) return null;
  taken.sort((a, b) => a.rtt - b.rtt);
  return {
    offsetMs: Math.round(taken[0].offset),
    rttMs: taken[0].rtt,
    samples: taken.length,
  };
}

/** Parses the marker lines out of raw `adb logcat -v epoch` output. */
export function parseMarkers(text) {
  const marks = [];
  for (const line of text.split("\n")) {
    if (!line.includes(MARKER)) continue;
    const fields = {};
    for (const [, k, v] of line.matchAll(/\b(ev|sid|t|ms)=([^\s]+)/g)) {
      fields[k] = v;
    }
    if (!fields.ev || !fields.t) continue;
    const t = Number(fields.t);
    if (!Number.isFinite(t)) continue;
    marks.push({
      ev: fields.ev,
      sid: fields.sid ?? null,
      deviceMs: t,
      ms: fields.ms === undefined ? null : Number(fields.ms),
      raw: line.trim(),
    });
  }
  return marks;
}

/**
 * Starts streaming the app's marker lines. Call `stop()` when the run is over
 * to get the parsed marks, the raw capture and the clock offset that was
 * measured at the start.
 */
export function startCapture() {
  const ready = deviceReady();
  if (!ready.ok) return { ok: false, error: ready.error };

  const clock = clockOffsetMs();

  try {
    adb(["logcat", "-c"]);
  } catch {
    /* a full buffer is not fatal; the timestamps still order correctly */
  }

  const child = spawn(ADB, ["logcat", "-v", "epoch", `${LOGCAT_TAG}:V`, "*:S"], {
    stdio: ["ignore", "pipe", "pipe"],
  });
  let raw = "";
  child.stdout.on("data", (d) => (raw += d.toString()));
  child.stderr.on("data", () => {});

  const offset = clock?.offsetMs ?? 0;
  const withHostClock = (marks) => {
    // Convert the device's clock to the host's, so the marks can be compared
    // with times taken on this machine.
    for (const m of marks) m.hostMs = m.deviceMs - offset;
    return marks;
  };

  return {
    ok: true,
    serial: ready.serial,
    clock,
    /** The marks buffered so far, without stopping the capture. */
    peek() {
      return withHostClock(parseMarkers(raw));
    },
    async stop() {
      child.kill("SIGTERM");
      await new Promise((r) => setTimeout(r, 250));
      return { marks: withHostClock(parseMarkers(raw)), raw, clock };
    },
  };
}

/** The first mark of an event for a given session or nonce. */
export function firstMark(marks, ev, sid) {
  return marks.find((m) => m.ev === ev && m.sid === sid) ?? null;
}

/**
 * Printed when `--device` is asked for but the app emits no markers. It names
 * the exact line to add, so the gap is actionable rather than mysterious.
 */
export function markerHelp() {
  return [
    C.yellow(`  No ${MARKER} lines came back from the device.`),
    "",
    "  Device-side timing needs one log line per event in the app. The line is:",
    "",
    C.bold(`    console.log(\`${MARKER} ev=<event> sid=\${id} t=\${Date.now()}\`);`),
    "",
    "  with these events and sites:",
    ...Object.entries(EVENTS).map(([ev, what]) => `    ${ev.padEnd(11)} ${what}`),
    "",
    "  The sites are listed in docs/evidence/MANUAL_NFT.md under “Device markers”.",
    `  React Native's console.log appears under the \`${LOGCAT_TAG}\` logcat tag.`,
    "",
    "  Until the markers are in the app, run without --device for the indicative",
    "  localhost figure.",
  ].join("\n");
}
