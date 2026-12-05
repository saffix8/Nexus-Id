#!/usr/bin/env bash
# NFT-007 (NFR-007) — 50 timed requests, extension relay to push arrival on the device
# Target: at least 95% within 3 s
#
# Raw timings and the JSON summary go to docs/evidence/nft/.
# Exits non-zero when the target is missed.
#
# Usage: bash scripts/nft/nft-007-push.sh [--requests=50] [--device]
#
# --device reads the handset's own timings from the app log (adb logcat), which
# is the measurement the requirement specifies. It needs the NEXUSID_NFT markers
# in the app; without them the script prints what to add and exits 2.
set -euo pipefail
cd "$(dirname "$0")/../.."
exec node scripts/nft/nft-007.mjs "$@"
