// apps/demo-console/mobile.mjs — Android emulator / phone helpers for the Demo Console.
//
// Everything goes through adb with argument arrays (no host shell). Values that end up in
// the device shell (tap coordinates, the pairing link) are validated against strict
// patterns first.

import { execFile, spawn } from "node:child_process";
import { existsSync, openSync, writeFileSync } from "node:fs";
import path from "node:path";

const SDK =
  process.env.ANDROID_HOME ?? path.join(process.env.HOME ?? "", "Android/Sdk");
const ADB = path.join(SDK, "platform-tools/adb");
export const APP_ID = process.env.NEXUSID_APP_ID ?? "com.nexusidmobiletemp";
const EMULATOR_PIN = process.env.EMULATOR_PIN ?? "1234"; // NexusID_Lite lock screen PIN

const SERIAL_RE = /^[\w.:-]{1,64}$/;
// Only NexusID QR links: http(s)://host[:port]/pair#p=<uuid>&c=<token>[&t=SIGN_IN]
const PAIR_LINK_RE =
  /^https?:\/\/[\w.-]+(?::\d{1,5})?\/pair#p=[0-9a-f-]{36}&c=[\w-]{8,128}(?:&t=SIGN_IN)?$/;

export const adbAvailable = () => existsSync(ADB);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fail = (message, status) => Object.assign(new Error(message), { status });

function adb(
  args,
  { timeout = 8000, encoding = "utf8", maxBuffer = 4 * 1024 * 1024 } = {},
) {
  return new Promise((resolve, reject) => {
    execFile(
      ADB,
      args,
      { timeout, encoding, maxBuffer },
      (err, stdout, stderr) => {
        if (err)
          return reject(
            new Error((stderr && String(stderr).trim()) || err.message),
          );
        resolve(stdout);
      },
    );
  });
}

async function devices() {
  const out = await adb(["devices", "-l"], { timeout: 4000 });
  return out
    .split("\n")
    .slice(1)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const [serial, state, ...rest] = l.split(/\s+/);
      const kv = Object.fromEntries(
        rest.map((p) => p.split(":")).filter((p) => p.length === 2),
      );
      return {
        serial,
        state,
        model: kv.model ?? null,
        emulator: serial.startsWith("emulator-"),
      };
    });
}

/** The device actions go to: the first ready emulator, else the first ready phone. */
async function target() {
  const list = (await devices()).filter((d) => d.state === "device");
  const d = list.find((x) => x.emulator) ?? list[0];
  if (!d)
    throw fail("No emulator or phone connected (adb devices is empty)", 409);
  if (!SERIAL_RE.test(d.serial)) throw fail("Unexpected device serial", 500);
  return d;
}

const sh = (d, ...cmd) => adb(["-s", d.serial, "shell", ...cmd]);
const keyguardShowing = async (d) =>
  /isKeyguardShowing=true/.test(
    await sh(d, "dumpsys", "window").catch(() => ""),
  );

/**
 * The emulator's battery reports "not plugged", so "stay awake while charging" never applies
 * and the lock screen sleeps after 10 s. Marking AC power on keeps the screen awake for the demo.
 */
const keepAwake = (d) =>
  d.emulator
    ? sh(d, "dumpsys", "battery", "set", "ac", "1").catch(() => {})
    : null;

async function launch(d) {
  await keepAwake(d);
  const out = await sh(d, "am", "start", "-n", `${APP_ID}/.MainActivity`).catch(
    (e) => `Error: ${e.message}`,
  );
  if (/Error/.test(out)) {
    if (await keyguardShowing(d))
      throw fail("The phone is locked. Press Wake + unlock first.", 409);
    throw fail(`Could not open the app: ${out.trim().split("\n").pop()}`, 502);
  }
}

