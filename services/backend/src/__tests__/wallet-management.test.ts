// Authored by Hussain Abdullah
/**
 * wallet-management.test.ts
 *
 * MOD-1 / MOD-2 wallet management, run with the REAL mobile wallet code
 * (apps/mobile/src: wallet-management, wallet-manager wiring, the credentials
 * store from P2, the encrypted storage service, the IF-001 issuer client and
 * the backend API client) against:
 *   • this backend over real HTTP, behind a recorder that captures every
 *     request the phone sends it, and
 *   • simulated issuer services (NADRA, HEC, AU) over real HTTP that mint real
 *     SD-JWT credentials and record what they receive.
 * Only React Native native modules are stubbed (test-stubs/). Device-key
 * signing of proofs uses a test key, as the Keystore cannot run in Node.
 *
 *   FR-008 national identity upload — FT-013, BRT-032 (BR-011)
 *   FR-009 profile editing          — FT-014
 *   FR-014 re-issuance              — FT-019, BRT-034 (BR-013)
 *   FR-011 delete keeps registry    — BRT-033 (BR-012)
 *   UC-005 end to end               — IT-010
 *   API-014 credential metadata     — FR-007 AC4
 */

import { jest } from "@jest/globals";
import express, { type Request } from "express";
import type { AddressInfo } from "net";
import type { Server } from "http";

type SendResult = { success: boolean; message_id?: string; error?: string };
jest.unstable_mockModule("../services/notification.service.js", () => ({
  notificationService: {
    sendVerificationRequest: jest
      .fn<() => Promise<SendResult>>()
      .mockResolvedValue({ success: true }),
    sendCredentialRevoked: jest
      .fn<() => Promise<SendResult>>()
      .mockResolvedValue({ success: true }),
    sendVerificationComplete: jest.fn(),
    sendBatchNotifications: jest.fn(),
  },
  NotificationService: jest.fn(),
}));

const { createApp } = await import("../index.js");

import request from "supertest";
import { PrismaClient } from "@prisma/client";
import { createHash, createSign, randomUUID } from "crypto";
import {
  generateTestKeyPair,
  generateTestProof,
  type TestKeyPair,
} from "./helpers.js";
import type { SDJWTCredential, RawClaim } from "@nexusid/types";
// Loaded through template paths so the backend's tsc program stays inside
// services/backend/src; jest resolves them (and maps the RN modules to them).
const STUBS = "../../test-stubs";
const { __raw: diskRaw } = (await import(`${STUBS}/async-storage.js`)) as {
  __raw: Map<string, string>;
};
const { __raw: keychainRaw } = (await import(`${STUBS}/keychain.js`)) as {
  __raw: Map<string, { username: string; password: string }>;
};
const { __prompt: biometricPrompt } = (await import(
  `${STUBS}/biometrics.js`
)) as {
  __prompt: { next: { success: boolean; error?: string }; calls: number };
};

const prisma = new PrismaClient();
const SHOP_API_KEY = "wallet-mgmt-test-shop-key";
const MOBILE = "../../../../apps/mobile/src";

// ─── Wire recorders ──────────────────────────────────────────────────────────

interface Hit {
  method: string;
  url: string;
  body: string;
}

/** Every request a server received, as the raw text a value could hide in. */
function hitText(h: Hit): string {
  return `${h.method} ${decodeURIComponent(h.url)} ${h.body}`;
}

function listen(
  app: express.Express,
): Promise<{ server: Server; url: string }> {
  return new Promise((resolve) => {
    const server = app.listen(0, "127.0.0.1", () => {
      const { port } = server.address() as AddressInfo;
      resolve({ server, url: `http://127.0.0.1:${port}` });
    });
  });
}

// ─── Simulated issuers (IF-001) ──────────────────────────────────────────────

type Category = "identity" | "education" | "enrollment";

const ISSUER: Record<
  Category,
  { did: string; prefix: string; claims: RawClaim[] }
> = {
  identity: {
    did: "nadra.gov.pk",
    prefix: "/api/v1/credentials/nadra",
    claims: [
      { field: "AGE_OVER_18", value: true },
      { field: "NATIONALITY_PAKISTANI", value: true },
    ],
  },
  education: {
    did: "hec.gov.pk",
    prefix: "/api/v1/credentials/hec",
    claims: [{ field: "DEGREE_BACHELOR_OR_HIGHER", value: true }],
  },
  enrollment: {
    did: "au.edu.pk",
    prefix: "/api/v1/credentials/au",
    claims: [{ field: "ENROLLED_CURRENT", value: true }],
  },
};

