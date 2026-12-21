## What and why

<!-- What does this change do, and which requirement does it cover (e.g. FR-037)? -->

## Component(s)

- [ ] backend
- [ ] web
- [ ] mobile
- [ ] extension
- [ ] issuer(s)
- [ ] sd-jwt / types
- [ ] docs only

## Checklist

- [ ] `npx tsc --noEmit` passes
- [ ] Backend and sd-jwt tests pass
- [ ] No secrets, `.env*`, keys or `.pem` files included
- [ ] No claim values logged or stored (BR-015)
- [ ] Prisma schema changes include a migration
- [ ] `docs/STATUS.md` updated if the implementation status changed
