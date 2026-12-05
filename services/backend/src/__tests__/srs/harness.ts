/**
 * harness.ts — shared fixtures for the SRS Chapter 6 test plan.
 *
 * One End User with a real RSA device key, one Service Provider (Shop A) with
 * a known API key, one paired browser, and the four issuers in the registry
 * with real RSA-2048 keys. Every cryptographic operation is real: the SD-JWT
 * credentials are minted by @nexusid/sd-jwt/issuer, the proofs are built by
 * the holder (or the on-device mobile holder) and verified by the backend's
 * own ALG-002 path. No crypto primitive is mocked.
 */

import request from "supertest";
import type { Express } from "express";
import { PrismaClient } from "@prisma/client";
import { createHash, createSign, randomUUID } from "crypto";
import {
  generateTestKeyPair,
  generateTestCredential,
  generateTestProof,
  type TestKeyPair,
} from "../helpers.js";
import type { SDJWTCredential, RawClaim, Proof } from "@nexusid/types";

export const prisma = new PrismaClient();

export const SHOP_API_KEY = "srs-plan-shop-a-key";
export const SHOP_EMAIL = "shop-a@srs.test";
export const SHOP_PASSWORD = "ShopAPass#2026";

export function hashApiKey(key: string): string {
  return createHash("sha256").update(key, "utf8").digest("hex");
}

export function sign(data: string, privateKeyPem: string): string {
  const signer = createSign("SHA256");
  signer.update(data, "utf8");
  return signer.sign(privateKeyPem, "base64");
}

/** The four registry issuers of FR-004, with the predicates each may sign. */
export const ISSUERS = {
  nadra: {
    issuerId: "nadra.gov.pk",
    name: "NADRA Pakistan",
    jwksUrl: "http://localhost:4001/.well-known/jwks.json",
    category: "identity",
    predicates: ["AGE_OVER_18", "AGE_OVER_21", "NATIONALITY_PAKISTANI"],
  },
  hec: {
    issuerId: "hec.gov.pk",
    name: "Higher Education Commission",
    jwksUrl: "http://localhost:4002/.well-known/jwks.json",
    category: "education",
    predicates: ["DEGREE_BACHELOR_OR_HIGHER"],
  },
  au: {
    issuerId: "au.edu.pk",
    name: "Air University",
    jwksUrl: "http://localhost:4003/.well-known/jwks.json",
    category: "enrollment",
    predicates: [
      "ENROLLED_CURRENT",
      "CGPA_AT_LEAST_2_0",
      "CGPA_AT_LEAST_3_0",
      "CGPA_AT_LEAST_3_5",
    ],
  },
  linkedin: {
    issuerId: "linkedin.com",
    name: "LinkedIn",
    jwksUrl: "http://localhost:4004/.well-known/jwks.json",
    category: "employment",
    predicates: ["EMPLOYMENT_ACTIVE"],
  },
} as const;

export type IssuerKey = keyof typeof ISSUERS;

/** The nine catalog predicate codes (FR-005, BR-021). */
export const CATALOG_CODES = [
  "AGE_OVER_18",
  "AGE_OVER_21",
  "NATIONALITY_PAKISTANI",
  "DEGREE_BACHELOR_OR_HIGHER",
  "CGPA_AT_LEAST_2_0",
  "CGPA_AT_LEAST_3_0",
  "CGPA_AT_LEAST_3_5",
  "ENROLLED_CURRENT",
  "EMPLOYMENT_ACTIVE",
] as const;

/**
 * Wipes every table the plan writes to. Test database only (jest.setup.cjs).
 *
 * revocation_entries is deliberately NOT wiped: it is append-only by design
 * (a trigger refuses UPDATE, DELETE and TRUNCATE — BR-019, CST-009) and every
 * suite uses fresh keys and credential IDs, so old rows cannot collide.
 */
