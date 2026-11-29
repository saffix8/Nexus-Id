# NexusID — Roadmap from 65% to 100%

> Companion to `claude/DEMO_BUILD.md` (which took the repo to the 65% evaluation build, frozen on branch `fyp_eval`).
> This file is the plan for the **100% version on `main`**, scoped strictly to the 45 functional requirements of SRS v2
> and the sprint plan of SRS §4.7.2. Put it at `docs/ROADMAP_100.md` in the repo.

---

## 1. What "100%" means (and what it does not)

100% = **all 45 FRs in Appendix B implemented and integrated**, plus the Chapter 6 test plan executed
(178 cases: 42 unit, 53 functional, 40 business rules, 16 integration, 27 non-functional) and the
non-functional targets of §3.6 measured.

**Explicitly NOT part of 100%.** SRS §6.8.3 lists these as *Future Enhancements*:
zero-knowledge proofs, Hyperledger Fabric audit trail, ML fraud detection, iOS app, Firefox/Edge
extensions, real issuer integration (NADRA/HEC/AU/LinkedIn stay in **simulation mode**), extra
attribute categories, push-channel/WebSocket instead of polling.

The repo already contains ZKP circuits, Fabric chaincode and the ML service. Keep them, but **do not
let them absorb Sprint 3/4 time** and do not claim them in the traceability matrix. They belong to the
separate extended version.

---

## 2. The gap: FRs still open after the 65% build

| FR | Title | Module | Priority | Why it's open |
|----|-------|--------|----------|----------------|
| FR-008 | National Identity Information Upload | MOD-1 | — | Deferred in DEMO_BUILD §1 |
| FR-009 | Profile Editing | MOD-1 | — | Sprint 2 item; verify it is real, not a stub (SCR-006) |
| FR-013 | Credential Invalidation on Attribute Update | MOD-2 | High | Needs the revocation registry to be real (RISK-003) |
| FR-014 | Re-Issuance After Invalidation | MOD-2 | — | Deferred in DEMO_BUILD §1 |
| FR-017 | Issuer Revocation Request Processing | MOD-2 | High | Deferred; API-041, ALG-008 |
| FR-018 | Revoked Credential Status and Notification | MOD-2 | — | Deferred; API-015, NFR-020 |
| FR-037 | Account Recovery via Re-Issuance | MOD-8 | High | Deferred; SCR-016, UC-007, BR-024 |

Plus, per SRS §4.7.2, Sprint 4 must **re-verify** FR-004, FR-016, FR-024, FR-033, FR-034 and every
High requirement, even where they already work.

### Carried-over defects and holes (fix before new features)

- `packages/sd-jwt/package.json` has no subpath `exports` map → `import('@nexusid/sd-jwt/issuer')`
  fails in all four issuer services. **This was mid-fix when the last session ended; confirm the file first.**
- `/dashboard/settings` page does not exist.
- `apps/mobile/package.json` has no real React Native dependency set (RISK-001).
- Blockchain chaincode `package.json` is in the wrong location (harmless for 100%, but it breaks `npm i` at root).
- RISK-008: confirm both dashboards read the API with no sample-data fallback, and show empty states.
- RISK-007: confirm the extension backend address comes from build config, not a hardcoded localhost.
- RISK-006: confirm API keys are stored hashed and the 60 req/min per-SP rate limit is live (NFR-018, NFR-019).

---

## 3. Calendar (SRS §4.7.2)

| When | What |
|------|------|
| **Sprint 3 — 23 Nov to 6 Dec** | FR-008, FR-013, FR-014, FR-017, FR-018, FR-037 (+ FR-009, FR-038, FR-042 verified bound to the API). Portal, recovery, history, wallet management complete. |
| **Sprint 4 — 7 to 15 Dec** | No new features. Execute Chapter 6. Measure every NFR. Fix defects. Demo script + seed data. Final Chapters 5 and 6. |
| **M-2 — 16 to 18 December** | Present document + demonstration. All 31 High requirements implemented and integrated. |
| **M-3 — after the presentation** | Any Medium/Low spillover, then the extended version. |

