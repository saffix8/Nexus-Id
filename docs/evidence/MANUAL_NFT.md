# MANUAL_NFT.md — the non-functional tests a script cannot do

SRS §3.6 / Table 6.11. Each entry gives the **target**, the **exact command or
step**, and the **evidence to capture**. Record the observed result in Table
6.11 as you go, and save every file named here so the panel can see it.

The timed cases are scripted and are not in this list — run
`bash scripts/nft/run-all.sh`, or one at a time:

| Script | Case |
| --- | --- |
| `scripts/nft/nft-001-cycles.sh` | NFT-001 |
| `scripts/nft/nft-007-push.sh` | NFT-007 |
| `scripts/nft/nft-008-proofgen.sh` | NFT-008 |
| `scripts/nft/nft-009-cycle-time.sh` | NFT-009 |
| `scripts/nft/nft-011-012-013.sh` | NFT-011, NFT-012, NFT-013 |
| `scripts/nft/nft-021-registry.sh` | NFT-021 |
| `scripts/nft/nft-019-ratelimit.sh` | NFT-019 |
| `scripts/nft/nft-025-load.sh` | NFT-025 |

`scripts/nft/README.md` says which of those run in a conforming environment.
The device-only cases below are the rest.

> **Before you start.**
>
> 1. Bring the stack up: `bash dev-start.sh`.
> 2. Produce the data NFR-010 and NFR-018 inspect:
>    `node scripts/nft/nft-010-outcomes.mjs --cycles=20`.
> 3. For every device step, set the package name first — it is **not**
>    `com.nexusid`:
>    ```bash
>    export PKG=com.nexusidmobiletemp
>    # confirm it:
>    grep applicationId apps/mobile/android/app/build.gradle
>    adb shell pm list packages | grep nexusid
>    ```
>    Every `run-as $PKG` below needs it. `run-as` also needs a **debuggable**
>    build — a release APK will answer `run-as: package not debuggable`.

---

## 1. NFR-010 — no claim value is ever stored or returned

**Target:** after 20 verifications, zero claim values appear in any outcome
response, in the database, or in the logs. Only the condition name, the
outcome, the issuer and the proof hash (BR-015).

The scripted fixture plants known canaries, which is what makes this
searchable: the holder's name is **`NFT Runner`**, the degree number is
**`NFT-<timestamp>`**, and the account is `nft-user-<timestamp>@nft.test`.

```bash
# 1 & 2. Run the 20 verifications AND keep every outcome body the Service
# Provider receives, then check each one for the fixture's claim values:
node scripts/nft/nft-010-outcomes.mjs --cycles=20
#   → docs/evidence/nft/nft-010-outcomes.json   (all 20 bodies, kept verbatim)

# 3. The whole database as text, then hunt for the canaries.
docker exec nexusid-postgres sh -c \
  'pg_dump -U "$POSTGRES_USER" --data-only --inserts nexusid_db' \
  > /tmp/nexusid-dump.sql
grep -cE 'NFT-[0-9]{10,}' /tmp/nexusid-dump.sql   # the degree NUMBER — expect 0
grep -n "degree_number\|registration_number" /tmp/nexusid-dump.sql | head

# 4. What the verification tables hold — the rows BR-015 constrains.
docker exec nexusid-postgres sh -c 'psql -U "$POSTGRES_USER" -d nexusid_db -c "
  SELECT * FROM verification_results ORDER BY verified_at DESC LIMIT 20;"'
docker exec nexusid-postgres sh -c 'psql -U "$POSTGRES_USER" -d nexusid_db -c "
  SELECT event_type, metadata FROM audit_logs ORDER BY created_at DESC LIMIT 30;"'

# 5. The logs.
grep -ric "NFT Runner\|degree_number\|Air University" .dev-logs/ || echo "0 hits"
```

**Read the result carefully — three things look like failures and are not.**

1. `DEGREE_BACHELOR_OR_HIGHER` is a *condition name*, which BR-015 permits.
   Finding it is a pass.
