# Test Summary — SRS Table 6.12

NexusID · Sprint 4 (7–15 December 2026) · executed against `main` at commit `4e1feb6`
Run date: 4 December 2026

Command: `npm test --workspace=services/backend`
Result: **13 suites, 347 tests, 345 passed, 2 failed, 59 s**

Every cryptographic operation in the run is real. Credentials are minted by
`@nexusid/sd-jwt/issuer` with RSA-2048 keys, proofs are built by the shared
holder or by the on-device holder (`apps/mobile/src/crypto/holder.ts`) and
checked by the backend's own ALG-002 path. No crypto primitive is mocked. The
only stand-ins are the external push service (DEP-001) and the React Native
native modules, which are replaced by the in-memory stubs in
`services/backend/test-stubs/` so the real on-device wallet code — the
AES-256-GCM credential store, the wallet rules and the in-app authentication
gate — runs inside the suite.

---

## Table 6.12: Test Summary

| Test Type                           | Planned | Executed | Passed  | Failed | Blocked | Pass Rate |
| ----------------------------------- | ------- | -------- | ------- | ------ | ------- | --------- |
| Unit (UT-001 to UT-042)             | 42      | 42       | 41      | 1      | 0       | 97.6%     |
| Functional (FT-001 to FT-053)       | 53      | 51       | 51      | 0      | 2       | 100%      |
| Business rules (BRT-001 to BRT-040) | 40      | 39       | 38      | 1      | 1       | 97.4%     |
| Integration (IT-001 to IT-016)      | 16      | 16       | 16      | 0      | 0       | 100%      |
| Non-functional (NFT-001 to NFT-027) | 27      | 8        | 8       | 0      | 0       | 100%      |
| **Total**                           | **178** | **156**  | **154** | **2**  | **3**   | **98.7%** |

Pass rate is passed ÷ executed. Nineteen non-functional cases were not executed
in this session: they are timed on a physical device or over 4G, run with
testers, or need the browser matrix, the TLS deployment or a load generator.
They are listed in §4 with what each needs, and are the remaining Sprint 4
task. Planned = executed + blocked + not executed in every row.

Both failures are the same defect, DEF-001 (`docs/evidence/defect-log.md`).
No Critical defect was found.

---

## 1. Unit tests — SRS Table 6.1

42 planned, 42 executed, 41 passed, 1 failed.

`services/backend/src/__tests__/srs/ut.test.ts` carries all 42 IDs; UT-013 and
UT-028 and UT-030 to UT-033 are also executed by the existing
`revocation-registry.test.ts` and `account-recovery.test.ts`, which carry those
IDs in their own test names.

| Case             | Algorithm or validator                                                                                       | Result             |
| ---------------- | ------------------------------------------------------------------------------------------------------------ | ------------------ |
| UT-001 to UT-005 | ALG-001 GenerateProof, on the device                                                                         | Pass               |
| UT-006 to UT-015 | ALG-002 VerifyProof, at the backend                                                                          | Pass               |
| UT-016, UT-017   | ALG-003 ConsumeNonce, incl. 10 concurrent submissions                                                        | Pass               |
| UT-018 to UT-020 | ALG-004 CredentialStatus, incl. offline                                                                      | Pass               |
| UT-021, UT-022   | ALG-005 ExpireSessions                                                                                       | Pass               |
| UT-023 to UT-025 | ALG-006 ValidateQrCode                                                                                       | Pass               |
| UT-026 to UT-029 | ALG-007 AuthenticateDevice                                                                                   | Pass               |
| UT-030 to UT-033 | ALG-008 AcceptIssuerRevocation                                                                               | Pass               |
| UT-034, UT-035   | ALG-009 RotateApiKey                                                                                         | Pass               |
| **UT-036**       | **Email address accepted and stored in lower case**                                                          | **Fail — DEF-001** |
| UT-037 to UT-042 | Email format, password length, predicate catalog, bcrypt cost 12, encrypted credential store, PEM public key | Pass               |

Notes on the two cases whose SRS wording describes a design the schema
implements differently (DEF-006, deferred):

- **UT-016** was executed against the behaviour the requirement asks for — the
  nonce is used exactly once and the session closes — rather than against a
  `nonce_used_at` column and a VERIFYING status, which the schema does not
  have. Single use is enforced by the `used_nonces` primary key, and UT-017
  shows exactly one of ten concurrent submissions wins.