interface FakeIssuer {
  hits: Hit[];
  /** When set, the next issuance is refused with this reason. */
  reject: string | null;
  /** When set, the credential is bound to this key instead of the requested one. */
  bindTo: string | null;
  lastOtp: string | null;
  url: string;
  server: Server;
  keys: TestKeyPair;
}

async function mint(
  category: Category,
  keys: TestKeyPair,
  holderPublicKey: string,
): Promise<SDJWTCredential> {
  const { createCredential } = await import("@nexusid/sd-jwt/issuer");
  return createCredential({
    claims: ISSUER[category].claims,
    alwaysVisibleClaims: {
      credential_type: category,
      issuer_name: ISSUER[category].did,
    },
    issuerDID: ISSUER[category].did,
    holderPublicKey,
    issuerPrivateKey: keys.privateKey,
    keyId: `${category}-test-key`,
    expiresInDays: 365,
  });
}

async function startIssuer(category: Category): Promise<FakeIssuer> {
  const keys = await generateTestKeyPair();
  const app = express();
  app.use(express.json());
  const state = {
    hits: [] as Hit[],
    reject: null as string | null,
    bindTo: null as string | null,
    lastOtp: null as string | null,
  };
  const sessions = new Map<string, string>();
  app.use((req: Request, _res, next) => {
    state.hits.push({
      method: req.method,
      url: req.originalUrl,
      body: JSON.stringify(req.body ?? {}),
    });
    next();
  });
  const p = ISSUER[category].prefix;
  const issue = async (req: Request, res: express.Response) => {
    if (state.reject) {
      res.status(404).json({
        success: false,
        error: state.reject,
        timestamp: new Date().toISOString(),
      });
      return;
    }
    const credential = await mint(
      category,
      keys,
      state.bindTo ?? req.body.user_public_key,
    );
    res.status(200).json({
      success: true,
      data: { credential },
      timestamp: new Date().toISOString(),
    });
  };
  if (category === "identity") {
    app.post(`${p}/verify`, (req, res) => {
      const sessionId = randomUUID();
      const otp = String(100000 + Math.floor(Math.random() * 900000));
      sessions.set(sessionId, otp);
      state.lastOtp = otp; // the "SMS" the user reads
      res.json({
        success: true,
        data: { session_id: sessionId, status: "otp_sent" },
      });
    });
    app.post(`${p}/verify-otp`, async (req, res) => {
      if (sessions.get(req.body.session_id) !== req.body.otp) {
        res.status(401).json({
          success: false,
          error: "Invalid OTP. Please check and try again.",
        });
        return;
      }
      sessions.delete(req.body.session_id);
      await issue(req, res);
    });
  } else if (category === "education") {
    app.post(`${p}/verify`, issue);
  } else {
    app.post(`${p}/scrape`, issue);
  }
  const { server, url } = await listen(app);
  return Object.assign(state, { url, server, keys });
}

// ─── Module handles (loaded after env is set) ───────────────────────────────

// The mobile modules are typed loosely here: importing their types would pull
// apps/mobile into the backend's tsc program (different module settings).
/* eslint-disable @typescript-eslint/no-explicit-any */
type WalletLibModule = any;
let walletManager: any;
let useCredentialsStore: any;
let useAuthStore: any;
interface StoredRow {
  category: string;
  field_name: string;
  value: string;
  updated_at: string;
}
let storageService: {
  getProfileAttributes(category?: string): Promise<StoredRow[]>;
  getCredential(id: string): Promise<SDJWTCredential | null>;
  getRevocations(): Promise<Record<string, string>>;
  clearAllData(): Promise<void>;
};
let issuerService: any;
let IssuerRejectedError: any;
let lib: WalletLibModule;
let credentialJti: (c: SDJWTCredential) => string | null;
let credentialStatus: (
  c: SDJWTCredential,
  revoked: ReadonlySet<string>,
) => string;

// ─── Fixtures ────────────────────────────────────────────────────────────────

let backendApp: ReturnType<typeof createApp>;
let backendServer: Server;
const backendHits: Hit[] = [];
const issuers = {} as Record<Category, FakeIssuer>;
let deviceKeys: TestKeyPair;
let strayKeys: TestKeyPair;
let deviceToken: string;
let userId: string;
let shopId: string;
let pairingToken: string;

const IDENTITY = {
  full_name: "Ayesha Siddiqa Khan",
  cnic: "35202-4455667-3",
  date_of_birth: "1999-04-17",
  phone: "03215550147",
};
const EDUCATION = {
  degree_number: "HEC-2022-778812",
  university: "Quaid-e-Azam Testing University",
  student_name: "Ayesha Siddiqa Khan",
};

