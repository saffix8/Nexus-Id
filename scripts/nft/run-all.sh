#!/usr/bin/env bash
# scripts/nft/run-all.sh
#
# Runs every scripted non-functional measurement (SRS §6.5) against the running
# stack and collects the results into docs/evidence/nft/.
#
#   bash scripts/nft/run-all.sh            full run (NFT-001 100 cycles, ~3 min)
#   bash scripts/nft/run-all.sh --quick    short run for a smoke check (~30 s)
#
# Start the stack first:  bash dev-start.sh

set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"

EVIDENCE="docs/evidence/nft"
mkdir -p "$EVIDENCE"

QUICK=0
[[ "${1:-}" == "--quick" ]] && QUICK=1

if [[ $QUICK -eq 1 ]]; then
  ARGS_001="--cycles=10 --rpm=600"
  ARGS_007="--requests=10 --rpm=600"
  ARGS_008="--generations=10"
  ARGS_009="--cycles=10 --rpm=600"
  ARGS_019=""
  ARGS_025="--concurrent=10"
  # The age cases are wall-clock: a quick run shortens the window it probes.
  ARGS_011="--inspect=5 --young=2 --old=61"
  ARGS_010="--cycles=5"
  ARGS_021=""
else
  ARGS_001="--cycles=100"
  ARGS_007="--requests=50"
  ARGS_008="--generations=50"
  ARGS_009="--cycles=50"
  ARGS_019=""
  ARGS_025="--concurrent=50"
  ARGS_011="--inspect=20 --young=59 --old=61"
  ARGS_010="--cycles=20"
  ARGS_021=""
fi

declare -a IDS=(NFT-001 NFT-007 NFT-008 NFT-009 NFT-010 NFT-011-012-013 NFT-019 NFT-021 NFT-025)
declare -a STATUSES=()

printf '\n\033[1mNexusID — scripted non-functional measurements (SRS §6.5)\033[0m\n'
[[ $QUICK -eq 1 ]] && printf '\033[33mQuick mode: reduced sample sizes, not a conforming run.\033[0m\n'

run_one() {
  local id="$1" script="$2" extra="$3"
  # shellcheck disable=SC2086
  if node "scripts/nft/${script}" $extra; then
    STATUSES+=("$id PASS")
  else
    local code=$?
    if [[ $code -eq 2 ]]; then
      STATUSES+=("$id SKIPPED (stack not up)")
    else
      STATUSES+=("$id FAIL")
    fi
  fi
}

run_one NFT-001 nft-001.mjs "$ARGS_001"
run_one NFT-007 nft-007.mjs "$ARGS_007"
run_one NFT-008 nft-008.mjs "$ARGS_008"
run_one NFT-009 nft-009.mjs "$ARGS_009"
run_one NFT-010 nft-010-outcomes.mjs "$ARGS_010"
run_one NFT-011-012-013 nft-011-012-013.mjs "$ARGS_011"
run_one NFT-019 nft-019.mjs "$ARGS_019"
run_one NFT-021 nft-021-registry-issuer.mjs "$ARGS_021"
run_one NFT-025 nft-025.mjs "$ARGS_025"

# ── Combined table, for pasting into SRS Table 6.11 ──────────────────────────
node --input-type=module -e '
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const dir = "docs/evidence/nft";
const rows = readdirSync(dir)
  .filter((f) => f.endsWith("-summary.json"))
  .map((f) => JSON.parse(readFileSync(join(dir, f), "utf8")))
  .sort((a, b) => a.test_case.localeCompare(b.test_case));

const esc = (s) => String(s ?? "").replace(/\|/g, "\\|");
const lines = [
  "# Non-functional measurements — SRS Table 6.11 (scripted subset)",
  "",
  `Generated: ${new Date().toISOString()}`,
  "",
  "| NF Test ID | Related NFR | Target | Observed Result | Status | Conforming environment |",
  "| --- | --- | --- | --- | --- | --- |",
  ...rows.map(
    (r) =>
      `| ${r.test_case} | ${r.requirement} | ${esc(r.target)} | ${esc(r.observed)} | ${r.status} | ${
        r.conforming === true ? "Yes" : "No — see caveat"
      } |`,
  ),
  "",
  "## Caveats",
  "",
  ...rows.filter((r) => r.caveat).flatMap((r) => [`**${r.test_case}** — ${r.caveat}`, ""]),
];
writeFileSync(join(dir, "RESULTS.md"), lines.join("\n") + "\n");
console.log(`\n  combined table  ${join(dir, "RESULTS.md")}`);
'

printf '\n\033[1mSummary\033[0m\n'
fails=0
for s in "${STATUSES[@]}"; do
  case "$s" in
    *PASS) printf '  \033[32m%s\033[0m\n' "$s" ;;
    *SKIPPED*) printf '  \033[33m%s\033[0m\n' "$s" ; fails=$((fails + 1)) ;;
    *) printf '  \033[31m%s\033[0m\n' "$s" ; fails=$((fails + 1)) ;;
  esac
done

printf '\n  Manual cases that no script can cover: %s\n' "docs/evidence/MANUAL_NFT.md"
printf '\n'
exit $((fails > 0 ? 1 : 0))
