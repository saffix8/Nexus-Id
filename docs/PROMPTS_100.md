# NexusID — Prompt Pack: 65% → 100%

> Place at `docs/PROMPTS_100.md`.
> One prompt per phase. Open a **new Claude Code session** for each (`/clear`), run from the repo root, on branch `main`.
> Every prompt is self-contained: it names the branch, the SRS IDs, the rules it must not break, the tests, and the output format.
>
> Three rules apply to every prompt here and are repeated inside each one, because they are the ones that get dropped:
> 1. **Show the complete file or the exact diff before applying it.** No silent writes.
> 2. **Confirm the current contents of a file before patching it.** Never assume a previous session's output landed.
> 3. **Never run `prisma migrate reset`.** Use `prisma migrate dev --name <fr-id>-<slug>`.

---

## P0 — Audit the 100% gap

Run the script first so Claude starts from facts, not guesses:

```
bash scripts/verify-100.sh
```

Then:

```
Read docs/ROADMAP_100.md and docs/STATUS_100.md (the latter was just produced by scripts/verify-100.sh).

We are on branch main, continuing from the 65% evaluation build which is frozen on fyp_eval.
Target: all 45 functional requirements of SRS v2 Appendix B.
Out of scope and not to be touched: ZKP, Hyperledger Fabric, the ML service, iOS, real issuer APIs.
Issuers stay in simulation mode.

Resolve every [CHECK] line in STATUS_100.md by opening the files it names, and confirm every [MISSING] line.
For each of FR-008, FR-009, FR-013, FR-014, FR-017, FR-018, FR-037 report, in a table:
  FR | verdict (MISSING / STUB / PARTIAL / WORKS) | files that exist today | exactly what is absent | est. effort in hours

Then list, in dependency order, the work items to reach 45/45. Mark any item that cannot start until
another finishes, and say which.

Change no code in this session. End with the single item I should start first and why.
```

---

## P1 — Unblock the build

```
Branch: main. Read docs/STATUS_100.md first.
Fix only the three blocking defects below. Nothing else. One at a time.
For each: show me the complete proposed file, wait for my approval, then apply it, then prove it works.

1. packages/sd-jwt/package.json — add a subpath "exports" map so that
   @nexusid/sd-jwt, /issuer, /holder and /verifier all resolve from the four issuer services and from
   services/backend. Keep "main"/"types" for older resolvers. Do not change any source file in packages/sd-jwt.
   Proof required: boot all four issuer services (NADRA 4001, HEC 4002, Air University 4003, LinkedIn 4004)
   and paste the startup output plus a successful GET on each /.well-known/jwks.json.

2. apps/mobile/package.json — declare and pin the React Native dependency set the existing code already
   imports. Derive the list by grepping the imports under apps/mobile/src, do not invent packages.
   Pin exact versions compatible with the react-native version already referenced in the repo. (RISK-001)
   Proof required: npm install completes from the repo root and `npx tsc --noEmit` passes in apps/mobile.

3. Any package.json under blockchain/ that falls inside the npm workspace globs — move it out of the glob
   or exclude it, so a root npm install is clean. Do not delete the chaincode.
   Proof required: a clean `npm install` from the repo root.

Rules: no new dependencies beyond what the imports require. No version bumps to react, react-native,
next or tailwind. Show `npx tsc --noEmit` per workspace at the end.
```

---

## P2 — Revocation registry, end to end (FR-017, FR-013, FR-018)

This is the spine of Sprint 3. FR-014 and FR-037 both depend on it, and per RISK-003 the proof
verification of FR-044 is not accepted until this registry is real.