/** Every attribute value this suite ever enters, plus a digits-only CNIC. */
const ALL_VALUES = [
  ...Object.values(IDENTITY),
  ...Object.values(EDUCATION),
  "3520244556673",
  "35202-9988776-1",
  "HEC-2022-990011",
  "HEC-2022-990022",
  "HEC-2022-990033",
];

function sign(data: string, privateKeyPem: string): string {
  return createSign("SHA256").update(data).sign(privateKeyPem, "base64");
}

function backendSaw(values: string[]): string[] {
  const text = backendHits.map(hitText).join("\n");
  return values.filter((v) => text.includes(v));
}

interface WalletState {
  credentials: SDJWTCredential[];
  revoked: ReadonlySet<string>;
  loadCredentials(): Promise<void>;
  removeCredential(id: string): Promise<void>;
  invalidateCredential(id: string): Promise<void>;
}

function store(): WalletState {
  return useCredentialsStore.getState();
}

/** SCR-005 first issuance, exactly as AddCredentialScreen does it. */
async function addIdentity(values = IDENTITY): Promise<SDJWTCredential> {
  await walletManager.updateProfile("identity", values);
  const { session_id } = await issuerService.nadraVerify(
    values.cnic,
    values.phone,
  );
  const { credential } = await issuerService.nadraVerifyOtp(
    session_id,
    issuers.identity.lastOtp!,
    deviceKeys.publicKey,
  );
  return (await walletManager.acceptIssued("identity", credential)).credential;
}

async function addEducation(values = EDUCATION): Promise<SDJWTCredential> {
  await walletManager.updateProfile("education", values);
  const { credential } = await issuerService.hecVerify(
    values,
    deviceKeys.publicKey,
  );
  return (await walletManager.acceptIssued("education", credential)).credential;
}

async function openRelayed(): Promise<{ sessionId: string; nonce: string }> {
  const s = await request(backendApp)
    .post("/api/v1/verification/sessions")
    .set("x-api-key", SHOP_API_KEY)
    .send({ predicate: "AGE_OVER_18" })
    .expect(201);
  const { sessionId, nonce } = s.body.data;
  await request(backendApp)
    .post("/api/v1/verification/request")
    .set("x-pairing-token", pairingToken)
    .send({ sessionId, nonce, pageUrl: "http://shop-a.localhost/checkout" })
    .expect(200);
  return { sessionId, nonce };
}

async function presentProof(cred: SDJWTCredential) {
  const { sessionId, nonce } = await openRelayed();
  const proof = await generateTestProof(cred, deviceKeys.privateKey, {
    requestedFields: ["AGE_OVER_18"],
    verifierId: shopId,
    nonce,
  });
  return request(backendApp)
    .post("/api/v1/verification/submit-proof")
    .set("Authorization", `Bearer ${deviceToken}`)
    .send({ verification_requestId: sessionId, proof });
}

function resetHits() {
  backendHits.length = 0;
  for (const i of Object.values(issuers)) i.hits.length = 0;
}

// ─── Setup ───────────────────────────────────────────────────────────────────