export async function resetDb(): Promise<void> {
  await prisma.$transaction([
    prisma.usedNonce.deleteMany(),
    prisma.verificationResult.deleteMany(),
    prisma.fraudFlag.deleteMany(),
    prisma.verificationRequest.deleteMany(),
    prisma.auditLog.deleteMany(),
    prisma.credential.deleteMany(),
    prisma.accountRecovery.deleteMany(),
    prisma.portalSignIn.deleteMany(),
    prisma.devicePairing.deleteMany(),
    prisma.user.deleteMany(),
    prisma.verifier.deleteMany(),
    prisma.issuerRegistry.deleteMany(),
  ]);
}

export interface Harness {
  app: Express;
  /** RSA key pair per registry issuer. */
  issuerKeys: Record<IssuerKey, TestKeyPair>;
  /** The End User's device key pair (stands in for the Android Keystore key). */
  userKeys: TestKeyPair;
  userId: string;
  deviceToken: string;
  pairingToken: string;
  pairingId: string;
  shopId: string;
  shopPortalToken: string;
  /** A NADRA credential: AGE_OVER_18 true, AGE_OVER_21 false, NATIONALITY true. */
  credential: SDJWTCredential;
}

/**
 * Builds the whole fixture against the live Express app: registry, provider,
 * configured predicates, device key, device session and a paired browser.
 */
export async function bootstrap(
  createApp: () => Express,
  opts: { predicates?: string[] } = {},
): Promise<Harness> {
  const app = createApp();
  await resetDb();

  const keyList = await Promise.all([
    generateTestKeyPair(),
    generateTestKeyPair(),
    generateTestKeyPair(),
    generateTestKeyPair(),
    generateTestKeyPair(),
  ]);
  const issuerKeys = {
    nadra: keyList[0],
    hec: keyList[1],
    au: keyList[2],
    linkedin: keyList[3],
  } as Record<IssuerKey, TestKeyPair>;
  const userKeys = keyList[4];

  for (const key of Object.keys(ISSUERS) as IssuerKey[]) {
    const def = ISSUERS[key];
    await prisma.issuerRegistry.create({
      data: {
        issuerId: def.issuerId,
        name: def.name,
        category: def.category,
        jwksUrl: def.jwksUrl,
        publicKey: issuerKeys[key].publicKey,
      },
    });
  }

  // Shop A registers through the portal (API-042) and configures predicates.
  const reg = await request(app)
    .post("/api/v1/verifiers/register")
    .send({
      email: SHOP_EMAIL,
      password: SHOP_PASSWORD,
      displayName: "Shop A",
      domain: "shop-a.test",
    })
    .expect(201);
  const shopId = reg.body.data.verifier.id as string;
  const shopPortalToken = reg.body.data.token as string;
  await prisma.verifier.update({
    where: { id: shopId },
    data: { apiKey: hashApiKey(SHOP_API_KEY) },
  });
  await request(app)
    .put("/api/v1/verifiers/requirements")
    .set("Authorization", `Bearer ${shopPortalToken}`)
    .send({ predicates: opts.predicates ?? [...CATALOG_CODES] })
    .expect(200);

  // End User: device key (FR-002), device session (ALG-007), pairing (FR-003).
  const userId = randomUUID();
  await request(app)
    .post("/api/v1/users/register")
    .send({
      user_id: userId,
      public_key: userKeys.publicKey,
      push_token: "srs-plan-fcm-token",
      device_info: { model: "Pixel 7a" },
    })
    .expect(201);

  const challenge = `srs-plan-challenge-${Date.now()}`;
  const login = await request(app)
    .post("/api/v1/users/login")
    .send({
      user_id: userId,
      challenge,
      signature: sign(challenge, userKeys.privateKey),
    })
    .expect(200);
  const deviceToken = login.body.data.token as string;

  const { pairingToken, pairingId } = await pairBrowser(
    app,
    deviceToken,
    userKeys.privateKey,
  );

  const credential = await generateTestCredential(
    issuerKeys.nadra.privateKey,
    userKeys.publicKey,
  );

  return {
    app,
    issuerKeys,
    userKeys,
    userId,
    deviceToken,
    pairingToken,
    pairingId,
    shopId,
    shopPortalToken,
    credential,
  };
}

