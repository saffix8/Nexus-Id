# Security Policy

NexusID is a student prototype built for an FYP evaluation. It runs against sandbox issuers with synthetic data and has **not** been audited for production use. Do not use it to protect real identity data.

## Reporting a vulnerability

Please do not open a public issue for a security problem.

Report it privately through GitHub: **Security tab → Report a vulnerability** on this repository. If that is unavailable, contact the maintainers at the university address listed in the git history.

Include what you found, the steps to reproduce it, and the component affected. We aim to acknowledge reports within 7 days.

## Scope

In scope: the backend API, SD-JWT library, issuers, web portal, browser extension and Android wallet in this repository.

Particularly relevant:

- Proofs or credentials that verify when they should not (signature, nonce, expiry, revocation, key binding).
- Claim values leaking to the backend, logs, the browser or a Service Provider.
- Private keys leaving the device, or issuer keys committed to the repository.
- Authentication, API-key or session handling flaws.

Out of scope: the demo API keys and credentials in `docs/` and the demo sites (they are sandbox values), denial of service, and issues requiring a rooted device or physical access.

## Handling secrets

`.env*`, `*.pem`, `*.jwk`, `*.keystore` and issuer private keys must never be committed. If one is committed by mistake, treat it as compromised: rotate it (`npm run keys:generate`) and remove it from history.