beforeAll(async () => {
  [deviceKeys, strayKeys] = await Promise.all([
    generateTestKeyPair(),
    generateTestKeyPair(),
  ]);
  for (const c of ["identity", "education", "enrollment"] as Category[])
    issuers[c] = await startIssuer(c);

  backendApp = createApp();
  // The recorder parses the JSON body once and keeps a copy; the backend's own
  // body parser sees it is already parsed and reuses it.
  const recorder = express();
  recorder.use(express.json());
  recorder.use((req, _res, next) => {
    backendHits.push({
      method: req.method,
      url: req.originalUrl,
      body: JSON.stringify(req.body ?? {}),
    });
    next();
  });
  recorder.use(backendApp);
  const backend = await listen(recorder);
  backendServer = backend.server;

  // Point the phone at these servers, then load the real mobile modules.
  process.env.API_URL = `${backend.url}/api/v1`;
  process.env.NADRA_ISSUER_URL = issuers.identity.url;
  process.env.HEC_ISSUER_URL = issuers.education.url;
  process.env.AU_ISSUER_URL = issuers.enrollment.url;
  ({ walletManager } = await import(`${MOBILE}/services/wallet-manager`));
  ({ useCredentialsStore } = await import(`${MOBILE}/store/credentials.store`));
  ({ useAuthStore } = await import(`${MOBILE}/store/auth.store`));
  ({ storageService } = await import(`${MOBILE}/services/storage.service`));
  ({ issuerService, IssuerRejectedError } = await import(
    `${MOBILE}/services/issuer.service`
  ));
  lib = await import(`${MOBILE}/lib/wallet-management`);
  ({ credentialJti, credentialStatus } = await import(`${MOBILE}/lib/wallet`));

  await prisma.$transaction([
    prisma.usedNonce.deleteMany(),
    prisma.verificationResult.deleteMany(),
    prisma.verificationRequest.deleteMany(),
    prisma.auditLog.deleteMany(),
    prisma.fraudFlag.deleteMany(),
    prisma.credential.deleteMany(),
    prisma.devicePairing.deleteMany(),
    prisma.portalSignIn.deleteMany(),
    prisma.user.deleteMany(),
    prisma.verifier.deleteMany(),
    prisma.issuerRegistry.deleteMany(),
  ]);
  await prisma.issuerRegistry.createMany({
    data: (["identity", "education", "enrollment"] as Category[]).map((c) => ({
      issuerId: ISSUER[c].did,
      name: ISSUER[c].did,
      jwksUrl: `${issuers[c].url}/.well-known/jwks.json`,
      publicKey: issuers[c].keys.publicKey,
    })),
  });

  const reg = await request(backendApp)
    .post("/api/v1/verifiers/register")
    .send({
      email: "shop@wallet-mgmt.test",
      password: "ShopPass#2026",
      displayName: "Shop A",
      domain: "shop-wallet.test",
    })
    .expect(201);
  shopId = reg.body.data.verifier.id;
  await request(backendApp)
    .put("/api/v1/verifiers/requirements")
    .set("Authorization", `Bearer ${reg.body.data.token}`)
    .send({ predicates: ["AGE_OVER_18"] })
    .expect(200);
  await prisma.verifier.update({
    where: { id: shopId },
    data: {
      apiKey: createHash("sha256").update(SHOP_API_KEY, "utf8").digest("hex"),
    },
  });

  userId = randomUUID();
  await request(backendApp)
    .post("/api/v1/users/register")
    .send({
      user_id: userId,
      public_key: deviceKeys.publicKey,
      push_token: "wm-fcm",
    })
    .expect(201);
  const challenge = "wm-" + randomUUID();
  const login = await request(backendApp)
    .post("/api/v1/users/login")
    .send({
      user_id: userId,
      challenge,
      signature: sign(challenge, deviceKeys.privateKey),
    })
    .expect(200);
  deviceToken = login.body.data.token;

  const qr = await request(backendApp)
    .post("/api/v1/qr-challenges")
    .send({ purpose: "PAIRING" })
    .expect(201);
  pairingToken = qr.body.data.pairingToken;
  await request(backendApp)
    .post("/api/v1/qr-challenges/redeem")
    .set("Authorization", `Bearer ${deviceToken}`)
    .send({
      challengeId: qr.body.data.challengeId,
      code: qr.body.data.code,
      signature: sign(
        `nexusid-qr:PAIRING:${qr.body.data.challengeId}:${qr.body.data.code}`,
        deviceKeys.privateKey,
      ),
    })
    .expect(200);
});

beforeEach(async () => {
  // A freshly signed-in phone: empty encrypted store, device JWT, public key.
  await storageService.clearAllData().catch(() => undefined);
  diskRaw.clear();
  keychainRaw.clear();
  diskRaw.set("@nexusid/jwt_token", deviceToken);
  useAuthStore.setState({
    userId,
    token: deviceToken,
    publicKey: deviceKeys.publicKey,
    isAuthenticated: true,
  });
  useCredentialsStore.setState({
    credentials: [],
    revoked: new Set(),
    loaded: false,
    loading: false,
    error: null,
  });
  await store().loadCredentials();
  for (const i of Object.values(issuers)) {
    i.reject = null;
    i.bindTo = null;
  }
  biometricPrompt.next = { success: true };
  resetHits();
});

afterAll(async () => {
  await new Promise((r) => backendServer.close(r));
  for (const i of Object.values(issuers))
    await new Promise((r) => i.server.close(r));
  await prisma.$disconnect();
});

// ─── FR-008 ──────────────────────────────────────────────────────────────────

