# Running the NexusID wallet on an Android emulator

For teammates who want to run the mobile wallet on their own laptop. Works on Linux with the scripts below;
Windows / macOS notes are at the end. Read §1 first: the emulator can freeze a laptop if it is started the wrong way.

## 1. The three rules (why the scripts exist)

| Rule                                       | Why                                                                                                                                                                                   |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Cold boot only. Never Quick Boot.**      | Quick Boot maps the phone's RAM onto a 2 GB file and rewrites it constantly (~560 MB/s, ~30 % iowait). On this project's laptop that froze the whole machine and forced a hard reset. |
| **Use the GPU, never software rendering.** | If the emulator cannot reach a real GPU it silently renders on the CPU and everything crawls.                                                                                         |
| **One emulator, low priority.**            | The emulator, Gradle, Metro, the backend, 4 issuers and the ML service all compete for the same CPU cores.                                                                            |

`apps/mobile/scripts/emulator.sh` enforces all three. **Always start the emulator with it, not from Android Studio's
Device Manager** (the Device Manager uses Quick Boot and does not set up GPU offload).

## 2. Requirements

- 16 GB RAM recommended (the emulator takes ~2.5 GB; the whole stack ~6 GB). 8 GB works without the emulator.
- 25 GB free disk, CPU with virtualisation (VT-x / AMD-V) switched on in the BIOS.
- Linux: your user in the `kvm` group (`sudo usermod -aG kvm $USER`, then log out and in).
- Android Studio with **Android SDK Command-line Tools**, **Android Emulator**, **Platform-Tools** (SDK Manager).
- Node 22 for the app (`nvm use` inside `apps/mobile`, see `.nvmrc`).

## 3. First-time setup (Linux)

```bash
# 1. Create the light AVD "NexusID_Lite" (Android 14, 2 cores, 2 GB RAM, 720x1280, no audio, cold boot).
bash apps/mobile/scripts/create-avd.sh

# 2. Check this machine: KVM, free RAM, GPU, snapshots. Starts nothing.
bash apps/mobile/scripts/emulator.sh --check

# 3. Start it (about a minute to boot).
bash apps/mobile/scripts/emulator.sh
```

Then build and install the app, and start Metro:

```bash
bash apps/mobile/scripts/build-apk.sh install     # first build is long: do NOT cold-boot the emulator at the same time
cd apps/mobile && nvm use && npm start             # Metro on :8081
```

Or let `bash dev-mobile.sh` do all of this in one go (emulator, unlock, Metro, app). See `docs/MOBILE_DEV.md`.

The app reaches the backend at `http://10.0.2.2:4000/api/v1` (that address is "the host machine" inside the emulator).

### One-time phone setup

The wallet needs a screen lock and a fingerprint to create its key (Android Keystore):

1. Settings → Security → Screen lock → PIN `1234`.
2. Settings → Security → Fingerprint → add one. When it asks for a touch run, in a terminal on the laptop:
   `adb emu finger touch 1`.
3. Whenever the app asks for the fingerprint: `adb emu finger touch 1`. (The Demo Console at :3002 has a button.)

## 4. What `emulator.sh` checks

`--check` prints a ✓ or a warning for each:

- **KVM** is present and usable.
- **No other emulator** is running (`FORCE=1` to override).
- **Free RAM** (refuses under 3 GB).
- **Cold boot** is forced in the AVD config and any stale Quick Boot RAM image is deleted.
- **GPU**: on hybrid laptops (Intel + NVIDIA) it renders on the NVIDIA card through PRIME offload, **after verifying** that
  OpenGL really reports NVIDIA. On Intel/AMD-only machines it uses the host GPU. If the GPU is broken it tells you
  instead of silently going to the CPU.
- At launch it runs the emulator in a low-priority cgroup (CPU weight 40, soft memory cap 4 GB, hard cap 6 GB, `nice`, `ionice`).

Options (environment variables):

| Variable                       | Default        | Meaning                                                         |
| ------------------------------ | -------------- | --------------------------------------------------------------- |
| `GPU`                          | `auto`         | `nvidia`, `host` (Intel/AMD), `software` (slow, last resort)    |
| `AVD`                          | `NexusID_Lite` | which AVD                                                       |
| `FORCE`                        | `0`            | `1` ignores the "already running" and low-memory refusals       |
| `EMU_CPU_WEIGHT`               | `40`           | lower = the desktop wins more often (default CPU weight is 100) |
| `EMU_MEM_HIGH` / `EMU_MEM_MAX` | `4G` / `6G`    | soft / hard memory ceiling                                      |

## 5. If it lags or freezes anyway

Work down this list:

1. `bash apps/mobile/scripts/emulator.sh --check` — any warning is the answer.
2. **Are you sure you started it with the script?** Android Studio's ▶ button starts a Quick Boot emulator without GPU setup.
   Close it (`adb emu kill`) and use the script.
3. **Two emulators?** `pgrep -fa qemu-system` should show one line.
4. **GPU mismatch (hybrid laptops).** `journalctl -b | grep "API mismatch"`: if it says the NVIDIA client and the kernel
   module have different versions, a driver update left mixed versions. Fix it by reinstalling one consistent driver
   (Pop!_OS: `sudo apt install --reinstall system76-driver-nvidia`; or remove the extra `libnvidia-compute-<version>`
   packages that don't match `cat /proc/driver/nvidia/version`), then reboot. The script falls back to the Intel GPU
   meanwhile, which is slower but usable.
5. **Don't boot the emulator while Gradle is compiling** (first native build). Build first, then start the emulator.
6. **Too many things running.** Close browsers' extra tabs, stop services you don't need (`bash dev-stop.sh`), or lower
   `EMU_CPU_WEIGHT`.
7. Last resort: `GPU=software` (works everywhere, very slow) or use a real phone over USB with
   `-PreactNativeArchitectures=arm64-v8a` in the build.

## 6. Windows and macOS

The `.sh` scripts are Linux. Use Android Studio's Device Manager instead, with the same settings:

1. Create a device: **Pixel 4**, system image **API 34 "Google APIs" x86_64** (Apple Silicon: the arm64 image).
2. Under **Show Advanced Settings**: Cores **2**, RAM **2048 MB**, Graphics **Hardware - GLES 2.0 (or "Automatic")**,
   Boot option **Cold boot**, camera back **webcam0**. Resolution 720x1280 keeps it light.
3. Windows: enable virtualisation in the BIOS and the **Windows Hypervisor Platform** feature (Settings → Optional features →
   More Windows features). On a laptop with an NVIDIA GPU, add `emulator.exe` / `qemu-system-x86_64.exe`
   (in `…\Sdk\emulator`) to Settings → System → Display → Graphics → **High performance**.
4. Always use **Cold Boot Now** (Device Manager ⋮ menu) and never tick "Quick Boot". Do not run two emulators.
5. Everything from "One-time phone setup" applies; `adb` is in `…\Sdk\platform-tools`.

## 7. Files

| File                                | Purpose                                                        |
| ----------------------------------- | -------------------------------------------------------------- |
| `apps/mobile/scripts/emulator.sh`   | pre-flight checks + safe launch (Linux)                        |
| `apps/mobile/scripts/create-avd.sh` | creates the `NexusID_Lite` AVD with the light settings (Linux) |
| `apps/mobile/scripts/build-apk.sh`  | builds / installs the debug APK at low priority                |
| `docs/SETUP.md`                     | the full project setup                                         |
