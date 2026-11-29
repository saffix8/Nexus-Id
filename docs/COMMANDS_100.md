# NexusID — Command Sheet: 65% → 100%

> Place at `docs/COMMANDS_100.md`. Every command runs from the repo root (`~/Documents/nexusid`) unless stated.
> Paired with `docs/ROADMAP_100.md` (the plan) and `docs/PROMPTS_100.md` (the Claude Code prompts).

---

## 0. One-time setup

Put the three new files in place and make the audit script executable:

```bash
cd ~/Documents/nexusid
mkdir -p docs scripts docs/evidence

# move the downloaded files in
mv ~/Downloads/ROADMAP_100.md   docs/ROADMAP_100.md
mv ~/Downloads/PROMPTS_100.md   docs/PROMPTS_100.md
mv ~/Downloads/COMMANDS_100.md  docs/COMMANDS_100.md
mv ~/Downloads/verify-100.sh    scripts/verify-100.sh
chmod +x scripts/verify-100.sh
```

Confirm the 65% build is frozen and you are on the 100% branch:

```bash
git fetch --all --tags
git branch -a                      # fyp_eval must exist
git tag                            # expect a tag on the evaluation build
git switch main
git pull --ff-only
git log --oneline -5
```

If `fyp_eval` is not yet tagged, tag it now so the evaluation build can always be rebuilt:

```bash
git tag -a fyp-eval-65 fyp_eval -m "65% FYP evaluation build (frozen)"
git push origin fyp-eval-65
```

Commit the planning docs:

```bash
git add docs/ROADMAP_100.md docs/PROMPTS_100.md docs/COMMANDS_100.md scripts/verify-100.sh
git commit -m "docs: 100% roadmap, prompt pack and audit script"
git push origin main
```

---

## 1. Phase 0 — audit

```bash
bash scripts/verify-100.sh              # writes docs/STATUS_100.md
cat docs/STATUS_100.md
```

Then open a fresh Claude Code session and paste **P0** from `docs/PROMPTS_100.md`.

Re-run the script at the end of every phase — it is the cheapest regression check you have:

```bash
bash scripts/verify-100.sh | grep -E '^\- \[(MISSING|CHECK)\]'
```

---

## 2. Daily working loop

```bash
# one branch per requirement
git switch -c fr017-revocation-registry main

# ... work the phase prompt ...

npx tsc --noEmit -p services/backend
npm test --workspace services/backend

git add -A
git commit -m "feat(FR-017): issuer revocation request processing (ALG-008, API-041)"
git push -u origin fr017-revocation-registry
```

Definition of Done (SRS Table 4.2): feature branch, reviewed by another member, automated tests on the
business logic, commit message carries the FR ID, traceability row updated.

Branch names to use, in order:

```
fr017-revocation-registry      # P2
fr013-attribute-invalidation   # P2
fr018-revoked-status-notify    # P2
fr008-fr009-profile-attributes # P3
fr014-reissuance               # P3
fr037-account-recovery         # P4
sprint3-cleanup                # P5
```

---

## 3. Bring the stack up

Check nothing is squatting the ports first — a stale `nexusid-backend` container held 4000 for eleven days once:

```bash
docker ps -a --format '{{.Names}}\t{{.Status}}\t{{.Ports}}'
docker stop nexusid-backend 2>/dev/null; docker rm nexusid-backend 2>/dev/null
lsof -i :4000 -i :4001 -i :4002 -i :4003 -i :4004 -i :3000 -i :5432
```

Then:

```bash
docker compose -f infra/docker-compose.yml up -d postgres redis
docker compose -f infra/docker-compose.yml ps

cd services/backend
npx prisma generate
npx prisma migrate deploy          # never `migrate reset`
npx prisma db seed
cd ../..

npm run seed:demo                  # Shop A + the four issuers in the registry
npx tsx scripts/generate-issuer-keys.ts
```

Services, each in its own terminal:

```bash
npm run dev --workspace services/backend                       # 4000
npm run dev --workspace services/issuers/nadra                 # 4001
npm run dev --workspace services/issuers/hec                   # 4002
npm run dev --workspace services/issuers/air-university        # 4003
npm run dev --workspace services/issuers/linkedin              # 4004
npm run dev --workspace apps/web                               # 3000
```

Smoke test every service and every JWKS endpoint in one go:

```bash
curl -s localhost:4000/health | jq .
for p in 4001 4002 4003 4004; do
  printf 'issuer %s: ' "$p"
  curl -s "localhost:$p/.well-known/jwks.json" | jq -c '.keys[0].kid' || echo FAILED
done
```

Mobile, on a physical device (RISK-004 — demo only on the device you tested):

```bash
adb devices
adb reverse tcp:4000 tcp:4000          # so the phone reaches the laptop backend
cd apps/mobile && npx react-native run-android
adb logcat -s NexusID:V ReactNativeJS:V
```

For the demo over Wi-Fi instead of USB, set the API base URL to the laptop's LAN address, not localhost:

```bash
ipconfig getifaddr en0 2>/dev/null || hostname -I | awk '{print $1}'
```

---

## 4. Migrations

```bash
cd services/backend
npx prisma migrate dev --name fr017-revocation-registry
npx prisma migrate status
npx prisma studio                 # keep this open during the demo for the BR-015 / NFR-010 proof
```

Never run `npx prisma migrate reset` on this database.

