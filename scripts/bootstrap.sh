#!/usr/bin/env bash
# NexusID bootstrap: sets up a fresh Ubuntu / WSL2 / macOS machine.
# Run from the repo root:  bash scripts/bootstrap.sh     (or: npm run setup)
# Safe to run again: every step skips what is already done.
# Flags:  --no-system   skip apt/brew/docker/node installs (only project setup)
#         --mobile      also install JDK 17, Node 22 and the apps/mobile npm deps
#                       (Android Studio + SDK must be installed by hand, SETUP.md §2.5)

set -euo pipefail

NO_SYSTEM=0; MOBILE=0
for a in "$@"; do
  case "$a" in
    --no-system) NO_SYSTEM=1 ;;
    --mobile) MOBILE=1 ;;
    -h|--help) sed -n '2,8p' "$0"; exit 0 ;;
    *) echo "Unknown option: $a (try --help)"; exit 1 ;;
  esac
done

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
NODE_MAJOR="$(tr -d 'v \n' < .nvmrc 2>/dev/null || true)"; NODE_MAJOR="${NODE_MAJOR:-20}"
MOBILE_NODE="$(tr -d 'v \n' < apps/mobile/.nvmrc 2>/dev/null || true)"; MOBILE_NODE="${MOBILE_NODE:-22}"
# Postgres credentials: same as the postgres service in infra/docker-compose.yml.
PG_USER=nexusid; PG_PASS=nexusid_dev_password; PG_DB=nexusid_db

step() { printf "\n\033[1;34m==> %s\033[0m\n" "$1"; }
ok()   { printf "  \033[32m✓\033[0m %s\n" "$1"; }
warn() { printf "  \033[33m!\033[0m %s\n" "$1"; }
die()  { printf "  \033[31m✗ %s\033[0m\n" "$1"; exit 1; }

OS="linux"; [[ "$(uname -s)" == "Darwin" ]] && OS="mac"
grep -qi microsoft /proc/version 2>/dev/null && IS_WSL=1 || IS_WSL=0

