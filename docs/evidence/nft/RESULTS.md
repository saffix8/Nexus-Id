# Non-functional measurements — SRS Table 6.11 (scripted subset)

Generated: 2026-12-04T20:58:11.737Z

| NF Test ID | Related NFR | Target | Observed Result | Status | Conforming environment |
| --- | --- | --- | --- | --- | --- |
| NFT-001 | NFR-001 | At least 98% of cycles complete | 100.0% (100/100 completed, 0 internal failures) | PASS | No — see caveat |
| NFT-007 | NFR-007 | At least 95% of notifications arrive within 3 s | 100.0% within 3 s (p95 53 ms over 50 relays) | PASS | No — see caveat |
| NFT-008 | NFR-008 | At least 95% of proof generations take at most 2 s | 100.0% within 2 s — apps/mobile holder p95 2.7 ms over 50 generations | PASS | No — see caveat |
| NFT-009 | NFR-009 | At least 95% of cycles take at most 10 s | 100.0% within 10 s (p95 41 ms over 50 cycles) | PASS | No — see caveat |
| NFT-019 | NFR-019 | The first 60 of 120 requests in one minute are accepted, the rest rejected | 60 accepted, 60 rejected with 429; first rejection at request 61, in 0.6 s | PASS | Yes |
| NFT-025 | NFR-025 | With 50 concurrent sessions, NFR-007 (95% within 3 s) and NFR-009 (95% within 10 s) are still met | 50/50 completed; NFR-007 100.0% within 3 s (p95 304 ms), NFR-009 100.0% within 10 s (p95 381 ms) | PASS | No — see caveat |

## Caveats

**NFT-001** — Run on localhost against the development deployment, not over 4G. NFR-001 sets no network condition, so this is the stated environment.

**NFT-007** — Backend hops only, on localhost: relay accepted → readable by the device (API-034), which is this deployment's delivery path because FCM is not configured. The handset-clock measurement over 4G still needs the physical device — see MANUAL-CHECKLIST.md.

**NFT-008** — Cryptography only, on this machine. The Android Keystore signature and the fingerprint prompt are NOT included and dominate the figure on a handset. This is the software floor; time the full path on the device — see MANUAL-CHECKLIST.md.

**NFT-009** — Localhost, and the proof is built by the shared holder rather than signed by the Android Keystore. Re-run over 4G with the phone for the conforming figure — see MANUAL-CHECKLIST.md.

**NFT-025** — Localhost, software signer, one backend process. The relative result — the targets hold under 50-way concurrency — is the point; the absolute figures are not the 4G-and-device numbers NFR-007 and NFR-009 specify.