```
Branch: main. Implement the revocation registry per SRS v2 as ONE vertical slice across three requirements.
Confirm the current contents of every file you touch before patching it.

Data model first:
  revocation_entries in services/backend/prisma/schema.prisma, holding: entry id, subject type
  (CREDENTIAL | DEVICE_KEY), subject id, source (ISSUER_REQUEST | ATTRIBUTE_UPDATE | ACCOUNT_RECOVERY),
  issuer id where applicable, reason, created_at. Entries are append-only: a revocation can never be
  reversed (BR-019). Mirror the change in services/backend/src/db/schema.sql.
  Migration: npx prisma migrate dev --name fr017-revocation-registry. Never run prisma migrate reset.

FR-017 Issuer Revocation Request Processing — API-041, ALG-008 AcceptIssuerRevocation, IF-008, SEC-009.
  A Credential Issuer POSTs a signed revocation request. Verify the signature against the issuer public
  key registry. Reject, and write an audit record for, (a) an invalid signature and (b) a request from an
  issuer that did not sign that credential. On success add the entry and emit the audit record with its source.

FR-013 Credential Invalidation on Attribute Update — ADR-006, API-016, BR-006.
  When the attribute behind a Valid credential is updated, that credential moves to Revoked and its id
  enters the registry. Any later proof request that would use it is refused.

FR-018 Revoked Credential Status and Notification — API-015, ALG-004 ComputeCredentialStatus, NFR-020.
  Notify the paired device, and the notice must name the credential. The wallet shows Revoked as colour
  AND text (SCR-002). If the phone is offline, it shows Revoked at the next opening — do not depend on
  the push arriving. Proof generation on the device refuses a revoked credential before any signing.

Then wire ALG-002 VerifyProof: a proof whose credential id OR device key is in the registry is rejected
with outcome REVOKED, effective from the moment the entry is added (NFR-013).

Hard rules:
- BR-015 / NFR-010: the backend stores no claim values anywhere in this slice — outcome, condition,
  proof hash and issuer only.
- Response shape stays { success, data, timestamp }.
- Thin route handlers; all logic in service classes. Zod at every route boundary. No `any`.
- Audit records are metadata only: no name, no email, no claim value.

Tests to add and run: UT-030 to UT-033, FT-018, FT-022, FT-023, BRT-021 to BRT-024, IT-010, IT-011.
Output: the diff per file for my approval, then the full test output. Commit message references FR-017,
FR-013, FR-018.
```

---

## P3 — Attribute entry, editing and re-issuance (FR-008, FR-009, FR-014)

```
Branch: main. Complete MOD-1 and MOD-2 wallet management per SRS v2. Depends on P2 being merged.

FR-008 National Identity Information Upload — SCR-005, BR-032.
  The End User enters national identity attributes in the mobile app, stored in the local
  profile_attributes table, for submission to the simulated National Identity issuer.
  BR-010 / BR-015: attribute values go from the phone straight to the issuer service (IF-001).
  They must never reach the backend server. Prove this in the test, not just in a comment.

FR-009 Profile Editing — SCR-006.
  Edit stored profile attributes. If an edit touches the attribute behind a Valid credential, it must
  trigger the FR-013 invalidation path built in P2 — call it, do not reimplement it.

FR-014 Re-Issuance After Invalidation — Fig. 4.6, SCR-005, BR-013, IF-001.
  After invalidation the request goes to the issuer of that category only. The new credential is bound to
  the SAME device key and stored encrypted. If the issuer rejects, inform the End User and leave the old
  credential invalidated — never silently restore it.

Rules: do not touch key generation, Android Keystore access or signing logic. The private key never leaves
the Keystore; signing goes through CryptoService. Credentials stay encrypted at rest (NFR-016).
In-app authentication is required before the wallet is shown or a request approved (FR-015, NFR-017).

Tests: FT-013, FT-014, FT-019, BRT-032, BRT-033, BRT-034, IT-010.
Output: diffs for approval, then the test output. Commits reference FR-008, FR-009, FR-014.
```

---

## P4 — Account recovery (FR-037) — the last High requirement

