# NexusID — Setup Guide (fresh machine → running demo)

> For teammates and evaluators setting NexusID up on a new computer.
> Follow the sections in order. Time: **~45 min** for web + backend, **+60 min** for the Android app (mostly downloads).
> If you only need to see the system work, do §1–§10 (web + backend + extension) and skip the mobile app.
>
> Short version on Ubuntu / WSL / macOS: install Docker, clone, then `bash scripts/bootstrap.sh` → `bash scripts/doctor.sh` → `bash dev-start.sh`.

---

## 0. What you are setting up

| Part                  | Folder                                                                          | Port       | Needs                                                |
| --------------------- | ------------------------------------------------------------------------------- | ---------- | ---------------------------------------------------- |
| PostgreSQL 16         | Docker container `nexusid-postgres` (compose service `postgres`)                | 5432       | Docker                                               |
| Backend API           | `services/backend`                                                              | 4000       | Node 20, Prisma                                      |
| NADRA issuer          | `services/issuers/nadra`                                                        | 4001       | Node 20                                              |
| HEC issuer            | `services/issuers/hec`                                                          | 4002       | Node 20                                              |
| Air University issuer | `services/issuers/air-university`                                               | 4003       | Node 20                                              |
| LinkedIn issuer       | `services/issuers/linkedin`                                                     | 4004       | Node 20 (sandbox by default, no LinkedIn app needed) |
| ML service            | `services/ml` (Flask, `app.py`)                                                 | 5001       | Python 3.11 or 3.12                                  |
| Web portal            | `apps/web` (Next.js 14)                                                         | 3000       | Node 20                                              |
| Meridian demo sites   | `apps/demo-shop` (Vite, 6 scenario pages)                                       | 3001       | Node 20                                              |
| Chrome extension      | `apps/extension` (MV3, built into `apps/extension/dist`)                        | —          | Google Chrome                                        |
| Android wallet        | `apps/mobile` (React Native 0.88, **standalone install, not an npm workspace**) | Metro 8081 | **Node 22**, JDK 17 or 21, Android SDK 37            |

Redis appears in `infra/docker-compose.yml` but nothing uses it. You don't need to start it.

---

## 1. Operating system

| OS                                    | Recommended setup                                                                         |
| ------------------------------------- | ----------------------------------------------------------------------------------------- |
| **Ubuntu 22.04 / 24.04** (or Pop!_OS) | Works as is. This is what the project is developed on                                     |
| **Windows 10/11**                     | Use **WSL2 with Ubuntu 22.04** for everything except Android Studio and Chrome (see §1.1) |
| **macOS (Apple Silicon or Intel)**    | Works. Use Homebrew instead of apt in §2                                                  |

Minimum hardware: 16 GB RAM (8 GB works without the Android emulator), 25 GB free disk.

### 1.1 Windows only: WSL2

PowerShell as Administrator:

```powershell
wsl --install -d Ubuntu-22.04
```

Restart, open "Ubuntu" from the Start menu, create a user. **Clone and run the repo inside WSL** (`~/...`), not under `/mnt/c/...` (that path is 5–10× slower and breaks file watching).
Install **Docker Desktop for Windows** and enable _Settings → Resources → WSL integration → Ubuntu-22.04_.
Install **Android Studio and Chrome on Windows** (not in WSL). For the mobile app, see §11.6.

---

## 2. Install the tools

You can do this by hand (below) or run `bash scripts/bootstrap.sh` after cloning (§3). It does the same steps on Ubuntu/WSL/macOS.

### 2.1 Base packages (Ubuntu / WSL)

```bash
sudo apt update
sudo apt install -y git curl wget unzip build-essential ca-certificates gnupg lsb-release \
  python3 python3-venv python3-pip jq openssl
```

Python 3.11 or 3.12 both work (the ML venv here runs 3.12.3, the Ubuntu 24.04 default). On 22.04 the default `python3` is 3.10. Add 3.11 with
`sudo add-apt-repository ppa:deadsnakes/ppa && sudo apt install python3.11 python3.11-venv`.