// Status polling must stay cheap: `dumpsys window` holds the window-manager lock and, polled
// every few seconds on a 2-core emulator, made system_server ANR. So the poll runs only
// `pidof` and `getprop`; package presence and screen size are cached, and the lock state is
// checked only inside actions (unlock / launch).
const cache = new Map(); // serial → { at, appInstalled, width, height }
const CACHE_MS = 30_000;

export async function status() {
  if (!adbAvailable()) return { adb: false, devices: [], device: null, error: `adb not found at ${ADB}` };
  let list;
  try {
    list = await devices();
  } catch (err) {
    return { adb: true, devices: [], device: null, error: err.message };
  }
  const d = list.find((x) => x.state === "device" && x.emulator) ?? list.find((x) => x.state === "device");
  if (!d) return { adb: true, devices: list, device: null };

  let c = cache.get(d.serial);
  if (!c || Date.now() - c.at > CACHE_MS || !c.appInstalled) {
    const [pkgs, size] = await Promise.all([
      sh(d, "pm", "path", APP_ID).catch(() => ""),
      sh(d, "wm", "size").catch(() => ""),
    ]);
    const m = /(\d+)x(\d+)/.exec(size.split("\n").filter(Boolean).pop() ?? "");
    c = { at: Date.now(), appInstalled: /package:/.test(pkgs), width: m ? Number(m[1]) : null, height: m ? Number(m[2]) : null };
    cache.set(d.serial, c);
  }
  const [pid, booted] = await Promise.all([
    sh(d, "pidof", APP_ID).catch(() => ""),
    sh(d, "getprop", "sys.boot_completed").catch(() => ""),
  ]);
  return {
    adb: true,
    devices: list,
    device: {
      serial: d.serial,
      model: d.model,
      emulator: d.emulator,
      booted: booted.trim() === "1",
      appInstalled: c.appInstalled,
      appRunning: Boolean(pid.trim()),
      appPid: pid.trim() || null,
      width: c.width,
      height: c.height,
    },
  };
}

let shotBusy = null;
/** PNG of the device screen. Concurrent callers share one capture. */
export function screenshot() {
  if (!shotBusy) {
    shotBusy = (async () => {
      const d = await target();
      return adb(["-s", d.serial, "exec-out", "screencap", "-p"], {
        encoding: "buffer",
        timeout: 20000, // seconds on a busy emulator
        maxBuffer: 16 * 1024 * 1024,
      });
    })().finally(() => setTimeout(() => (shotBusy = null), 0));
  }
  return shotBusy;
}

const int = (v, max) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 0 || n > max)
    throw fail("Invalid coordinate", 422);
  return String(n);
};

