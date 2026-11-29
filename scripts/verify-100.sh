#!/usr/bin/env bash
# NexusID — 100% readiness audit
# Place at scripts/verify-100.sh, run from the repo root:  bash scripts/verify-100.sh
# Read-only. Changes nothing. Writes a report to docs/STATUS_100.md
#
# Every check prints one of:
#   [OK]      the thing is there
#   [MISSING] the thing is absent -> work item
#   [CHECK]   found something that needs a human look (possible stub/fallback)
#   [SKIP]    path does not exist in this repo layout

set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT" || exit 1

OUT="docs/STATUS_100.md"
mkdir -p docs

PASS=0; FAIL=0; LOOK=0

say()  { printf '%s\n' "$*" | tee -a "$OUT.tmp" >/dev/null; printf '%s\n' "$*"; }
ok()   { PASS=$((PASS+1)); say "- [OK] $*"; }
miss() { FAIL=$((FAIL+1)); say "- [MISSING] $*"; }
look() { LOOK=$((LOOK+1)); say "- [CHECK] $*"; }
skip() { say "- [SKIP] $*"; }
head2(){ say ""; say "## $*"; say ""; }

: > "$OUT.tmp"

say "# NexusID — 100% readiness audit"
say ""
say "Generated: $(date '+%Y-%m-%d %H:%M %Z')"
say "Branch: \`$(git rev-parse --abbrev-ref HEAD 2>/dev/null || echo 'not a git repo')\`"
say "Commit: \`$(git rev-parse --short HEAD 2>/dev/null || echo '-')\`"
say ""
say "Read-only audit produced by \`scripts/verify-100.sh\`. See \`docs/ROADMAP_100.md\` for what each item means."

# ---------------------------------------------------------------- environment
head2 "0. Environment"

for bin in node npm npx docker; do
  if command -v "$bin" >/dev/null 2>&1; then
    ok "$bin present ($("$bin" --version 2>&1 | head -n1))"
  else
    miss "$bin not on PATH"
  fi
done

if command -v docker >/dev/null 2>&1; then
  if docker info >/dev/null 2>&1; then ok "docker daemon is running"
  else look "docker is installed but the daemon is not responding"; fi
fi

if [ -f infra/docker-compose.yml ]; then ok "infra/docker-compose.yml present"
else miss "infra/docker-compose.yml"; fi

# port 4000 squatter (this bit us before: a stale nexusid-backend container)
if command -v docker >/dev/null 2>&1 && docker ps --format '{{.Names}} {{.Ports}}' 2>/dev/null | grep -q ':4000'; then
  look "a container is already publishing port 4000:"
  docker ps --format '    {{.Names}}  {{.Status}}  {{.Ports}}' | grep ':4000' | tee -a "$OUT.tmp"
else
  ok "no container is holding port 4000"
fi

# ------------------------------------------------------------ blocking defects
head2 "1. Blocking defects (Phase 1 of the roadmap)"

SDJWT_PKG="packages/sd-jwt/package.json"
if [ -f "$SDJWT_PKG" ]; then
  if grep -q '"exports"' "$SDJWT_PKG"; then
    if grep -q './issuer' "$SDJWT_PKG"; then
      ok "$SDJWT_PKG has an exports map including ./issuer"
    else
      miss "$SDJWT_PKG has \"exports\" but no ./issuer subpath — the four issuer services will still fail"
    fi
  else
    miss "$SDJWT_PKG has NO exports map — await import('@nexusid/sd-jwt/issuer') fails in all issuer services"
  fi
else
  skip "$SDJWT_PKG not found"
fi

MOB_PKG="apps/mobile/package.json"
if [ -f "$MOB_PKG" ]; then
  mobmiss=""
  for dep in react-native react-native-keychain react-native-biometrics \
             react-native-sqlite-storage @react-native-firebase/messaging zustand; do
    grep -q "\"$dep\"" "$MOB_PKG" || mobmiss="$mobmiss $dep"
  done
  if [ -z "$mobmiss" ]; then ok "$MOB_PKG declares the core React Native deps"
  else miss "$MOB_PKG is missing:$mobmiss (RISK-001)"; fi
else
  miss "$MOB_PKG does not exist (RISK-001)"
fi