- **UT-034 and UT-035** were executed against the `verifiers` row that holds
  the key hash, the display prefix and the rotation time, not against an
  `api_keys` table. The assertions the SRS names are all met: the new key is
  returned once, the previous key is refused immediately (401), exactly one key
  is active, only the SHA-256 hash is stored, and the prefix is the key's first
  eight characters.

## 2. Functional tests — SRS Table 6.2

53 planned, 51 executed, 51 passed, 2 blocked.

`services/backend/src/__tests__/srs/ft.test.ts` carries 44 IDs. Seven more are
executed by suites that already carried them: FT-013 and FT-014 and FT-019 by
`wallet-management.test.ts`, FT-018 and FT-022 and FT-023 by
`revocation-registry.test.ts`, FT-042 by `account-recovery.test.ts`. FT-041 and
FT-043 and FT-047 are executed twice — once here and once in
`portal-reverify.test.ts`.

**Blocked (2):**

| Case   | What it needs                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| FT-004 | A physical Android device. The assertions are that the private key cannot be exported, that signing succeeds only through Android Keystore and that the key attributes report hardware backing — none of which a Node process can observe. The halves that can be checked were: the backend holds a public key linked to the account and rejects a malformed PEM (UT-042), and the key reaches it over the registration route (API-019).                         |
| FT-038 | A loaded extension in a real Chrome window. "A browser notification appears" needs `chrome.notifications` to actually fire. The code path was verified instead under the FR-033 re-verification: the background worker calls `chrome.notifications.create` inside the relay path (so it does not depend on the popup being open), the message names the platform and the condition and says to check the phone, and `notifications` is declared in the manifest. |

## 3. Business rules tests — SRS Table 6.9

40 planned, 39 executed, 38 passed, 1 failed, 1 blocked.

`services/backend/src/__tests__/srs/brt.test.ts` carries 29 IDs — one per rule
column of Tables 6.3 to 6.6 and one per single-condition rule. The Table 6.7
and 6.8 columns (BRT-021 to BRT-027) are executed by
`revocation-registry.test.ts` and `account-recovery.test.ts`; BRT-032 to
BRT-034 by `wallet-management.test.ts`.

| Decision table                  | Cases                                                    | Result                                            |
| ------------------------------- | -------------------------------------------------------- | ------------------------------------------------- |
| 6.3 Proof acceptance            | BRT-001 to BRT-007                                       | Pass — each rule column gives its own reason code |
| 6.4 Credential use on the phone | BRT-008 to BRT-012                                       | Pass                                              |
| 6.5 QR code acceptance          | BRT-013 to BRT-016                                       | Pass                                              |
| 6.6 Session creation            | BRT-017 to BRT-020                                       | Pass                                              |
| 6.7 Issuer revocation           | BRT-021 to BRT-024                                       | Pass                                              |
| 6.8 Account recovery            | BRT-025 to BRT-027                                       | Pass                                              |
| **Single-condition**            | **BRT-028 (BR-001)**                                     | **Fail — DEF-001**                                |
| Single-condition                | BRT-029 to BRT-031, BRT-033 to BRT-037, BRT-039, BRT-040 | Pass                                              |

**Blocked (1):** BRT-038 (BR-017) — "try to export the device private key
through the application and through the Android Keystore API". Needs the device
and the Keystore API. The code side was read instead: no function in
`keystore.service.ts` returns a private key, and signing goes only through
`createSignature`.

Two cases worth naming, because they are the ones a panel is likeliest to ask
about:

- **BRT-031 (BR-010)** was executed with three simulated issuer services
  running over real HTTP, each recording every request body it received. The
  National Identity values reached the national identity issuer only; the
  education and enrollment issuers received nothing, and neither the backend's
  stored records nor its audit log contains the CNIC or the date of birth.
- **BRT-036 (BR-015)** ran 20 verifications and then read the database: each
  `verification_results` row holds the outcome, the condition code, the proof
  hash and the issuer, the row has no other column, and no stored record or
  audit row contains a disclosure, an `sd_jwt` or a claim value.

## 4. Integration tests — SRS Table 6.10