describe("FT-013 / BRT-032 National identity upload (FR-008, BR-011)", () => {
  it("stores the uploaded information only in encrypted form on the device", async () => {
    const res = await walletManager.updateProfile("identity", IDENTITY);
    expect(res.saved.sort()).toEqual(Object.keys(IDENTITY).sort());
    expect(res.invalidated).toEqual([]);

    // What would be on disk: no value in plain form, in any key or value.
    const disk = [...diskRaw.entries()].map(([k, v]) => `${k}=${v}`).join("\n");
    for (const v of Object.values(IDENTITY)) expect(disk).not.toContain(v);
    expect(disk).toContain("@nexusid/profile/attr/identity:cnic"); // row exists, sealed
    // The keychain holds only the AES key.
    expect([...keychainRaw.values()].map((e) => e.username)).toEqual([
      "aes-256-gcm-key",
    ]);

    // It decrypts back with the Keystore-held key.
    const rows = await storageService.getProfileAttributes("identity");
    expect(
      Object.fromEntries(rows.map((r) => [r.field_name, r.value])),
    ).toEqual(IDENTITY);

    // A tampered row fails the GCM tag and is not used.
    const key = "@nexusid/profile/attr/identity:cnic";
    const sealed = JSON.parse(diskRaw.get(key)!);
    sealed.ct =
      sealed.ct.slice(0, -2) + (sealed.ct.endsWith("A") ? "BB" : "AA");
    diskRaw.set(key, JSON.stringify(sealed));
    const after = await storageService.getProfileAttributes("identity");
    expect(after.find((r) => r.field_name === "cnic")).toBeUndefined();
  });

  it("never sends it to the backend; only CNIC and phone go to the national identity issuer, at submission", async () => {
    await walletManager.updateProfile("identity", IDENTITY);
    // Upload alone contacts nobody.
    expect(backendHits).toHaveLength(0);
    expect(issuers.identity.hits).toHaveLength(0);

    const cred = await addIdentity();

    // Issuer got exactly what it needs, and nothing it does not.
    const issuerText = issuers.identity.hits.map(hitText).join("\n");
    expect(issuerText).toContain(IDENTITY.cnic);
    expect(issuerText).toContain(IDENTITY.phone);
    expect(issuerText).not.toContain(IDENTITY.full_name);
    expect(issuerText).not.toContain(IDENTITY.date_of_birth);
    expect(issuers.education.hits).toHaveLength(0);
    expect(issuers.enrollment.hits).toHaveLength(0);

    // The backend received one request — API-014 metadata — and no value.
    expect(backendHits.map((h) => `${h.method} ${h.url}`)).toEqual([
      "POST /api/v1/credential-records",
    ]);
    expect(JSON.parse(backendHits[0].body)).toEqual({
      credential_id: credentialJti(cred),
      issuer_id: "nadra.gov.pk",
      category: "identity",
      expires_at: cred.expires_at,
    });
    expect(backendSaw(ALL_VALUES)).toEqual([]);

    // And stored none: the credential row and audit log carry no value.
    const rows = JSON.stringify(
      await prisma.credential.findMany({ where: { userId } }),
    );
    const audit = JSON.stringify(await prisma.auditLog.findMany(), (_k, v) =>
      typeof v === "bigint" ? v.toString() : v,
    );
    for (const v of ALL_VALUES) {
      expect(rows).not.toContain(v);
      expect(audit).not.toContain(v);
    }
  });

  it("viewing it requires in-app authentication (FR-015)", async () => {
    await walletManager.updateProfile("identity", IDENTITY);

    biometricPrompt.next = { success: false, error: "User cancellation" };
    await expect(walletManager.viewProfile("identity")).rejects.toBeInstanceOf(
      lib.AuthenticationRequiredError,
    );

    biometricPrompt.next = {
      success: false,
      error: "Fingerprint not recognised",
    };
    await expect(walletManager.viewProfile("identity")).rejects.toThrow(
      "Fingerprint not recognised",
    );

    biometricPrompt.next = { success: true };
    const calls = biometricPrompt.calls;
    const rows: StoredRow[] = await walletManager.viewProfile("identity");
    expect(biometricPrompt.calls).toBe(calls + 1);
    expect(
      Object.fromEntries(rows.map((r) => [r.field_name, r.value])),
    ).toEqual(IDENTITY);

    // The Profile list shows which fields are filled, never their values.
    const fields = await walletManager.storedFields();
    expect(fields.identity.sort()).toEqual(Object.keys(IDENTITY).sort());
    expect(JSON.stringify(fields)).not.toContain(IDENTITY.cnic);
  });
});

// ─── FR-009 ──────────────────────────────────────────────────────────────────