if [ -f package.json ]; then
  stray="$(find blockchain -name package.json -not -path '*/node_modules/*' 2>/dev/null | head -n5)"
  if [ -n "$stray" ]; then
    look "package.json files under blockchain/ (confirm they are outside the workspace globs):"
    printf '    %s\n' $stray | tee -a "$OUT.tmp"
  else
    ok "no stray package.json under blockchain/"
  fi
fi

# ------------------------------------------------------- typecheck every space
head2 "2. Typecheck"

for ws in packages/sd-jwt packages/types services/backend apps/web \
          services/issuers/nadra services/issuers/hec \
          services/issuers/air-university services/issuers/linkedin; do
  if [ -f "$ws/tsconfig.json" ]; then
    if (cd "$ws" && npx --no-install tsc --noEmit >/tmp/tsc.$$ 2>&1); then
      ok "tsc --noEmit clean in $ws"
    else
      errs="$(grep -c 'error TS' /tmp/tsc.$$ 2>/dev/null || echo '?')"
      miss "tsc --noEmit FAILED in $ws ($errs errors) — see: cd $ws && npx tsc --noEmit"
    fi
    rm -f /tmp/tsc.$$
  else
    skip "$ws (no tsconfig.json)"
  fi
done

# ----------------------------------------------------------- the 7 missing FRs
head2 "3. The seven open functional requirements"

# grep helper: search the source tree for any of several patterns
srcgrep() {
  grep -rliE "$1" \
    --include='*.ts' --include='*.tsx' --include='*.js' --include='*.prisma' \
    services apps packages 2>/dev/null \
    | grep -v node_modules | head -n6
}

fr() { # fr <id> <title> <regex>
  local id="$1" title="$2" rx="$3" hits
  hits="$(srcgrep "$rx")"
  if [ -n "$hits" ]; then
    look "$id $title — possible implementation found, verify it is not a stub:"
    printf '    %s\n' $hits | tee -a "$OUT.tmp"
  else
    miss "$id $title — no matching source found"
  fi
}

fr "FR-008" "National identity information upload" "profile_attributes|nationalIdentity|national_identity"
fr "FR-009" "Profile editing"                      "profileEdit|updateProfile|profile\.(service|controller)"
fr "FR-013" "Invalidation on attribute update"     "invalidateCredential|onAttributeUpdate|invalidation"
fr "FR-014" "Re-issuance after invalidation"       "reissue|re-issue|reIssuance|reissuance"
fr "FR-017" "Issuer revocation request processing" "acceptIssuerRevocation|revocationRequest|revocation\.(service|controller|route)"
fr "FR-018" "Revoked status and notification"      "REVOKED|revokedNotification|sendRevocation"
fr "FR-037" "Account recovery via re-issuance"     "accountRecovery|recovery\.(service|controller|route)|recoverAccount"

head2 "4. Revocation registry data model"

PRISMA="services/backend/prisma/schema.prisma"
if [ -f "$PRISMA" ]; then
  for model in revocation_entries RevocationEntry; do
    grep -qi "model[[:space:]]\+$model" "$PRISMA" && { ok "$PRISMA has a $model model"; break; }
  done
  grep -qiE "model[[:space:]]+(revocation_entries|RevocationEntry)" "$PRISMA" \
    || miss "$PRISMA has no revocation_entries model — FR-013/017/018/037 all need it"
  grep -qiE "model[[:space:]]+(used_nonces|UsedNonce)" "$PRISMA" \
    && ok "nonce store present (BR-005)" \
    || miss "no used_nonces model — single-use nonce (BR-005, NFR-011) cannot be enforced"
  grep -qiE "model[[:space:]]+(pairings|Pairing)" "$PRISMA" \
    && ok "pairings model present (FR-003)" \
    || look "no pairings model found — confirm how extension pairing is stored"
else
  skip "$PRISMA not found"
fi

# -------------------------------------------------------------- Sprint 3 holes
head2 "5. Sprint 3 holes and carried-over risks"

