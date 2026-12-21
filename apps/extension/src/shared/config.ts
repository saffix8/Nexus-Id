// Shared constants for the background worker and the popup.
// Module 7 — Browser Extension Interface (Scope v3.0, FE-1 to FE-5)
// Module owner (Scope v3.0 work division): Khuzaifa Baseer (232061)
// Change timings here, not inside the worker/popup, so both stay in sync.

// Injected at build time by build.mjs (esbuild `define`) — RISK-007.
// Set NEXUSID_API_URL / NEXUSID_PORTAL_URL, or use `npm run build:docker`.
// build.mjs also writes the matching origin into manifest.json host_permissions.
declare const __NEXUSID_API_URL__: string;
declare const __NEXUSID_PORTAL_URL__: string;

/** Backend API base (IF-003, IF-005). */
export const BACKEND_URL: string = __NEXUSID_API_URL__;

/** End User web portal, opened from the popup footer. */
export const PORTAL_URL: string = __NEXUSID_PORTAL_URL__;

/** QR validity window (BR-002, BR-022, FR-031). Matches the backend. */
// MOD-7 FE-1: the popup's countdown ring is drawn against this value.
export const QR_TTL_MS = 120 * 1000;

/** Fast poll cadence while the worker is awake (DESIGN.md §1: poll every 2–3 s). */
// MOD-7 FE-1 (pairing status) and FE-4 (request outcome) both use this.
export const FAST_POLL_MS = 2000;

/**
 * chrome.alarms heartbeat. Chrome clamps alarms to ≥ 30 s, so the alarm is
 * the durable backstop that revives polling after the service worker is
 * suspended; the 2 s loop gives the live feel while it is awake.
 */
export const POLL_ALARM = "nexusid-poll";
export const POLL_ALARM_PERIOD_MIN = 0.5;

/** Timeout for any single backend call. */
export const FETCH_TIMEOUT_MS = 10_000;

/** chrome.storage.local keys. */
// PAIRING_KEY holds a PairingRecord (FE-1), REQUEST_KEY a RequestRecord
// (FE-2 to FE-5). Types are in shared/state.ts.
export const PAIRING_KEY = "nexusid_pairing";
export const REQUEST_KEY = "nexusid_request";
