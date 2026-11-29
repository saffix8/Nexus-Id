#!/usr/bin/env bash
# NexusID doctor: checks that this machine can run the project.
# Run from the repo root:  bash scripts/doctor.sh          (setup checks)
#                          bash scripts/doctor.sh --live   (also checks running services)
# Never prints the contents of .env or key files.

ROOT="$(cd "$(dirname "$0")/.." && pwd)"; cd "$ROOT"
LIVE=0; [[ "${1:-}" == "--live" ]] && LIVE=1
PASS=0; FAIL=0; WARN=0
ok()   { printf "  \033[32m✓\033[0m %s\n" "$1"; PASS=$((PASS+1)); }
bad()  { printf "  \033[31m✗\033[0m %s  →  %s\n" "$1" "$2"; FAIL=$((FAIL+1)); }
warn() { printf "  \033[33m!\033[0m %s  →  %s\n" "$1" "$2"; WARN=$((WARN+1)); }
sec()  { printf "\n\033[1m%s\033[0m\n" "$1"; }

WANT="$(tr -d 'v \n' < .nvmrc 2>/dev/null)"; WANT="${WANT:-20}"
MOBILE_WANT="$(tr -d 'v \n' < apps/mobile/.nvmrc 2>/dev/null)"; MOBILE_WANT="${MOBILE_WANT:-22}"
export NVM_DIR="$HOME/.nvm"
# shellcheck disable=SC1091
[[ -s "$NVM_DIR/nvm.sh" ]] && . "$NVM_DIR/nvm.sh" >/dev/null 2>&1 && nvm use "$WANT" >/dev/null 2>&1

sec "Tools"
command -v git >/dev/null && ok "git $(git --version | awk '{print $3}')" || bad "git" "sudo apt install git"
if command -v node >/dev/null; then
  NV="$(node -v | tr -d v | cut -d. -f1)"
  [[ "$NV" == "$WANT" ]] && ok "node $(node -v) (.nvmrc: $WANT)" || bad "node $(node -v)" "nvm install $WANT && nvm use $WANT"
else bad "node" "install via nvm (SETUP.md §2.2)"; fi
command -v npm >/dev/null && ok "npm $(npm -v)" || bad "npm" "comes with node"
command -v docker >/dev/null && ok "docker $(docker --version | awk '{print $3}' | tr -d ,)" || bad "docker" "SETUP.md §2.3"
docker info >/dev/null 2>&1 && ok "docker daemon running" || bad "docker daemon" "start Docker Desktop / sudo systemctl start docker"
docker compose version >/dev/null 2>&1 && ok "docker compose $(docker compose version --short 2>/dev/null)" || bad "docker compose" "install Docker Compose v2"
PY="$(command -v python3.12 || command -v python3.11 || command -v python3)"
[[ -n "$PY" ]] && ok "python $("$PY" --version 2>&1 | awk '{print $2}')" || bad "python3" "sudo apt install python3 python3-venv"
command -v openssl >/dev/null && ok "openssl" || bad "openssl" "sudo apt install openssl"
command -v curl >/dev/null && ok "curl" || bad "curl" "sudo apt install curl"
if command -v google-chrome >/dev/null || command -v google-chrome-stable >/dev/null || command -v chromium >/dev/null \
   || command -v chromium-browser >/dev/null || [[ -d "/Applications/Google Chrome.app" ]] \
   || (command -v flatpak >/dev/null && flatpak info com.google.Chrome >/dev/null 2>&1); then ok "chrome / chromium"
else warn "chrome not found from this shell" "fine on WSL if Chrome is installed on Windows"; fi