macOS: `xcode-select --install`, then install [Homebrew](https://brew.sh) and run `brew install git jq python@3.12 watchman`.

### 2.2 Node.js (through nvm, never through apt)

The repo pins **Node 20** in `.nvmrc` (root `package.json` engines: `>=20.0.0 <21`). The mobile app pins **Node 22** in `apps/mobile/.nvmrc`, because React Native 0.88 needs it.

```bash
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.1/install.sh | bash
source ~/.bashrc            # or ~/.zshrc on macOS
nvm install 20              # from .nvmrc
nvm install 22              # only for apps/mobile
nvm alias default 20
node -v                     # should print v20.x
npm -v                      # 10.x
```

`cd` into the repo and run `nvm use` (reads `.nvmrc`). In `apps/mobile`, `nvm use` switches to 22. Don't use a system Node from apt.

### 2.3 Docker

Ubuntu (native, not WSL):

```bash
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER
newgrp docker               # or log out and back in
docker run --rm hello-world
docker compose version      # must print v2.x or newer
```

Windows (WSL) and macOS: install **Docker Desktop**, start it, then check `docker compose version` in the terminal.

### 2.4 Google Chrome (for the extension)

Ubuntu:

```bash
wget https://dl.google.com/linux/direct/google-chrome-stable_current_amd64.deb
sudo apt install -y ./google-chrome-stable_current_amd64.deb
```

The Flatpak (`com.google.Chrome`) or Chromium also work. Windows/macOS: download from google.com/chrome.

### 2.5 Android toolchain (only for the mobile app)

Values from `apps/mobile/android/build.gradle`: `compileSdkVersion = 37`, `targetSdkVersion = 36`, `minSdkVersion = 24` (Android 7.0),
`buildToolsVersion = "37.0.0"`, `ndkVersion = "27.1.12297006"`. Gradle wrapper 9.4.1, Kotlin 2.2.0.

1. **JDK 17 or 21.** Android Studio's bundled JBR 21 is fine. This machine builds with it.
   ```bash
   sudo apt install -y openjdk-17-jdk
   java -version           # 17 or 21
   ```
   macOS: `brew install --cask zulu@17`. Windows: Android Studio's bundled JDK is fine.
2. **Android Studio** (developer.android.com/studio). On first launch choose _Standard_. Then _More Actions → SDK Manager_:
   - SDK Platforms: **Android API 37** (compileSdk 37)
   - SDK Tools (tick _Show Package Details_): **Android SDK Build-Tools 37.0.0**, **Android SDK Platform-Tools**,
     **Android SDK Command-line Tools (latest)**, **NDK (Side by side) 27.1.12297006**, **CMake 3.22.1**, **Android Emulator**
3. Environment variables (add to `~/.bashrc` or `~/.zshrc`):
   ```bash
   export ANDROID_HOME=$HOME/Android/Sdk          # macOS: $HOME/Library/Android/sdk
   export PATH=$PATH:$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator
   export JAVA_HOME=/usr/lib/jvm/java-17-openjdk-amd64   # macOS: $(/usr/libexec/java_home -v 17)
   # Android Studio installed as a Flatpak? Use its JBR instead:
   # export JAVA_HOME=$HOME/.local/share/flatpak/app/com.google.AndroidStudio/current/active/files/extra/jbr
   ```
   Then `source ~/.bashrc && adb version`.
4. **Device.** Either:
   - **Emulator** (what `bash dev-start.sh --mobile` uses): AVD named `NexusID_Lite`, API 34 Google APIs x86_64, 2 cores, 2 GB RAM, cold boot only.
     Set a screen lock and enrol a fingerprint (_Settings → Security_), then touch it with `adb emu finger touch 1`.
     The app needs a fingerprint before it can create its Keystore key.
   - **Android phone** (Android 7.0+, with a fingerprint sensor): _Settings → About phone → tap Build number 7 times_, then
     _Developer options → USB debugging ON_. Connect over USB and accept the prompt. `adb devices` should list it.

### 2.6 Optional

```bash
# GitHub CLI
sudo apt install -y gh && gh auth login
# Claude Code (if you develop with it)
npm i -g @anthropic-ai/claude-code
```

---

## 3. Get the code

```bash
cd ~
git clone https://github.com/saffix8/Nexus-Id.git nexusid
cd nexusid
nvm use                         # Node 20 from .nvmrc
```

Use **`main`**. It holds the current build, including what was shown at the FYP evaluation.

### 3.1 Automatic setup (Ubuntu / WSL / macOS)

```bash
bash scripts/bootstrap.sh       # or: npm run setup   (add --mobile for JDK + Node 22 + apps/mobile deps,
                                #  --no-system to skip apt/brew/nvm/docker installs)
bash scripts/doctor.sh          # or: npm run doctor  → prints ✓ / ! / ✗ per item
```

`bootstrap.sh` does, in order: system packages → Node 20 → Docker check → `npm ci` → `.env` files from every `.env.example`
(empty `*_SECRET` values get random hex, the same value across files) → ML venv + `train.py` → Postgres → `prisma migrate deploy`
→ build `packages/types`, `packages/sd-jwt`, `apps/extension` → `npm run seed:demo` → `npm run keys:generate`.
It is safe to run again.

If doctor ends with `0 failed`, go to §8. Warnings (`!`) are fine: Chrome on WSL, mobile items, `google-services.json`.
If something fails, the manual steps in §4–§7 show what that step does.

---

## 4. Install dependencies

```bash
cd ~/nexusid
npm ci                          # installs every workspace from package-lock.json (Node 20)
```

- Use **`npm ci`**, not `npm install`. It installs the exact locked versions and doesn't change `package-lock.json`.
- Don't run `npm install` inside a single workspace folder. Always run it from the repo root.
- `--legacy-peer-deps` is **not** needed (`npm ci` resolves cleanly). `bootstrap.sh` retries with it only if `npm ci` fails.

Mobile app (separate install, Node 22, only for §11):

```bash
cd apps/mobile && nvm use && npm ci && cd ../..
```

Python (ML service):

```bash
cd services/ml
python3 -m venv .venv            # python3.11 or python3.12
.venv/bin/pip install --upgrade pip
.venv/bin/pip install -r requirements.txt
.venv/bin/python train.py        # creates models/fraud_model.pkl (gitignored, so a fresh clone has none)
cd ../..
```

`requirements.txt` pins: flask 3.0.3, scikit-learn 1.5.1, pandas 2.2.2, numpy 1.26.4, joblib 1.4.2, python-dotenv 1.0.1,
psycopg2-binary 2.9.9, gunicorn 22.0.0.

---

## 5. Secrets and environment files

**No secrets are in git.** Every service that reads env vars has an `.env.example` with safe local defaults and a comment per variable.

```bash
for f in $(git ls-files | grep -E '(^|/)\.env(\.[a-z]+)?\.example$'); do
  t="${f%.example}"; [ -f "$t" ] || { cp "$f" "$t" && echo "created $t"; }
done
```

Then fill the empty secrets: `JWT_SECRET` must be the **same** value in `services/backend/.env` and `apps/web/.env.local`, and
`INTERNAL_SERVICE_SECRET` must be the same in `services/backend/.env` and `services/issuers/linkedin/.env`. Generate each once with `openssl rand -hex 32`. `bootstrap.sh` does this for you.

| File                                                                | Main variables                                                                                                                                                                                                                                                                   | Where the values come from                                                                                          |
| ------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `.env` (repo root)                                                  | `DATABASE_URL`                                                                                                                                                                                                                                                                   | Default works. Used by `npx prisma … --schema=…` run from the root, and by Jest                                     |
| `services/backend/.env`                                             | `PORT=4000`, `DATABASE_URL`, `JWT_SECRET`, `JWT_EXPIRES_IN=7d`, `INTERNAL_SERVICE_SECRET`, `ADMIN_EMAILS`, `PAIRING_WEB_URL`, `NADRA_/HEC_/AU_/LINKEDIN_ISSUER_URL`, `ML_SERVICE_URL`, `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`, `DEMO_USER_EMAIL` | Defaults + generated secrets. Firebase can stay empty (push is disabled with a warning)                             |
| `services/issuers/nadra/.env`                                       | `NADRA_PORT=4001`, `NADRA_USE_SANDBOX=true`, `NADRA_ISSUER_PRIVATE_KEY`, `NADRA_ISSUER_PUBLIC_KEY`                                                                                                                                                                               | `npm run keys:generate` writes the two keys. Real Verisys credentials only if sandbox is off                        |
| `services/issuers/linkedin/.env`                                    | `PORT=4004`, `LINKEDIN_USE_SANDBOX=true`, `LINKEDIN_CLIENT_ID`, `LINKEDIN_CLIENT_SECRET`, `LINKEDIN_REDIRECT_URI`, `BACKEND_URL`, `INTERNAL_SERVICE_SECRET`                                                                                                                      | Sandbox placeholders work. For real OAuth, ask the repo owner privately or create an app at linkedin.com/developers |
| `services/issuers/hec/.env`, `services/issuers/air-university/.env` | `PORT`, `HEC_API_KEY`, `HEC_BASE_URL` / `AU_USE_SANDBOX`, `ALLOWED_ORIGINS`                                                                                                                                                                                                      | Reference only. These two services don't load `.env`. Export a variable to override it. Defaults = simulated data   |
| `apps/web/.env.local`                                               | `NEXT_PUBLIC_API_URL=http://localhost:4000/api/v1`, `JWT_SECRET`                                                                                                                                                                                                                 | Same `JWT_SECRET` as the backend                                                                                    |
| `apps/demo-shop/.env`                                               | `NEXUSID_API_URL`, `SHOP_A_API_KEY` (Marketplace); optional `MERIDIAN_<SITE>_API_KEY` overrides                                                                                                                                                                                                                     | Reference only (Vite doesn't load it into the server routes). The default key is the one `seed:demo` registers      |
| `services/ml/.env`                                                  | `ML_PORT=5001`, `ML_MODEL_PATH=models/fraud_model.pkl`, `NODE_ENV`, `DATABASE_URL` (optional)                                                                                                                                                                                    | Defaults work                                                                                                       |
| `apps/mobile`                                                       | no env file: the backend URL is in `apps/mobile/src/config.ts`                                                                                                                                                                                                                   | See §11.3                                                                                                           |
| `apps/mobile/android/app/google-services.json`                      | Firebase config for push notifications                                                                                                                                                                                                                                           | Ask the repo owner privately. **Never commit it**                                                                   |
| Firebase Admin key                                                  | Service-account JSON → its `project_id`, `client_email` and `private_key` go into the three `FIREBASE_*` variables in `services/backend/.env`                                                                                                                                    | Ask the repo owner privately. **Never commit the JSON**                                                             |

Share private files over a direct message or a USB stick, never in the repo or a public chat.

---

## 6. Database

### 6.1 Start PostgreSQL

Option A, compose (preferred, creates the `nexusid-postgres` container the scripts expect):

```bash
docker compose -f infra/docker-compose.yml up -d postgres
```

Option B, a plain container with the same settings:

```bash
docker run -d --name nexusid-postgres \
  -e POSTGRES_USER=nexusid -e POSTGRES_PASSWORD=nexusid_dev_password -e POSTGRES_DB=nexusid_db \
  -p 5432:5432 -v infra_postgres_data:/var/lib/postgresql/data \
  --health-cmd="pg_isready -U nexusid -d nexusid_db" --health-interval=5s \
  postgres:16-alpine
```

These are local dev credentials from `infra/docker-compose.yml`. `DATABASE_URL` in `.env` and `services/backend/.env` must match:
`postgresql://nexusid:nexusid_dev_password@localhost:5432/nexusid_db`. Jest uses `nexusid_db_test` (DATABASE_URL + `_test`), never the dev DB.

Check: `docker ps --filter name=nexusid-postgres` should show `(healthy)`.

### 6.2 Create the tables

```bash
npx prisma migrate deploy --schema=services/backend/prisma/schema.prisma
npx prisma generate       --schema=services/backend/prisma/schema.prisma
```

- The `--schema` flag is **required**. The schema isn't at the repo root.
- Run from the repo root, Prisma reads `DATABASE_URL` from the root `.env`. If you only have `services/backend/.env`, run it from there instead:
  `cd services/backend && npx prisma migrate deploy --schema=prisma/schema.prisma` (this is what the scripts do).
- On a new machine use `migrate deploy`. It applies the 11 existing migrations. `migrate dev` (`npm run db:migrate`) is only for creating new migrations.
- **Never** run `prisma migrate reset` or `db push --force-reset` on a shared or demo database.

### 6.3 Demo data and issuer keys

Order matters: the seed creates the issuer registry rows, and the key script fills in their public keys.

```bash
npm run seed:demo          # issuer registry (4 issuers) + the 6 Meridian Service Providers + API keys + predicates. Idempotent (re-run after pulling new seed changes)
npm run keys:generate      # RSA-2048 keys → services/issuers/<name>/.keys/ (gitignored), public keys → issuer_registry,
                           # NADRA key pair → services/issuers/nadra/.env. Never rotates existing keys
```

The seed prints every provider's API key. Meridian Marketplace (the original "Shop A" record):

|              |                                                                                    |
| ------------ | ---------------------------------------------------------------------------------- |
| Portal login | `shop-a@nexusid.demo` / `ShopA-Demo-2026`                                          |
| API key      | `nxk_shop_a_demo_key_2026` (default, so `apps/demo-shop` needs no config) |

`npm run db:seed` is the older base seed (issuer registry + a "demo" verifier with key `demo_api_key_12345`). It isn't needed for the demo.
To rotate an issuer's keys, delete its `.keys/` folder (and the two `NADRA_ISSUER_*` lines for NADRA), then run `keys:generate` again.

---

## 7. Build the shared packages

`@nexusid/sd-jwt` and `@nexusid/types` are consumed from their `dist/` folders, so build them once after `npm ci` and after changing them:

```bash
npm run build -w packages/types
npm run build -w packages/sd-jwt
node -e "import('@nexusid/sd-jwt/issuer').then(()=>console.log('sd-jwt ok'))"
```

---

## 8. Run everything

One command (from the repo root):

```bash
bash dev-start.sh            # Postgres, backend, web, Meridian, 4 issuers, ML
bash dev-start.sh --mobile   # + Android emulator (NexusID_Lite) + Metro on Node 22
bash dev-stop.sh             # stop everything (add --db to also stop Postgres)
```

It starts Postgres if needed, then each service in the background. Logs are in **`.dev-logs/<name>.log`**
(`backend`, `web`, `meridian`, `console`, `nadra`, `hec`, `au`, `linkedin`, `ml`, `metro`, `emulator`). A service whose port is busy is skipped.

**Demo Console — http://localhost:3002** (dev only, `127.0.0.1` only, `apps/demo-console`). Everything you used to read from a
terminal, a DB query or DevTools, on one page that refreshes every 2 s:

| Tab | Shows |
| --- | --- |
| Demo values | NADRA sandbox OTP + countdown, extension pairing link, QR sign-in link (copy / open), demo logins and sandbox inputs, a **test verification request** (Shop A's API key; the paired extension picks it up on this page) |
| Live activity | Verification sessions + results (nonce, outcome, issuer, proof hash, time), audit log, used nonces, fraud flags |
| Accounts & devices | Users + device-key fingerprints, credentials as the server stores them (metadata keys only), pairings, QR sign-ins |
| Phone | Emulator / phone status over adb, **Fingerprint ✓** / wrong finger (`adb emu finger touch 1/2`), wake + unlock (PIN 1234), open / restart the app, back / home, type the live pairing link into the phone's Paste-code box, Start emulator / Start Metro, an opt-in screen snapshot you can click to tap, and `phone` in the Logs tab (logcat) |
| Stack | Health of every service, issuer JWKS key vs backend registry key (catches placeholder keys from seeding with issuers down) |
| Logs | Tail of any `.dev-logs/*.log`, filter, errors only, OTP / demo lines highlighted |
| Tools | SD-JWT decoder (recent proofs one click away: disclosures vs `_sd` digests, `sd_hash`, key binding), `demo:reset` with dry run |

The QR links and proofs reach it because `dev-start.sh` runs the backend with `DEMO_CONSOLE_LOG=1`, which prints one
`[DEMO] QR …` / `[DEMO] PROOF …` line to `backend.log` (`services/backend/src/lib/demo-log.ts`, off in production). The OTP is
still in `.dev-logs/nadra.log` too. The top bar always shows a **Fingerprint** button while an emulator is connected, and an
**Extension active / not found** chip: the console checks that the NexusID content script runs in *this* browser. Pair,
approve and open the console in the same Chrome profile. Start Metro from the console needs `apps/mobile/node_modules`
(`cd apps/mobile && nvm use && npm ci`). Run it alone with `node apps/demo-console/server.mjs` (port: `DEMO_CONSOLE_PORT`).

Or start the parts by hand, each in its own terminal:

```bash
npm run dev -w services/backend
NADRA_PORT=4001 npm run dev -w services/issuers/nadra
PORT=4002 npm run dev -w services/issuers/hec
PORT=4003 npm run dev -w services/issuers/air-university
PORT=4004 npm run dev -w services/issuers/linkedin
npm run dev -w apps/web
npm run dev -w apps/demo-shop
cd services/ml && .venv/bin/python app.py
```

Alternative: the whole stack in Docker with `docker compose -f infra/docker-compose.yml up -d` (backend, issuers, ML, web, nginx).
Local development normally uses `dev-start.sh`. Compose is mainly the deployment setup.

---

## 9. Check that it works

```bash
bash scripts/doctor.sh --live                                   # every service + health route
curl -s localhost:4000/health | jq                              # {"status":"ok",...}
for p in 4001 4002 4003 4004; do curl -s -o /dev/null -w "$p %{http_code}\n" localhost:$p/.well-known/jwks.json; done
curl -s localhost:5001/health | jq                              # "model_loaded": true
npm test -w services/backend
npm test -w packages/sd-jwt
```

Then in the browser:

| Open                                                                                | You should see                                                     |
| ----------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| http://localhost:3000                                                               | Landing page                                                       |
| http://localhost:3000/login → **Service Provider sign-in** (`/auth/provider-login`) | Log in as `shop-a@nexusid.demo` / `ShopA-Demo-2026` → SP dashboard |
| http://localhost:3001                                                               | Meridian hub: 6 scenario pages (see "Meridian demo sites")         |

Run `npm run demo:reset` once to fill the SP dashboard with ~24 past verifications.

---

## 10. Chrome extension

```bash
npm run build -w apps/extension          # esbuild → apps/extension/dist/{background,popup}.js
```

1. Open `chrome://extensions`
2. Turn on **Developer mode** (top right)
3. **Load unpacked** → select the **`apps/extension`** folder (not `dist/`: `manifest.json` lives in `apps/extension` and points into `dist/`)
4. Pin it with the puzzle icon. Click it and you should see the pairing QR.

After any code change: `npm run build -w apps/extension` (or `npm run watch -w apps/extension`), then click ↻ on the extension card.

---

## 11. Android wallet

### 11.1 Install and start Metro

```bash
cd apps/mobile
nvm use                      # Node 22 (apps/mobile/.nvmrc)
npm ci                       # once
npx react-native doctor      # fix everything marked ✖ before continuing
npm start                    # Metro on :8081, keep this terminal open
```

`bash dev-start.sh --mobile` starts the emulator and Metro for you.

### 11.2 Firebase file

Put `google-services.json` (from the repo owner) in `apps/mobile/android/app/`. Without it the app still works, but push notifications don't.

### 11.3 Point the app at your backend

The backend URL is set in `apps/mobile/src/config.ts`. The default is **`http://10.0.2.2:4000/api/v1`**, which is the host machine as seen from the emulator.
The emulator needs nothing else (`adb reverse tcp:8081 tcp:8081` only if Metro isn't found).

**Physical phone over USB:** forward the ports, then change the URL in `src/config.ts` to `http://localhost:4000/api/v1`:

```bash
adb reverse tcp:8081 tcp:8081
adb reverse tcp:4000 tcp:4000
for p in 4001 4002 4003 4004; do adb reverse tcp:$p tcp:$p; done
```

Run the `adb reverse` lines again every time you reconnect the phone.

### 11.4 Or over Wi-Fi

Phone and laptop on the **same network** (a phone hotspot is the most reliable). Find the laptop IP with `hostname -I` (Linux) or `ipconfig` (Windows),
set `http://<laptop-ip>:4000/api/v1` in `apps/mobile/src/config.ts`, and rebuild. Allow the ports through the firewall (§13).

### 11.5 Build and install

```bash
npm run android                                  # = react-native run-android --active-arch-only; first build 5–15 min
# or, on this repo's Linux setup (low-priority Gradle, Android Studio's JBR when JAVA_HOME is unset):
bash apps/mobile/scripts/build-apk.sh install    # emulator (x86_64)
```

For a physical phone, build for ARM: `cd apps/mobile/android && ./gradlew installDebug -PreactNativeArchitectures=arm64-v8a`.

On the phone: register, set up the fingerprint, add a credential (NADRA, OTP from the Demo Console at `localhost:3002`), then scan the extension's QR.

### 11.6 Windows + WSL

Gradle builds are slow and unreliable across the WSL boundary. For the mobile app on Windows, clone the repo a second time **on Windows** (`C:\dev\nexusid`),
install Node 22 for Windows, and run §11 in PowerShell with Android Studio's SDK. Run the backend in WSL, and use `adb reverse` from Windows.

---

## Meridian demo sites (`apps/demo-shop`, :3001)

One hub and six scenario pages. Each page is its own NexusID Service Provider, so the phone shows which site is asking.
Re-run `npm run seed:demo` after pulling (it adds the providers; it never deletes anything).

| Page                | Provider (portal login `<site>@nexusid.demo` / `ShopA-Demo-2026`) | API key                           | Predicates                                  | Credential needed |
| ------------------- | ------------------------------------------------------------------ | --------------------------------- | ------------------------------------------- | ----------------- |
| `/marketplace.html` | Meridian Marketplace (`shop-a@…`)                                  | `nxk_shop_a_demo_key_2026`        | `AGE_OVER_18`, `AGE_OVER_21`                | NADRA             |
| `/academy.html`     | Meridian Academy                                                   | `nxk_meridian_academy_demo_2026`  | `DEGREE_BACHELOR_OR_HIGHER`                 | HEC               |
| `/scholars.html`    | Meridian Scholars                                                  | `nxk_meridian_scholars_demo_2026` | `CGPA_AT_LEAST_2_0` / `3_0` / `3_5`         | Air University    |
| `/campus.html`      | Meridian Campus                                                    | `nxk_meridian_campus_demo_2026`   | `ENROLLED_CURRENT`                          | Air University    |
| `/credit.html`      | Meridian Credit                                                    | `nxk_meridian_credit_demo_2026`   | `EMPLOYMENT_ACTIVE`                         | LinkedIn          |
| `/citizen.html`     | Meridian Citizen                                                   | `nxk_meridian_citizen_demo_2026`  | `NATIONALITY_PAKISTANI`                     | NADRA             |

How it works: the browser sends only a scenario id and a predicate to Meridian's own server routes
(`apps/demo-shop/server/shop-api.ts`), which hold the API keys and the allowed predicates, open the session (API-030),
and re-read the outcome (API-031) before accepting the action (`POST /shop-api/complete`). Engine:
`src/scenario.ts`; each page is a small config in `src/pages/*.ts`. To add a scenario: add the provider to
`MERIDIAN_PROVIDERS` in `services/backend/src/db/seed-demo.ts`, a row in `SCENARIOS` in `server/shop-api.ts`, a page
HTML + `src/pages/<id>.ts`, an entry in `SITES` (`src/site.ts`) and in `vite.config.ts` `input`.
A page shows "No credential can confirm this" on the phone when the wallet holds no credential with that predicate.

## Phone: emulator, Metro and the wallet

`bash dev-mobile.sh` starts the emulator, unlocks it, starts Metro and opens the app; `bash dev-stop.sh` stops it all.
See `docs/MOBILE_DEV.md` (commands) and `docs/EMULATOR.md` (setup, why cold boot, teammates).

## 12. The full demo flow (smoke test)

1. SP portal: Meridian Marketplace dashboard open (`shop-a@nexusid.demo`), `AGE_OVER_18` / `AGE_OVER_21` under Requirements
2. Extension paired with the phone (popup says **Paired**)
3. Open Meridian Marketplace (http://localhost:3001/marketplace.html) → the panel opens a session → the extension shows "Check your phone"
4. Phone: request appears → **Approve with fingerprint** → Verified
5. Meridian unlocks **Place order**. The extension shows **Verified**. The SP dashboard gets a new **VERIFIED** row within ~2 s
6. Repeat with **Decline**, and once without answering (expires after 120 s)

If all 6 work, the setup is complete.

Reset the demo data between runs:

```bash
npm run demo:reset                          # re-seeds all Meridian providers, clears their sessions + admin@nexusid.com's, adds ~24 past verifications
npm run demo:reset -- --email you@x.pk      # another End User
npm run demo:reset -- --dry-run             # show what would change
```

It keeps users, credentials, device keys and pairings, and never touches the schema.

---

## 13. Troubleshooting

| Problem                                                                 | Fix                                                                                                                                                                                               |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `port 4000 already in use`                                              | `bash dev-stop.sh`. Otherwise `ss -ltnp 'sport = :4000'` → kill that PID. Also check for an old container: `docker ps` → `docker stop nexusid-backend`                                            |
| `Can't reach database server at localhost:5432`                         | `docker start nexusid-postgres`, wait for `(healthy)`. Check `DATABASE_URL` matches §6.1                                                                                                          |
| `Environment variable not found: DATABASE_URL` (Prisma)                 | The root `.env` is missing it. Add the line from `.env.example`, or run the command from `services/backend` (§6.2)                                                                                |
| `Could not find Prisma Schema`                                          | You forgot `--schema=services/backend/prisma/schema.prisma`                                                                                                                                       |
| `Cannot find module '@nexusid/sd-jwt/issuer'`                           | Run `npm ci` from the **repo root**, then §7                                                                                                                                                      |
| `NADRA_ISSUER_PRIVATE_KEY environment variable is not set`              | `npm run keys:generate` (writes it into `services/issuers/nadra/.env`), then restart NADRA                                                                                                        |
| `issuer_registry row not found` from `keys:generate`                    | Run `npm run seed:demo` first (§6.3)                                                                                                                                                              |
| ML `/health` says `"model_loaded": false`                               | `cd services/ml && .venv/bin/python train.py`, then restart the ML service                                                                                                                        |
| `docker: permission denied`                                             | `sudo usermod -aG docker $USER`, then log out and back in                                                                                                                                         |
| `pg_isready: command not found`                                         | Not needed. Postgres runs in Docker, so check with `docker ps`                                                                                                                                    |
| Web login works on the backend but the portal bounces you back to login | `JWT_SECRET` differs between `services/backend/.env` and `apps/web/.env.local`                                                                                                                    |
| Hydration error in the web app                                          | Hard refresh. If it stays, it's a code bug: report the page                                                                                                                                       |
| Zod / `zodResolver` type errors                                         | Don't upgrade Zod. Use the versions in `package-lock.json` (`npm ci`)                                                                                                                             |
| Phone can't reach the backend                                           | Check the URL in `apps/mobile/src/config.ts` (§11.3). Run `adb reverse ...` again, or check both devices are on the same Wi-Fi and the firewall allows the ports (`sudo ufw allow 4000:4004/tcp`) |
| `SDK location not found`                                                | Create `apps/mobile/android/local.properties` with `sdk.dir=/home/<you>/Android/Sdk`                                                                                                              |
| Gradle: `Unsupported class file major version`                          | Wrong Java. `java -version` must be 17 or 21, and `JAVA_HOME` must point to it                                                                                                                    |
| Gradle / Metro errors about Node version                                | `apps/mobile` needs Node 22: `cd apps/mobile && nvm use`                                                                                                                                          |
| Metro: `Unable to resolve module`                                       | `npm start -- --reset-cache`                                                                                                                                                                      |
| Emulator freezes or lags the laptop                                     | Start it only with `bash apps/mobile/scripts/emulator.sh` (never Android Studio's ▶), run `… emulator.sh --check`, see `docs/EMULATOR.md` §5 |
| Extension does nothing on a Meridian page                                      | Rebuild + reload the extension, reload the page, and check the popup says Paired                                                                                                                  |
| No push notification on the phone                                       | `google-services.json` is missing or wrong, or the `FIREBASE_*` backend variables are empty. Check notifications are allowed for NexusID                                                          |
| Windows: very slow / file changes not detected                          | The repo is under `/mnt/c`. Move it to `~/` inside WSL                                                                                                                                            |

---

## 14. Daily use

```bash
cd ~/nexusid
git pull
nvm use
npm ci                                       # only if package-lock.json changed
npx prisma migrate deploy --schema=services/backend/prisma/schema.prisma   # only if migrations changed
npm run build -w packages/types && npm run build -w packages/sd-jwt        # only if packages/ changed
bash dev-start.sh
```

Never commit `.env*` (except `.env.example` files), `*.pem`, `*.jwk`, `*.keystore` (except RN's public `debug.keystore`),
`google-services.json` or a Firebase Admin service-account JSON. They're in `.gitignore`, and `scripts/doctor.sh` fails if one is tracked.

---

## 15. Root npm scripts

| Script                           | Does                                                            |
| -------------------------------- | --------------------------------------------------------------- |
| `npm run setup`                  | `bash scripts/bootstrap.sh`                                     |
| `npm run doctor`                 | `bash scripts/doctor.sh`                                        |
| `npm run seed:demo`              | Issuer registry + 6 Meridian providers (idempotent)                           |
| `npm run keys:generate`          | Issuer RSA keys + registry public keys + NADRA `.env` keys      |
| `npm run demo:reset`             | Clean demo state with history (pass flags after `--`)           |
| `npm run db:migrate`             | `prisma migrate dev` in the backend (new migrations only)       |
| `npm run db:seed`                | Older base seed (not needed for the demo)                       |
| `npm run dev`                    | Backend + web + Meridian only (use `dev-start.sh` for everything) |
| `npm test` / `npm run typecheck` | All workspaces                                                  |