16 planned, 16 executed, 16 passed.

`services/backend/src/__tests__/srs/it.test.ts` carries IT-001 to IT-009 and
IT-014 to IT-016. IT-010 and IT-011 are executed by
`revocation-registry.test.ts`, IT-012 by `portal-reverify.test.ts` and IT-013 by
`account-recovery.test.ts`.

**IT-016 (TXN-001)** is the case the sprint asked for specifically, so it is
worth stating what it does. In this schema the End User's history _is_ the
session row (`verification_requests`, read by API-038 once its status is no
longer pending), so TXN-001's three writes are the `verification_results` row,
the status change that makes the history entry visible, and the `audit_logs`
row. All three are in one transaction in `VerificationService.closeSession`.
The test forces a real PostgreSQL error — a `NOT VALID` CHECK constraint added
to the test database for the duration of one submission — at three points:

1. on the **outcome insert**, the first write;
2. on the **audit row**, the last write, after the status change and the
   outcome row have already been written inside the transaction;
3. on a **decline**, which writes no outcome row at all.

In every case the session was still `pending`, `completed_at` and `rejected_at`
were null, there was no `verification_results` row, no history entry appeared
for the End User, and the Service Provider read PENDING rather than a
half-recorded outcome. **TXN-001 holds: the outcome, the history entry and the
session status change together or not at all.** The ordinary path was then run
again in the same test to show the constraints were removed and nothing was
left behind.

One consequence of this path is recorded as DEF-002: the nonce is consumed
before the transaction, so after a rollback the session cannot be retried and
can only expire. That is a separate defect from TXN-001, which is satisfied.

## 5. Non-functional tests — SRS Table 6.11

27 planned, 8 executed, 8 passed, 19 not executed.

The eight executed are the ones whose target is asserted exactly by a case of
this run, with nothing timed on hardware:

| Case    | NFR     | Target                                                                                    | Observed                                                                                                              | Evidence                                   |
| ------- | ------- | ----------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| NFT-010 | NFR-010 | 0 claim values in the outcome responses, the database and the logs after 20 verifications | 0                                                                                                                     | BRT-036                                    |
| NFT-012 | NFR-012 | Every proof carries a timestamp; 59 s accepted, 61 s rejected                             | 60 s accepted, 61 s rejected; `iat` present in every proof                                                            | UT-003, UT-011                             |
| NFT-013 | NFR-013 | 100% of proofs from a revoked credential or device key rejected                           | 100%                                                                                                                  | UT-013, BRT-007                            |
| NFT-015 | NFR-015 | 100% of proofs with one byte changed fail                                                 | 100% across all three parts — issuer JWT (UT-005), disclosure (`verification-flow.test.ts`), key-binding JWT (UT-007) | UT-005, UT-007                             |
| NFT-018 | NFR-018 | 0 plaintext passwords, 0 plaintext API keys                                               | 0; passwords are bcrypt at cost 12, keys are SHA-256 hex                                                              | UT-035, UT-040, `api-key-security.test.ts` |
| NFT-019 | NFR-019 | First 60 of 120 requests in a minute accepted, the rest rejected                          | 60 accepted, 61st rejected with 429 and `Retry-After`; per provider                                                   | `api-key-security.test.ts`                 |
| NFT-021 | NFR-021 | A test issuer works after one registry entry, 0 code changes                              | 0 code changes; the entry alone resolves the endpoint and key                                                         | FT-007, FR-004 re-verification             |
| NFT-023 | NFR-023 | At least 70% statement coverage of the backend business logic                             | **79.5%**                                                                                                             | §7 below                                   |

**Not executed (19)** — the remaining Sprint 4 task, with what each needs:

| Case                               | Needs                                                                                                                                |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| NFT-001, NFT-009, NFT-025          | 100 and 50 timed cycles over 4G with a load generator                                                                                |
| NFT-002, NFT-007, NFT-008, NFT-020 | Timings on the target Android device, some over 4G                                                                                   |
| NFT-003                            | Error injection at issuance, generation and transmission, with the logs inspected (DEF-003 already shows two paths that log nothing) |
| NFT-004, NFT-005, NFT-006          | At least 3 to 5 testers                                                                                                              |
| NFT-011                            | 20 proofs inspected for the nonce (UT-003 covers one; the replay half is done)                                                       |
| NFT-014, NFT-016, NFT-017          | A physical device and the Keystore API                                                                                               |
| NFT-022                            | A route-by-route comparison of §5.3 with the server's route list                                                                     |
| NFT-024                            | Chrome, Firefox and Edge at 360, 768 and 1920 px                                                                                     |
| NFT-026                            | A contrast checker on every screen                                                                                                   |
| NFT-027                            | The Nginx TLS deployment and a TLS test client                                                                                       |

