#!/usr/bin/env bash
# NFT-001 (NFR-001) — 100 scripted verification cycles; internal failures counted from the backend log
# Target: at least 98% of cycles complete
#
# Raw timings and the JSON summary go to docs/evidence/nft/.
# Exits non-zero when the target is missed.
#
# Usage: bash scripts/nft/nft-001-cycles.sh [--cycles=100] [--rpm=55]
set -euo pipefail
cd "$(dirname "$0")/../.."
exec node scripts/nft/nft-001.mjs "$@"