export async function action(body) {
  const d = await target();
  switch (body.action) {
    case "finger": // enrolled finger → the biometric prompt succeeds
    case "finger-wrong": {
      if (!d.emulator)
        throw fail("Fingerprint simulation needs the emulator", 409);
      await adb([
        "-s",
        d.serial,
        "emu",
        "finger",
        "touch",
        body.action === "finger" ? "1" : "2",
      ]);
      return {
        ok: true,
        message:
          body.action === "finger"
            ? "Fingerprint touched (finger 1)"
            : "Wrong finger touched (finger 2)",
      };
    }
    case "unlock": {
      await keepAwake(d);
      if (!(await keyguardShowing(d))) {
        await sh(d, "input", "keyevent", "KEYCODE_WAKEUP").catch(() => {});
        return { ok: true, message: "Phone is awake and unlocked" };
      }
      // Each step tolerates a transient failure (the input service lags right after boot).
      const step = (...cmd) => sh(d, ...cmd).catch(() => {});
      await step("input", "keyevent", "KEYCODE_WAKEUP");
      await sleep(800);
      await step("input", "keyevent", "82"); // MENU opens the PIN pad
      await sleep(1800); // typing before the pad is drawn loses the digits
      await step("input", "text", EMULATOR_PIN);
      await sleep(300);
      await step("input", "keyevent", "KEYCODE_ENTER");
      // The keyguard takes a few seconds to animate away after a correct PIN.
      let still = true;
      for (let i = 0; i < 6 && still; i++) {
        await sleep(1000);
        still = await keyguardShowing(d);
      }
      return {
        ok: !still,
        message: still ? "Still locked. Press Wake + unlock again (the PIN pad is slow right after boot)." : "Phone unlocked",
      };
    }
    case "launch":
      await launch(d);
      return { ok: true, message: "NexusID app opened" };
    case "restart":
      await sh(d, "am", "force-stop", APP_ID);
      await launch(d);
      return { ok: true, message: "NexusID app restarted" };
    case "back":
      await sh(d, "input", "keyevent", "KEYCODE_BACK");
      return { ok: true };
    case "home":
      await sh(d, "input", "keyevent", "KEYCODE_HOME");
      return { ok: true };
    case "tap":
      await sh(d, "input", "tap", int(body.x, 10000), int(body.y, 10000));
      return { ok: true };
    case "swipe-up":
      await sh(d, "input", "swipe", "360", "1000", "360", "400", "250");
      return { ok: true };
    case "type-link": {
      // Types the pairing / sign-in link into the focused field (the app's Scan → Paste code box).
      const link = String(body.text ?? "");
      if (!PAIR_LINK_RE.test(link))
        throw fail("Not a NexusID pairing link", 422);
      // `adb shell` joins its arguments into one device-shell command; the link is single-quoted
      // there, and the pattern above excludes quotes, spaces and shell metacharacters other than & and #.
      await adb(["-s", d.serial, "shell", `input text '${link}'`]);
      return {
        ok: true,
        message: "Link typed into the phone. Tap Pair on the phone.",
      };
    }
    default:
      throw fail("Unknown action", 422);
  }
}

/** Recent logcat lines of the app (or React Native lines when it isn't running). */
export async function logcat(lines = 400) {
  const d = await target();
  const pid = (await sh(d, "pidof", APP_ID).catch(() => ""))
    .trim()
    .split(/\s+/)[0];
  const args = [
    "-s",
    d.serial,
    "logcat",
    "-d",
    "-v",
    "time",
    "-t",
    String(lines),
  ];
  if (pid && /^\d+$/.test(pid)) args.push(`--pid=${pid}`);
  else args.push("-s", "ReactNativeJS:V", "ReactNative:V", "AndroidRuntime:E");
  const out = await adb(args, { timeout: 6000 });
  return out
    .split("\n")
    .filter((l) => l.trim() && !l.startsWith("--------- beginning of"));
}

/**
 * Start the emulator or Metro the way `dev-start.sh --mobile` does: own process group,
 * PGID in .dev-logs/<name>.pid, so `bash dev-stop.sh` stops it.
 */
export function startDetached(name, root) {
  const commands = {
    emulator: "bash apps/mobile/scripts/emulator.sh",
    metro:
      'source "$HOME/.nvm/nvm.sh" && cd apps/mobile && nvm use --silent && npx react-native start',
  };
  if (!commands[name]) throw fail("Unknown service", 422);
  if (
    name === "metro" &&
    !existsSync(path.join(root, "apps/mobile/node_modules/.bin/react-native"))
  ) {
    throw fail(
      "apps/mobile has no dependencies in this checkout. Run: cd apps/mobile && nvm use && npm ci",
      409,
    );
  }
  const logDir = path.join(root, ".dev-logs");
  const out = openSync(path.join(logDir, `${name}.log`), "w");
  // detached: true makes bash a session and process-group leader, so its PID is the PGID.
  const child = spawn("bash", ["-c", commands[name]], {
    cwd: root,
    detached: true,
    stdio: ["ignore", out, out],
  });
  child.unref();
  writeFileSync(path.join(logDir, `${name}.pid`), String(child.pid));
  return { ok: true, message: `${name} starting (log: .dev-logs/${name}.log)` };
}