```
Branch: main. Implement FR-037 Account Recovery via Re-Issuance per UC-007, SCR-016, Fig. 4.9,
BR-007, BR-024, ALG-007 AuthenticateDeviceChallenge. Depends on P2 and P3.

Flow, exactly in this order:
 1. Portal asks for the registration email and password. Wrong credentials are refused with an inline error.
 2. The End User re-verifies with the Credential Issuer. The portal sends that data DIRECTLY to the issuer
    service over IF-001 — never through the backend server.
 3. The issuer returns a signed confirmation.
 4. The backend verifies that confirmation against the issuer public key registry and adds the PREVIOUS
    device key to the revocation registry (reuse the P2 service).
 5. The portal shows a single-use QR code, valid 120 s (BR-022).
 6. The new phone scans it, generates a new key pair in Android Keystore, and sends only the public key.
 7. The issuer signs new credentials bound to the new device key.
 8. The backend stores and registers them, the portal confirms recovery on screen, and a confirmation
    email is sent.

Failure paths that must hold:
- A failed issuer re-verification denies recovery and leaves the account completely unchanged.
- A proof signed with the old device key is rejected with REVOKED, from the moment step 4 completes.
- The QR code is single-use and expires at 120 s; a second use is refused.

Rules: no claim values at the backend. Audit record for recovery completed, metadata only.
Reuse the existing pairing and QR challenge code (FR-003, FR-036) rather than writing a second QR path.

Tests: FT-042, IT-013, and the business rule tests for BR-007 and BR-024.
Output: diffs for approval, then the test output. Commit references FR-037.
```

---

## P5 — Close the Sprint 3 holes

```
Branch: main. Five cleanups, no new features. Show diffs before applying.

1. Build apps/web /dashboard/settings. Use the AppShell, shadcn components and tokens already in
   docs/DESIGN.md. Content: account details, paired devices and browsers with revoke (API-026/027),
   push preferences, delete account. Empty, loading and error states on each section.

2. RISK-008: remove every sample-data and mock fallback from the End User dashboard, the Service Provider
   dashboard and both history pages. Bind them to API-038/039/040, API-047, API-048. Where there is no data,
   render a real empty state. Grep for sampleData, mockData, SAMPLE_, FALLBACK_, placeholder rows and show
   me every hit you removed.

3. RISK-007: the extension must read its backend address from build configuration, not a hardcoded
   localhost. Verify against the Docker deployment and tell me the exact reload steps in chrome://extensions.

4. RISK-006: confirm API keys exist in the database only as hashes and that the per-Service-Provider rate
   limit rejects above 60 requests per minute (NFR-018, NFR-019, ALG-009). If either is missing, add it and
   regenerate existing keys. Add the tests if absent.

5. Re-verify, do not rebuild: FR-035, FR-036, FR-038, FR-042 via FT-040, FT-041, FT-043, IT-012.

Output: the removed-fallback list, the diffs, the test output, and a one-line statement of whether all
45 FRs are now implemented.
```

Then gate the sprint:

```
git tag -a sprint3-complete -m "All 45 FRs implemented (SRS v2 Appendix B)"
```

---

## P6 — Sprint 4: execute the Chapter 6 test plan (7–15 Dec, no new features)

```
Branch: main. We are in Sprint 4. NO new features — spillover fixes only.
Execute the SRS Chapter 6 test plan against the current main and fill in the result tables.

Order:
 1. Unit UT-001 to UT-042. Produce a coverage report for the backend business logic (NFR-023).
 2. Functional FT-001 to FT-053.
 3. Business rules BRT-001 to BRT-040.
 4. Integration IT-001 to IT-016, including IT-016: force a database error while an outcome is recorded and
    prove TXN-001 leaves no partial rows — the outcome, the history entry and the session status change
    together or not at all.
 5. Re-verify FR-004, FR-016, FR-024, FR-033, FR-034 and every High requirement (SRS §4.7.2, Sprint 4).

Use the real @nexusid/sd-jwt library. Never mock a crypto primitive.

Output, as files I can paste into the document:
 - docs/evidence/test-summary.md — SRS Table 6.12 filled in: planned, executed, passed, failed, blocked, pass rate.
 - docs/evidence/defect-log.md — SRS Table 6.14: one DEF- row per failure, with severity from Table 6.13
   (Critical = a security guarantee broken or the core cycle cannot complete).

Do not fix anything in this session. Give me the defect log first.
```

