# Manual non-functional checklist — SRS §6.5

> **Start with [`../MANUAL_NFT.md`](../MANUAL_NFT.md).** It supersedes this file
> for NFR-010, NFR-014, NFR-016, NFR-017, NFR-018, NFR-004/005/006, NFR-026,
> NFR-021, NFR-022 and CI-002, with corrected commands — several commands below
> do not do what they claim. Known-wrong here, fixed there:
>
> - `adb logcat -s NexusID:V` returns **nothing**: no code logs under a
>   `NexusID` tag. React Native's `console.log` lands under `ReactNativeJS`.
> - The NFT-022 route grep finds **7 of 58** routes, and the SRS-side grep finds
>   **0**. Use `node scripts/nft/list-routes.mjs --compare`.
> - The NFT-027 `openssl -tls1_1` check records OpenSSL 3's own client refusal
>   as if it were the server's — a false pass.
> - NFT-016's `shared_prefs/*.xml` grep looks in the wrong place: AsyncStorage
>   is a SQLite database (`databases/RKStorage`).
> - NFT-021 is listed as already executed in Jest; it in fact **failed** until
>   2026-12-05 — registry-only issuers were rejected with 422
>   CATEGORY_MISMATCH, and then with 400 WRONG_ISSUER at verification. Both
>   gates now read `issuer_registry.category`; it is scripted and passing:
>   `bash scripts/nft/nft-021-registry.sh`.
>
> What is still only here: **NFT-002** (an error reaches the user within 5 s),
> **NFT-003** (error logging, blocked by DEF-003) and **NFT-020** (revocation
> notice within 10 s), plus the 4G re-run notes in group B.

The cases no script can cover, each with the exact command or step. Record the
observed result in SRS Table 6.11 as you go.

Six cases are scripted and need nothing from this list — run
`bash scripts/nft/run-all.sh`. They are NFT-001, 007, 008, 009, 019 and 025.
Eight more (NFT-010, 012, 013, 015, 018, 021, 023 and the replay half of 011)
are already executed by the Jest plan; see `docs/evidence/test-summary.md` §5.

What remains is below: **13 cases**, grouped by what they need.

---

## A. Needs the physical Android device (4 cases)

Build for a handset rather than the emulator, because NFR-014 and NFR-016 are
about real hardware-backed keys:

```bash
cd apps/mobile && nvm use
# Set src/config.ts to the laptop's LAN IP first, so the phone can reach :4000.
bash scripts/build-apk.sh install -PreactNativeArchitectures=arm64-v8a
```

### NFT-014 (NFR-014) — the device key is not exportable

Target: the key is not exportable and 0 extraction attempts succeed.

1. Read the key attributes over adb while the app holds a key:
   ```bash
   adb shell dumpsys security | grep -iA5 nexusid
   adb logcat -s NexusID:V | grep -i keystore
   ```
2. In the app, sign in so a key is generated, then try every export path:
   - Profile → there must be no export, backup or "show key" action.
   - `adb shell run-as com.nexusid ls -R /data/data/com.nexusid` — the private
     key must not appear in app storage (only the AES blob store and prefs).
3. Confirm in code that no function returns a private key:
   ```bash
   grep -n "privateKey\|getPrivateKey\|export" apps/mobile/src/services/keystore.service.ts
   ```
   Expected: signing goes only through `createSignature`; nothing returns a key.

Record: key attributes observed, and 0 of N export attempts succeeded.

### NFT-016 (NFR-016) — stored credentials are unreadable without the key

Target: 100% of stored credential records are unreadable without the
Keystore-protected key.

```bash
# After adding at least one credential in the app:
adb shell run-as com.nexusid cat \
  /data/data/com.nexusid/shared_prefs/*.xml | head -50
adb exec-out run-as com.nexusid tar c -C /data/data/com.nexusid . > /tmp/nexusid-data.tar
grep -ac "AGE_OVER_18\|sd_jwt\|BEGIN" /tmp/nexusid-data.tar
```

Expected: the credential appears only as the `{v,iv,ct}` AES-256-GCM record;
the grep finds no predicate code, no `sd_jwt` and no PEM. Jest already proves
the cipher side (UT-041, FT-017); this step proves it on the device.

### NFT-017 (NFR-017) — failed and cancelled authentication are denied

Target: 100% of attempts are denied.

With the emulator: `adb emu finger touch 2` (an unenrolled finger) for a
failure, and the Cancel button for a cancellation.

1. Lock screen → wrong finger → the wallet must stay hidden.
2. Lock screen → Cancel → the wallet must stay hidden.
3. Open a verification request → Approve → wrong finger → no proof is sent and
   the session stays pending.
