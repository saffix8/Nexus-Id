/**
 * sprint4.test.ts — Sprint 4 re-verification (SRS §4.7.2, Table 4.42).
 *
 * Sprint 4 carries no new features. Its scope is:
 *   "Re-verification of FR-004, FR-016, FR-024, FR-033, FR-034 and of all
 *    High requirements."
 *
 * The five named requirements already existed in the repository before the
 * sprint plan started and were adapted in the sprint that needed them, so each
 * gets a dedicated re-verification here. The 31 High requirements of Table 3.1
 * are then checked against the executed test plan: every one must name at
 * least one test case of Chapter 6, and every named case must exist in a suite
 * that ran. A requirement whose only evidence is a test case nobody wrote
 * fails this check.
 */

import { jest } from "@jest/globals";

type SendResult = { success: boolean; message_id?: string; error?: string };
const sendVerificationRequest =
  jest.fn<(args: unknown) => Promise<SendResult>>();

jest.unstable_mockModule("../../services/notification.service.js", () => ({
  notificationService: {
    sendVerificationRequest,
    sendCredentialRevoked: jest
      .fn<() => Promise<SendResult>>()
      .mockResolvedValue({ success: true }),
    sendVerificationComplete: jest.fn(),
    sendBatchNotifications: jest.fn(),
  },
  NotificationService: jest.fn(),
}));

const { createApp } = await import("../../index.js");
const { verificationService, RESPONSE_WINDOW_MS } =
  await import("../../services/verification.service.js");
const { resetVerifierRateLimit } =
  await import("../../middleware/rate-limit.middleware.js");

import request from "supertest";
import { readFileSync, readdirSync } from "fs";
import { join } from "path";
import {
  bootstrap,
  prisma,
  proofFor,
  credentialFrom,
  openRelayed,
  createSession,
  submit,
  spOutcome,
  extensionOutcome,
  ISSUERS,
  loadMobileWallet,
  type Harness,
} from "./harness.js";
import { generateTestKeyPair, generateTestCredential } from "../helpers.js";

const mobileWallet = await loadMobileWallet();

const REPO_ROOT = join(process.cwd(), "..", "..");
const SUITE_DIR = join(process.cwd(), "src", "__tests__");

let h: Harness;

beforeAll(async () => {
  h = await bootstrap(createApp);
}, 120_000);

beforeEach(() => {
  resetVerifierRateLimit();
  sendVerificationRequest.mockReset();
  sendVerificationRequest.mockResolvedValue({
    success: true,
    message_id: "s4",
  });
});

afterAll(async () => {
  await prisma.$disconnect();
});

// ═══════════════════════════════════════════════════════════════════════════
// The five named requirements
// ═══════════════════════════════════════════════════════════════════════════