As of 29 Nov that leaves **7 days of Sprint 3** for six FRs. Order below is by dependency, not by FR number.

---

## 4. Phases with copy-paste prompts

Run each in a fresh session from the repo root, on `main`. Paste raw terminal output back on failure.
Definition of Done per SRS Table 4.2: feature branch, review, automated tests on the business logic,
commit message references the FR ID, traceability row updated.

### Phase 0 — Audit the 100% gap (30 min, do this first)

```
Read docs/ROADMAP_100.md. We are on main, continuing from the 65% build (frozen on fyp_eval).
Audit the repo against §2 of that file. For each of FR-008, FR-009, FR-013, FR-014, FR-017, FR-018, FR-037
report: MISSING / PARTIAL / WORKS, the files involved, and exactly what is absent.
Then check each item in "Carried-over defects and holes": state the current content of
packages/sd-jwt/package.json, whether apps/web has /dashboard/settings, whether apps/mobile/package.json
declares real React Native deps, whether the SP and End User dashboards have any sample-data fallback,
whether the extension reads BACKEND_URL from build config, and whether API keys are hashed and rate limiting active.
Also run `npx tsc --noEmit` in every workspace and report the result.
Change no code. Output a table, then an ordered fix list.
```

Save as `docs/STATUS_100.md`.

### Phase 1 — Unblock the build (same day)

```
Using docs/STATUS_100.md, fix the blocking items only, one at a time, showing me the complete file before applying:
1. packages/sd-jwt/package.json: add a subpath exports map so @nexusid/sd-jwt/issuer, /holder and /verifier
   resolve in all four issuer services. Then prove it: boot each issuer service and show the output.
2. apps/mobile/package.json: declare and pin the real React Native dependency set the code already imports
   (react-native-biometrics, react-native-keychain, react-native-sqlite-storage,
   @react-native-firebase/messaging, react-native-webview, axios, eventemitter3, zustand, navigation).
3. Move the blockchain chaincode package.json out of the npm workspace globs so a root npm install is clean.
Do not touch anything else. Show me `npx tsc --noEmit` per workspace when done.
```

### Phase 2 — Revocation registry, for real (FR-013, FR-017, FR-018)

This is the spine of Sprint 3: FR-037 and FR-014 both depend on it, and FR-044 is not accepted until
the registry is real (RISK-003).

```
Implement the revocation registry end to end per SRS v2. Three requirements, one slice:

FR-017 Issuer Revocation Request Processing — API-041, ALG-008 (AcceptIssuerRevocation).
A Credential Issuer POSTs a signed revocation request (IF-008). Verify the signature against the issuer
public key registry. Reject, and log to the audit records, a request with an invalid signature or from an
issuer that did not sign that credential. Add the credential ID to revocation_entries with its source.
A revocation can never be reversed (BR-019).

FR-013 Credential Invalidation on Attribute Update — ADR-006, API-016, BR-006.
When the attribute behind a Valid credential is updated, the old credential goes to Revoked and its ID
enters the registry. Any request that would use it is refused.

FR-018 Revoked Credential Status and Notification — API-015, ALG-004, NFR-020.
Notify the paired device, naming the credential, within 10 s. The wallet shows Revoked in colour and text
(SCR-002). Offline, it shows Revoked at the next opening. Proof generation refuses a revoked credential.

Then wire ALG-002 (VerifyProof) to reject a proof whose credential ID or device key is in the registry,
with outcome REVOKED (NFR-013).
Tests: FT-018, FT-022, FT-023, BRT-021 to BRT-024, IT-010, IT-011, UT-030 to UT-033.
Show me the test output.
```

### Phase 3 — Attribute entry, update and re-issuance (FR-008, FR-009, FR-014)

