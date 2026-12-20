// Shapes persisted in chrome.storage.local and the popup ↔ worker messages.
// The extension never stores credential data or keys: only the pairing token,
// the poll secret of the current request, and its outcome (MOD-7 rules).
// Module 7 — Browser Extension Interface (Scope v3.0, FE-1 to FE-5)
// Module owner (Scope v3.0 work division): Khuzaifa Baseer (232061)

/**
 * MOD-7 FE-1 — pairing state of this browser.
 *  "pending": a QR is on screen, waiting for the phone to scan it.
 *  "paired":  the phone redeemed the QR; pairingToken now authorises relays.
 * `status` is the tag that tells TypeScript which shape it is.
 */
export type PairingRecord =
  | {
      status: "pending";
      challengeId: string;
      pairingToken: string;
      qrPayload: string;
      expiresAt: string;
      createdAt: number;
    }
  | {
      status: "paired";
      challengeId: string;
      pairingToken: string;
      deviceName: string | null;
      pairedAt: string | null;
    };

/** Outcome names follow the backend (API-033 `outcome`) and DESIGN.md §3.2. */
export type RequestOutcome =
  "PENDING" | "VERIFIED" | "FAILED" | "DECLINED" | "EXPIRED";

/**
 * MOD-7 FE-2 to FE-5 — the verification request this browser is tracking.
 * Created by relay() (FE-2), shown in the popup while PENDING (FE-3),
 * completed by finish() with the final outcome (FE-4, FE-5).
 */
export interface RequestRecord {
  /** Local correlation ID used in content-script messages. */
  localId: string;
  /** Backend session / verification request ID. */
  backendId: string;
  tabId: number | null;
  pageUrl: string;
  /** API-033 poll secret. Removed once the request reaches a final outcome. */
  pollSecret: string | null;
  verifierName: string;
  predicate: string;
  predicateLabel: string;
  outcome: RequestOutcome;
  createdAt: number;
  expiresAt: string;
  decidedAt: string | null;
  /** One-line reason for FAILED (e.g. network or backend message). */
  reason: string | null;
}

/** Messages the popup can send to the background worker. */
export type PopupMessage =
  | { type: "START_PAIRING" }
  | { type: "CHECK_PAIRING" }
  | { type: "UNPAIR" }
  | { type: "POLL_NOW" }
  | { type: "DISMISS_REQUEST" };

/** What the worker answers: data on success, a readable error otherwise. */
export type WorkerReply<T = unknown> =
  { success: true; data: T } | { success: false; error: string };
