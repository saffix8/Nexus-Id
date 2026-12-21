#!/usr/bin/env bash
# NexusID — start the phone side only: Android emulator + Metro + the wallet app.
#
#   bash dev-mobile.sh                 # emulator (cold boot, GPU checked) → unlock → Metro → open NexusID
#   bash dev-mobile.sh --install       # also build + install the APK first (first time, or after native changes)
#   bash dev-mobile.sh --with-stack    # also start the backend/web/issuers (runs dev-start.sh first)
#   bash dev-mobile.sh --check         # only the emulator pre-flight checks, start nothing
#   bash dev-stop.sh                   # stops all of it again (emulator, Metro, everything else)
#
# Details and troubleshooting: docs/MOBILE_DEV.md. Logs: .dev-logs/emulator.log, .dev-logs/metro.log
# Safe to re-run: a running emulator / Metro is reused, never started twice.
set -uo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT"
LOG="$ROOT/.dev-logs"
mkdir -p "$LOG"

APP_ID="com.nexusidmobiletemp"
PIN="${EMULATOR_PIN:-1234}"
ADB="${ANDROID_HOME:-$HOME/Android/Sdk}/platform-tools/adb"
[ -x "$ADB" ] || ADB="$(command -v adb || true)"
[ -n "$ADB" ] || { echo "adb not found. Install Android SDK Platform-Tools (see docs/EMULATOR.md)."; exit 1; }

INSTALL=0; STACK=0; CHECK=0
for a in "$@"; do
  case "$a" in
    --install) INSTALL=1 ;;
    --with-stack) STACK=1 ;;
    --check) CHECK=1 ;;
    -h|--help) sed -n '2,10p' "$0"; exit 0 ;;
    *) echo "Unknown option: $a (try --help)"; exit 1 ;;
  esac
done

green()  { printf '\033[32m%s\033[0m\n' "$*"; }
yellow() { printf '\033[33m%s\033[0m\n' "$*"; }
red()    { printf '\033[31m%s\033[0m\n' "$*"; }
port_busy() { [ -n "$(ss -ltnH "sport = :$1" 2>/dev/null)" ]; }
a() { timeout 15 "$ADB" "$@"; }

if [ "$CHECK" = 1 ]; then exec bash apps/mobile/scripts/emulator.sh --check; fi

if [ "$STACK" = 1 ]; then
  echo "=== 0. Backend, web and issuers ==="
  bash dev-start.sh
fi

echo "=== 1. Emulator ==="
if a devices 2>/dev/null | grep -q '^emulator-.*device$'; then
  yellow "  • emulator already running, reusing it"
elif pgrep -f "emulator/qemu/linux-x86_64/qemu-system" >/dev/null 2>&1; then
  yellow "  • an emulator is still starting, waiting for it"
else
  setsid bash apps/mobile/scripts/emulator.sh >"$LOG/emulator.log" 2>&1 </dev/null &
  echo $! >"$LOG/emulator.pid"
  echo "  • starting (log: .dev-logs/emulator.log); a cold boot takes about a minute"
  sleep 3
  if ! pgrep -f "emulator/qemu/linux-x86_64/qemu-system|emulator/emulator -avd" >/dev/null 2>&1; then
    red "  ✗ the emulator did not start:"; grep -v '^INFO' "$LOG/emulator.log" | tail -6
    exit 1
  fi
fi

booted=0
for ((i = 0; i < 120; i++)); do
  if [ "$(a shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = 1 ]; then booted=1; break; fi
  sleep 2
done
[ "$booted" = 1 ] && green "  ✓ Android booted" || { red "  ✗ no boot after 4 min — see .dev-logs/emulator.log"; exit 1; }

# Wake and unlock (screen lock PIN 1234). Only when the lock screen is really showing, so the PIN is never typed into an app.
a shell input keyevent KEYCODE_WAKEUP >/dev/null 2>&1
sleep 1
if a shell dumpsys window 2>/dev/null | grep -q 'isKeyguardShowing=true'; then
  a shell input swipe 360 1100 360 300 200 >/dev/null 2>&1; sleep 1
  a shell input text "$PIN" >/dev/null 2>&1; a shell input keyevent KEYCODE_ENTER >/dev/null 2>&1
  sleep 2
  green "  ✓ unlocked"
fi

echo "=== 2. Metro (JavaScript bundler, :8081) ==="
if port_busy 8081; then
  yellow "  • Metro already running"
else
  # React Native 0.88 needs Node 22 (apps/mobile/.nvmrc).
  setsid bash -c 'source $HOME/.nvm/nvm.sh && cd apps/mobile && nvm use --silent && npx react-native start' >"$LOG/metro.log" 2>&1 </dev/null &
  echo $! >"$LOG/metro.pid"
  for ((i = 0; i < 60; i++)); do port_busy 8081 && break; sleep 1; done
  port_busy 8081 && green "  ✓ Metro up on :8081" || { red "  ✗ Metro did not start — see .dev-logs/metro.log"; exit 1; }
fi
a reverse tcp:8081 tcp:8081 >/dev/null 2>&1

echo "=== 3. NexusID app ==="
if [ "$INSTALL" = 1 ] || ! a shell pm list packages 2>/dev/null | grep -q "package:$APP_ID$"; then
  echo "  • building and installing the APK (first build takes several minutes)"
  bash apps/mobile/scripts/build-apk.sh install >"$LOG/apk.log" 2>&1 \
    && green "  ✓ installed" \
    || { red "  ✗ build failed — see .dev-logs/apk.log"; exit 1; }
fi
a shell am force-stop "$APP_ID" >/dev/null 2>&1
a shell monkey -p "$APP_ID" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
green "  ✓ NexusID launched"
echo "  The first bundle takes 1–2 minutes ('Bundling …%' on the phone). Later opens are quick."

echo ""
echo "================================================"
echo "  Emulator     $(a devices | grep -o '^emulator-[0-9]*' | head -1)   (fingerprint: adb emu finger touch 1)"
echo "  Metro        http://localhost:8081"
echo "  Backend      $(port_busy 4000 && echo 'running on :4000' || echo 'NOT running — bash dev-start.sh')"
echo "  Logs         .dev-logs/emulator.log  .dev-logs/metro.log"
echo "  Stop all     bash dev-stop.sh"
echo "================================================"