2. **Do not grep for `"Air University"`.** It appears 3 times, and every one is
   legitimate: twice as the `issuer_name` column of `credentials` and once as
   the issuer's name in `issuer_registry`. BR-015 has the outcome record the
   issuer, so this is required, not leaked. Grepping it produces a false fail.
3. The End User's own name is in `users` because they registered it themselves.

A claim *value* is the degree number, the registration number, the university
**as a disclosed attribute**, or a date of birth. What must not appear is an
attribute the credential disclosed reaching `verification_results`,
`audit_logs` or an outcome response.

Check `credentials.metadata` explicitly, since that is the one place a claim
value could plausibly hide:

```bash
docker exec nexusid-postgres sh -c 'psql -U "$POSTGRES_USER" -d nexusid_db -At -c "
  SELECT metadata::jsonb - '"'"'field_labels'"'"' FROM credentials LIMIT 3;"'
```

Observed on this deployment: only `always_visible_fields` and
`selectively_disclosable_fields` — field **names**, never values. That is the
result to record.

**Evidence to capture:** `nft-010-outcomes.json` (which already states
`claim_values_found: []` and the field list returned — `decidedAt`, `issuer`,
`outcome`, `predicate`, `predicateLabel`, `status`), the
`verification_results` and `audit_logs` printouts, the metadata query above,
and the grep counts.

---

## 2. NFR-014 — the device key cannot be exported

**Target:** the key is hardware-backed and non-exportable; zero extraction
attempts succeed.

The attributes have to be read **in the process**, through the Keystore API —
`adb shell dumpsys` does not show them per-alias. Do it with no code change,
in a debug build:

1. `cd apps/mobile && bash scripts/build-apk.sh install` and sign in, so a key
   exists.
2. Attach Android Studio to the running app (Run → Attach Debugger), pause
   anywhere, then open **Evaluate Expression** and run:
   ```java
   java.security.KeyStore ks = java.security.KeyStore.getInstance("AndroidKeyStore");
   ks.load(null);
   java.util.Collections.list(ks.aliases());   // expect to see "biometric_key"
   java.security.Key k = ks.getKey("biometric_key", null);
   k.getEncoded();                             // MUST be null — this IS the failed export
   java.security.KeyFactory kf =
       java.security.KeyFactory.getInstance(k.getAlgorithm(), "AndroidKeyStore");
   android.security.keystore.KeyInfo info =
       kf.getKeySpec(k, android.security.keystore.KeyInfo.class);
   info.isInsideSecureHardware();              // expect true on a real handset
   info.isUserAuthenticationRequired();        // expect true
   info.getSecurityLevel();                    // API 31+: TRUSTED_ENVIRONMENT or STRONGBOX
   ```
   The alias is **`biometric_key`** — `react-native-biometrics` hardcodes it
   (`ReactNativeBiometrics.java`: `protected String biometricKeyAlias = "biometric_key"`).
   The same file shows the key is generated as RSA-2048, `PURPOSE_SIGN`,
   `setDigests(DIGEST_SHA256)`, `SIGNATURE_PADDING_RSA_PKCS1` and
   `setUserAuthenticationRequired(true)`, which is what `KeyInfo` should
   confirm at runtime.

   Use `KeyFactory`, not `SecretKeyFactory`: this is an RSA private key, and
   `SecretKeyFactory` would throw.
3. The other export paths, which must all fail:
   ```bash
   # No export, backup or "show key" action anywhere in the UI — check Profile.
   # The private key must not be in app storage:
   adb shell run-as $PKG ls -R /data/data/$PKG | grep -i "key\|pem"
   # And no code path returns one:
   grep -n "privateKey\|getPrivateKey\|export" apps/mobile/src/services/keystore.service.ts
   ```
   Expected: signing goes only through `createSignature`; nothing returns a key.

**Evidence to capture:** a screenshot of the Evaluate Expression results
(`getEncoded()` → `null`, `isInsideSecureHardware()` → `true`), and "0 of N
export attempts succeeded" with N named.