if [ -d apps/web ]; then
  if find apps/web -path '*dashboard/settings*' -name 'page.tsx' 2>/dev/null | grep -q .; then
    ok "/dashboard/settings page exists"
  else
    miss "apps/web /dashboard/settings page does not exist"
  fi

  fb="$(grep -rliE 'sampleData|mockData|dummyData|SAMPLE_|FALLBACK_DATA|placeholderRows' \
        --include='*.ts' --include='*.tsx' apps/web 2>/dev/null | grep -v node_modules | head -n8)"
  if [ -n "$fb" ]; then
    look "possible sample-data fallbacks in apps/web (RISK-008) — must be removed and replaced with empty states:"
    printf '    %s\n' $fb | tee -a "$OUT.tmp"
  else
    ok "no obvious sample-data fallback in apps/web (RISK-008)"
  fi
fi

if [ -d apps/extension ]; then
  hard="$(grep -rln 'http://localhost:4000' apps/extension 2>/dev/null | grep -v node_modules | head -n8)"
  if [ -n "$hard" ]; then
    look "hardcoded localhost in the extension (RISK-007) — must come from build config:"
    printf '    %s\n' $hard | tee -a "$OUT.tmp"
  else
    ok "no hardcoded localhost:4000 in apps/extension (RISK-007)"
  fi
fi

if [ -d services/backend ]; then
  grep -rqiE 'bcrypt|argon2|createHash\(.?sha256' --include='*.ts' services/backend 2>/dev/null \
    && ok "hashing library in use in the backend (NFR-018)" \
    || miss "no password/API-key hashing found in services/backend (NFR-018, RISK-006)"

  grep -rqiE 'rateLimit|rate-limit|express-rate-limit' --include='*.ts' services/backend 2>/dev/null \
    && ok "rate limiting present (NFR-019)" \
    || miss "no rate limiter found in services/backend (NFR-019, RISK-006 — target 60 req/min per SP)"

  grep -rqiE 'create_app|createApp' --include='*.ts' services/backend/src 2>/dev/null \
    && ok "create_app factory present (integration tests can bind without a port)" \
    || look "no create_app factory found — Chapter 6 integration tests need it"
fi

# ----------------------------------------------------------------------- tests
head2 "6. Test suite"

TESTS="$(find services apps packages -type d -name '__tests__' -not -path '*/node_modules/*' 2>/dev/null)"
NTEST="$(find services apps packages \( -name '*.test.ts' -o -name '*.test.tsx' -o -name '*.spec.ts' \) \
        -not -path '*/node_modules/*' 2>/dev/null | wc -l | tr -d ' ')"
if [ "$NTEST" -gt 0 ]; then
  ok "$NTEST test files found"
  say ""
  say "  Chapter 6 plans 178 cases: 42 unit (UT), 53 functional (FT), 40 business rules (BRT),"
  say "  16 integration (IT), 27 non-functional (NFT). Current files:"
  find services apps packages \( -name '*.test.ts' -o -name '*.test.tsx' -o -name '*.spec.ts' \) \
    -not -path '*/node_modules/*' 2>/dev/null | sed 's/^/    /' | tee -a "$OUT.tmp"
else
  miss "no test files found at all (NFR-023, RISK-009)"
fi
[ -n "$TESTS" ] || skip "no __tests__ directories"

if [ -d scripts/nft ]; then ok "scripts/nft/ exists (non-functional measurement scripts)"
else miss "scripts/nft/ does not exist — NFT-001/007/008/009/019/025 have no runner (Sprint 4)"; fi

if [ -d docs/evidence ]; then ok "docs/evidence/ exists"
else miss "docs/evidence/ does not exist — Chapter 6 needs observed results, not claims"; fi

# ---------------------------------------------------------------------- seeding
head2 "7. Demo and seed"

for f in services/backend/src/db/seed.ts scripts/generate-issuer-keys.ts scripts/demo.sh; do
  [ -f "$f" ] && ok "$f present" || miss "$f"
done
grep -q 'seed:demo' package.json 2>/dev/null \
  && ok "npm run seed:demo script defined" \
  || look "no seed:demo script in the root package.json"

# ---------------------------------------------------------------------- summary
head2 "Summary"

say "| Result | Count |"
say "| --- | --- |"
say "| OK | $PASS |"
say "| MISSING | $FAIL |"
say "| Needs a human look | $LOOK |"
say ""
say "Next: work the MISSING items in the phase order of \`docs/ROADMAP_100.md\` §4."
say "Resolve every CHECK by opening the file — the script cannot tell a real implementation from a stub."

mv "$OUT.tmp" "$OUT"
printf '\nReport written to %s\n' "$OUT"