sec "Repo"
[[ -d node_modules ]] && ok "node_modules installed" || bad "node_modules" "npm ci (repo root)"
[[ -f packages/types/dist/index.js ]] && ok "packages/types built" || bad "packages/types not built" "npm run build -w packages/types"
node -e "import('@nexusid/sd-jwt/issuer').then(()=>process.exit(0)).catch(()=>process.exit(1))" 2>/dev/null \
  && ok "@nexusid/sd-jwt/issuer resolves" || bad "@nexusid/sd-jwt/issuer" "npm ci, then npm run build -w packages/sd-jwt (SETUP.md §7)"
[[ -f apps/extension/dist/background.js && -f apps/extension/dist/popup.js ]] && ok "extension built (apps/extension/dist)" \
  || bad "extension not built" "npm run build -w apps/extension"
[[ -x services/ml/.venv/bin/python ]] && ok "ML venv ($(services/ml/.venv/bin/python --version 2>&1))" || bad "ML venv missing" "SETUP.md §4 (Python part)"
if [[ -x services/ml/.venv/bin/python ]]; then
  services/ml/.venv/bin/python -c "import flask, sklearn, pandas, numpy, joblib, dotenv" 2>/dev/null \
    && ok "ML packages import" || bad "ML packages" "services/ml/.venv/bin/pip install -r services/ml/requirements.txt"
fi
[[ -f services/ml/models/fraud_model.pkl ]] && ok "ML model (services/ml/models/fraud_model.pkl)" || bad "ML model missing" "cd services/ml && .venv/bin/python train.py"
for f in $(git ls-files --cached --others --exclude-standard | grep -E '(^|/)\.env(\.[a-z]+)?\.example$'); do
  t="${f%.example}"; [[ -f "$t" ]] && ok "$t" || bad "$t missing" "cp $f $t"
done
for i in nadra hec air-university linkedin; do
  [[ -f "services/issuers/$i/.keys/.issuer-private-key.pem" ]] && ok "issuer key: $i" || bad "issuer key missing: $i" "npm run keys:generate"
done
# debug.keystore is React Native's public debug signing key (identical in every RN project).
TRACKED_SECRETS="$(git ls-files | grep -Ei '(^|/)\.env(\.[a-z]+)?$|\.pem$|\.jwk$|\.keystore$|google-services\.json$|firebase-adminsdk.*\.json$' \
  | grep -v '^apps/mobile/android/app/debug\.keystore$')"
[[ -z "$TRACKED_SECRETS" ]] && ok "no secret files in git" || bad "secret files tracked by git: $(echo $TRACKED_SECRETS)" "git rm --cached <file>"

sec "Database"
ST="$(docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' nexusid-postgres 2>/dev/null)"
[[ "$ST" == "healthy" || "$ST" == "running" ]] && ok "nexusid-postgres $ST" || bad "nexusid-postgres (${ST:-not found})" "docker start nexusid-postgres (or SETUP.md §6.1)"
MIG="$(mktemp)"
# Run from services/backend so Prisma reads DATABASE_URL from services/backend/.env (the backend's own config).
if (cd services/backend && npx prisma migrate status --schema=prisma/schema.prisma) >"$MIG" 2>&1; then ok "migrations applied"
else grep -qiE "not yet been applied|following migration" "$MIG" && bad "pending migrations" "cd services/backend && npx prisma migrate deploy --schema=prisma/schema.prisma" \
     || bad "cannot reach database" "check DATABASE_URL in services/backend/.env"; fi
rm -f "$MIG"

sec "Ports (free before dev-start.sh, in use after)"
for p in 3000 3001 4000 4001 4002 4003 4004 5001; do
  if [[ -n "$(ss -ltnH "sport = :$p" 2>/dev/null)" ]] || (command -v lsof >/dev/null && lsof -i :"$p" -sTCP:LISTEN >/dev/null 2>&1); then
    [[ "$LIVE" == 1 ]] && ok "port $p in use" || warn "port $p in use" "fine if NexusID is running; otherwise: lsof -i :$p"
  else
    [[ "$LIVE" == 1 ]] && bad "port $p free" "service not running (bash dev-start.sh)" || ok "port $p free"
  fi