4. Open a verification request → Approve → Cancel → same.

Record: 4 of 4 denied. (`FT-020` and `BRT-009` already prove the gate's logic.)

### NFT-002 (NFR-002) — an error reaches the user within 5 s

Target: the error message appears within 5 s of the failure.

1. Proof generation failure: airplane mode on, approve a request, start a
   stopwatch when the fingerprint succeeds.
2. Transmission failure: stop the backend mid-flow, then approve.
   ```bash
   # In another terminal, at the moment of approval:
   bash dev-stop.sh        # or: kill the backend only
   ```

Record both times. Expected: the `ProofStepper` shows the failure with the
backend's reason and a Retry well inside 5 s.

---

## B. Needs 4G and the device together (2 cases)

These make the scripted NFT-007 and NFT-009 runs conforming. Re-run the same
scripts, but drive the phone instead of the software holder.

### NFT-007 (NFR-007) — notification within 3 s, device clock vs backend

```bash
# 1. Put the phone on 4G (Wi-Fi off) and point src/config.ts at a reachable host.
# 2. Relay 50 requests from the laptop:
node scripts/nft/nft-007.mjs --requests=50
# 3. On the phone, timestamp each arrival:
adb logcat -v time -s NexusID:V | tee docs/evidence/nft/nft-007-device.log
```

Compare the `relay_ms` column of `nft-007-deliveries.csv` with the handset
timestamps. Expected: ≥95% within 3 s. Note that FCM is not configured in this
deployment, so delivery is the 3 s poll of API-034 — say so in the observed
result, because a 3 s poll against a 3 s target is a tight margin and the
panel will ask.

### NFT-009 (NFR-009) — cycle within 10 s over 4G

Approve 50 requests on the phone over 4G and read the recorded times:

```bash
docker exec nexusid-postgres sh -c 'psql -U "$POSTGRES_USER" -d nexusid_db -At -c "
  SELECT r.id,
         r.relayed_at,
         v.verified_at,
         EXTRACT(EPOCH FROM (v.verified_at - r.relayed_at)) AS seconds
  FROM verification_requests r
  JOIN verification_results v ON v.request_id = r.id
  WHERE v.outcome = '\''VERIFIED'\'' AND r.relayed_at > now() - interval '\''1 hour'\''
  ORDER BY r.relayed_at DESC LIMIT 50;"' \
  | tee docs/evidence/nft/nft-009-device.csv
```

Expected: ≥95% at or under 10 s.

---

## C. Needs testers (4 cases)

Run these as one 30-minute session with 5 people. Write each person's result
on a sheet; the counts are the evidence.

### NFT-004 (NFR-004) — at most 2 interactions to approve, 1 to decline

Hand the unlocked phone over with a request already on screen. Count taps.
Expected: Approve = Approve + fingerprint (2). Decline = Decline (1), or 2 if
the confirmation counts — record which you counted and be consistent.

### NFT-005 (NFR-005) — the request screen is understood

Show the request screen. Ask: "What is this website asking for, and what does
it learn about you?" Expected: no cryptographic term on screen (already
asserted mechanically by FT-025) and at least 4 of 5 answer correctly.

### NFT-006 (NFR-006) — provider onboarding under 10 minutes

Time 3 people from `/auth/provider-register` to a saved requirement. Give them
only the portal, no help. Expected: all within 10 minutes.

### NFT-026 (NFR-026) — contrast at least 4.5:1 on every screen

```bash
npx --yes @axe-core/cli http://localhost:3000 \
  --rules color-contrast --exit 0 | tee docs/evidence/nft/nft-026-web.txt
# Repeat for each route:
for p in / /auth/login /auth/register /dashboard /dashboard/credentials \
         /dashboard/history /dashboard/devices /verifier/dashboard \
         /verifier/requirements /verifier/api-keys /verifier/integration; do
  npx --yes @axe-core/cli "http://localhost:3000$p" --rules color-contrast --exit 0
done
```

For the phone and the extension popup, screenshot each screen and check the
pairs in a contrast checker against `docs/DESIGN.md` §3 tokens.

---

## D. Doable now, no device and no testers (3 cases)

These three are the quickest wins left.

### NFT-003 (NFR-003) — every injected error is logged with a timestamp and stage

Target: 100% of injected errors are logged.

Inject one error at each of the three stages and read the audit log:

```bash
# Stage 1 — issuance: send a bad body to an issuer.
curl -s -X POST http://localhost:4002/api/v1/credentials/hec/verify \
  -H 'content-type: application/json' --data '{"degree_number":""}' | jq .

# Stage 2 — proof verification: submit a proof for a closed session.
#   (The Jest plan already does this: UT-015.)

# Stage 3 — transmission: stop the backend, then submit.

# Then read what was recorded:
docker exec nexusid-postgres sh -c 'psql -U "$POSTGRES_USER" -d nexusid_db -At -c "
  SELECT created_at, event_type, metadata->>'\''reason'\''
  FROM audit_logs ORDER BY created_at DESC LIMIT 30;"'
```

> Expect this one to FAIL as it stands. **DEF-003** in
> `docs/evidence/defect-log.md` records that a refused QR redeem and a repeated
> proof submission add **0** audit rows. Fix DEF-003 first, or record NFT-003 as
> failed and point at that defect.

### NFT-022 (NFR-022) — every endpoint is documented

Target: 100% of endpoints listed with method, authentication, request, response
and errors.

```bash
# The routes the server actually mounts:
grep -rhoE 'router\.(get|post|put|delete)\(\s*"[^"]+"' services/backend/src/routes/ \
  | sed 's/router\.//; s/(\s*"/ /; s/"$//' | sort -u \
  | tee /tmp/nexusid-routes.txt
wc -l /tmp/nexusid-routes.txt

# The routes §5.3 documents:
grep -coE 'API-0[0-9]{2}' docs/SRS.md
grep -oE '(GET|POST|PUT|DELETE) /api/v1[^ |]*' docs/SRS.md | sort -u \
  | tee /tmp/srs-routes.txt

# The difference is the gap to close:
comm -3 <(sort /tmp/nexusid-routes.txt) <(sort /tmp/srs-routes.txt)
```

Record the count documented over the count mounted.

### NFT-027 (CI-002, CON-012) — TLS 1.3 only, HTTP redirected

Target: TLS 1.3 accepted, TLS 1.2 and older refused, HTTP redirected to HTTPS.

Needs the Nginx deployment, not `dev-start.sh`:

```bash
docker compose -f infra/docker-compose.yml up -d
HOST=localhost

openssl s_client -connect $HOST:443 -tls1_3 </dev/null 2>&1 | grep -E 'Protocol|Cipher'
openssl s_client -connect $HOST:443 -tls1_2 </dev/null 2>&1 | grep -E 'Protocol|alert|failure'
openssl s_client -connect $HOST:443 -tls1_1 </dev/null 2>&1 | grep -E 'Protocol|alert|failure'
curl -s -o /dev/null -w '%{http_code} -> %{redirect_url}\n' http://$HOST/
```

Expected: TLS 1.3 negotiates; 1.2 and 1.1 fail with a handshake alert; HTTP
returns 301 or 308 to `https://`. Save the output as
`docs/evidence/nft/nft-027-tls.txt`.

### NFT-011 (NFR-011), the remaining half — the nonce is in 20 proofs

The replay half is done (FT-051, IT-009, UT-016). For the inspection half:

```bash
node --input-type=module -e '
const { generateProof } = await import("./packages/sd-jwt/dist/holder.js");
// 20 proofs, then assert every key-binding payload carries a nonce.
' # or simply widen UT-003 to 20 iterations — it already asserts the nonce.
```

### NFT-020 (NFR-020) — revocation notice within 10 s

Needs the device for the arrival time, but the backend half can be timed now:

```bash
# 20 signed issuer revocations, timing the registry write and the notice:
node scripts/nft/nft-001.mjs --cycles=1 >/dev/null   # fixture only
# Then drive POST /api/v1/revocations 20 times and read:
docker exec nexusid-postgres sh -c 'psql -U "$POSTGRES_USER" -d nexusid_db -At -c "
  SELECT created_at, subject_id, reason FROM revocation_entries
  ORDER BY created_at DESC LIMIT 20;"'
```

UT-030 and IT-011 already prove the registry entry and the notice are produced;
what is missing is the 10 s timing to the phone.

---

## Status roll-up

| Group                    | Cases                                 | Needs                                  |
| ------------------------ | ------------------------------------- | -------------------------------------- |
| Scripted                 | NFT-001, 007, 008, 009, 019, 025      | `bash scripts/nft/run-all.sh`          |
| Already executed in Jest | NFT-010, 012, 013, 015, 018, 021, 023 | nothing                                |
| A — physical device      | NFT-002, 014, 016, 017                | the handset, an APK build              |
| B — device + 4G          | NFT-007, 009 (conforming re-run)      | the handset on 4G                      |
| C — testers              | NFT-004, 005, 006, 026                | 5 people, 30 minutes                   |
| D — doable now           | NFT-003, 011, 020, 022, 027           | a terminal; NFT-003 blocked by DEF-003 |