describe("FT-014 Edit profile information (FR-009)", () => {
  it("saves at once a field no credential depends on", async () => {
    const cred = await addIdentity();
    resetHits();

    const res = await walletManager.updateProfile("identity", {
      phone: "03339990000",
    });
    expect(res).toEqual({ saved: ["phone"], invalidated: [] });
    expect(
      (await storageService.getProfileAttributes("identity")).find(
        (r) => r.field_name === "phone",
      )?.value,
    ).toBe("03339990000");
    expect(credentialStatus(cred, store().revoked)).toBe("valid");
    expect(backendHits).toHaveLength(0);
  });

  it("starts the FR-013 invalidation through the P2 store action when an underlying attribute changes", async () => {
    const cred = await addIdentity();
    const jti = credentialJti(cred)!;
    resetHits();
    // Observe the P2 action without replacing it (a jest.spyOn on zustand
    // state would leak into later state objects after mockRestore).
    const original = store().invalidateCredential;
    const calls: string[] = [];
    useCredentialsStore.setState({
      invalidateCredential: async (id: string) => {
        calls.push(id);
        return original(id);
      },
    });

    const res = await walletManager.updateProfile("identity", {
      cnic: "35202-9988776-1",
    });
    expect(res).toEqual({ saved: ["cnic"], invalidated: [cred.id] });

    useCredentialsStore.setState({ invalidateCredential: original });
    expect(calls).toEqual([cred.id]);

    // FT-018 outcome: API-016 only, registry entry, shown as Revoked.
    expect(backendHits.map((h) => `${h.method} ${h.url}`)).toEqual([
      `POST /api/v1/credential-records/${jti}/invalidate`,
    ]);
    expect(backendSaw(ALL_VALUES)).toEqual([]);
    const [entry] = await prisma.revocationEntry.findMany({
      where: { subjectId: jti },
    });
    expect(entry).toMatchObject({
      source: "ATTRIBUTE_UPDATE",
      reason: "ATTRIBUTE_UPDATED",
    });
    expect(credentialStatus(cred, store().revoked)).toBe("revoked");
  });

  it("rejects an invalid value inline and changes nothing", async () => {
    const cred = await addIdentity();
    resetHits();

    let caught: unknown;
    try {
      await walletManager.updateProfile("identity", {
        cnic: "35202-12",
        date_of_birth: "2099-01-01",
      });
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(lib.ProfileValidationError);
    expect((caught as { errors: Record<string, string> }).errors).toEqual({
      cnic: "Enter all 13 digits of your CNIC.",
      date_of_birth: "Date of birth cannot be in the future.",
    });
    const stored = Object.fromEntries(
      (await storageService.getProfileAttributes("identity")).map((r) => [
        r.field_name,
        r.value,
      ]),
    );
    expect(stored.cnic).toBe(IDENTITY.cnic);
    expect(credentialStatus(cred, store().revoked)).toBe("valid");
    expect(backendHits).toHaveLength(0);
  });

  it("saves nothing when the invalidation cannot reach the backend, so a Valid credential never outlives its value", async () => {
    const cred = await addIdentity();
    diskRaw.delete("@nexusid/jwt_token"); // backend refuses the call (401)
    await expect(
      walletManager.updateProfile("identity", { cnic: "35202-9988776-1" }),
    ).rejects.toThrow();
    diskRaw.set("@nexusid/jwt_token", deviceToken);
    useAuthStore.setState({
      token: deviceToken,
      publicKey: deviceKeys.publicKey,
      userId,
      isAuthenticated: true,
    });

    const stored = Object.fromEntries(
      (await storageService.getProfileAttributes("identity")).map((r) => [
        r.field_name,
        r.value,
      ]),
    );
    expect(stored.cnic).toBe(IDENTITY.cnic);
    expect(credentialStatus(cred, store().revoked)).toBe("valid");
  });
});

// ─── FR-014 ──────────────────────────────────────────────────────────────────

describe("FT-019 / BRT-034 Re-issue after invalidation (FR-014, BR-013)", () => {
  it("sends the request to the education issuer only and stores the new credential, bound to the same device key", async () => {
    const old = await addEducation();
    await walletManager.updateProfile("education", {
      degree_number: "HEC-2022-990011",
    });
    expect(store().revoked.has(old.id)).toBe(true);
    resetHits();

    const { credential, registered } = await walletManager.reissue(old.id);

    // BRT-034: the education issuer, once, with the updated value and the same key.
    expect(issuers.education.hits).toHaveLength(1);
    expect(issuers.identity.hits).toHaveLength(0);
    expect(issuers.enrollment.hits).toHaveLength(0);
    const sent = JSON.parse(issuers.education.hits[0].body);
    expect(sent).toEqual({
      ...EDUCATION,
      degree_number: "HEC-2022-990011",
      user_public_key: deviceKeys.publicKey,
    });

    // Same issuer as the original, bound to the same device key.
    expect(credential.issuer).toBe(old.issuer);
    expect(credential.type).toBe("education");
    expect(lib.boundToKey(credential, deviceKeys.publicKey)).toBe(true);
    expect(credentialJti(credential)).not.toBe(credentialJti(old));

    // Stored encrypted (FR-007, NFR-016): readable through the store, not on disk.
    expect((await storageService.getCredential(credential.id))?.sd_jwt).toBe(
      credential.sd_jwt,
    );
    const disk = [...diskRaw.values()].join("\n");
    expect(disk).not.toContain(credential.sd_jwt.split("~")[0]);
    expect(store().credentials.map((c) => c.id)).toEqual(
      expect.arrayContaining([old.id, credential.id]),
    );

    // API-014 metadata registered; the old credential stays Revoked.
    expect(registered).toBe(true);
    expect(backendHits.map((h) => `${h.method} ${h.url}`)).toEqual([
      "POST /api/v1/credential-records",
    ]);
    expect(
      await prisma.credential.count({
        where: { credentialJti: credentialJti(credential)! },
      }),
    ).toBe(1);
    expect(credentialStatus(old, store().revoked)).toBe("revoked");
    expect(credentialStatus(credential, store().revoked)).toBe("valid");
    expect(backendSaw(ALL_VALUES)).toEqual([]);
  });

  it("on rejection informs the End User with the issuer's reason and leaves the old credential invalidated; a retry can succeed", async () => {
    const old = await addEducation();
    await walletManager.updateProfile("education", {
      degree_number: "HEC-2022-990022",
    });
    const before = store().credentials.length;
    resetHits();

    issuers.education.reject = "Degree record not found";
    let caught: unknown;
    try {
      await walletManager.reissue(old.id);
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(IssuerRejectedError);
    expect((caught as Error).message).toBe("Degree record not found");

    // Nothing restored, nothing added, nothing registered.
    expect(store().revoked.has(old.id)).toBe(true);
    expect(credentialStatus(old, store().revoked)).toBe("revoked");
    expect(store().credentials).toHaveLength(before);
    expect(backendHits).toHaveLength(0);
    expect(
      await prisma.revocationEntry.count({
        where: { subjectId: credentialJti(old)! },
      }),
    ).toBe(1);
    const status = await request(backendApp)
      .post("/api/v1/credential-records/revocation-status")
      .set("Authorization", `Bearer ${deviceToken}`)
      .send({ credential_ids: [credentialJti(old)] })
      .expect(200);
    expect(status.body.data).toHaveLength(1);

    // Retry after the issuer accepts.
    issuers.education.reject = null;
    const { credential } = await walletManager.reissue(old.id);
    expect(credentialStatus(credential, store().revoked)).toBe("valid");
    expect(credentialStatus(old, store().revoked)).toBe("revoked");
  });

  it("refuses to re-issue a credential that was not invalidated, without contacting any issuer", async () => {
    const cred = await addEducation();
    resetHits();
    await expect(walletManager.reissue(cred.id)).rejects.toMatchObject({
      code: "NOT_INVALIDATED",
    });
    expect(Object.values(issuers).flatMap((i) => i.hits)).toHaveLength(0);
  });

  it("discards a re-issued credential bound to a different key", async () => {
    const old = await addEducation();
    await walletManager.updateProfile("education", {
      degree_number: "HEC-2022-990033",
    });
    const before = store().credentials.length;
    issuers.education.bindTo = strayKeys.publicKey;

    await expect(walletManager.reissue(old.id)).rejects.toMatchObject({
      code: "WRONG_KEY",
    });
    expect(store().credentials).toHaveLength(before);
    expect(credentialStatus(old, store().revoked)).toBe("revoked");
  });
});

// ─── BR-012 ──────────────────────────────────────────────────────────────────

describe("BRT-033 Deleting a credential keeps its revocation entry (FR-011, BR-012)", () => {
  it("removes the credential from the device and the registry entry remains", async () => {
    const cred = await addIdentity();
    const jti = credentialJti(cred)!;
    await walletManager.updateProfile("identity", { cnic: "35202-9988776-1" });
    expect(store().revoked.has(cred.id)).toBe(true);

    await store().removeCredential(cred.id);

    expect(store().credentials.find((c) => c.id === cred.id)).toBeUndefined();
    expect(await storageService.getCredential(cred.id)).toBeNull();
    expect(
      await prisma.revocationEntry.count({ where: { subjectId: jti } }),
    ).toBe(1);
    expect((await storageService.getRevocations())[jti]).toBeDefined();
    const status = await request(backendApp)
      .post("/api/v1/credential-records/revocation-status")
      .set("Authorization", `Bearer ${deviceToken}`)
      .send({ credential_ids: [jti] })
      .expect(200);
    expect(
      status.body.data.map((r: { credential_id: string }) => r.credential_id),
    ).toEqual([jti]);
  });
});

// ─── UC-005 ──────────────────────────────────────────────────────────────────

describe("IT-010 Attribute update end to end (UC-005)", () => {
  it("old credential registered and Revoked, new one issued and stored, old proof rejected, new proof accepted — no value ever reaches the backend", async () => {
    const old = await addIdentity();
    expect((await presentProof(old)).body.data.outcome).toBe("VERIFIED");

    // FR-009 → FR-013
    const upd = await walletManager.updateProfile("identity", {
      cnic: "35202-9988776-1",
    });
    expect(upd.invalidated).toEqual([old.id]);
    expect(
      await prisma.revocationEntry.count({
        where: { subjectId: credentialJti(old)! },
      }),
    ).toBe(1);
    expect(credentialStatus(old, store().revoked)).toBe("revoked");

    // FR-014: NADRA re-issues after the one-time code.
    const { credential: fresh } = await walletManager.reissue(old.id, {
      otp: async () => issuers.identity.lastOtp,
    });
    const nadraVerify = issuers.identity.hits
      .filter((h) => h.url.endsWith("/verify"))
      .at(-1)!;
    expect(JSON.parse(nadraVerify.body)).toEqual({
      cnic: "35202-9988776-1",
      phone: IDENTITY.phone,
    });
    expect(lib.boundToKey(fresh, deviceKeys.publicKey)).toBe(true);
    expect(await storageService.getCredential(fresh.id)).not.toBeNull();

    const oldProof = await presentProof(old);
    expect(oldProof.status).toBe(400);
    expect(oldProof.body.details.code).toBe("REVOKED");
    const newProof = await presentProof(fresh);
    expect(newProof.status).toBe(200);
    expect(newProof.body.data.outcome).toBe("VERIFIED");

    // Across the whole flow (upload, issue, edit, invalidate, re-issue, proofs).
    expect(backendSaw(ALL_VALUES)).toEqual([]);
  });
});

// ─── API-014 ─────────────────────────────────────────────────────────────────

describe("API-014 POST /api/v1/credential-records (FR-007 AC4)", () => {
  const body = () => ({
    credential_id: randomUUID(),
    issuer_id: "hec.gov.pk",
    category: "education",
    expires_at: new Date(Date.now() + 86_400_000).toISOString(),
  });
  const post = (b: unknown, token: string | null = deviceToken) => {
    const r = request(backendApp).post("/api/v1/credential-records");
    if (token) r.set("Authorization", `Bearer ${token}`);
    return r.send(b as object);
  };

  it("registers metadata only (201), then 409 on a repeat", async () => {
    const b = body();
    const res = await post(b).expect(201);
    expect(typeof res.body.data.registered_at).toBe("string");
    const row = await prisma.credential.findUnique({
      where: { credentialJti: b.credential_id },
    });
    expect(row).toMatchObject({
      userId,
      issuerDid: "hec.gov.pk",
      credentialType: "education",
      metadata: {},
    });
    await post(b).expect(409);
  });

  it("refuses a category that differs from the issuer's, an unknown issuer, extra fields, bad input and no token", async () => {
    await post({ ...body(), category: "identity" }).expect(422);
    await post({ ...body(), issuer_id: "unknown.example" }).expect(422);
    // A body carrying an attribute value is refused, not stored (BR-011).
    await post({ ...body(), cnic: IDENTITY.cnic }).expect(422);
    await post({ ...body(), credential_id: "not-a-uuid" }).expect(422);
    await post({ ...body(), expires_at: "soon" }).expect(422);
    await post(body(), null).expect(401);
  });
});

// ─── Web wallet (apps/web) — same rule as the phone ─────────────────────────

describe("BR-011 on the web: the backend no longer relays attribute issuance", () => {
  it("has no NADRA / HEC / AU issuance routes to receive values on (404)", async () => {
    const auth = { Authorization: `Bearer ${deviceToken}` };
    for (const path of [
      "/api/v1/credentials/nadra/verify",
      "/api/v1/credentials/nadra/verify-otp",
      "/api/v1/credentials/hec/verify",
      "/api/v1/credentials/au/scrape",
    ]) {
      const res = await request(backendApp)
        .post(path)
        .set(auth)
        .send({ cnic: IDENTITY.cnic, phone: IDENTITY.phone });
      expect(res.status).toBe(404);
    }
  });

  it("lists each credential's signed jti so the web wallet can match revoked status (API-014 rows)", async () => {
    const cred = await addIdentity();
    const jti = credentialJti(cred)!;
    await walletManager.updateProfile("identity", { cnic: "35202-9988776-1" });

    const list = await request(backendApp)
      .get("/api/v1/credentials")
      .set("Authorization", `Bearer ${deviceToken}`)
      .expect(200);
    const row = (
      list.body.data as Array<{ credentialJti: string | null; status: string }>
    ).find((c) => c.credentialJti === jti);
    expect(row?.status).toBe("revoked");
  });
});
