#!/usr/bin/env bash
# NFT-011, NFT-012, NFT-013 (NFR-011, NFR-012, NFR-013) — replay one proof; submit proofs aged 59 s and 61 s; submit a proof for a revoked credential
# Target: the replay, the 61 s proof and the revoked credential are all rejected; the 59 s proof is accepted
#
# Raw timings and the JSON summary go to docs/evidence/nft/.
# Exits non-zero when the target is missed.
#
# Usage: bash scripts/nft/nft-011-012-013.sh [--inspect=20] [--young=59] [--old=61]
set -euo pipefail
cd "$(dirname "$0")/../.."
exec node scripts/nft/nft-011-012-013.mjs "$@"
