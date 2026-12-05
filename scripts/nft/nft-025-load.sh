#!/usr/bin/env bash
# NFT-025 (NFR-025) — 50 concurrent sessions, with NFR-007 and NFR-009 still met
# Target: at least 50 concurrent sessions sustained
#
# Raw timings and the JSON summary go to docs/evidence/nft/.
# Exits non-zero when the target is missed.
#
# Usage: bash scripts/nft/nft-025-load.sh [--concurrent=50]
set -euo pipefail
cd "$(dirname "$0")/../.."
exec node scripts/nft/nft-025.mjs "$@"
