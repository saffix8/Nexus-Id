#!/usr/bin/env bash
# Safe, light Android emulator launch for NexusID (Linux). Works on laptops with NVIDIA+Intel
# hybrid graphics, Intel/AMD-only laptops and desktops. See docs/EMULATOR.md.
#
#   bash apps/mobile/scripts/emulator.sh            # start NexusID_Lite
#   bash apps/mobile/scripts/emulator.sh --check    # only run the pre-flight checks, start nothing
#   GPU=auto|nvidia|host|software  bash …           # graphics (default auto)
#   AVD=Other_Avd bash …                            # another AVD
#   FORCE=1 bash …                                  # ignore the "already running" / low-memory refusals
#   EMU_MEM_HIGH=4G EMU_CPU_WEIGHT=40 bash …        # resource cap for the emulator (see below)
#
# Why it is built this way (all of it was learnt the hard way — the emulator froze the whole laptop):
#  1. NO snapshots (-no-snapshot, cold boot only). Quick Boot maps the guest's RAM onto
#     snapshots/default_boot/ram.img and flushes it constantly: ~560 MB/s of writes, ~30 % iowait.
#     Android Studio's Device Manager starts AVDs with Quick Boot, so this script also removes any
#     stale ram.img and forces the AVD config to cold boot. Start the emulator from here, not from
#     Android Studio.
#  2. The GPU is verified before launch. If hybrid graphics are broken (e.g. a driver update left the
#     NVIDIA user-space and kernel module on different versions) the emulator silently falls back to
#     software rendering, which makes the laptop crawl. We detect that and say so instead.
#  3. The emulator runs in its own low-priority cgroup (systemd-run --user --scope) with a CPU weight
#     and a soft memory ceiling, plus nice/ionice, so the desktop stays responsive even when the
#     emulator, Gradle, Metro and the NexusID services all run at once.
#  4. Only one emulator at a time: a second instance doubles the CPU/GPU/RAM load.
set -euo pipefail

CHECK_ONLY=0
[ "${1:-}" = "--check" ] && { CHECK_ONLY=1; shift; }

red()    { printf '\033[31m%s\033[0m\n' "$*" >&2; }
yellow() { printf '\033[33m%s\033[0m\n' "$*" >&2; }
green()  { printf '\033[32m%s\033[0m\n' "$*"; }
die()    { red "✗ $*"; exit 1; }

# ── Locate the SDK and the AVD ───────────────────────────────────────────────────────────────────
for d in "${ANDROID_HOME:-}" "${ANDROID_SDK_ROOT:-}" "$HOME/Android/Sdk" "$HOME/Library/Android/sdk"; do
  [ -n "$d" ] && [ -x "$d/emulator/emulator" ] && { ANDROID_HOME="$d"; break; }
done
[ -x "${ANDROID_HOME:-/nonexistent}/emulator/emulator" ] \
  || die "Android SDK emulator not found. Install 'Android Emulator' in Android Studio's SDK Manager, or set ANDROID_HOME."
export ANDROID_HOME ANDROID_SDK_ROOT="$ANDROID_HOME"

if [ -z "${ANDROID_AVD_HOME:-}" ]; then
  # Android Studio installed as a flatpak keeps its AVDs in the flatpak config dir.
  if [ -d "$HOME/.var/app/com.google.AndroidStudio/config/.android/avd" ]; then
    ANDROID_AVD_HOME="$HOME/.var/app/com.google.AndroidStudio/config/.android/avd"
  else
    ANDROID_AVD_HOME="$HOME/.android/avd"
  fi
fi
export ANDROID_AVD_HOME
AVD="${AVD:-NexusID_Lite}"
AVD_DIR="$ANDROID_AVD_HOME/$AVD.avd"
[ -d "$AVD_DIR" ] || die "AVD '$AVD' not found in $ANDROID_AVD_HOME. Create it with: bash apps/mobile/scripts/create-avd.sh"

# ── Pre-flight: virtualisation ───────────────────────────────────────────────────────────────────
if [ ! -e /dev/kvm ]; then
  die "/dev/kvm is missing: turn on virtualisation (VT-x / AMD-V) in the BIOS. Without KVM the emulator is unusably slow."
elif [ ! -r /dev/kvm ] || [ ! -w /dev/kvm ]; then
  die "No access to /dev/kvm. Run: sudo usermod -aG kvm \$USER   then log out and back in."
fi
green "✓ KVM available"

# ── Pre-flight: only one emulator ────────────────────────────────────────────────────────────────
if pgrep -f "qemu-system-x86_64.*-avd|emulator/qemu/linux-x86_64/qemu-system" >/dev/null 2>&1; then
  if [ "${FORCE:-0}" = 1 ]; then
    yellow "! another emulator is already running (FORCE=1, continuing)"
  else
    die "An emulator is already running. Use it, or close it first (adb emu kill). FORCE=1 overrides."
  fi
else
  green "✓ no other emulator running"
fi

# ── Pre-flight: memory ───────────────────────────────────────────────────────────────────────────
avail_mb=$(awk '/MemAvailable/ {print int($2/1024)}' /proc/meminfo)
if [ "$avail_mb" -lt 3000 ] && [ "${FORCE:-0}" != 1 ]; then
  die "Only ${avail_mb} MB RAM is free; the emulator needs ~2.5 GB. Close something (or FORCE=1)."
elif [ "$avail_mb" -lt 5000 ]; then
  yellow "! only ${avail_mb} MB RAM free — expect it to be tight with the full NexusID stack"
else
  green "✓ ${avail_mb} MB RAM free"
