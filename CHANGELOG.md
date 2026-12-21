# Changelog

All notable changes to NexusID. Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Versions are FYP evaluation milestones, not semantic releases.

## [0.67-fyp-eval] - 2026-12-21

FYP II evaluation build.

### Added

- Meridian demo sites (`apps/demo-shop`): six scenario pages, each a separate Service Provider.
- Demo console (`apps/demo-console`) and demo seed/reset tooling.
- `dev-mobile.sh`, hardened emulator scripts, `create-avd.sh`, and `docs/MOBILE_DEV.md` / `docs/EMULATOR.md`.
- Revocation registry (FR-013, FR-017, FR-018).
- Wallet management (FR-008, FR-009, FR-014).
- Account recovery by credential re-issuance (FR-037).
- User settings (push preferences, account deletion, paired-browser revoke), per-Service-Provider API rate limiting (RISK-006), build-time extension URLs (RISK-007).
- Module 6 (verification history) and Module 7 (browser extension) documentation (FR-028 to FR-034).
- README, LICENSE, CONTRIBUTING, SECURITY, CODE_OF_CONDUCT and GitHub templates.

### Changed

- Mobile wallet shows "Wallet unavailable" with a retry when the encrypted wallet cannot be opened.
- NADRA sandbox OTP log includes the session expiry.

### Status

- 45 of 45 functional requirements implemented (see `docs/STATUS.md`).

## [0.65-fyp-eval] - 2026-11-29

FYP evaluation build (65%): end-to-end verification loop, web portal, extension, Android wallet tested on the emulator, issuer services, setup and bootstrap scripts, full SRS.
