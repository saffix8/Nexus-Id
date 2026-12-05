# scripts/nft — scripted non-functional measurements

One runnable script per timed non-functional test of SRS Table 6.11. Each
prints a percentile summary, writes a CSV of raw timings and a JSON summary to
`docs/evidence/nft/`, and exits non-zero if its target is missed.

## Running them

The stack must be up — these scripts measure the **running deployment** over
real HTTP, not a test double.

```bash
bash dev-start.sh                   # backend :4000 + issuers :4001-4004

bash scripts/nft/run-all.sh         # all nine, full sample sizes (~6 min)
bash scripts/nft/run-all.sh --quick # reduced samples, for a smoke check (~3 min)
```

One at a time — each test has a named script:

```bash
bash scripts/nft/nft-001-cycles.sh                  # NFT-001
bash scripts/nft/nft-007-push.sh                    # NFT-007
bash scripts/nft/nft-008-proofgen.sh                # NFT-008
bash scripts/nft/nft-009-cycle-time.sh              # NFT-009
bash scripts/nft/nft-011-012-013.sh                 # NFT-011, 012, 013
bash scripts/nft/nft-019-ratelimit.sh               # NFT-019
bash scripts/nft/nft-021-registry.sh                # NFT-021
bash scripts/nft/nft-025-load.sh                    # NFT-025
```

Arguments pass straight through:

```bash
bash scripts/nft/nft-001-cycles.sh --cycles=200
bash scripts/nft/nft-025-load.sh --concurrent=100
bash scripts/nft/nft-009-cycle-time.sh --device --cycles=50   # see "On the device"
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
| `nft-011-012-013.mjs` | NFT-011/012/013 | Replay, 59 s vs 61 s, revoked credential | **Yes** |
| `nft-021-registry-issuer.mjs` | NFT-021 (NFR-021) | A registry-only issuer's credential verifies | **Yes** |
| `nft-019.mjs` | NFT-019 (NFR-019) | First 60 of 120 accepted, rest rejected   | **Yes**                                       |
| `nft-025.mjs` | NFT-025 (NFR-025) | NFR-007 and NFR-009 hold at 50 concurrent | Load shape yes, network and signer no         |

Every script states its own caveat in its output and in its JSON summary
(`conforming`, `conformance_note`). Five are fully conforming as run — NFT-001,
010, 011/012/013, 019 and 021. The other four (NFT-007, 008, 009, 025) are
**indicative**: NFR-007, NFR-008 and NFR-009 are specified against the handset
and 4G, so those need `--device` and the phone — see below. The cases no script
can cover are in `docs/evidence/MANUAL_NFT.md`.

## On the device: `--device`

NFR-007, NFR-008 and NFR-009 are specified against the **handset's** clock, not
the laptop's, so without the phone those three can only ever be indicative.
`nft-007-push.sh`, `nft-008-proofgen.sh` and `nft-009-cycle-time.sh` take
`--device`, which reads the app's own timings from `adb logcat`:

- `nft-007 --device` — relay on the laptop → `arrive` on the phone.
- `nft-008 --device` — the operator approves on the phone; the Keystore
  signature **is** included. Reported as an upper bound, because
  `react-native-biometrics` fuses authentication and signing into one native
  call and the prompt cannot be separated from the signature in JS.
- `nft-009 --device` — a real approval on the phone → the backend's own recorded
  `decidedAt`, which is exactly the NFR-009 window.

Each measures the device-to-host clock offset over adb and removes it, so the
cross-machine subtractions are honest; the offset is written into the CSV and
the JSON summary. `adb` is found via `ADB_PATH`, `ANDROID_HOME` or
`~/Android/Sdk`, so it need not be on the PATH.

The five marker lines this reads are in `apps/mobile` as of 2026-12-05
(`api.service.ts`, `RequestScreen.tsx`, `crypto.service.ts`, `proof.ts`) and are
specified in `docs/evidence/MANUAL_NFT.md` under "Device markers". If they are
ever removed, `--device` prints the exact lines and their sites and exits 2,
leaving the indicative localhost figures.

`nft-021-registry-issuer.mjs` adds a test issuer to the registry with one SQL
INSERT, has it sign a credential, checks that API-014 and ALG-002 both accept
it, confirms an issuer of the wrong category is still refused (BR-010), and
removes the row again. It writes to the development database and cleans up after
itself, pass or fail.

A device run is **paired to the phone**, not to the software fixture: it
registers only the Service Provider and prints a `/pair#p=…&c=…` link for the
handset to scan, so the relays actually reach the device. Pass `--predicate=` to
match a credential the phone holds (default `DEGREE_BACHELOR_OR_HIGHER`). Marker
capture on a handset has not been exercised yet — the parsing and the clock
offset are verified, the end-to-end device run is not.

## Support scripts

`list-routes.mjs` below is not a measurement. `nft-010-outcomes.mjs` is, and is
in `run-all.sh` with the rest.

```bash
node scripts/nft/nft-010-outcomes.mjs --cycles=20
```

NFT-010 (NFR-010) claims no claim value is ever returned. That is a claim about
the **response bodies**, so this runs 20 real cycles, keeps every Service
Provider outcome body (API-031) in
`docs/evidence/nft/nft-010-outcomes.json`, and checks each for the fixture's
known claim values — the holder's name, the degree number and the issuer's
credential id. A condition name such as `DEGREE_BACHELOR_OR_HIGHER` is not one
of them: BR-015 permits it. The database and log halves of NFR-010 are queries
in `docs/evidence/MANUAL_NFT.md` §1, and this run is their input.

## `list-routes.mjs`

Not a measurement — the route list NFT-022 (NFR-022) needs:

```bash
node scripts/nft/list-routes.mjs             # the 58 routes the backend mounts
node scripts/nft/list-routes.mjs --compare   # diffed against the SRS §5.3 table
```

It exists because grep cannot do this: route paths are written across lines and
a full path needs its router's mount prefix, while the SRS keeps the method and
the path in separate table cells. The greps in the old checklist return 7 of 58
and 0 respectively.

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

**NFT-011/012/013 wait on the clock.** The 59 s and 61 s cases need genuinely
aged proofs, so the script builds both up front and submits each when its own
`iat` reaches the age — anchored to the proof's timestamp, not to a flat sleep,
because `iat` is whole seconds and a naive wait plus latency lands past 60 s and
fails for the wrong reason. The run takes about 70 s. The session window is
120 s, so neither submission races session expiry.

**NFT-013 revokes through the product's own route.** The credential record is
registered (API-014) and then invalidated (API-016, FR-013), which is what adds
the registry entry — no issuer signing key is needed and no code is bypassed.
The device-key half of NFR-013 only exists inside the FR-037 recovery flow and
is covered by UT-013.

**The rate limiter is paced around, not disabled.** NFR-019 allows 60 requests
a minute per provider, and a 100-cycle run would trip it. The scripts spend one
rate-limited request per cycle (the session create) and read the outcome with
the extension's poll secret, which is off that budget; `--rpm` paces the rest.
A 429 is reported separately as back-pressure, never counted as an internal
failure, because the limiter refusing is the limiter working. `nft-025.mjs`
gives each concurrent cycle its own provider for the same reason.