---

## P7 — Sprint 4: measure the non-functional targets

```
Branch: main. Build the measurement harness for SRS §3.6. Scripts only — change no product code.

Create scripts/nft/, one runnable script per timed test, each writing raw timings as CSV to
docs/evidence/ and printing a p50 / p95 / pass-fail summary against the target:

  nft-001-cycles.sh        100 scripted verification cycles, count internal failures from the logs    >= 98% complete
  nft-007-push.sh          50 timed requests, extension relay -> push arrival on the device           >= 95% within 3 s
  nft-008-proofgen.sh      50 timed proof generations, auth success -> signed proof, on the device    >= 95% within 2 s
  nft-009-cycle-time.sh    50 timed cycles, approval -> outcome recorded at the backend               >= 95% within 10 s
  nft-019-ratelimit.sh     burst 120 requests in one minute from one Service Provider                 above 60 rejected
  nft-025-load.sh          50 concurrent sessions, NFR-007 and NFR-009 still met                      >= 50 concurrent
  nft-011-012-013.sh       replay one proof; submit proofs aged 59 s and 61 s; submit for a revoked credential

Device-side timings read from the app logs via adb logcat with a tagged marker — tell me the exact marker
to add if one does not exist yet, and add it only with my approval.

Then write docs/evidence/MANUAL_NFT.md: a checklist for the tests a script cannot do, each with the exact
command or step and the evidence to capture —
  NFR-010 (inspect outcome responses, the database and the logs after 20 verifications: ZERO claim values),
  NFR-014 (Keystore key attributes via the Android Keystore API plus a failed export attempt),
  NFR-016 (inspect app storage on the device), NFR-017 (failed and cancelled authentication),
  NFR-018 (database inspection for plaintext passwords or API keys),
  NFR-004/005/006 (walkthrough with 5 testers: interaction counts, no cryptographic terms on the request
  screen, SP registration to first saved requirement under 10 minutes),
  NFR-026 (contrast checker, >= 4.5:1 on every screen), NFR-021 (add a test issuer by registry entry only,
  zero code changes), NFR-022 (compare SRS §5.3 against the actual route list),
  CI-002 (TLS 1.3 accepted, 1.2 and older refused, HTTP redirected).
```

---

## P8 — Sprint 4: defects, documents, demonstration

```
Branch: main. Close out Sprint 4.

1. Fix docs/evidence/defect-log.md in severity order: Critical, then High, then Medium. After each fix,
   re-run the affected test cases and set the status to Verified. Anything left is Deferred WITH a written
   rationale in the last column — an empty rationale is not acceptable.
2. Fill the Verification Status column of SRS Table 6.15 for all 45 FRs, from executed tests only.
   Produce it as docs/evidence/traceability.md.
3. Draft the updates to SRS Chapter 5 (§5.4 implemented screens with the real screenshot list, §5.5
   deployment as actually deployed) and Chapter 6 (filled tables, defect log, traceability, conclusion,
   limitations). Give me markdown I can paste into the document.
4. Update the seed script and the /demo-reset skill for the full 45-FR system.
5. Write docs/DEMO_SCRIPT_100.md: a timed demonstration covering, in order — issuance, the verification
   cycle, a decline, an expiry, a replay rejection, an issuer revocation, an attribute update with
   re-issuance, and account recovery after device loss. Mark which FR each step evidences, and give me the
   exact tab order and the reset command to run 30 minutes before.

Then tell me what to record as the backup video and in what order.
```

---

## Debug prompt (use this when something breaks mid-phase)

```
Debugging NexusID on main.

Phase: [P2 / P3 / ...]        Requirement: [FR-0xx]
File: [exact path]

Raw output:
[paste the full terminal output, unedited]

Current contents of the file (read it now, do not trust an earlier session):
[paste]

Already tried:
[list]

Give me the diagnosis first, then one exact change. Do not apply it until I approve.
If the file has been damaged by repeated patching, give me the complete replacement file instead of a diff.
```