```
Complete MOD-1 and MOD-2 wallet management per SRS v2.

FR-008 National Identity Information Upload — SCR-005, BR-032. The End User enters national identity
attributes into the mobile app's local profile_attributes store for submission to the simulated issuer.
Attribute values never reach the backend server (BR-010, BR-015).

FR-009 Profile Editing — SCR-006. Edit stored profile attributes. If the edit touches the attribute behind
a Valid credential, it triggers the FR-013 invalidation path from Phase 2.

FR-014 Re-Issuance After Invalidation — SCR-005, BR-013, IF-001. After invalidation, the request goes to
the issuer of that category and the new credential is stored bound to the same device key. If the issuer
rejects, inform the End User and leave the old credential invalidated.

Tests: FT-013, FT-014, FT-019, BRT-032, BRT-034, BRT-033, IT-010. Show me the test output.
```

### Phase 4 — Account recovery (FR-037) — the last High requirement

```
Implement FR-037 Account Recovery via Re-Issuance per UC-007, SCR-016, Fig. 4.9, BR-007, BR-024, ALG-007.

Flow: the web portal asks for the registration email and password → the End User re-verifies with the
Credential Issuer, and the portal sends that data directly to the issuer service (IF-001), never to the
backend → the issuer returns a signed confirmation → the backend verifies it against the issuer public key
registry and adds the previous device key to the revocation registry → the portal shows a single-use QR code
→ the new phone scans it, generates a new key pair in Android Keystore and sends only the public key
→ the issuer signs new credentials bound to the new device key → store, register, confirm on screen.

Rules: wrong email/password is refused. A failed issuer re-verification denies recovery and leaves the
account unchanged. A proof signed with the old device key is rejected as REVOKED.
Tests: FT-042, IT-013, BRT for BR-007 and BR-024. Show me the test output.
```

### Phase 5 — Close the Sprint 3 holes

```
1. Build apps/web /dashboard/settings, consistent with the AppShell and tokens in docs/DESIGN.md.
2. RISK-008: remove every sample-data fallback from the End User and Service Provider dashboards and the
   history page. Bind all of it to the API (API-038 to API-040, API-047, API-048) with real empty states.
3. RISK-007: the extension reads BACKEND_URL from build configuration. Verify against the Docker deployment.
4. RISK-006: confirm API keys are stored as hashes only and the 60 req/min per-Service-Provider rate limit
   is enforced (NFR-018, NFR-019). Add the tests if they are missing.
5. Confirm FR-038 and FR-042 dashboards and FR-035/FR-036 QR sign-in still pass FT-040, FT-041, FT-043, IT-012.
```

**End of Sprint 3 gate:** all 45 FRs implemented. Tag it: `git tag sprint3-complete`.

### Phase 6 — Sprint 4: execute the test plan (7 to 15 Dec, no new features)

```
We are in Sprint 4. No new features. Execute the Chapter 6 test plan against main.
Work in this order and fill in the result tables as you go:
1. Unit: UT-001 to UT-042. Produce a coverage report (NFR-023).
2. Functional: FT-001 to FT-053.
3. Business rules: BRT-001 to BRT-040.
4. Integration: IT-001 to IT-016, including IT-016 (force a DB error mid-outcome; TXN-001 must leave no partial rows).
5. Re-verify FR-004, FR-016, FR-024, FR-033, FR-034 and every High requirement (SRS §4.7.2, Sprint 4).
Output: filled Table 6.12 test summary with pass rate, and every failure as a DEF- row in Table 6.14 with a severity.
Do not fix anything yet — give me the defect log first.
```

### Phase 7 — Sprint 4: measure the non-functional targets (NFT-001 to NFT-027)

These need a script and a physical Android device, not a code change. Each needs **evidence** — a timing
log, a screenshot or a database dump — because Chapter 6 asks for the observed result.

