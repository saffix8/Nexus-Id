# scripts/nft — scripted non-functional measurements

One runnable script per timed non-functional test of SRS Table 6.11. Each
prints a percentile summary, writes a CSV of raw timings and a JSON summary to
`docs/evidence/nft/`, and exits non-zero if its target is missed.

## Running them

The stack must be up — these scripts measure the **running deployment** over
real HTTP, not a test double.

```bash
bash dev-start.sh                   # backend :4000 + issuers :4001-4004

bash scripts/nft/run-all.sh         # all six, full sample sizes (~3 min)
bash scripts/nft/run-all.sh --quick # reduced samples, for a smoke check (~30 s)

node scripts/nft/nft-001.mjs                     # one at a time
node scripts/nft/nft-001.mjs --cycles=200
node scripts/nft/nft-025.mjs --concurrent=100
```

`run-all.sh` also writes `docs/evidence/nft/RESULTS.md` — the combined table,
in the shape of SRS Table 6.11, ready to paste into the document.

## What each one measures

| Script        | Case              | Target                                    | Conforming environment?                       |
| ------------- | ----------------- | ----------------------------------------- | --------------------------------------------- |
| `nft-001.mjs` | NFT-001 (NFR-001) | ≥98% of 100 cycles complete               | **Yes** — NFR-001 names no network condition  |
| `nft-007.mjs` | NFT-007 (NFR-007) | ≥95% of notifications within 3 s          | No — backend hops only, localhost             |
| `nft-008.mjs` | NFT-008 (NFR-008) | ≥95% of proof generations ≤ 2 s           | No — excludes Keystore signing and the prompt |
| `nft-009.mjs` | NFT-009 (NFR-009) | ≥95% of cycles ≤ 10 s                     | No — localhost, software signer               |
| `nft-019.mjs` | NFT-019 (NFR-019) | First 60 of 120 accepted, rest rejected   | **Yes**                                       |
| `nft-025.mjs` | NFT-025 (NFR-025) | NFR-007 and NFR-009 hold at 50 concurrent | Load shape yes, network and signer no         |

Every script states its own caveat in its output and in its JSON summary
(`conforming`, `conformance_note`). Two are fully conforming as run; the other
four are **indicative** and need a re-run on the phone over 4G. The steps for
that, and for the 13 cases no script can cover, are in
`docs/evidence/nft/MANUAL-CHECKLIST.md`.

## How a measurement is set up

`lib.mjs` builds a complete working fixture against the live stack before each
run, so nothing is faked:

1. An End User registers, and a real RSA-2048 device key is registered
   (`PUT /users/me/public-key`).
2. The device authenticates by signing a challenge (ALG-007).
3. A browser is paired through a real QR challenge (ALG-006, API-023/025).
4. A Service Provider registers, gets an API key, and configures a predicate.
5. The **real HEC issuer service on :4002** mints a credential carrying
   `DEGREE_BACHELOR_OR_HIGHER`. HEC runs in simulation mode without an API key,
   as the SRS allows, but the credential and its signature are genuine.

A cycle then runs the real path: `POST /verification/sessions` →
`POST /verification/request` → ALG-001 in the shared holder →
`POST /verification/submit-proof` (which runs ALG-002) → the recorded outcome.

## Two things worth knowing

**They write to the development database.** The running backend is attached to
`nexusid_db`, so that is what gets the rows. Every account they create is
prefixed `nft-`, so `npm run demo:reset` clears them. They never touch
`nexusid_db_test`, which belongs to the Jest suites.

**The rate limiter is paced around, not disabled.** NFR-019 allows 60 requests
a minute per provider, and a 100-cycle run would trip it. The scripts spend one
rate-limited request per cycle (the session create) and read the outcome with
the extension's poll secret, which is off that budget; `--rpm` paces the rest.
A 429 is reported separately as back-pressure, never counted as an internal
failure, because the limiter refusing is the limiter working. `nft-025.mjs`
gives each concurrent cycle its own provider for the same reason.