/** API-023 + API-025 — a fresh paired browser for this device (FR-003, FR-031). */
export async function pairBrowser(
  app: Express,
  deviceToken: string,
  devicePrivateKey: string,
): Promise<{ pairingToken: string; pairingId: string }> {
  const qr = await request(app)
    .post("/api/v1/qr-challenges")
    .send({ purpose: "PAIRING" })
    .expect(201);
  const { challengeId, code, pairingToken } = qr.body.data;
  await request(app)
    .post("/api/v1/qr-challenges/redeem")
    .set("Authorization", `Bearer ${deviceToken}`)
    .send({
      challengeId,
      code,
      signature: sign(
        `nexusid-qr:PAIRING:${challengeId}:${code}`,
        devicePrivateKey,
      ),
    })
    .expect(200);
  return { pairingToken, pairingId: challengeId };
}

// ─── Flow helpers ────────────────────────────────────────────────────────────

/** API-030 — the Service Provider's server opens a session (FR-043). */
export function createSession(
  h: Pick<Harness, "app">,
  predicate: string,
  apiKey = SHOP_API_KEY,
) {
  return request(h.app)
    .post("/api/v1/verification/sessions")
    .set("x-api-key", apiKey)
    .send({ predicate });
}

/** API-030 + API-032 — a session the paired extension relayed (FR-032). */
export async function openRelayed(
  h: Harness,
  predicate = "AGE_OVER_18",
): Promise<{ sessionId: string; nonce: string; pollSecret: string }> {
  const s = await createSession(h, predicate).expect(201);
  const { sessionId, nonce } = s.body.data;
  const r = await request(h.app)
    .post("/api/v1/verification/request")
    .set("x-pairing-token", h.pairingToken)
    .send({ sessionId, nonce, pageUrl: "http://shop-a.test/checkout" })
    .expect(200);
  return { sessionId, nonce, pollSecret: r.body.data.pollSecret };
}

/** API-035 — the device submits a proof (FR-027). */
export function submit(h: Harness, sessionId: string, proof: unknown) {
  return request(h.app)
    .post("/api/v1/verification/submit-proof")
    .set("Authorization", `Bearer ${h.deviceToken}`)
    .send({ verification_requestId: sessionId, proof });
}

/** API-031 — the Service Provider's server reads the outcome (FR-045). */
export async function spOutcome(
  h: Harness,
  sessionId: string,
  apiKey = SHOP_API_KEY,
) {
  const res = await request(h.app)
    .get(`/api/v1/verification/sessions/${sessionId}/outcome`)
    .set("x-api-key", apiKey)
    .expect(200);
  return res.body.data;
}

/** API-033 — the extension polls with its poll secret (FR-034). */
export async function extensionOutcome(
  h: Harness,
  sessionId: string,
  pollSecret: string,
) {
  const res = await request(h.app)
    .get(`/api/v1/verification/request/${sessionId}`)
    .set("x-poll-secret", pollSecret)
    .expect(200);
  return res.body.data;
}

/** A proof for one session, built by the shared holder with the device key. */
export function proofFor(
  h: Harness,
  nonce: string,
  opts: {
    cred?: SDJWTCredential;
    predicate?: string | string[];
    iat?: number;
    privateKey?: string;
    verifierId?: string;
  } = {},
) {
  const fields = Array.isArray(opts.predicate)
    ? opts.predicate
    : [opts.predicate ?? "AGE_OVER_18"];
  return generateTestProof(
    opts.cred ?? h.credential,
    opts.privateKey ?? h.userKeys.privateKey,
    {
      requestedFields: fields,
      verifierId: opts.verifierId ?? h.shopId,
      nonce,
      iat: opts.iat,
    },
  );
}

