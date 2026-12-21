/**
 * api-key-security.test.ts — RISK-006
 *
 *   NFR-018  API keys exist in the database only as hashes
 *   ALG-009  rotation invalidates the old key and stores only the new hash (FR-040, BR-009)
 *   NFR-019  per-Service-Provider rate limit: requests above 60/min are rejected
 */

import request from "supertest";
import { PrismaClient } from "@prisma/client";
import { createHash, randomUUID } from "crypto";
import { createApp } from "../index.js";
import { resetVerifierRateLimit } from "../middleware/rate-limit.middleware.js";

const prisma = new PrismaClient();
const app = createApp();
const sha256 = (s: string) =>
  createHash("sha256").update(s, "utf8").digest("hex");

const tag = randomUUID().slice(0, 8);
const createdDomains: string[] = [];

async function registerProvider(name: string) {
  const domain = `${name}-${tag}.example.com`;
  createdDomains.push(domain);
  const res = await request(app)
    .post("/api/v1/verifiers/register")
    .send({
      email: `${name}-${tag}@example.com`,
      password: "correct-horse-battery",
      displayName: `${name} ${tag}`,
      domain,
    })
    .expect(201);
  return res.body.data as {
    token: string;
    apiKey: string;
    verifier: { id: string };
  };
}

beforeEach(() => resetVerifierRateLimit());

afterAll(async () => {
  const rows = await prisma.verifier.findMany({
    where: { domain: { in: createdDomains } },
    select: { id: true },
  });
  const ids = rows.map((r) => r.id);
  await prisma.auditLog.deleteMany({ where: { verifierId: { in: ids } } });
  await prisma.verifier.deleteMany({ where: { id: { in: ids } } });
  await prisma.$disconnect();
});

describe("NFR-018 — API keys stored only as hashes", () => {
  it("registration stores the SHA-256 hash, never the plaintext key", async () => {
    const { apiKey, verifier } = await registerProvider("hash");
    const row = await prisma.verifier.findUniqueOrThrow({
      where: { id: verifier.id },
    });

    expect(row.apiKey).toBe(sha256(apiKey));
    expect(row.apiKey).not.toContain(apiKey);
    expect(row.apiKey).toMatch(/^[0-9a-f]{64}$/);
    expect(row.passwordHash).toMatch(/^\$2[aby]\$/); // bcrypt
  });

  it("no verifier row in the database holds a non-hash API key", async () => {
    const rows = await prisma.verifier.findMany({ select: { apiKey: true } });
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) expect(r.apiKey).toMatch(/^[0-9a-f]{64}$/);
  });

  it("API-043 returns key data only, never the key or its hash", async () => {
    const { token, apiKey, verifier } = await registerProvider("info");
    const res = await request(app)
      .get("/api/v1/verifiers/api-key")
      .set("Authorization", `Bearer ${token}`)
      .expect(200);
    const body = JSON.stringify(res.body);
    const row = await prisma.verifier.findUniqueOrThrow({
      where: { id: verifier.id },
    });
    expect(body).not.toContain(apiKey);
    expect(body).not.toContain(row.apiKey);
    expect(res.body.data.apiKeyPrefix).toBe(apiKey.slice(0, 8));
  });
});

describe("ALG-009 — rotation", () => {
  it("invalidates the old key, accepts the new one, stores only the new hash", async () => {
    const {
      token,
      apiKey: oldKey,
      verifier,
    } = await registerProvider("rotate");

    const rotated = await request(app)
      .post("/api/v1/verifiers/api-key/regenerate")
      .set("Authorization", `Bearer ${token}`)
      .expect(200);
    const newKey: string = rotated.body.data.apiKey;
    expect(newKey).not.toBe(oldKey);

    const row = await prisma.verifier.findUniqueOrThrow({
      where: { id: verifier.id },
    });
    expect(row.apiKey).toBe(sha256(newKey));

    await request(app)
      .get("/api/v1/analytics/verifications")
      .set("x-api-key", oldKey)
      .expect(401);
    await request(app)
      .get("/api/v1/analytics/verifications")
      .set("x-api-key", newKey)
      .expect(200);
  });
});

describe("NFR-019 — 60 requests per minute per Service Provider", () => {
  it("accepts 60 requests, rejects the 61st with 429 and Retry-After", async () => {
    const { apiKey } = await registerProvider("limit");

    for (let i = 1; i <= 60; i++) {
      const res = await request(app)
        .get("/api/v1/analytics/verifications")
        .set("x-api-key", apiKey);
      expect(res.status).toBe(200);
      expect(res.headers["x-ratelimit-limit"]).toBe("60");
      expect(res.headers["x-ratelimit-remaining"]).toBe(String(60 - i));
    }

    const blocked = await request(app)
      .get("/api/v1/analytics/verifications")
      .set("x-api-key", apiKey);
    expect(blocked.status).toBe(429);
    expect(blocked.body.success).toBe(false);
    expect(Number(blocked.headers["retry-after"])).toBeGreaterThan(0);

    // API-030 shares the same budget.
    await request(app)
      .post("/api/v1/verification/sessions")
      .set("x-api-key", apiKey)
      .send({ predicate: "AGE_OVER_18" })
      .expect(429);
  });

  it("is per provider: one provider at its limit does not block another", async () => {
    const a = await registerProvider("limit-a");
    const b = await registerProvider("limit-b");

    for (let i = 0; i < 60; i++) {
      await request(app)
        .get("/api/v1/analytics/recent")
        .set("x-api-key", a.apiKey)
        .expect(200);
    }
    await request(app)
      .get("/api/v1/analytics/recent")
      .set("x-api-key", a.apiKey)
      .expect(429);
    await request(app)
      .get("/api/v1/analytics/recent")
      .set("x-api-key", b.apiKey)
      .expect(200);
  });

  it("an unknown key is refused with 401 before the limiter counts anything", async () => {
    const res = await request(app)
      .get("/api/v1/analytics/recent")
      .set("x-api-key", "nxk_not_a_real_key");
    expect(res.status).toBe(401);
    expect(res.headers["x-ratelimit-limit"]).toBeUndefined();
  });
});