> On the emulator `isInsideSecureHardware()` is normally **false** — the
> emulator has no TEE. Say which hardware the figure came from; use a real
> handset for the claim.

---

## 3. NFR-016 — stored credentials are unreadable without the key

**Target:** 100% of stored credential records are unreadable without the
Keystore-protected key.

The wallet keeps ciphertext in **AsyncStorage** and the AES key in
**react-native-keychain** (Keystore-backed) — see
`apps/mobile/src/services/storage.service.ts`. So inspect both, and check that
the key is *not* sitting next to the data.

```bash
# Add at least one credential in the app first. Needs a debuggable build.
adb shell run-as $PKG ls -R /data/data/$PKG

# AsyncStorage on Android is a SQLite database, not an XML file:
adb exec-out run-as $PKG cat /data/data/$PKG/databases/RKStorage \
  > /tmp/rkstorage.db
strings /tmp/rkstorage.db | grep -c "AGE_OVER_18\|DEGREE_\|sd_jwt\|BEGIN"   # expect 0
strings /tmp/rkstorage.db | grep -o '"v":[0-9]*,"iv":"[^"]*"' | head         # the AES records

# The whole data directory, in one sweep:
adb exec-out run-as $PKG tar c -C /data/data/$PKG . > /tmp/nexusid-data.tar
strings /tmp/nexusid-data.tar | grep -c "AGE_OVER_18\|DEGREE_\|sd_jwt\|-----BEGIN"

# The AES key's own record, which IS on disk — see the note below:
adb shell run-as $PKG ls /data/data/$PKG/shared_prefs/ /data/data/$PKG/files/datastore/ 2>/dev/null
adb shell run-as $PKG cat /data/data/$PKG/shared_prefs/*.xml 2>/dev/null | head -20
```

Expected: the credential appears only as the `{v,iv,ct}` AES-256-GCM record;
no predicate code, no `sd_jwt`, no PEM. Jest already proves the cipher
(UT-041, FT-017) — this step proves it on the device.

> **Do not expect the AES key to be absent from `/data/data`.**
> `react-native-keychain` keeps its entries in a store named **`RN_KEYCHAIN`**
> (`PrefsStorageBase.kt`: `const val KEYCHAIN_DATA = "RN_KEYCHAIN"`) — in
> `shared_prefs/`, or under `files/datastore/` in the DataStore-backed versions.
> Finding that entry is **not** a failure. What matters is that its value is
> ciphertext wrapped by a non-exportable Keystore key, so it is unusable off the
> device: the bytes should look like base64 with no readable key material, and
> the Keystore key that unwraps it never leaves the hardware (NFR-014 above).
> State it that way in the evidence, or a reader will think it fails.

**Evidence to capture:** the `ls -R` listing, the grep counts (all zero), and
one ciphertext record shown in full.

---

## 4. NFR-017 — failed and cancelled authentication are denied

**Target:** 100% of attempts are denied.

On the emulator, `adb emu finger touch 2` is an unenrolled finger (a failure)
and `adb emu finger touch 1` is the enrolled one.

| # | Step | Expected |
| - | ---- | -------- |
| 1 | Lock screen → wrong finger (`adb emu finger touch 2`) | the wallet stays hidden |
| 2 | Lock screen → Cancel | the wallet stays hidden |
| 3 | Verification request → Approve → wrong finger | no proof is sent; the session stays pending |
| 4 | Verification request → Approve → Cancel | no proof is sent; the session stays pending |

Confirm 3 and 4 at the backend rather than by eye:

```bash
docker exec nexusid-postgres sh -c 'psql -U "$POSTGRES_USER" -d nexusid_db -At -c "
  SELECT id, status FROM verification_requests ORDER BY created_at DESC LIMIT 5;"'
# Expected: still pending, and no verification_results row for it.
```