---

## 6. Sprint 4 re-verification — SRS §4.7.2

`services/backend/src/__tests__/srs/sprint4.test.ts` — 38 tests, all passed.

The five requirements the sprint plan names for re-verification each have a
dedicated case:

| Requirement                            | Re-verified                                                                                                                                                                                                                    | Result |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------ |
| FR-004 Issuer public key registry      | All four categories resolve to an endpoint and an RSA public key; a new issuer works from one registry entry; an unregistered key and an inactive entry are both refused by ALG-002                                            | Pass   |
| FR-016 Credential expiry               | Valid one second before the expiry instant, Expired at it; never selected for a proof; refused by ALG-002 with `CREDENTIAL_EXPIRED`                                                                                            | Pass   |
| FR-024 Verification request expiry     | The window is 120 s from session creation; the sweep closes it; the outcome is EXPIRED; it can no longer be approved or declined; an ALG-005 audit row records the closure                                                     | Pass   |
| FR-033 In-browser request notification | Raised in the relay path through `chrome.notifications`, so it does not need the popup; names the platform and the condition and says to check the phone; the permission is declared; the page shows the pending state at once | Pass   |
| FR-034 Display verification result     | The extension's poll returns all four outcomes and each matches the recorded outcome; the browser has a state for all four and sends `verified_fields: {}`, so no claim value reaches the page                                 | Pass   |

**All 31 High requirements** of Table 3.1 then pass a traceability check: each
names at least one Chapter 6 case, and every case it names exists in a suite
that ran in this session or is one of the three recorded as blocked. A
requirement whose only evidence were a test nobody wrote would fail this check.

## 7. Coverage report — NFR-023

Produced with the full suite and the HTML report in
`docs/evidence/coverage/index.html`.

**Business logic modules** — `src/services`, `src/controllers`, `src/middleware`
and `src/lib`, excluding the external adapters and the modules outside the
45 FRs (`notification.service.ts` and `email.service.ts`, which are the
DEP-001 and mail boundaries and are replaced by stubs; `blockchain.service.ts`,
`zkp.service.ts` and `fraud-detection.service.ts`, which are not part of the
specified system):

| Metric         | Covered | Total | %         |
| -------------- | ------- | ----- | --------- |
| **Statements** | 803     | 1010  | **79.5%** |
| Branches       | 342     | 522   | 65.5%     |
| Functions      | 147     | 176   | 83.5%     |
| Lines          | 772     | 956   | 80.8%     |

**NFR-023 is met: 79.5% statement coverage against a target of 70%.**

Per module, the services that carry the algorithms are well above the target:

| Module                                                | % Stmts |
| ----------------------------------------------------- | ------- |
| `verification.service.ts` (ALG-002, ALG-003, ALG-005) | 93.2%   |
| `revocation.service.ts` (ALG-008)                     | 93.0%   |
| `verifier-account.service.ts` (ALG-009)               | 93.5%   |
| `qr-challenge.service.ts` (ALG-006, ALG-007)          | 93.5%   |
| `recovery.service.ts` (FR-037)                        | 92.4%   |
| `rate-limit.middleware.ts` (NFR-019)                  | 92.9%   |
| `auth.controller.ts`                                  | 81.5%   |
| `api-key.middleware.ts`                               | 81.5%   |
| `web-auth.controller.ts`                              | 78.2%   |
| `pairing.service.ts`                                  | 68.2%   |
| `error.middleware.ts`                                 | 59.6%   |
| `auth.middleware.ts`                                  | 55.1%   |
| `credentials.service.ts`                              | 26.4%   |

Two figures deserve a sentence each, since a reader will ask:

- `credentials.service.ts` at 26.4% is almost entirely the LinkedIn OAuth proxy
  (lines 102–207), which needs a live LinkedIn authorisation and cannot run
  offline. The part of the module the plan exercises — API-014 credential
  metadata registration and the credential listing — is covered. The legacy
  self-revoke helpers (lines 318–450) are a genuine gap.
- `auth.middleware.ts` at 55.1% is mostly the unused branches of the role
  guards; the device-JWT and portal-JWT paths used by every case above are
  covered.

**Whole scope, for completeness** — the same four directories with nothing
excluded, that is including the blockchain, ZKP, fraud-detection, notification
and email modules:

| Metric     | Covered | Total | %     |
| ---------- | ------- | ----- | ----- |
| Statements | 835     | 1228  | 68.0% |
| Branches   | 359     | 608   | 59.0% |
| Functions  | 151     | 204   | 74.0% |
| Lines      | 804     | 1169  | 68.8% |

On that broader scope the figure is 68.0%, below the 70% target. The difference
is five modules totalling roughly 220 uncovered statements: `zkp.service.ts`
(0%, 225 lines) and `blockchain.service.ts` (9%, 341 lines) implement
approaches the SRS does not specify and nothing in the 45 FRs calls them, and
`fraud-detection.service.ts` (0%) is a hook to the ML service. Removing dead
code, or putting those three modules behind an explicit "out of scope" note in
§5.1, would make the two figures agree. That is a Sprint 4 clean-up item, not a
defect, and it is recorded here so the number in the document can be defended
either way.

---

## 8. How to reproduce

```bash
# Postgres must be up; the suites use nexusid_db_test, never the dev database.
docker start nexusid-postgres

# The whole plan.
npm test --workspace=services/backend

# One section at a time.
npm test --workspace=services/backend -- src/__tests__/srs/ut.test.ts
npm test --workspace=services/backend -- src/__tests__/srs/ft.test.ts
npm test --workspace=services/backend -- src/__tests__/srs/brt.test.ts
npm test --workspace=services/backend -- src/__tests__/srs/it.test.ts
npm test --workspace=services/backend -- src/__tests__/srs/sprint4.test.ts

# The NFR-023 coverage report.
cd services/backend && NODE_OPTIONS=--experimental-vm-modules npx jest --runInBand --coverage \
  --collectCoverageFrom='src/services/**/*.ts' \
  --collectCoverageFrom='src/controllers/**/*.ts' \
  --collectCoverageFrom='src/middleware/**/*.ts' \
  --collectCoverageFrom='src/lib/**/*.ts' \
  --collectCoverageFrom='!src/services/blockchain.service.ts' \
  --collectCoverageFrom='!src/services/zkp.service.ts' \
  --collectCoverageFrom='!src/services/fraud-detection.service.ts' \
  --collectCoverageFrom='!src/services/notification.service.ts' \
  --collectCoverageFrom='!src/services/email.service.ts' \
  --coverageDirectory=../../docs/evidence/coverage
```

### Files added by this run

| File                                                 | Contents                                                                                                                                                                                          |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `services/backend/src/__tests__/srs/harness.ts`      | Shared fixtures: the four registry issuers with real keys, a Service Provider, a device key, a paired browser, the simulated issuer service, and typed loaders for the real on-device wallet code |
| `services/backend/src/__tests__/srs/ut.test.ts`      | UT-001 to UT-042                                                                                                                                                                                  |
| `services/backend/src/__tests__/srs/ft.test.ts`      | FT-001 to FT-053, less the blocked and the seven already carried elsewhere                                                                                                                        |
| `services/backend/src/__tests__/srs/brt.test.ts`     | BRT-001 to BRT-040, less the blocked and the ten already carried elsewhere                                                                                                                        |
| `services/backend/src/__tests__/srs/it.test.ts`      | IT-001 to IT-009, IT-014 to IT-016                                                                                                                                                                |
| `services/backend/src/__tests__/srs/sprint4.test.ts` | The five named re-verifications and the High-requirement traceability check                                                                                                                       |
| `docs/evidence/coverage/`                            | The HTML and JSON coverage report for NFR-023                                                                                                                                                     |

`services/backend/jest.config.cjs` gained one line: `harness.ts` is in
`testPathIgnorePatterns` so Jest does not collect it as a suite. No application
code was changed in this session.