/** A credential from any registry issuer, with chosen claims and lifetime. */
export function credentialFrom(
  h: Harness,
  issuer: IssuerKey,
  claims: RawClaim[],
  opts: { expiresInDays?: number; holderPublicKey?: string } = {},
): Promise<SDJWTCredential> {
  return generateTestCredential(
    h.issuerKeys[issuer].privateKey,
    opts.holderPublicKey ?? h.userKeys.publicKey,
    {
      issuerDID: ISSUERS[issuer].issuerId,
      claims,
      expiresInDays: opts.expiresInDays ?? 365,
    },
  );
}

/** One full cycle that ends VERIFIED. Returns the session id. */
export async function verifyOnce(
  h: Harness,
  predicate = "AGE_OVER_18",
  cred?: SDJWTCredential,
): Promise<string> {
  const { sessionId, nonce } = await openRelayed(h, predicate);
  const proof = await proofFor(h, nonce, { predicate, cred });
  await submit(h, sessionId, proof).expect(200);
  return sessionId;
}

// ─── The real on-device wallet code (apps/mobile/src) ────────────────────────
//
// Loaded through template paths so the backend's tsc program stays inside
// services/backend/src (jest resolves them, and maps the React Native native
// modules to test-stubs/). The shapes below are declared locally for the same
// reason: a `typeof import("../../../../../apps/mobile/...")` annotation would
// pull those files into the program and break `tsc -p services/backend`.

const MOBILE_SRC = "../../../../../apps/mobile/src";
const TEST_STUBS = "../../../test-stubs";

/** ALG-001 as the phone runs it (apps/mobile/src/crypto/holder.ts). */
export interface MobileHolder {
  generateProof(params: {
    credential: SDJWTCredential;
    requestedFields: string[];
    verifierId: string;
    nonce: string;
    sign: (signingInput: string) => Promise<string>;
  }): Promise<Proof>;
  decodeDisclosure(disclosure: string): {
    salt: string;
    field: string;
    value: unknown;
  };
  disclosableFields(credential: SDJWTCredential): string[];
  computeSdHash(presentation: {
    sd_jwt: string;
    disclosures: string[];
  }): string;
}

/** ALG-004 wallet display rules (apps/mobile/src/lib/wallet.ts). */
export interface MobileWallet {
  credentialJti(cred: SDJWTCredential): string | null;
  credentialStatus(
    cred: SDJWTCredential,
    revoked: ReadonlySet<string>,
    now?: number,
  ): "valid" | "expired" | "revoked";
  pickCredentialFor(
    predicate: string,
    creds: SDJWTCredential[],
    revoked: ReadonlySet<string>,
  ): SDJWTCredential | null;
}

/** FR-015 in-app authentication (apps/mobile/src/lib/biometric.ts). */
export interface MobileBiometric {
  authenticate(
    promptMessage: string,
  ): Promise<{ ok: true } | { ok: false; reason: string; message: string }>;
}

/** The encrypted on-device store (apps/mobile/src/services/storage.service.ts). */
export interface MobileStorage {
  initialize(): Promise<void>;
  saveCredential(credential: SDJWTCredential): Promise<void>;
  getCredential(id: string): Promise<SDJWTCredential | null>;
  deleteCredential(id: string): Promise<void>;
  clearAllData(): Promise<void>;
}

export const loadMobileHolder = () =>
  import(`${MOBILE_SRC}/crypto/holder.js`) as Promise<MobileHolder>;

export const loadMobileWallet = () =>
  import(`${MOBILE_SRC}/lib/wallet.js`) as Promise<MobileWallet>;

export const loadMobileBiometric = () =>
  import(`${MOBILE_SRC}/lib/biometric.js`) as Promise<MobileBiometric>;

export const loadMobileStorage = async (): Promise<MobileStorage> =>
  (
    (await import(`${MOBILE_SRC}/services/storage.service.js`)) as {
      storageService: MobileStorage;
    }
  ).storageService;

