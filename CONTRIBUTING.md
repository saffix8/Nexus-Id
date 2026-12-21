# Contributing to NexusID

Thanks for helping. This guide covers the team workflow for the FYP II evaluation.

## Branches

- `FYP-II-EVAL` is the shared branch. Everyone commits here (or through a short-lived branch merged into it).
- `main` holds stable history. Do not commit to it directly.
- Pull before you start and before you push: `git pull origin FYP-II-EVAL`.
- Never force-push a shared branch.

## Setup

Follow [`docs/SETUP.md`](docs/SETUP.md), or run `bash scripts/bootstrap.sh` then `bash scripts/doctor.sh`.

## Before you open a PR or push

```bash
npx tsc --noEmit
npm test --workspace=services/backend
npm test --workspace=packages/sd-jwt
```

If you change `packages/sd-jwt`, rebuild it (`npm run build --workspace=packages/sd-jwt`) so the other workspaces pick up the change. If you change the Prisma schema, add a migration and regenerate the client.

Rules that must hold:

- Always pass `--schema=services/backend/prisma/schema.prisma` to Prisma commands.
- Never run `prisma migrate reset` or `prisma db push --force-reset` against the development database.
- Tests must use the `<db>_test` database, never the development one.
- Never commit secrets: `.env*`, `*.pem`, `*.jwk`, `*.keystore` and issuer private keys are git-ignored and must stay that way. Only `.env.example` is tracked.
- Raw credential values must never be logged or stored by the backend (BR-015). Proof generation stays on the device.
- UI work follows [`docs/DESIGN.md`](docs/DESIGN.md). Do not upgrade Tailwind, Next.js or React.

## Commit messages

Use the conventional style already in the history:

```
feat(backend,web): short summary in the imperative
fix(mobile): ...
docs(status): ...
build: ...
test(backend): ...
```

Keep one logical change per commit. Reference the requirement where it helps (for example `FR-037`).

## Code comments and ownership

Module owners are named in file headers (see the Module 6 and Module 7 comments). Comments should explain why, not restate the code.

## Reviews

Open a pull request into `FYP-II-EVAL`, fill in the template, and ask a teammate to review anything touching authentication, issuers, keys, storage or the verifier.
