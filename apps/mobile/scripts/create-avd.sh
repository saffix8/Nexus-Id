#!/usr/bin/env bash
# Create the light NexusID_Lite emulator (Android 14, 2 cores, 2 GB, 720x1280) on this machine.
#   bash apps/mobile/scripts/create-avd.sh
# Safe to re-run: an existing AVD is left alone (delete it in Android Studio's Device Manager first
# if you really want a fresh one). See docs/EMULATOR.md.
set -euo pipefail

AVD="${AVD:-NexusID_Lite}"
IMAGE="system-images;android-34;google_apis;x86_64"

for d in "${ANDROID_HOME:-}" "$HOME/Android/Sdk" "$HOME/Library/Android/sdk"; do
  [ -n "$d" ] && [ -d "$d/cmdline-tools" ] && { ANDROID_HOME="$d"; break; }
done
[ -d "${ANDROID_HOME:-/nonexistent}/cmdline-tools" ] || {
  echo "✗ Android SDK command-line tools not found. In Android Studio: Settings → Android SDK → SDK Tools →" >&2
  echo "  tick 'Android SDK Command-line Tools (latest)' and 'Android Emulator', Apply, then re-run." >&2
  exit 1
}
export ANDROID_HOME ANDROID_SDK_ROOT="$ANDROID_HOME"
CT="$ANDROID_HOME/cmdline-tools/latest/bin"
[ -x "$CT/avdmanager" ] || CT="$(ls -d "$ANDROID_HOME"/cmdline-tools/*/bin | head -1)"

# avdmanager needs a JDK: use JAVA_HOME, else Android Studio's bundled one.
if [ -z "${JAVA_HOME:-}" ]; then
  for j in "$HOME/.local/share/flatpak/app/com.google.AndroidStudio/current/active/files/extra/jbr" \
           /opt/android-studio/jbr "$HOME/android-studio/jbr" /usr/lib/jvm/default-java; do
    [ -x "$j/bin/java" ] && { export JAVA_HOME="$j"; break; }
  done
fi
export PATH="${JAVA_HOME:+$JAVA_HOME/bin:}$CT:$PATH"
command -v java >/dev/null || { echo "✗ No JDK found. Set JAVA_HOME (Android Studio's jbr folder works)." >&2; exit 1; }

if [ -z "${ANDROID_AVD_HOME:-}" ]; then
  if [ -d "$HOME/.var/app/com.google.AndroidStudio/config/.android/avd" ]; then
    ANDROID_AVD_HOME="$HOME/.var/app/com.google.AndroidStudio/config/.android/avd"
  else
    ANDROID_AVD_HOME="$HOME/.android/avd"
  fi
fi
export ANDROID_AVD_HOME
mkdir -p "$ANDROID_AVD_HOME"

if [ -d "$ANDROID_AVD_HOME/$AVD.avd" ]; then
  echo "✓ $AVD already exists in $ANDROID_AVD_HOME (nothing to do)"
  exit 0
fi

if [ ! -d "$ANDROID_HOME/system-images/android-34/google_apis/x86_64" ]; then
  echo "Installing $IMAGE (about 1.5 GB)…"
  yes | sdkmanager --sdk_root="$ANDROID_HOME" "$IMAGE" "emulator" "platform-tools"
fi

echo "Creating $AVD…"
echo no | avdmanager create avd -n "$AVD" -k "$IMAGE" -d pixel_4 >/dev/null
CONFIG="$ANDROID_AVD_HOME/$AVD.avd/config.ini"

set_ini() {
  if grep -q "^$1 *=" "$CONFIG"; then sed -i "s|^$1 *=.*|$1 = $2|" "$CONFIG"; else echo "$1 = $2" >> "$CONFIG"; fi
}
# Light and cold-boot only: see the header of emulator.sh for why.
set_ini hw.cpu.ncore 2
set_ini hw.ramSize 2048
set_ini vm.heapSize 256
set_ini hw.lcd.width 720
set_ini hw.lcd.height 1280
set_ini hw.lcd.density 320
set_ini skin.name 720x1280
set_ini skin.path _no_skin
set_ini showDeviceFrame no
set_ini hw.audioInput no
set_ini hw.audioOutput no
set_ini hw.gpu.enabled yes
set_ini hw.gpu.mode host
set_ini hw.camera.back webcam0
set_ini hw.camera.front none
set_ini disk.dataPartition.size 6G
set_ini sdcard.size "512 MB"
set_ini fastboot.forceColdBoot yes
set_ini fastboot.forceFastBoot no
set_ini fastboot.forceChosenSnapshotBoot no

echo "✓ $AVD created. Next: bash apps/mobile/scripts/emulator.sh --check && bash apps/mobile/scripts/emulator.sh"