fi

# ── Cold boot only: neutralise Quick Boot (see 1. above) ─────────────────────────────────────────
set_ini() { # file key value
  if grep -q "^$2 *=" "$1" 2>/dev/null; then sed -i "s|^$2 *=.*|$2 = $3|" "$1"; else echo "$2 = $3" >> "$1"; fi
}
CONFIG="$AVD_DIR/config.ini"
if [ -f "$CONFIG" ]; then
  set_ini "$CONFIG" fastboot.forceColdBoot yes
  set_ini "$CONFIG" fastboot.forceFastBoot no
  set_ini "$CONFIG" fastboot.forceChosenSnapshotBoot no
fi
# A leftover Quick Boot RAM image is what freezes the machine when something loads it.
for ram in "$AVD_DIR"/snapshots/*/ram.img; do
  [ -e "$ram" ] || continue
  yellow "! removing stale Quick Boot RAM image ($(du -h --apparent-size "$ram" | cut -f1)): $ram"
  [ "$CHECK_ONLY" = 1 ] || rm -f "$ram"
done
green "✓ cold boot only (no snapshots)"

# ── Graphics ─────────────────────────────────────────────────────────────────────────────────────
gl_vendor() { # prints the OpenGL vendor string for the environment given as KEY=VAL args
  command -v glxinfo >/dev/null 2>&1 || return 0
  env "$@" glxinfo -B 2>/dev/null | sed -n 's/^OpenGL vendor string: *//p' | head -1
}
nvidia_userspace_ok() {
  # Kernel module and user-space libraries must be the same version, or GL silently breaks.
  [ -r /proc/driver/nvidia/version ] || return 1
  local kmod
  kmod=$(sed -n 's/.*Kernel Module *\([0-9][0-9.]*\).*/\1/p' /proc/driver/nvidia/version | head -1)
  [ -n "$kmod" ] && ls /usr/lib/x86_64-linux-gnu/libGLX_nvidia.so."$kmod" >/dev/null 2>&1
}

GPU="${GPU:-auto}"
GPU_ARG="host"
if [ "$GPU" = software ]; then
  GPU_ARG="swiftshader_indirect"
  yellow "! GPU=software: CPU rendering, this will be slow"
else
  if [ "$GPU" = auto ]; then
    if nvidia_userspace_ok; then GPU=nvidia; else GPU=host; fi
  fi
  if [ "$GPU" = nvidia ]; then
    # PRIME render offload: draw on the NVIDIA card while the desktop stays on the Intel iGPU.
    export __NV_PRIME_RENDER_OFFLOAD=1 __GLX_VENDOR_LIBRARY_NAME=nvidia __VK_LAYER_NV_optimus=NVIDIA_only
    [ -r /usr/share/vulkan/icd.d/nvidia_icd.json ] && export VK_ICD_FILENAMES=/usr/share/vulkan/icd.d/nvidia_icd.json
    vendor=$(gl_vendor __NV_PRIME_RENDER_OFFLOAD=1 __GLX_VENDOR_LIBRARY_NAME=nvidia)
    if [ -n "$vendor" ] && [[ "$vendor" != *NVIDIA* ]]; then
      yellow "! NVIDIA offload is set up but OpenGL reports '$vendor'. The NVIDIA user-space and kernel driver"
      yellow "  probably differ in version (check: journalctl -b | grep 'API mismatch'). Falling back to the iGPU."
      unset __NV_PRIME_RENDER_OFFLOAD __GLX_VENDOR_LIBRARY_NAME __VK_LAYER_NV_optimus VK_ICD_FILENAMES
      GPU=host
    else
      green "✓ rendering on the NVIDIA GPU (PRIME offload)"
    fi
  fi
  if [ "$GPU" = host ]; then
    vendor=$(gl_vendor)
    case "$vendor" in
      *llvmpipe*|*Mesa/X.org*|"") [ -n "$vendor" ] && yellow "! OpenGL vendor is '$vendor' (software?). The emulator will be slow." ;;
    esac
    green "✓ rendering on the host GPU (${vendor:-unknown vendor})"
  fi
fi

if [ "$CHECK_ONLY" = 1 ]; then
  green "Pre-flight finished: would start '$AVD' with -gpu $GPU_ARG"
  exit 0
fi

# ── Launch at low priority, in a capped cgroup ───────────────────────────────────────────────────
EMU=("$ANDROID_HOME/emulator/emulator" -avd "$AVD"
  -gpu "$GPU_ARG"
  -no-boot-anim -no-audio -no-snapshot
  -netdelay none -netspeed full
  "$@")

PRIORITY=(nice -n "${EMU_NICE:-10}")
command -v ionice >/dev/null 2>&1 && PRIORITY+=(ionice -c3)

if command -v systemd-run >/dev/null 2>&1 && systemd-run --user --scope -q true >/dev/null 2>&1; then
  # CPUWeight 100 is the default; 40 makes the emulator yield to the desktop under contention.
  # MemoryHigh is a soft ceiling (throttles, never kills); MemoryMax is the hard one.
  exec systemd-run --user --scope -q --unit="nexusid-emulator-$$" \
    -p CPUWeight="${EMU_CPU_WEIGHT:-40}" \
    -p MemoryHigh="${EMU_MEM_HIGH:-4G}" -p MemoryMax="${EMU_MEM_MAX:-6G}" \
    "${PRIORITY[@]}" "${EMU[@]}"
fi
yellow "! systemd-run not available: running with nice/ionice only"
exec "${PRIORITY[@]}" "${EMU[@]}"
