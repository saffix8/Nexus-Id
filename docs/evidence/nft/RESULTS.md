# Non-functional measurements — SRS Table 6.11 (scripted subset)

Generated: 2026-12-05T11:19:51.637Z

| NF Test ID | Related NFR | Target | Observed Result | Status | Conforming environment |
| --- | --- | --- | --- | --- | --- |
| NFT-001 | NFR-001 | At least 98% of cycles complete | 100.0% (100/100 completed, 0 internal failures, 0 server faults in the log) | PASS | Yes |
| NFT-007 | NFR-007 | At least 95% of notifications arrive within 3 s | 100.0% within 3 s (p95 45 ms over 50 relays) | PASS | No — see caveat |
| NFT-008 | NFR-008 | At least 95% of proof generations take at most 2 s | 100.0% within 2 s — apps/mobile holder p95 3.2 ms over 50 generations | PASS | No — see caveat |
| NFT-009 | NFR-009 | At least 95% of cycles take at most 10 s | 100.0% within 10 s (p95 42 ms over 50 cycles) | PASS | No — see caveat |
| NFT-010 | NFR-010 | Zero claim values in the outcome responses, the database and the logs | 0 claim values in 20 captured outcome bodies; fields returned: decidedAt, issuer, outcome, predicate, predicateLabel, status | PASS | Yes |
| NFT-011-012-013 | NFR-011, NFR-012, NFR-013 | Every proof carries a nonce and a timestamp; a replayed proof is rejected; a 59 s proof is accepted and a 61 s proof is rejected; a proof for a revoked credential is rejected | NFT-011 PASS (5/5 checks passed); NFT-012 PASS (3/3 checks passed); NFT-013 PASS (3/3 checks passed) | PASS | Yes |
| NFT-019 | NFR-019 | The first 60 of 120 requests in one minute are accepted, the rest rejected | 60 accepted, 60 rejected with 429; first rejection at request 61, in 0.6 s | PASS | Yes |
| NFT-021 | NFR-021 | 0 code changes, and the new issuer's credentials accepted after one registry entry | 6/6 checks passed — 'test.example.pk' was added by one INSERT and its credential verified | PASS | Yes |
| NFT-025 | NFR-025 | With 50 concurrent sessions, NFR-007 (95% within 3 s) and NFR-009 (95% within 10 s) are still met | 50/50 completed; NFR-007 100.0% within 3 s (p95 304 ms), NFR-009 100.0% within 10 s (p95 305 ms) | PASS | No — see caveat |

## Caveats

**NFT-001** — Run on localhost against the development deployment, not over 4G. NFR-001 sets no network condition, so this is the stated environment.

**NFT-007** — Backend hops only, on localhost: relay accepted → readable by the device (API-034), which is this deployment's delivery path because FCM is not configured. The handset-clock measurement over 4G still needs the physical device — see docs/evidence/MANUAL_NFT.md.

**NFT-008** — Cryptography only, on this machine. The Android Keystore signature and the fingerprint prompt are NOT included and dominate the figure on a handset. This is the software floor; for the conforming figure run with --device, or follow docs/evidence/MANUAL_NFT.md.

**NFT-009** — Localhost, and the proof is built by the shared holder rather than signed by the Android Keystore. For the conforming figure run with --device and the phone on 4G — see docs/evidence/MANUAL_NFT.md.

**NFT-010** — This covers the RESPONSE bodies only. The database and the log halves of NFR-010 are the queries in docs/evidence/MANUAL_NFT.md §1, which this run's data is the input to.

**NFT-011-012-013** — NFR-013 also covers a revoked DEVICE KEY, which only the FR-037 recovery flow adds to the registry; that half is covered by UT-013 and is listed in docs/evidence/MANUAL_NFT.md. The proofs here are built by the shared holder rather than signed by the Android Keystore, which does not affect any of these three rejections.

**NFT-021** — The issuer is added by a single INSERT into issuer_registry and nothing else; the credential is signed by a key generated in this script, so the issuer identity is genuinely new. It runs as a simulated issuer rather than a separate service on its own port, which ADR-002 allows. BR-010 is still enforced, now by the registry's category rather than by a hardcoded issuer per predicate.

**NFT-025** — Localhost, software signer, one backend process. The relative result — the targets hold under 50-way concurrency — is the point; the absolute figures are not the 4G-and-device numbers NFR-007 and NFR-009 specify.

