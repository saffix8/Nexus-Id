# NexusID

**Privacy-preserving digital identity verification using Selective Disclosure JWT (SD-JWT).**

A person proves a single fact about themselves, such as "over 18" or "holds a bachelor's degree", without handing over the document behind it. The proof is generated on the person's own phone, the website only learns the answer, and the underlying values never leave the device.

> Final Year Project, BS Software Engineering (2023–2027), Air University, Islamabad.
> Supervisor: Ms. Seemab Khan.

---

## How it works

```
 Service Provider site ──(1 create session)──▶ Backend :4000 ◀──(5 submit proof)── Android wallet
        │                                          │  ▲                                  ▲
        │ integration snippet                      │  │ (4 push notification)            │ proof generated ON DEVICE,
        ▼                                          │  └──────────────────────────────────┘ key in Android Keystore
 Chrome extension ──(2 relay request, 3 poll outcome)─┘
```

1. A website (the **Service Provider**) creates a verification session for one condition, for example `AGE_OVER_18`.
2. The **Chrome extension** detects the request on the page and relays it to the backend.
3. The backend pushes it to the user's **Android wallet**.
4. The user approves. The wallet builds an SD-JWT proof that discloses only the requested predicate, signed with a key that never leaves the Android Keystore.
5. The backend verifies the proof and stores only the **outcome**, never claim values. The extension passes the result back to the page.

Credentials are issued by trusted **issuers** (identity, education, enrollment, employment) and held encrypted on the device.

## Components

| Part                                                  | Path                              | Port       | Stack                                                                    |
| ----------------------------------------------------- | --------------------------------- | ---------- | ------------------------------------------------------------------------ |
| Backend API                                           | `services/backend`                | 4000       | Express, Prisma, PostgreSQL 16                                           |
| Web portal (End User and Service Provider dashboards) | `apps/web`                        | 3000       | Next.js 14 (App Router), Tailwind 3.4                                    |
| Android wallet                                        | `apps/mobile`                     | Metro 8081 | React Native (standalone install, not an npm workspace)                  |
| Chrome extension                                      | `apps/extension`                  | n/a        | Manifest V3                                                              |
| Meridian demo sites                                   | `apps/demo-shop`                  | 3001       | Vite, six scenario pages acting as Service Providers                     |
| Demo console                                          | `apps/demo-console`               | n/a        | Operator tool for running the demo                                       |
| NADRA issuer                                          | `services/issuers/nadra`          | 4001       | National identity: `AGE_OVER_18`, `AGE_OVER_21`, `NATIONALITY_PAKISTANI` |
| HEC issuer                                            | `services/issuers/hec`            | 4002       | Degrees: `DEGREE_BACHELOR_OR_HIGHER`, `CGPA_AT_LEAST_*`                  |
| Air University issuer                                 | `services/issuers/air-university` | 4003       | Enrollment: `ENROLLED_CURRENT`                                           |
| LinkedIn issuer                                       | `services/issuers/linkedin`       | 4004       | Employment: `EMPLOYMENT_ACTIVE` (sandbox by default)                     |
| ML service                                            | `services/ml`                     | 5001       | Python / Flask                                                           |
| SD-JWT library                                        | `packages/sd-jwt`                 | n/a        | `@nexusid/sd-jwt/{issuer,holder,verifier,recovery}`                      |
| Shared types                                          | `packages/types`                  | n/a        | `@nexusid/types`                                                         |

### Design choices

- SD-JWT per RFC 9901, SHA-256 digests, RSA-2048 signatures.
- Proof generation runs on the device. The private key is held in the Android Keystore and is never exported.
- The backend stores outcome, condition, proof hash and issuer. It never stores claim values.
- Nonces are single-use and proofs must be at most 60 seconds old.
- Revocation registry and account recovery by credential re-issuance (a lost device's key is revoked).

## Quick start

Prerequisites: Docker, Node 20 (Node 22 for the mobile app), Python 3.11 or 3.12, Google Chrome. The full walkthrough, including Windows/WSL2 and the Android toolchain, is in [`docs/SETUP.md`](docs/SETUP.md).

```bash
git clone git@github.com:saffix8/Nexus-Id.git
cd Nexus-Id

bash scripts/bootstrap.sh     # install tools and dependencies, create env files, generate issuer keys
bash scripts/doctor.sh        # check that everything is in place
bash dev-start.sh             # postgres, backend, web, demo sites, issuers, ML service
```

Then open:

- Web portal: <http://localhost:3000>
- Meridian demo sites: <http://localhost:3001>
- Backend health: <http://localhost:4000>

Logs are in `.dev-logs/<name>.log`. In sandbox mode the NADRA one-time code is printed there (`tail -f .dev-logs/nadra.log`). Stop everything with `bash dev-stop.sh`.

Android wallet: `bash dev-mobile.sh` starts the emulator, Metro and the app. See [`docs/MOBILE_DEV.md`](docs/MOBILE_DEV.md) and [`docs/EMULATOR.md`](docs/EMULATOR.md).

## Development

```bash
npm install                          # all workspace packages
npx tsc --noEmit                     # type check
npm test --workspace=services/backend
npm test --workspace=packages/sd-jwt

# Prisma: always pass the schema path, it is not at the repo root
npx prisma generate --schema=services/backend/prisma/schema.prisma
npx prisma migrate status --schema=services/backend/prisma/schema.prisma
```

Backend tests use a separate `<db>_test` database (see `jest.test-db.cjs`) and do not touch the development data.

## Documentation

| Document                                       | Contents                                                                  |
| ---------------------------------------------- | ------------------------------------------------------------------------- |
| [`docs/SRS.md`](docs/SRS.md)                   | Full SRS and SDS (version 2.0), the source of truth                       |
| [`docs/REQUIREMENTS.md`](docs/REQUIREMENTS.md) | Condensed functional requirements, API routes, algorithms, business rules |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | System architecture                                                       |
| [`docs/API.md`](docs/API.md)                   | API reference                                                             |
| [`docs/DESIGN.md`](docs/DESIGN.md)             | Design system (tokens, components, screens)                               |
| [`docs/SETUP.md`](docs/SETUP.md)               | Fresh machine to running demo                                             |
| [`docs/DEMO_SCRIPT.md`](docs/DEMO_SCRIPT.md)   | The demo walk-through                                                     |
| [`docs/STATUS.md`](docs/STATUS.md)             | Current implementation status                                             |

## Status

All 45 functional requirements are implemented. See [`docs/STATUS.md`](docs/STATUS.md) and [`CHANGELOG.md`](CHANGELOG.md) for details and release history.

## Team

| Name             | Roll no. |
| ---------------- | -------- |
| Safi Ur Rehman   | 231987   |
| Hussain Abdullah | 231999   |
| Khuzaifa Baseer  | 232061   |

Supervisor: Ms. Seemab Khan. FYP Head: Dr. Farhad Muhammad Riaz.

## Contributing and security

- Contribution workflow: [`CONTRIBUTING.md`](CONTRIBUTING.md)
- Reporting a vulnerability: [`SECURITY.md`](SECURITY.md)
- Community standards: [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md)

## License

Released under the [MIT License](LICENSE).

NexusID is a student prototype. The issuers run in sandbox mode with synthetic data, and it has not been audited for production use.
