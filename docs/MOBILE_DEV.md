# Starting and stopping the phone side (emulator + Metro + wallet app)

Two commands cover everything. Run them from the repo root.

```bash
bash dev-mobile.sh      # start the emulator, Metro and the NexusID app
bash dev-stop.sh        # stop everything (emulator, Metro, backend, web, issuers…)
```

## What `dev-mobile.sh` does

1. **Emulator**: starts `NexusID_Lite` through `apps/mobile/scripts/emulator.sh` (cold boot, GPU checked, low priority,
   one emulator only), then waits until Android has booted (about a minute).
2. **Unlocks the phone** with PIN `1234`, only when the lock screen is really showing.
3. **Metro** on `:8081` (the JavaScript bundler). The app is a debug build and downloads its code from Metro every time it
   starts. **Without Metro the app opens to an error or never starts.** Also sets `adb reverse` so the phone can reach it.
4. **NexusID app**: installs it if it is missing, then launches it.

It is safe to run twice: a running emulator or Metro is reused, never started again.

| Command | When |
| ------- | ---- |
| `bash dev-mobile.sh` | normal daily start |
| `bash dev-mobile.sh --install` | first time, or after native changes (builds and installs the APK; several minutes) |
| `bash dev-mobile.sh --with-stack` | also start Postgres, backend, web portal, Meridian sites, issuers and ML (runs `dev-start.sh` first) |
| `bash dev-mobile.sh --check` | only check this machine (KVM, RAM, GPU); starts nothing |

`bash dev-start.sh --mobile` does the same as `--with-stack` and is still available.

## Typical sessions

**Phone work only** (the wallet UI, credentials): `bash dev-mobile.sh`

**Full demo**: `bash dev-start.sh` then `bash dev-mobile.sh`, or just `bash dev-mobile.sh --with-stack`.
The wallet needs the backend (`:4000`) for sign-in, pairing and requests. Use the Demo Console at
<http://localhost:3002> for OTPs, pairing links and live sessions.

## First time on a new machine

1. Read `docs/EMULATOR.md` (hardware, KVM, why it is built this way).
2. `bash apps/mobile/scripts/create-avd.sh` (creates the light phone `NexusID_Lite`).
3. `bash dev-mobile.sh --install`.
4. On the phone: set the screen lock PIN to `1234`, add a fingerprint (the wallet needs it to create its key), and
   whenever it asks for a fingerprint run `adb emu finger touch 1`.

## What `dev-stop.sh` stops

Everything started by `dev-start.sh` and `dev-mobile.sh`: Metro, `adb reverse`, the **emulator** (a clean `adb emu kill`,
then SIGTERM/SIGKILL if it is still alive, including an emulator that was still booting), its resource-capped systemd
scope, and all NexusID services. Postgres keeps running unless you pass `--db`.

## Logs

| File | What |
| ---- | ---- |
| `.dev-logs/emulator.log` | emulator output and the pre-flight ✓/! lines |
| `.dev-logs/metro.log` | bundler output ("Bundling …%") |
| `.dev-logs/apk.log` | APK build, when `--install` ran |
| `adb logcat \| grep -i "ReactNativeJS\|FATAL"` | app errors and crashes |

## Troubleshooting

| Symptom | Fix |
| ------- | --- |
| App opens to a red/white error, or never starts | Metro isn't running: `bash dev-mobile.sh` |
| "Bundling 99%…" for a long time | normal on the very first load (1–2 min); wait |
| Black screen | the phone is asleep or locked: `bash dev-mobile.sh` wakes and unlocks it |
| "emulator already running" refusal | `bash dev-stop.sh`, then start again |
| Laptop lags or freezes | `bash apps/mobile/scripts/emulator.sh --check`, then `docs/EMULATOR.md` §5. Never start the emulator from Android Studio's ▶ |
| Wallet says no credentials / backend errors | the stack isn't up: `bash dev-start.sh` |
