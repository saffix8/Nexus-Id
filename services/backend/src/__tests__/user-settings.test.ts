/**
 * user-settings.test.ts — End User settings page backend
 *
 *   GET    /users/me                    pushEnabled + pushPreferences, never the push token
 *   PUT    /users/me/push-preferences   validation, persistence
 *   DELETE /users/me                    confirm required; cascades pairings; SP log rows kept (BR-023)
 */

import request from "supertest";
import { PrismaClient } from "@prisma/client";
import { randomUUID } from "crypto";
import { createApp } from "../index.js";

const prisma = new PrismaClient();
const app = createApp();
const tag = randomUUID().slice(0, 8);
const emails: string[] = [];

async function newUser(label: string) {
  const email = `${label}-${tag}@settings.test`;
  emails.push(email);
  const res = await request(app)
    .post("/api/v1/auth/register")
    .send({ name: `Settings ${label}`, email, password: "SettingsPass#2026" })
    .expect(201);
  const user = await prisma.user.findUniqueOrThrow({ where: { email } });
  return { token: res.body.data.token as string, id: user.id };
}

afterAll(async () => {
  await prisma.user.deleteMany({ where: { email: { in: emails } } });
  await prisma.$disconnect();
});

describe("push preferences", () => {
  it("GET /me reports push state and defaults without leaking the push token", async () => {
    const { token, id } = await newUser("prefs-get");
    await prisma.user.update({
      where: { id },
      data: { pushToken: "fcm-secret-token" },
    });

    const res = await request(app)
      .get("/api/v1/users/me")
      .set("Authorization", `Bearer ${token}`)
      .expect(200);
    expect(res.body.data.pushEnabled).toBe(true);
    expect(res.body.data.pushPreferences).toEqual({
      verificationRequests: true,
      credentialRevoked: true,
    });
    expect(JSON.stringify(res.body)).not.toContain("fcm-secret-token");
  });

  it("PUT updates only the fields sent and persists them", async () => {
    const { token, id } = await newUser("prefs-put");
    const res = await request(app)
      .put("/api/v1/users/me/push-preferences")
      .set("Authorization", `Bearer ${token}`)
      .send({ verificationRequests: false })
      .expect(200);
    expect(res.body.data).toEqual({
      verificationRequests: false,
      credentialRevoked: true,
    });

    const row = await prisma.user.findUniqueOrThrow({ where: { id } });
    expect(row.notifyVerificationRequests).toBe(false);
    expect(row.notifyCredentialRevoked).toBe(true);
  });

  it("PUT rejects an empty or mistyped body with 400", async () => {
    const { token } = await newUser("prefs-bad");
    await request(app)
      .put("/api/v1/users/me/push-preferences")
      .set("Authorization", `Bearer ${token}`)
      .send({})
      .expect(400);
    await request(app)
      .put("/api/v1/users/me/push-preferences")
      .set("Authorization", `Bearer ${token}`)
      .send({ credentialRevoked: "no" })
      .expect(400);
  });

  it("requires a session", async () => {
    await request(app)
      .put("/api/v1/users/me/push-preferences")
      .send({ credentialRevoked: false })
      .expect(401);
  });
});

describe("delete account", () => {
  it("refuses without the explicit confirmation", async () => {
    const { token, id } = await newUser("del-noconfirm");
    await request(app)
      .delete("/api/v1/users/me")
      .set("Authorization", `Bearer ${token}`)
      .expect(400);
    expect(await prisma.user.findUnique({ where: { id } })).not.toBeNull();
  });

  it("deletes the user and pairings, keeps the Service Provider's request row with no user", async () => {
    const { token, id } = await newUser("del-ok");
    const verifier = await prisma.verifier.create({
      data: {
        domain: `del-${tag}.settings.test`,
        displayName: "Delete Test SP",
        apiKey: randomUUID().replace(/-/g, "").padEnd(64, "0"),
      },
    });
    const pairing = await prisma.devicePairing.create({
      data: {
        userId: id,
        codeHash: randomUUID(),
        secretHash: randomUUID(),
        status: "paired",
        pairedAt: new Date(),
        expiresAt: new Date(Date.now() + 120_000),
      },
    });
    const vr = await prisma.verificationRequest.create({
      data: {
        verifierId: verifier.id,
        userId: id,
        nonce: randomUUID(),
        predicate: "AGE_OVER_18",
        requestedFields: ["AGE_OVER_18"],
        expiresAt: new Date(Date.now() + 60_000),
      },
    });

    await request(app)
      .delete("/api/v1/users/me")
      .set("Authorization", `Bearer ${token}`)
      .send({ confirm: "DELETE" })
      .expect(200);

    expect(await prisma.user.findUnique({ where: { id } })).toBeNull();
    if (pairing) {
      expect(
        await prisma.devicePairing.findUnique({ where: { id: pairing.id } }),
      ).toBeNull();
    }
    const kept = await prisma.verificationRequest.findUniqueOrThrow({
      where: { id: vr.id },
    });
    expect(kept.userId).toBeNull();
    expect(kept.verifierId).toBe(verifier.id);

    // A second call with the same token finds nothing to delete.
    await request(app)
      .delete("/api/v1/users/me")
      .set("Authorization", `Bearer ${token}`)
      .send({ confirm: "DELETE" })
      .expect(404);

    await prisma.verificationRequest.delete({ where: { id: vr.id } });
    await prisma.verifier.delete({ where: { id: verifier.id } });
  });
});