if [[ "$IS_WSL" == 1 && "$ROOT" == /mnt/* ]]; then
  warn "Repo is under /mnt (Windows drive). Move it into your WSL home (~/) for speed and file watching."
fi

load_nvm() {
  export NVM_DIR="$HOME/.nvm"
  # shellcheck disable=SC1091
  [[ -s "$NVM_DIR/nvm.sh" ]] && { set +u; . "$NVM_DIR/nvm.sh"; set -u; }
}

# ---------------------------------------------------------------- system tools
if [[ "$NO_SYSTEM" == 0 ]]; then
  step "System packages"
  if [[ "$OS" == "linux" ]]; then
    sudo apt-get update -y
    sudo apt-get install -y git curl wget unzip build-essential ca-certificates gnupg lsb-release jq openssl \
      python3 python3-venv python3-pip
    ok "apt packages"
  else
    command -v brew >/dev/null || die "Install Homebrew first: https://brew.sh"
    brew install git jq python@3.12 watchman || true
    ok "brew packages"
  fi

  step "Node.js $NODE_MAJOR (nvm)"
  load_nvm
  if ! command -v nvm >/dev/null; then
    curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.1/install.sh | bash
    load_nvm
  fi
  set +u
  nvm install "$NODE_MAJOR" >/dev/null
  nvm alias default "$NODE_MAJOR" >/dev/null
  nvm use "$NODE_MAJOR" >/dev/null
  set -u
  ok "node $(node -v), npm $(npm -v)"

  step "Docker"
  if command -v docker >/dev/null; then
    ok "docker present ($(docker --version | cut -d, -f1))"
  elif [[ "$OS" == "linux" && "$IS_WSL" == 0 ]]; then
    curl -fsSL https://get.docker.com | sudo sh
    sudo usermod -aG docker "$USER"
    warn "Docker installed. Log out and back in (or run 'newgrp docker'), then run this script again."
    exit 0
  else
    die "Install Docker Desktop (Windows/macOS), enable WSL integration if on Windows, then run again."
  fi

  if [[ "$MOBILE" == 1 ]]; then
    step "JDK 17 (mobile)"
    if java -version 2>&1 | grep -Eq '"(17|21)'; then ok "JDK $(java -version 2>&1 | head -1 | cut -d'"' -f2) present"
    elif [[ "$OS" == "linux" ]]; then sudo apt-get install -y openjdk-17-jdk && ok "JDK 17 installed"
    else brew install --cask zulu@17 && ok "JDK 17 installed"; fi
    warn "Install Android Studio + SDK 37 / NDK 27.1.12297006 by hand (SETUP.md §2.5)."
  fi
else
  load_nvm; { set +u; nvm use "$NODE_MAJOR" >/dev/null 2>&1; set -u; } || true
fi

command -v node >/dev/null || die "node not found"
[[ "$(node -v | tr -d v | cut -d. -f1)" == "$NODE_MAJOR" ]] || warn "node $(node -v) active, repo expects $NODE_MAJOR (nvm use $NODE_MAJOR)"
command -v docker >/dev/null || die "docker not found"
docker info >/dev/null 2>&1 || die "Docker isn't running (start Docker Desktop, or 'sudo systemctl start docker')"

# ---------------------------------------------------------------- node deps
step "npm dependencies (all workspaces)"
if [[ -d node_modules && node_modules/.package-lock.json -nt package-lock.json ]]; then
  ok "node_modules up to date with package-lock.json"
else
  npm ci || { warn "npm ci failed, retrying with --legacy-peer-deps"; npm ci --legacy-peer-deps; }
  ok "node_modules installed"
fi

# ---------------------------------------------------------------- env files
step "Environment files"
while IFS= read -r f; do
  t="${f%.example}"
  if [[ -f "$t" ]]; then ok "$t exists"
  else cp "$f" "$t"; chmod 600 "$t"; ok "created $t from example"; fi
done < <(git ls-files --cached --others --exclude-standard | grep -E '(^|/)\.env(\.[a-z]+)?\.example$' || true)

# Fill empty *SECRET= lines. The same variable name gets the same value in every file, so
# JWT_SECRET matches in backend + web and INTERNAL_SERVICE_SECRET in backend + linkedin.
# An existing non-empty value in any file is reused. Values are never printed.
ENV_FILES=()
while IFS= read -r f; do ENV_FILES+=("$f"); done < <(
  git ls-files --cached --others --exclude-standard | grep -E '(^|/)\.env(\.[a-z]+)?\.example$' | sed 's/\.example$//' | while read -r t; do [[ -f "$t" ]] && echo "$t"; done)
# bash 3.2 (macOS) has no associative arrays: keep each value in a variable named _S_<NAME>.
sget() { local v="_S_$1"; printf '%s' "${!v:-}"; }
sset() { printf -v "_S_$1" '%s' "$2"; }
for envf in ${ENV_FILES[@]+"${ENV_FILES[@]}"}; do
  while IFS= read -r line || [[ -n "$line" ]]; do
    if [[ "$line" =~ ^([A-Z0-9_]*SECRET)=(.+)$ ]] && [[ -z "$(sget "${BASH_REMATCH[1]}")" ]]; then
      sset "${BASH_REMATCH[1]}" "${BASH_REMATCH[2]}"
    fi
  done < "$envf"
done
for envf in ${ENV_FILES[@]+"${ENV_FILES[@]}"}; do
  grep -Eq '^[A-Z0-9_]*SECRET=$' "$envf" || continue
  tmp="$(mktemp)"
  while IFS= read -r line || [[ -n "$line" ]]; do
    if [[ "$line" =~ ^([A-Z0-9_]*SECRET)=$ ]]; then
      k="${BASH_REMATCH[1]}"
      [[ -n "$(sget "$k")" ]] || sset "$k" "$(openssl rand -hex 32)"
      echo "$k=$(sget "$k")"
    else echo "$line"; fi
  done < "$envf" > "$tmp" && cat "$tmp" > "$envf" && rm -f "$tmp"
  ok "generated secrets in $envf"
done

[[ -f apps/mobile/android/app/google-services.json ]] || warn "apps/mobile/android/app/google-services.json missing (ask the repo owner; only needed for mobile push)"

# ---------------------------------------------------------------- python deps
step "ML service (Python venv)"
if [[ -f services/ml/requirements.txt ]]; then
  PY="$(command -v python3.12 || command -v python3.11 || command -v python3)"
  [[ -x services/ml/.venv/bin/python ]] || "$PY" -m venv services/ml/.venv
  services/ml/.venv/bin/pip install --quiet --upgrade pip
  services/ml/.venv/bin/pip install --quiet -r services/ml/requirements.txt
  ok "ML deps installed ($(services/ml/.venv/bin/python --version))"
  if [[ -f services/ml/models/fraud_model.pkl ]]; then ok "ML model present"
  else (cd services/ml && .venv/bin/python train.py) && ok "ML model trained (services/ml/models/fraud_model.pkl)"; fi
else
  warn "services/ml/requirements.txt missing. Skipped ML."
fi

# ---------------------------------------------------------------- postgres
step "PostgreSQL (Docker: nexusid-postgres)"
if docker ps -a --format '{{.Names}}' | grep -qx nexusid-postgres; then
  docker start nexusid-postgres >/dev/null; ok "container started"
elif docker compose -f infra/docker-compose.yml config --services 2>/dev/null | grep -qx postgres; then
  docker compose -f infra/docker-compose.yml up -d postgres; ok "started via compose (service: postgres)"
else
  docker run -d --name nexusid-postgres \
    -e POSTGRES_USER=$PG_USER -e POSTGRES_PASSWORD=$PG_PASS -e POSTGRES_DB=$PG_DB \
    -p 5432:5432 -v infra_postgres_data:/var/lib/postgresql/data \
    --health-cmd="pg_isready -U $PG_USER -d $PG_DB" --health-interval=5s postgres:16-alpine >/dev/null
  ok "created container ($PG_USER / $PG_DB)"
fi
printf "  waiting for healthy"
st=""
for _ in $(seq 1 30); do
  st="$(docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' nexusid-postgres 2>/dev/null || true)"
  [[ "$st" == "healthy" ]] && break; printf "."; sleep 2
done; echo
[[ "$st" == "healthy" ]] && ok "postgres: healthy" || warn "postgres: ${st:-unknown} (continuing)"

# ---------------------------------------------------------------- prisma
step "Database schema (prisma migrate deploy)"
# Run from services/backend so Prisma reads DATABASE_URL from services/backend/.env.
(cd services/backend && npx prisma migrate deploy --schema=prisma/schema.prisma)
(cd services/backend && npx prisma generate --schema=prisma/schema.prisma)
ok "schema up to date"

# ---------------------------------------------------------------- shared packages + extension
step "Shared packages and extension"
npm run build -w packages/types >/dev/null && ok "built packages/types"
npm run build -w packages/sd-jwt >/dev/null && ok "built packages/sd-jwt"
npm run build -w apps/extension >/dev/null && ok "built apps/extension (load the apps/extension folder in Chrome)"

# ---------------------------------------------------------------- seed + keys
# seed:demo creates the issuer_registry rows; keys:generate then writes the real public keys into them.
step "Demo data (Shop A, issuer registry)"
npm run seed:demo && ok "demo data seeded"

step "Issuer keys (RSA-2048)"
npm run keys:generate && ok "issuer keys ready"

# ---------------------------------------------------------------- mobile deps
if [[ "$MOBILE" == 1 ]]; then
  step "Mobile app deps (Node $MOBILE_NODE, standalone install in apps/mobile)"
  if command -v nvm >/dev/null; then
    set +u
    nvm install "$MOBILE_NODE" >/dev/null
    (cd apps/mobile && nvm exec "$MOBILE_NODE" npm ci)
    set -u
    ok "apps/mobile/node_modules installed"
  else
    warn "nvm not found. Install Node $MOBILE_NODE and run 'npm ci' in apps/mobile"
  fi
fi

# ---------------------------------------------------------------- done
step "Done"
echo "  Next:  bash scripts/doctor.sh   then   bash dev-start.sh   then   bash scripts/doctor.sh --live"
echo "  Shop A login: shop-a@nexusid.demo / ShopA-Demo-2026 at http://localhost:3000/auth/provider-login"
echo "  Extension: chrome://extensions → Developer mode → Load unpacked → apps/extension (SETUP.md §10)"
echo "  Mobile:    SETUP.md §11"
