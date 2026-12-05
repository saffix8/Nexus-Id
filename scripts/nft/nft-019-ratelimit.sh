#!/usr/bin/env bash
# NFT-019 (NFR-019) — a burst of 120 requests in one minute from one Service Provider
# Target: everything above 60 is rejected
#
# Raw timings and the JSON summary go to docs/evidence/nft/.
# Exits non-zero when the target is missed.
#
# Usage: bash scripts/nft/nft-019-ratelimit.sh [--requests=120]
set -euo pipefail
cd "$(dirname "$0")/../.."
exec node scripts/nft/nft-019.mjs "$@"