---

## 5. Tests

```bash
# everything
npm test

# one workspace
npm test --workspace services/backend

# one file, watching
npx jest services/backend/src/__tests__/verification-flow.test.ts --watch

# a single case by name
npx jest -t "replay"

# coverage for NFR-023
npm test --workspace services/backend -- --coverage \
  --coverageDirectory=../../docs/evidence/coverage
```

Typecheck every workspace in one line:

```bash
for w in packages/sd-jwt packages/types services/backend apps/web apps/mobile \
         services/issuers/nadra services/issuers/hec \
         services/issuers/air-university services/issuers/linkedin; do
  printf '%-40s' "$w"
  (cd "$w" && npx tsc --noEmit >/dev/null 2>&1 && echo OK || echo FAIL)
done
```

---

## 6. Sprint 3 gate (6 December)

All 45 FRs implemented. Verify, then tag:

```bash
bash scripts/verify-100.sh
grep -c '^\- \[MISSING\]' docs/STATUS_100.md          # target: 0 for the FR section

npm test
git switch main
git merge --no-ff sprint3-cleanup
git tag -a sprint3-complete -m "All 45 FRs implemented (SRS v2 Appendix B)"
git push origin main --tags
```

---

## 7. Sprint 4 — evidence gathering (7–15 December)

```bash
mkdir -p docs/evidence
bash scripts/nft/nft-001-cycles.sh      | tee docs/evidence/nft-001.log
bash scripts/nft/nft-007-push.sh        | tee docs/evidence/nft-007.log
bash scripts/nft/nft-008-proofgen.sh    | tee docs/evidence/nft-008.log
bash scripts/nft/nft-009-cycle-time.sh  | tee docs/evidence/nft-009.log
bash scripts/nft/nft-019-ratelimit.sh   | tee docs/evidence/nft-019.log
bash scripts/nft/nft-025-load.sh        | tee docs/evidence/nft-025.log
```

**NFR-010 — the single most important result in the project.** Prove the database holds no claim values
after 20 verifications:

```bash
docker compose -f infra/docker-compose.yml exec postgres \
  psql -U nexusid -d nexusid_db -c '\dt'

# dump every table and search for the claim values you used in testing
docker compose -f infra/docker-compose.yml exec postgres \
  pg_dump -U nexusid -d nexusid_db --data-only \
  > docs/evidence/db-dump-after-20-verifications.sql

grep -icE 'safi|1990-|[0-9]{5}-[0-9]{7}-[0-9]' docs/evidence/db-dump-after-20-verifications.sql
# expected output: 0

grep -icE 'password|api_key.*[^h]ash|claim_value' docs/evidence/db-dump-after-20-verifications.sql
```

Logs, same check (NFR-010, and the logger must strip password/key/token/claims):

```bash
docker compose -f infra/docker-compose.yml logs --no-color > docs/evidence/logs-after-20.txt
grep -icE 'safi|1990-|[0-9]{5}-[0-9]{7}-[0-9]|password|token' docs/evidence/logs-after-20.txt
```

Replay, proof age and revocation (NFR-011, NFR-012, NFR-013) — run the scripted test, then keep the output:

```bash
npx jest -t "replay" --verbose   | tee docs/evidence/nft-011-replay.log
npx jest -t "expired" --verbose  | tee docs/evidence/nft-012-age.log
npx jest -t "revoked" --verbose  | tee docs/evidence/nft-013-revoked.log
```

TLS (CI-002), once nginx is up:

```bash
curl -I http://localhost                                     # expect a redirect to HTTPS
openssl s_client -connect localhost:443 -tls1_3 </dev/null 2>&1 | grep -i 'protocol\|cipher'
openssl s_client -connect localhost:443 -tls1_2 </dev/null 2>&1 | grep -i 'alert\|handshake failure'
```

Contrast (NFR-026) and the 5-tester walkthroughs (NFR-004, NFR-005, NFR-006) are manual — record them in
`docs/evidence/MANUAL_NFT.md`.

---

## 8. M-2 (16–18 December)

Thirty minutes before:

```bash
npm run seed:demo
# /demo-reset   (the skill: re-seed Shop A, clear sessions and history, keep credentials and pairing)
docker compose -f infra/docker-compose.yml ps
curl -s localhost:4000/health | jq .
adb devices
```

Tag the final version:

```bash
git tag -a v1.0-100pct -m "NexusID 100%: 45/45 FRs, Chapter 6 executed"
git push origin --tags
```

Checklist carried over from `DEMO_BUILD.md` §5, still valid: phone charged and on the same network as the
laptop, backend URL set to the LAN IP not localhost, your own hotspot rather than university Wi-Fi,
extension loaded and already paired, tabs open in order, Prisma Studio in a background tab for the
NFR-010 question, and a full screen recording made the night before as the fallback.

---

## 9. If something goes wrong

```bash
# what changed since the last good state
git status
git diff
git stash                                  # park it, do not lose it
git log --oneline sprint3-complete..HEAD

# a file ruined by repeated patching — get the last good copy
git checkout sprint3-complete -- path/to/file.ts

# the whole 65% demo still has to run on demo day
git switch fyp_eval                        # never commit here
```

Then use the debug prompt at the end of `docs/PROMPTS_100.md`: raw output first, diagnosis second, one
exact change third, approval before it is applied.