**Evidence to capture:** 4 of 4 denied, with the status query output for 3 and 4.
(FT-020 and BRT-009 already prove the gate's logic.)

---

## 5. NFR-018 — no plaintext password or API key in the database

**Target:** zero plaintext passwords and zero plaintext API keys at rest.

The fixture's known secrets are the canaries: the End User's password
**`NftRunner#2026`**, the Service Provider's **`NftShop#2026`**, and the API key
the provider was issued (printed by the script; it is shown once, per API-043).

```bash
# Password hashes must be Argon2 or bcrypt, never the password itself.
docker exec nexusid-postgres sh -c 'psql -U "$POSTGRES_USER" -d nexusid_db -At -c "
  SELECT email, left(password_hash, 12) FROM users LIMIT 10;"'
# Observed on this deployment: $2a$12$ — bcrypt, cost 12.

docker exec nexusid-postgres sh -c 'psql -U "$POSTGRES_USER" -d nexusid_db -c "
  SELECT * FROM verifiers LIMIT 5;"' | head -30

# Then sweep the whole dump for the canaries:
docker exec nexusid-postgres sh -c \
  'pg_dump -U "$POSTGRES_USER" --data-only --inserts nexusid_db' > /tmp/nexusid-dump.sql
grep -c "NftRunner#2026\|NftShop#2026" /tmp/nexusid-dump.sql        # expect 0
grep -ic "password" /tmp/nexusid-dump.sql | head                     # inspect the columns found

# Paste the API key the script printed, and confirm only its digest is stored:
grep -c "<the api key>" /tmp/nexusid-dump.sql                        # expect 0

# verifiers.api_key holds a 64-character hex digest, and api_key_prefix holds
# only the readable prefix shown once at creation (API-043):
docker exec nexusid-postgres sh -c 'psql -U "$POSTGRES_USER" -d nexusid_db -At -c "
  SELECT api_key_prefix, length(api_key) FROM verifiers LIMIT 5;"'
# Expected: length 64, and the prefix never equal to the whole key.

# The logs must not hold them either:
grep -rc "NftRunner#2026\|NftShop#2026" .dev-logs/ || echo "0 hits"
```

**Evidence to capture:** the hash prefixes, the `verifiers` row showing a hashed
key, and the zero grep counts for all three canaries.

---

## 6. NFR-004, NFR-005, NFR-006 — the walkthrough with 5 testers

Run as one 30-minute session with 5 people. Write each person's result on a
sheet; the counts are the evidence. Do not coach, and do not answer questions
until the task ends.

### NFR-004 — at most 2 interactions to approve, 1 to decline

Hand the unlocked phone over with a request already on screen. Count taps.

- Approve = Approve + fingerprint = **2**
- Decline = Decline = **1** (2 if a confirmation appears)

Record which convention you counted and keep it the same for all 5.

**Evidence:** a table of 5 rows — tester, taps to approve, taps to decline.

### NFR-005 — the request screen is understood, and names no cryptography

Show the request screen and ask: *"What is this website asking for, and what
does it learn about you?"*

Two separate claims:
1. **No cryptographic term on the screen.** Check it mechanically, not by eye:
   ```bash
   grep -rniE "sd-jwt|jwt|nonce|digest|salt|hash|signature|rsa|sha-?256|disclosure|keystore" \
     apps/mobile/src/screens/RequestScreen.tsx \
     apps/mobile/src/components/ConsentSheet.tsx
   ```
   Observed: **1 hit**, a comment in `RequestScreen.tsx` ("Signing with the
   Keystore key opens…"). Nothing in a user-visible string. FT-025 already
   asserts this; the grep is the evidence for the panel.

   "predicate" is deliberately left out of that pattern: it is the identifier
   used throughout both files, so including it returns 12 hits that are all
   imports, props and comments. One of them does render, though —
   `ConsentSheet.tsx:127` shows `{p.predicate}`, the raw condition code, under
   the label:
   ```bash
   grep -n "p.predicate\|predicateLabel\|predicateSentence" apps/mobile/src/components/ConsentSheet.tsx
   ```
   So the screen does show `DEGREE_BACHELOR_OR_HIGHER` beneath its plain-language
   label. That is a condition code, not a cryptographic term, so it does not
   breach NFR-005 — but the panel may ask, and the testers in part 2 may
   mention it. Note it, and note whether any tester was confused by it.
2. **At least 4 of 5 answer correctly** — they must say which single fact is
   shared and that the value itself is not.

**Evidence:** the grep output, and the 5 verbatim answers with a correct/incorrect mark.

### NFR-006 — provider onboarding under 10 minutes

Time 3 of the 5 from opening `/auth/provider-register` to a **saved
requirement**, with the portal only and no help. Stop the clock when the
requirements page confirms the save.

**Evidence:** 3 stopwatch times, each under 10:00, and the saved predicate for each.

---

## 7. NFR-026 — contrast at least 4.5:1 on every screen

**Target:** every screen meets 4.5:1.

Do **not** point a CLI scanner at the dashboard routes while signed out — it
follows the redirect and audits the login page several times, which looks like a
pass and proves nothing. Audit the public routes from the CLI, and the
authenticated ones in a signed-in browser.

```bash
# Public routes — safe to audit headlessly.
for p in / /auth/login /auth/register /auth/provider-register; do
  echo "== $p"
  npx --yes @axe-core/cli "http://localhost:3000$p" --rules color-contrast --exit 0
done 2>&1 | tee docs/evidence/nft/nft-026-public.txt
```

For the signed-in routes (`/dashboard`, `/dashboard/credentials`,
`/dashboard/history`, `/dashboard/devices`, `/verifier/dashboard`,
`/verifier/requirements`, `/verifier/api-keys`, `/verifier/integration`): sign
in with Chrome, then run **Lighthouse → Accessibility** per route, or the axe
DevTools extension, and save each report. For the phone and the extension
popup, screenshot each screen and check the pairs against `docs/DESIGN.md` §3
with a contrast checker.

**Evidence to capture:** `nft-026-public.txt`, one saved report per
authenticated route, and a table of the worst pair per screen with its ratio.

---

## 8. NFR-021 — a test issuer by registry entry only, zero code changes

**Target:** a new issuer is added by a registry entry alone; zero code changes,
and its credentials are accepted.

**This is now scripted** — it was a failure until 2026-12-05 and is a pass now:

```bash
bash scripts/nft/nft-021-registry.sh
```

It generates a fresh RSA issuer identity, adds `test.example.pk` to the registry
with **one SQL INSERT and no code change**, has that issuer sign a credential
carrying `DEGREE_BACHELOR_OR_HIGHER`, then checks the whole path and removes the
row again. Observed: **6/6 checks pass**, ending in a recorded `VERIFIED`
outcome naming `test.example.pk`.

To do it by hand instead:

```bash
# 1. Add the issuer. The columns are issuer_id, name, category, jwks_url,
#    public_key, active. `category` is the one that matters here.
docker exec -i nexusid-postgres sh -c 'psql -U "$POSTGRES_USER" -d nexusid_db' <<'SQL'
INSERT INTO issuer_registry (issuer_id, name, category, jwks_url, public_key, active)
VALUES ('test.example.pk', 'Test Issuer', 'education',
        'http://localhost:4099/.well-known/jwks.json', '<the issuer SPKI PEM>', true);
SQL

# 2. It appears through the API with no rebuild.
curl -s http://localhost:4000/api/v1/issuers | jq '.data[].issuerId'

# 3. A credential record for it is accepted (API-014).
curl -s -X POST http://localhost:4000/api/v1/credential-records \
  -H "authorization: Bearer <a device token>" -H 'content-type: application/json' \
  --data '{"credential_id":"<the credential jti>","issuer_id":"test.example.pk",
           "category":"education","expires_at":"2027-01-01T00:00:00Z"}' | jq .

# 4. Clean up.
docker exec nexusid-postgres sh -c $'psql -U "$POSTGRES_USER" -d nexusid_db -c "DELETE FROM issuer_registry WHERE issuer_id = \'test.example.pk\';"'
```

### What was wrong, and what changed

Two gates were keyed to the four known issuer IDs in code, so a registry-only
issuer got past neither:

| Gate | Was | Symptom |
| --- | --- | --- |
| API-014 `registerCredentialRecord` | compared the category against a hardcoded `ISSUER_CATEGORY` map | **422 CATEGORY_MISMATCH** |
| ALG-002 step 3 | compared the issuer against `PREDICATE_CATALOG[predicate].issuer` | **400 WRONG_ISSUER** |

`issuer_registry` had no `category` column at all, so the category could only
ever come from that map. The fix:

- **Migration `20261205110242_issuer_registry_category`** adds
  `issuer_registry.category`, backfills the four issuers with exactly the pairs
  the map held, and constrains it with a CHECK to the four categories the
  predicate catalog defines. It refuses to run if it finds a row whose category
  it cannot determine, rather than guessing.
- **`registerCredentialRecord`** reads `issuer.category` from the row it already
  fetches.
- **ALG-002 step 3** now compares the predicate's category against the issuer's
  *registered* category, via `services/backend/src/lib/issuer-category.ts`. The
  code's own comment always said the rule was category-based (BR-010); the
  implementation was narrower than its comment.
- `ISSUER_DISPLAY_NAMES` went the same way, so a new issuer's credentials show
  its registered name instead of its bare DID.

**BR-010 is still enforced** — that is the sixth check in the script. An issuer
registered for `education` that signs `AGE_OVER_18` is still refused with
`WRONG_ISSUER`, so widening the rule to a category did not open a hole.

**Evidence to capture:** the script's 6/6 output,
`docs/evidence/nft/nft-021-registry-issuer.csv`, and the `VERIFIED` outcome
naming the new issuer.

## 9. NFR-022 — every endpoint is documented

**Target:** 100% of endpoints documented with method, authentication, request,
response and errors.

**Two greps that look right and are not.** Listing the mounted routes with
`grep -E 'router\.(get|post)\(\s*"'` finds **7 of 58**, because this codebase
writes `router.post(` and the path on the next line — and a route's full path is
its router's mount prefix plus its own, which a grep cannot know. On the other
side, `grep -oE '(GET|POST) /api/v1...' docs/SRS.md` finds **0**, because SRS
§5.3 is a table that puts the method and the path in separate cells:

```
| API-030 | IF-004 | POST | /api/v1/verification/sessions | ... |
```

so the two are never adjacent in the text. Use the lister, which parses both
sides and diffs them:

```bash
node scripts/nft/list-routes.mjs             # the 58 routes actually mounted
node scripts/nft/list-routes.mjs --compare   # the NFT-022 measurement
```

At the time of writing that reports:

| | Count |
| --- | --- |
| Mounted in the backend | 58 |
| Documented in SRS §5.3 | 51 |
| Documented **and** mounted | 37 (63.8% of mounted) |
| Mounted but undocumented — **the NFR-022 gap** | 21 |

Read the second list of the output with care: the lister reads
`services/backend` only, so SRS entries served by the **issuer services**
(:4001–4004) and by the **web portal's** own Next.js routes
(`/api/auth?action=...`) show up as "not mounted" although they are mounted
elsewhere. Check those by hand before calling any of them an SRS error.

What survives that check is a genuine discrepancy. One already found:
**API-021 `POST /api/v1/users/challenge`** is specified in SRS §5.3 (and in
`.claude/rules/backend.md`) but answers **404** on the running backend —
```bash
curl -s -o /dev/null -w '%{http_code}\n' -X POST \
  http://localhost:4000/api/v1/users/challenge -H 'content-type: application/json' -d '{}'
```
Likewise SRS gives API-042 as `POST /api/v1/verifiers` while the server mounts
`POST /api/v1/verifiers/register`.

Internal routes (`/credentials/linkedin/_internal/complete`) and health checks
may legitimately be undocumented — list them as deliberate exclusions rather
than counting them as gaps.

**Evidence to capture:** the full `--compare` output, the documented-over-mounted
count with the exclusions named, and the 404 above.

---

## 10. CI-002 — TLS 1.3 accepted, 1.2 and older refused, HTTP redirected

**Target:** TLS 1.3 negotiates; TLS 1.2 and older are refused; HTTP redirects
to HTTPS.

Needs the Nginx deployment, not `dev-start.sh` — and the ports collide, so stop
the dev stack first.

```bash
bash dev-stop.sh
docker compose -f infra/docker-compose.yml up -d
docker compose -f infra/docker-compose.yml ps
HOST=localhost

# 1.3 must negotiate:
openssl s_client -connect $HOST:443 -tls1_3 </dev/null 2>&1 | grep -E 'Protocol|Cipher'

# 1.2 and older must be refused BY THE SERVER:
openssl s_client -connect $HOST:443 -tls1_2 -cipher 'DEFAULT:@SECLEVEL=0' </dev/null 2>&1 \
  | grep -E 'Protocol|alert|handshake failure'
openssl s_client -connect $HOST:443 -tls1_1 -cipher 'DEFAULT:@SECLEVEL=0' </dev/null 2>&1 \
  | grep -E 'Protocol|alert|handshake failure|no protocols available'

# HTTP must redirect:
curl -s -o /dev/null -w '%{http_code} -> %{redirect_url}\n' http://$HOST/
```

> **The `-cipher 'DEFAULT:@SECLEVEL=0'` matters.** This machine runs OpenSSL
> 3.0.13, whose *client* refuses TLS 1.1 on its own with
> `no protocols available` before a packet is sent. Without lowering the
> security level you are recording your own client's refusal and calling it the
> server's — a false pass. The evidence you need is a server
> **`alert protocol version`** or `handshake failure`. If OpenSSL 3 refuses
> outright even then, use `nmap --script ssl-enum-ciphers -p 443 $HOST` or
> `testssl.sh` and save that output instead.

**Evidence to capture:** all four outputs saved as
`docs/evidence/nft/nft-027-tls.txt`, each with the command above it, and the
redirect's status code and target.

---

## Device markers — in the app as of 2026-12-05

NFT-007, NFT-008 and NFT-009 are specified against the **handset's** clock, which
the scripts read from the app's own log. The five marker lines are now in
`apps/mobile`:

| File | Line | Mark |
| --- | --- | --- |
| `src/services/api.service.ts` | in `getPendingRequests` | `arrive` |
| `src/screens/RequestScreen.tsx` | in `approve()` | `approve` |
| `src/services/crypto.service.ts` | in the `sign` callback | `sign_start`, `sign_done` |
| `src/lib/proof.ts` | after `generateProofForVerification` | `proof_done` |

`arrive` is emitted once per request, not once per poll tick
(`api.service.ts` keeps a `nftArrived` set for that). The specification below
is what they emit, and is kept here because the join depends on it.

> `docs/evidence/nft/MANUAL-CHECKLIST.md` tells you to run
> `adb logcat -s NexusID:V`. **That returns nothing** — no code logs under a
> `NexusID` tag, and React Native's `console.log` lands under `ReactNativeJS`.

**The line** (one per event, no claim values, so NFR-010 stays clean):

```ts
console.log(`NEXUSID_NFT ev=arrive sid=${requestId} t=${Date.now()}`);
```

| `ev` | Where it goes | `sid` | Serves |
| --- | --- | --- | --- |
| `arrive` | where the API-034 poll first sees a `requestId` (`api.service`) | `requestId` | NFR-007 |
| `approve` | the ConsentSheet approve handler, before `buildProof` | `requestId` | NFR-009 |
| `sign_start` | `crypto.service.ts`, just before `keystoreService.signData` | **`nonce`** | NFR-008 |
| `sign_done` | the same `sign` callback, right after it returns | **`nonce`** | NFR-008 |
| `proof_done` | `proof.ts`, after `generateProofForVerification` returns | **`nonce`** | NFR-008 |

**The `sid` column is not a detail — get it wrong and NFT-008 reports nothing.**
`generateProofForVerification` has no `requestId` in scope, only the nonce, so
all three signing marks must carry **`sid=<nonce>`** and `nft-008-proofgen.sh`
joins them on it. `proof.ts` has `request.nonce` available at the `proof_done`
site, so use that there too rather than the requestId. `arrive` and `approve`
carry the `requestId`, which is what `nft-007` and `nft-009` join on.

So, concretely:

```ts
// api.service.ts — the API-034 poll, first time it sees this requestId
console.log(`NEXUSID_NFT ev=arrive sid=${r.requestId} t=${Date.now()}`);

// ConsentSheet — the approve handler, before buildProof
console.log(`NEXUSID_NFT ev=approve sid=${request.requestId} t=${Date.now()}`);

// crypto.service.ts — inside the sign callback
sign: async input => {
  console.log(`NEXUSID_NFT ev=sign_start sid=${nonce} t=${Date.now()}`);
  const started = Date.now();
  const sig = await this.keystoreService.signData(userId, input, promptMessage);
  console.log(`NEXUSID_NFT ev=sign_done sid=${nonce} t=${Date.now()} ms=${Date.now() - started}`);
  return sig;
}

// proof.ts — after generateProofForVerification returns
console.log(`NEXUSID_NFT ev=proof_done sid=${request.nonce} t=${Date.now()}`);
```

Nothing above logs a claim value — only an opaque id and a clock reading — so
NFR-010 is unaffected.

Two things to know before trusting the numbers:

- **NFR-008 cannot be measured exactly.** `react-native-biometrics`'
  `createSignature` authenticates and signs in a single native call, so
  "authentication success" is not observable from JS. `sign_start → proof_done`
  therefore still contains the time the person spent at the prompt: it is an
  **upper bound**, and if it is inside 2 s the requirement's own interval is
  too. `nft-008-proofgen.sh --device` reports it that way and gives
  `sign_done → proof_done` as the lower bound.
- **The markers survive a release build.** `apps/mobile/babel.config.js` has no
  `transform-remove-console` (its only plugin is `react-native-worklets/plugin`),
  so `console.log` is kept in release builds too. If that plugin is ever added,
  the markers become debug-only — say which build each figure came from.

To run them:

```bash
bash scripts/nft/nft-007-push.sh --device --requests=50
bash scripts/nft/nft-008-proofgen.sh --device --generations=50
bash scripts/nft/nft-009-cycle-time.sh --device --cycles=50
```

Each reads the marks with `adb logcat`, removes the device-to-host clock offset
it measures over adb, and writes a `*-device-*.csv` beside the others. Put the
phone on 4G and point `apps/mobile/src/config.ts` at the laptop's reachable
address for the conforming run.

---

## Roll-up

| # | Case | Needs | Expected outcome |
| - | ---- | ----- | ---------------- |
| 1 | NFR-010 | a terminal | **PASS** — 0 claim values in 20 captured bodies |
| 2 | NFR-014 | handset + Android Studio debugger | PASS on hardware |
| 3 | NFR-016 | handset, debuggable build | PASS |
| 4 | NFR-017 | emulator or handset | PASS |
| 5 | NFR-018 | a terminal | **PASS** — bcrypt hashes, API keys stored as digests |
| 6 | NFR-004/005/006 | 5 testers, 30 minutes | — |
| 7 | NFR-026 | signed-in browser | — |
| 8 | NFR-021 | a terminal | **PASS** — scripted, 6/6 (was a failure until 2026-12-05) |
| 9 | NFR-022 | a terminal | **gap found** — 37 of 58 mounted routes documented |
| 10 | CI-002 | the compose deployment | PASS |

`docs/evidence/nft/MANUAL-CHECKLIST.md` holds the cases outside this list —
NFT-002 (error within 5 s), NFT-003 (error logging, blocked by DEF-003) and
NFT-020 (revocation notice within 10 s).
