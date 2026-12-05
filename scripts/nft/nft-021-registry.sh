#!/usr/bin/env bash
# NFT-021 (NFR-021) — a new Credential Issuer is addable without code changes
# Target: 0 code changes, and the new issuer's credentials accepted after one
#         registry entry
#
# Adds a test issuer with one SQL INSERT, has it sign a credential, then checks
# that API-014 and ALG-002 both accept it — and that an issuer of the wrong
# category is still refused (BR-010). Removes the row again afterwards.
#
# Usage: bash scripts/nft/nft-021-registry.sh [--issuer=test.example.pk]
#                                             [--predicate=DEGREE_BACHELOR_OR_HIGHER]
#                                             [--category=education]
set -euo pipefail
cd "$(dirname "$0")/../.."
exec node scripts/nft/nft-021-registry-issuer.mjs "$@"