done

sec "Mobile (optional)"
JBR="$HOME/.local/share/flatpak/app/com.google.AndroidStudio/current/active/files/extra/jbr"
JAVA_BIN="${JAVA_HOME:+$JAVA_HOME/bin/}java"; [[ -z "${JAVA_HOME:-}" && ! -x "$(command -v java)" && -x "$JBR/bin/java" ]] && JAVA_BIN="$JBR/bin/java"
JV="$("$JAVA_BIN" -version 2>&1 | head -1 | cut -d'"' -f2)"
[[ "$JV" =~ ^(17|21) ]] && ok "JDK $JV ($JAVA_BIN)" || warn "JDK 17/21 not found" "only for mobile (SETUP.md §2.5)"
SDK="${ANDROID_HOME:-$HOME/Android/Sdk}"
[[ -d "$SDK" ]] && ok "Android SDK $SDK" || warn "Android SDK not found" "only for mobile; set ANDROID_HOME"
[[ -d "$SDK/platforms/android-37.0" || -d "$SDK/platforms/android-37" ]] && ok "SDK platform 37" || warn "SDK platform 37 missing" "SDK Manager → Android API 37"
[[ -d "$SDK/build-tools/37.0.0" ]] && ok "build-tools 37.0.0" || warn "build-tools 37.0.0 missing" "SDK Manager → SDK Tools"
[[ -d "$SDK/ndk/27.1.12297006" ]] && ok "NDK 27.1.12297006" || warn "NDK 27.1.12297006 missing" "SDK Manager → NDK (Side by side), show package details"
ADB="$(command -v adb || echo "$SDK/platform-tools/adb")"
[[ -x "$ADB" ]] && ok "adb ($("$ADB" devices 2>/dev/null | grep -c 'device$') device(s) connected)" || warn "adb not found" "only for mobile"
[[ -d apps/mobile/node_modules ]] && ok "apps/mobile/node_modules" || warn "apps/mobile/node_modules missing" "cd apps/mobile && nvm use $MOBILE_WANT && npm ci"
command -v nvm >/dev/null && nvm ls "$MOBILE_WANT" >/dev/null 2>&1 && ok "node $MOBILE_WANT installed (apps/mobile/.nvmrc)" || warn "node $MOBILE_WANT not installed" "nvm install $MOBILE_WANT"
[[ -f apps/mobile/android/app/google-services.json ]] && ok "google-services.json" || warn "google-services.json missing" "ask the repo owner (mobile push only)"

if [[ "$LIVE" == 1 ]]; then
  sec "Running services"
  chk() { code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 60 "$2")"; [[ "$code" =~ ^(2|3) ]] && ok "$1 ($code)" || bad "$1 ($code)" "see .dev-logs/$3.log"; }
  chk "backend :4000/health"        "http://localhost:4000/health"                  backend
  chk "nadra :4001 jwks"            "http://localhost:4001/.well-known/jwks.json"   nadra
  chk "hec :4002 jwks"              "http://localhost:4002/.well-known/jwks.json"   hec
  chk "air-university :4003 jwks"   "http://localhost:4003/.well-known/jwks.json"   au
  chk "linkedin :4004 jwks"         "http://localhost:4004/.well-known/jwks.json"   linkedin
  chk "ml :5001/health"             "http://localhost:5001/health"                  ml
  chk "web :3000"                   "http://localhost:3000"                         web
  chk "shop A :3001"                "http://localhost:3001"                         shop-a
fi

printf "\n\033[1mResult:\033[0m %s passed, %s warnings, %s failed\n" "$PASS" "$WARN" "$FAIL"
if [[ "$FAIL" == 0 ]]; then
  [[ "$LIVE" == 1 ]] && echo "All services up. Open http://localhost:3000" || echo "Ready. Next: bash dev-start.sh   (then: bash scripts/doctor.sh --live)"
else exit 1; fi