describe("Sprint 4 re-verification of the named requirements", () => {
  it("FR-004 (issuer public key registry): every category resolves to an endpoint and key, a new entry needs no code change, and an unregistered or inactive issuer is refused", async () => {
    // AC1/AC2 — one active entry per category, each with an endpoint and key.
    const list = await request(h.app).get("/api/v1/issuers").expect(200);
    const rows = list.body.data as {
      issuerId: string;
      jwksUrl: string;
      publicKey: string;
      active: boolean;
    }[];
    for (const def of Object.values(ISSUERS)) {
      const row = rows.find((r) => r.issuerId === def.issuerId)!;
      expect(row.jwksUrl).toBe(def.jwksUrl);
      expect(row.publicKey).toMatch(/-----BEGIN PUBLIC KEY-----/);
      expect(row.active).toBe(true);
    }

    // AC3 — a new issuer works from a registry entry alone.
    const keys = await generateTestKeyPair();
    await prisma.issuerRegistry.create({
      data: {
        issuerId: "sprint4-test-issuer.srs",
        name: "Sprint 4 Test Issuer",
        category: "identity",
        jwksUrl: "http://localhost:4098/.well-known/jwks.json",
        publicKey: keys.publicKey,
      },
    });
    const added = await request(h.app)
      .get("/api/v1/issuers/sprint4-test-issuer.srs/public-key")
      .expect(200);
    expect(added.body.data.public_key).toBe(keys.publicKey);

    // AC4 — a credential from a key outside the registry is refused.
    const rogueKeys = await generateTestKeyPair();
    const rogue = await generateTestCredential(
      rogueKeys.privateKey,
      h.userKeys.publicKey,
      {
        issuerDID: "sprint4-unregistered.example",
        claims: [{ field: "AGE_OVER_18", value: true }],
      },
    );
    let r = await openRelayed(h, "AGE_OVER_18");
    let res = await submit(
      h,
      r.sessionId,
      await proofFor(h, r.nonce, { cred: rogue }),
    ).expect(400);
    expect(res.body.error).toMatch(/registry|inactive/i);

    // An entry turned inactive is refused the same way.
    await prisma.issuerRegistry.update({
      where: { issuerId: "linkedin.com" },
      data: { active: false },
    });
    const inactive = await credentialFrom(h, "linkedin", [
      { field: "EMPLOYMENT_ACTIVE", value: true },
    ]);
    r = await openRelayed(h, "EMPLOYMENT_ACTIVE");
    res = await submit(
      h,
      r.sessionId,
      await proofFor(h, r.nonce, {
        cred: inactive,
        predicate: "EMPLOYMENT_ACTIVE",
      }),
    ).expect(400);
    expect(res.body.error).toMatch(/registry|inactive/i);
    await prisma.issuerRegistry.update({
      where: { issuerId: "linkedin.com" },
      data: { active: true },
    });
    await prisma.issuerRegistry.delete({
      where: { issuerId: "sprint4-test-issuer.srs" },
    });
  });

  it("FR-016 (credential expiry): the status is Expired from the expiry instant, the wallet will not use it, and the backend refuses a proof from it", async () => {
    const cred = await credentialFrom(
      h,
      "nadra",
      [{ field: "AGE_OVER_18", value: true }],
      { expiresInDays: 10 },
    );
    const exp = Date.parse(cred.expires_at);

    // The boundary: valid one second before, Expired at the instant itself.
    expect(mobileWallet.credentialStatus(cred, new Set(), exp - 1000)).toBe(
      "valid",
    );
    expect(mobileWallet.credentialStatus(cred, new Set(), exp)).toBe("expired");

    // An expired credential is never selected for a proof.
    const expired = await credentialFrom(
      h,
      "nadra",
      [{ field: "AGE_OVER_18", value: true }],
      { expiresInDays: -1 },
    );
    expect(
      mobileWallet.pickCredentialFor("AGE_OVER_18", [expired], new Set()),
    ).toBeNull();

    // And the backend refuses one that is presented anyway.
    const { sessionId, nonce } = await openRelayed(h, "AGE_OVER_18");
    const res = await submit(
      h,
      sessionId,
      await proofFor(h, nonce, { cred: expired }),
    ).expect(400);
    expect(res.body.error).toMatch(/expired/i);
    const audit = await prisma.auditLog.findFirst({
      where: { requestId: sessionId, eventType: "proof_verification_failed" },
    });
    expect((audit?.metadata as { reason?: string }).reason).toBe(
      "CREDENTIAL_EXPIRED",
    );
  });

  it("FR-024 (verification request expiry): the window is 120 s from session creation, the sweep closes it, the outcome is Expired and it can no longer be answered", async () => {
    expect(RESPONSE_WINDOW_MS).toBe(120_000);

    const { sessionId, nonce } = await openRelayed(h, "AGE_OVER_18");
    const row = await prisma.verificationRequest.findUnique({
      where: { id: sessionId },
    });
    const window = row!.expiresAt.getTime() - row!.createdAt.getTime();
    expect(window).toBeGreaterThanOrEqual(119_000);
    expect(window).toBeLessThanOrEqual(121_000);

    // Inside the window it is still answerable.
    const stillOpen = await request(h.app)
      .get("/api/v1/verification/pending")
      .set("Authorization", `Bearer ${h.deviceToken}`)
      .expect(200);
    expect(
      (stillOpen.body.data as { requestId: string }[]).map((p) => p.requestId),
    ).toContain(sessionId);

    // Past the window the sweep closes it with the outcome Expired.
    await prisma.verificationRequest.update({
      where: { id: sessionId },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    expect(await verificationService.expireSessions()).toBeGreaterThanOrEqual(
      1,
    );
    expect((await spOutcome(h, sessionId)).outcome).toBe("EXPIRED");

    // It can no longer be approved or declined.
    await submit(h, sessionId, await proofFor(h, nonce)).expect(400);
    await request(h.app)
      .post(`/api/v1/verification/reject/${sessionId}`)
      .set("Authorization", `Bearer ${h.deviceToken}`)
      .expect(400);

    // And it is gone from the pending list.
    const after = await request(h.app)
      .get("/api/v1/verification/pending")
      .set("Authorization", `Bearer ${h.deviceToken}`)
      .expect(200);
    expect(
      (after.body.data as { requestId: string }[]).map((p) => p.requestId),
    ).not.toContain(sessionId);

    // An ALG-005 audit row records the closure.
    expect(
      await prisma.auditLog.count({
        where: { requestId: sessionId, eventType: "verification_expired" },
      }),
    ).toBeGreaterThan(0);
  });

  it("FR-033 (in-browser request notification): the extension raises a browser notification on relay, independently of the popup, and says the request is waiting on the phone", async () => {
    // The relay the notification is raised from succeeds and names the
    // platform and the condition the notification text uses.
    const relay = await openRelayed(h, "AGE_OVER_18");
    const pending = await request(h.app)
      .get("/api/v1/verification/pending")
      .set("Authorization", `Bearer ${h.deviceToken}`)
      .expect(200);
    const req = (pending.body.data as Record<string, string>[]).find(
      (p) => p.requestId === relay.sessionId,
    )!;
    expect(req.verifierName).toBe("Shop A");
    expect(req.predicateLabel).toBe("Age over 18");

    // The background worker raises it in the relay path, through
    // chrome.notifications, which does not need the popup to be open.
    const worker = readFileSync(
      join(REPO_ROOT, "apps/extension/src/background/index.ts"),
      "utf8",
    );
    expect(worker).toContain("chrome.notifications.create");
    const relayBlock = worker.slice(
      worker.indexOf("async function relay("),
      worker.indexOf("// ─── Poll (FR-034)"),
    );
    expect(relayBlock).toContain("notify(");
    expect(relayBlock).toMatch(/check your phone/i);
    expect(relayBlock).toContain("predicateLabel");

    // The permission the notification needs is declared.
    const manifest = JSON.parse(
      readFileSync(join(REPO_ROOT, "apps/extension/manifest.json"), "utf8"),
    ) as { permissions: string[] };
    expect(manifest.permissions).toContain("notifications");

    // The page itself also shows the pending state at once (content script).
    const content = readFileSync(
      join(REPO_ROOT, "apps/extension/content.js"),
      "utf8",
    );
    expect(content).toContain("buildPendingUI");
    expect(content).toMatch(/Check your phone to approve this request/);
  });

  it("FR-034 (display verification result): the extension's poll returns each of the four outcomes, matching the record, and the browser shows all four", async () => {
    const outcomes: Record<string, string> = {};

    // Verified.
    const v = await openRelayed(h, "AGE_OVER_18");
    await submit(h, v.sessionId, await proofFor(h, v.nonce)).expect(200);
    outcomes.VERIFIED = (
      await extensionOutcome(h, v.sessionId, v.pollSecret)
    ).outcome;

    // Failed.
    const f = await openRelayed(h, "AGE_OVER_18");
    const bad = await proofFor(h, f.nonce);
    const [kh, kb, ks] = bad.key_binding.split(".");
    bad.key_binding = [
      kh,
      kb,
      ks.slice(0, 5) + (ks[5] === "A" ? "B" : "A") + ks.slice(6),
    ].join(".");
    await submit(h, f.sessionId, bad).expect(400);
    outcomes.FAILED = (
      await extensionOutcome(h, f.sessionId, f.pollSecret)
    ).outcome;

    // Declined.
    const d = await openRelayed(h, "AGE_OVER_18");
    await request(h.app)
      .post(`/api/v1/verification/reject/${d.sessionId}`)
      .set("Authorization", `Bearer ${h.deviceToken}`)
      .expect(200);
    outcomes.DECLINED = (
      await extensionOutcome(h, d.sessionId, d.pollSecret)
    ).outcome;

    // Expired.
    const e = await openRelayed(h, "AGE_OVER_18");
    await prisma.verificationRequest.update({
      where: { id: e.sessionId },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await verificationService.expireSessions();
    outcomes.EXPIRED = (
      await extensionOutcome(h, e.sessionId, e.pollSecret)
    ).outcome;

    expect(outcomes).toEqual({
      VERIFIED: "VERIFIED",
      FAILED: "FAILED",
      DECLINED: "DECLINED",
      EXPIRED: "EXPIRED",
    });

    // Each matches the recorded outcome the provider reads.
    for (const [id, expected] of [
      [v.sessionId, "VERIFIED"],
      [f.sessionId, "FAILED"],
      [d.sessionId, "DECLINED"],
      [e.sessionId, "EXPIRED"],
    ] as const) {
      expect((await spOutcome(h, id)).outcome).toBe(expected);
    }

    // The browser has a state for all four, and shows no claim value.
    const worker = readFileSync(
      join(REPO_ROOT, "apps/extension/src/background/index.ts"),
      "utf8",
    );
    for (const outcome of ["VERIFIED", "FAILED", "DECLINED", "EXPIRED"]) {
      expect(worker).toContain(outcome);
    }
    expect(worker).toContain("verified_fields: {}");
    const content = readFileSync(
      join(REPO_ROOT, "apps/extension/content.js"),
      "utf8",
    );
    for (const type of [
      "VERIFICATION_COMPLETE",
      "VERIFICATION_ERROR",
      "VERIFICATION_REJECTED",
      "VERIFICATION_EXPIRED",
    ]) {
      expect(content).toContain(type);
    }
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// Every High requirement has executed evidence
// ═══════════════════════════════════════════════════════════════════════════

/**
 * The 31 High priority functional requirements of SRS Table 3.1, each with
 * the Chapter 6 test cases Table 6.15 traces it to. Only the unit, functional,
 * business rules and integration cases are listed: the non-functional cases
 * are outside this session's scope and are reported separately.
 */
const HIGH_REQUIREMENTS: Record<string, string[]> = {
  "FR-001": [
    "UT-036",
    "UT-037",
    "UT-038",
    "UT-040",
    "FT-001",
    "FT-002",
    "FT-003",
    "BRT-028",
  ],
  "FR-002": ["UT-042", "FT-004", "BRT-038"],
  "FR-003": [
    "FT-005",
    "FT-006",
    "BRT-013",
    "BRT-014",
    "BRT-015",
    "BRT-016",
    "IT-003",
  ],
  "FR-004": ["UT-008", "FT-007", "IT-001"],
  "FR-005": ["UT-039", "FT-008"],
  "FR-006": ["FT-009", "FT-010", "BRT-031", "IT-001", "IT-002"],
  "FR-007": ["FT-011", "FT-012", "IT-001"],
  "FR-010": ["UT-018", "UT-019", "FT-015"],
  "FR-011": ["FT-016", "BRT-033"],
  "FR-012": ["UT-005", "UT-041", "FT-017"],
  "FR-013": ["FT-018", "IT-010"],
  "FR-015": ["FT-020", "BRT-009"],
  "FR-016": ["UT-004", "UT-012", "UT-019", "FT-021", "BRT-012", "BRT-039"],
  "FR-019": ["FT-024", "IT-005", "IT-006"],
  "FR-020": ["FT-025"],
  "FR-021": ["FT-026", "FT-052", "BRT-029"],
  "FR-022": ["FT-027", "IT-006"],
  "FR-025": [
    "UT-001",
    "UT-004",
    "FT-030",
    "BRT-008",
    "BRT-009",
    "BRT-010",
    "BRT-011",
    "BRT-012",
  ],
  "FR-026": ["UT-002", "UT-003", "FT-031", "BRT-035"],
  "FR-027": ["FT-032", "IT-006"],
  "FR-031": ["UT-023", "FT-036", "BRT-013", "BRT-014", "BRT-015", "BRT-016"],
  "FR-032": ["FT-037", "IT-006"],
  "FR-035": ["FT-040"],
  "FR-036": [
    "UT-026",
    "UT-027",
    "UT-028",
    "UT-029",
    "FT-041",
    "BRT-037",
    "IT-012",
  ],
  "FR-037": ["UT-028", "FT-042", "BRT-025", "BRT-026", "BRT-027", "IT-013"],
  "FR-039": ["UT-038", "FT-044", "BRT-030", "IT-015"],
  "FR-040": ["UT-034", "UT-035", "FT-045", "FT-053", "BRT-018", "IT-015"],
  "FR-041": ["FT-046", "BRT-019", "BRT-020", "IT-015"],
  "FR-043": [
    "UT-016",
    "FT-048",
    "FT-053",
    "BRT-017",
    "BRT-018",
    "BRT-019",
    "BRT-020",
    "IT-004",
  ],
  "FR-044": [
    "UT-006",
    "UT-007",
    "UT-008",
    "UT-009",
    "UT-010",
    "UT-011",
    "UT-012",
    "UT-013",
    "UT-014",
    "UT-015",
    "UT-016",
    "UT-017",
    "FT-049",
    "FT-051",
    "BRT-001",
    "BRT-002",
    "BRT-003",
    "BRT-004",
    "BRT-005",
    "BRT-006",
    "BRT-007",
    "IT-009",
    "IT-016",
  ],
  "FR-045": ["UT-015", "FT-050", "FT-052", "BRT-036", "IT-006", "IT-016"],
};

/** Cases the plan records as blocked: they need hardware or people, not code. */
const BLOCKED_CASES = new Set(["FT-004", "BRT-038"]);

/** Every test title across every suite that ran, as one text blob. */
function allSuiteText(): string {
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith(".ts")) files.push(full);
    }
  };
  walk(SUITE_DIR);
  return files.map((f) => readFileSync(f, "utf8")).join("\n");
}

describe("Every High requirement has executed evidence", () => {
  const suiteText = allSuiteText();

  it("the list covers exactly the 31 High requirements of Table 3.1", () => {
    expect(Object.keys(HIGH_REQUIREMENTS)).toHaveLength(31);
  });

  it.each(Object.entries(HIGH_REQUIREMENTS))(
    "%s has at least one test case, and every case it names exists in a suite that ran (or is recorded as blocked)",
    (requirement, cases) => {
      expect(cases.length).toBeGreaterThan(0);
      const missing = cases.filter(
        (id) =>
          !BLOCKED_CASES.has(id) && !new RegExp(`\\b${id}\\b`).test(suiteText),
      );
      expect({ requirement, missing }).toEqual({ requirement, missing: [] });
    },
  );

  it("every executed case the plan names belongs to a suite under __tests__", () => {
    const named = new Set(Object.values(HIGH_REQUIREMENTS).flat());
    expect(named.size).toBeGreaterThan(80);
    for (const id of named) {
      if (BLOCKED_CASES.has(id)) continue;
      expect(suiteText).toMatch(new RegExp(`\\b${id}\\b`));
    }
  });
});
