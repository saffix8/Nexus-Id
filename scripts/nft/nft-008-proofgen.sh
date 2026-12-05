#!/usr/bin/env bash
# NFT-008 (NFR-008) — 50 timed proof generations, authentication success to signed proof
# Target: at least 95% within 2 s
#
# Raw timings and the JSON summary go to docs/evidence/nft/.
# Exits non-zero when the target is missed.
#
# Usage: bash scripts/nft/nft-008-proofgen.sh [--generations=50] [--device]
#
# --device reads the handset's own timings from the app log (adb logcat), which
# is the measurement the requirement specifies. It needs the NEXUSID_NFT markers
# in the app; without them the script prints what to add and exits 2.
set -euo pipefail
cd "$(dirname "$0")/../.."
exec node scripts/nft/nft-008.mjs "$@"