/** The phone's "disk" — what AsyncStorage would have written (test stub). */
export const loadDeviceDisk = async (): Promise<Map<string, string>> =>
  (
    (await import(`${TEST_STUBS}/async-storage.js`)) as {
      __raw: Map<string, string>;
    }
  ).__raw;

/** The Keystore-backed keychain holding the store's AES key (test stub). */
export const loadDeviceKeychain = async (): Promise<
  Map<string, { username: string; password: string }>
> =>
  (
    (await import(`${TEST_STUBS}/keychain.js`)) as {
      __raw: Map<string, { username: string; password: string }>;
    }
  ).__raw;

/** The biometric prompt the next in-app authentication will get (test stub). */
export const loadBiometricPrompt = async (): Promise<{
  next: { success: boolean; error?: string };
  calls: number;
}> =>
  (
    (await import(`${TEST_STUBS}/biometrics.js`)) as {
      __prompt: { next: { success: boolean; error?: string }; calls: number };
    }
  ).__prompt;

/** An RS256 signer over a device key — the Node stand-in for the Keystore. */
export function keystoreSigner(
  privateKeyPem: string,
): (signingInput: string) => Promise<string> {
  return async (signingInput: string) => {
    const signer = createSign("SHA256");
    signer.update(signingInput, "utf8");
    return signer.sign(privateKeyPem, "base64");
  };
}

// ─── Simulated issuer service (IF-001) ───────────────────────────────────────

export interface SimIssuer {
  url: string;
  /** Every request body the issuer received, as raw text. */
  received: string[];
  /** Make the next submission fail with this reason (FR-006 AC4). */
  rejectNextWith: (reason: string | null) => void;
  close: () => Promise<void>;
}

/**
 * A stand-in for an issuer service: receives attribute values over real HTTP,
 * mints a real SD-JWT credential with its registry key, and records exactly
 * what it was sent. Used to show that attribute values reach the issuer and
 * only the issuer (FR-006 AC3, BR-010, BR-011).
 */
export async function startSimIssuer(
  h: Pick<Harness, "issuerKeys">,
  issuer: IssuerKey,
  claims: RawClaim[],
): Promise<SimIssuer> {
  const express = (await import("express")).default;
  const { createServer } = await import("http");
  const received: string[] = [];
  let rejectReason: string | null = null;

  const app = express();
  app.use(express.json());
  app.get("/.well-known/jwks.json", (_req, res) => {
    res.json({ keys: [], issuer: ISSUERS[issuer].issuerId });
  });
  app.post("/issue", async (req, res) => {
    received.push(JSON.stringify(req.body ?? {}));
    if (rejectReason) {
      res.status(422).json({ success: false, error: rejectReason });
      return;
    }
    const holderPublicKey = String(req.body?.holder_public_key ?? "");
    if (!holderPublicKey) {
      res
        .status(422)
        .json({ success: false, error: "holder_public_key is required" });
      return;
    }
    const credential = await generateTestCredential(
      h.issuerKeys[issuer].privateKey,
      holderPublicKey,
      { issuerDID: ISSUERS[issuer].issuerId, claims },
    );
    res.status(201).json({ success: true, data: { credential } });
  });

  const server = createServer(app);
  await new Promise<void>((resolve) =>
    server.listen(0, "127.0.0.1", () => resolve()),
  );
  const { port } = server.address() as { port: number };

  return {
    url: `http://127.0.0.1:${port}`,
    received,
    rejectNextWith: (reason) => {
      rejectReason = reason;
    },
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

/** Every audit row and stored record as one searchable text blob (BR-015). */
export async function allStoredText(): Promise<string> {
  const [results, audits, requests, credentials] = await Promise.all([
    prisma.verificationResult.findMany(),
    prisma.auditLog.findMany(),
    prisma.verificationRequest.findMany(),
    prisma.credential.findMany(),
  ]);
  return JSON.stringify({ results, audits, requests, credentials }, (_k, v) =>
    typeof v === "bigint" ? v.toString() : v,
  );
}