| Target | What to run |
|--------|-------------|
| NFR-001 | 100 scripted verification cycles, count internal failures from the logs — ≥98% complete |
| NFR-002 | Stop the backend mid-flow; time the error message on the phone — ≤5 s |
| NFR-003 | Fault injection at issuance, proof generation, proof transmission; inspect logs for timestamp + stage |
| NFR-007 | 50 timed requests, relay → push arrival — ≥95% within 3 s |
| NFR-008 | 50 timed proof generations on the target device — ≥95% within 2 s |
| NFR-009 | 50 timed end-to-end cycles, approval → outcome recorded — ≥95% within 10 s |
| NFR-010 | Inspect outcome responses, DB and logs after 20 verifications — **0 claim values** (strongest result in the whole project) |
| NFR-011 / 012 / 013 | Replay a proof; submit proofs aged 59 s and 61 s; submit a proof for a revoked credential |
| NFR-014 / 016 / 017 | Keystore key attributes + export attempt; inspect app storage; failed and cancelled auth |
| NFR-018 | DB inspection: no plaintext passwords or API keys |
| NFR-019 | Burst 120 requests in one minute; those above 60 rejected |
| NFR-020 | 20 timed revocations → notification ≤10 s |
| NFR-025 | Scripted load test, 50 concurrent sessions, NFR-007/009 still met |
| NFR-004 / 005 / 006 / 026 | Walkthrough with 5 testers (interaction counts, plain-language check, SP onboarding under 10 min), contrast checker on every screen |
| NFR-021 | Add a test issuer by registry entry only, with 0 code changes; issue and verify |
| NFR-022 | Compare §5.3 against the actual route list — 100% documented |
| CI-002 | TLS: 1.3 accepted, 1.2 and older refused, HTTP redirected to HTTPS |

```
Write scripts/nft/ — one runnable script per timed non-functional test (NFT-001, NFT-007, NFT-008, NFT-009,
NFT-019, NFT-025), each printing a percentile summary and writing a CSV of raw timings to docs/evidence/.
Then give me a checklist for the manual ones (the 5-tester walkthroughs, Keystore attributes, DB inspection,
TLS check) with the exact command or step for each.
```

### Phase 8 — Sprint 4: defects, documents, demo

```
1. Fix the defect log from Phase 6 in severity order: Critical, then High, then Medium. Re-run the affected
   tests and update the status to Verified. Anything left is Deferred with a written rationale.
2. Fill the Verification Status column of Table 6.15 for all 45 FRs from the executed tests.
3. Update SRS Chapter 5 (§5.4 implemented screens with real screenshots, §5.5 deployment) and Chapter 6
   (filled test tables, defect log, traceability, conclusion and limitations).
4. Demonstration: update the seed script and /demo-reset for the full 45-FR system, then write a
   demonstration script that shows, in order: issuance, the verification cycle, a decline, an expiry, a replay
   rejection, an issuer revocation, and account recovery after device loss.
5. Record a full successful run of all seven paths the night before M-2.
```

---

## 5. Demonstration additions over the 65% build

The 65% demo story (DEMO_BUILD §1) stays as the opening. Add four moments that only exist at 100%:

1. **Issuer revocation** — the issuer revokes a credential, the phone is notified by name, the wallet turns
   Revoked, and a proof from it is rejected with REVOKED (FR-017, FR-018).
2. **Attribute update → re-issuance** — edit the attribute, the old credential invalidates, a new one is
   issued bound to the same device key (FR-013, FR-014).
3. **Account recovery** — lose the phone, recover through the portal, old device key revoked, new phone
   paired by single-use QR, proof from the old phone rejected (FR-037). This answers the obvious evaluator
   question "what if I lose my phone?".
4. **Measured numbers on a slide** — the NFR table with observed results beside targets. Few FYPs show this.

Keep `fyp_eval` runnable throughout as the fallback demo.

---

## 6. Branch and version plan

- `fyp_eval` — frozen 65% evaluation build. Do not commit to it.
- `main` — the 100% version. Tag `sprint3-complete`, then `v1.0-100pct` at M-2.
- Extended version (ZKP, Fabric, ML, iOS, real issuers) — a separate branch or repo after M-3, so the 100%
  version stays exactly what the SRS specifies.
