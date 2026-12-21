/**
 * seed-demo.ts — `npm run seed:demo`
 *
 * Idempotent demo seed (docs/DEMO_BUILD.md):
 *   1. The 4 issuers in the issuer public key registry (FR-004). Each public
 *      key is read from the issuer's live `/.well-known/jwks.json`. If an
 *      issuer is not running, an existing registry key is kept; a new row gets
 *      a placeholder and a warning (re-run once the issuers are up).
 *   2. Service Provider "Shop A" with a known API key, a portal login and
 *      AGE_OVER_18 configured (FR-041). Only the API key's SHA-256 is stored.
 *
 * Never deletes data. Safe to run repeatedly. `npm run demo:reset` reuses it.
 */

import "dotenv/config";
import { createHash } from "crypto";
import { pathToFileURL } from "url";
import bcrypt from "bcryptjs";
import { importJWK, exportSPKI, type JWK } from "jose";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

/** Lets demo-reset.ts reuse the seeding without running main(). */
export { prisma as seedPrisma };

export const SHOP_A = {
  displayName: "Meridian Marketplace",
  domain: "shop-a.nexusid.demo",
  email: "shop-a@nexusid.demo",
  password: "ShopA-Demo-2026",
  /** Known demo key, used server-side by the Shop A demo site. */
  apiKey: "nxk_shop_a_demo_key_2026",
  requiredPredicates: ["AGE_OVER_18", "AGE_OVER_21"],
} as const;

/**
 * The other Meridian demo sites (apps/demo-shop). One Service Provider each, so
 * the phone shows which site is asking ("Meridian Academy wants to confirm …").
 * The Marketplace is SHOP_A above (domain and key unchanged for the tests and
 * the demo console).
 */
export const MERIDIAN_PROVIDERS = [
  {
    displayName: "Meridian Academy",
    domain: "academy.meridian.nexusid.demo",
    email: "academy@nexusid.demo",
    apiKey: "nxk_meridian_academy_demo_2026",
    requiredPredicates: ["DEGREE_BACHELOR_OR_HIGHER"],
  },
  {
    displayName: "Meridian Scholars",
    domain: "scholars.meridian.nexusid.demo",
    email: "scholars@nexusid.demo",
    apiKey: "nxk_meridian_scholars_demo_2026",
    requiredPredicates: [
      "CGPA_AT_LEAST_2_0",
      "CGPA_AT_LEAST_3_0",
      "CGPA_AT_LEAST_3_5",
    ],
  },
  {
    displayName: "Meridian Campus",
    domain: "campus.meridian.nexusid.demo",
    email: "campus@nexusid.demo",
    apiKey: "nxk_meridian_campus_demo_2026",
    requiredPredicates: ["ENROLLED_CURRENT"],
  },
  {
    displayName: "Meridian Credit",
    domain: "credit.meridian.nexusid.demo",
    email: "credit@nexusid.demo",
    apiKey: "nxk_meridian_credit_demo_2026",
    requiredPredicates: ["EMPLOYMENT_ACTIVE"],
  },
  {
    displayName: "Meridian Citizen",
    domain: "citizen.meridian.nexusid.demo",
    email: "citizen@nexusid.demo",
    apiKey: "nxk_meridian_citizen_demo_2026",
    requiredPredicates: ["NATIONALITY_PAKISTANI"],
  },
] as const;

const ISSUERS = [
  { issuerId: "nadra.gov.pk", name: "NADRA Pakistan", port: 4001 },
  { issuerId: "hec.gov.pk", name: "Higher Education Commission", port: 4002 },
  { issuerId: "au.edu.pk", name: "Air University", port: 4003 },
  { issuerId: "linkedin.com", name: "LinkedIn", port: 4004 },
] as const;

const PLACEHOLDER_PUBLIC_KEY =
  "PLACEHOLDER — run `npm run seed:demo` while the issuer is running";

/** The issuer's RS256 signing key from its JWKS, as SPKI PEM. */
async function fetchIssuerKey(jwksUrl: string): Promise<string | null> {
  try {
    const res = await fetch(jwksUrl, { signal: AbortSignal.timeout(3000) });
    if (!res.ok) return null;
    const { keys } = (await res.json()) as { keys?: JWK[] };
    const jwk =
      keys?.find((k) => k.kty === "RSA" && (!k.use || k.use === "sig")) ??
      keys?.[0];
    if (!jwk) return null;
    const key = await importJWK({ ...jwk, alg: jwk.alg ?? "RS256" }, "RS256", {
      extractable: true,
    });
    if (key instanceof Uint8Array) return null;
    return await exportSPKI(key);
  } catch {
    return null;
  }
}

export async function seedIssuers(): Promise<void> {
  console.log("Issuer registry:");
  for (const issuer of ISSUERS) {
    const jwksUrl = `http://localhost:${issuer.port}/.well-known/jwks.json`;
    const liveKey = await fetchIssuerKey(jwksUrl);
    const existing = await prisma.issuerRegistry.findUnique({
      where: { issuerId: issuer.issuerId },
    });

    await prisma.issuerRegistry.upsert({
      where: { issuerId: issuer.issuerId },
      create: {
        issuerId: issuer.issuerId,
        name: issuer.name,
        jwksUrl,
        publicKey: liveKey ?? PLACEHOLDER_PUBLIC_KEY,
        active: true,
      },
      update: {
        name: issuer.name,
        jwksUrl,
        active: true,
        ...(liveKey ? { publicKey: liveKey } : {}),
      },
    });

    const keyNote = liveKey
      ? "key from live JWKS"
      : existing
        ? "issuer not reachable, kept existing key"
        : "issuer not reachable, PLACEHOLDER key (re-run with issuers up)";
    console.log(
      `  ✓ ${issuer.name.padEnd(28)} ${issuer.issuerId.padEnd(14)} ${keyNote}`,
    );
  }
}

interface ProviderDef {
  displayName: string;
  domain: string;
  email: string;
  apiKey: string;
  requiredPredicates: readonly string[];
}

const DEMO_PORTAL_PASSWORD = SHOP_A.password;

async function seedProvider(def: ProviderDef): Promise<{ id: string }> {
  const apiKeyHash = createHash("sha256")
    .update(def.apiKey, "utf8")
    .digest("hex");
  const passwordHash = await bcrypt.hash(DEMO_PORTAL_PASSWORD, 12);
  const data = {
    displayName: def.displayName,
    email: def.email,
    passwordHash,
    apiKey: apiKeyHash,
    apiKeyPrefix: def.apiKey.slice(0, 8),
    apiKeyRotatedAt: new Date(),
    trusted: true,
    requiredPredicates: [...def.requiredPredicates],
  };

  const provider = await prisma.verifier.upsert({
    where: { domain: def.domain },
    create: { domain: def.domain, ...data },
    update: data,
  });

  console.log(`  ✓ ${provider.displayName.padEnd(22)} ${def.apiKey}`);
  console.log(`      ${provider.requiredPredicates.join(", ")}`);
  return { id: provider.id };
}

/** Meridian Marketplace (the original "Shop A" record). */
export async function seedShopA(): Promise<{ id: string }> {
  console.log("\nService Provider:");
  const shop = await seedProvider(SHOP_A);
  console.log(`    Portal login : ${SHOP_A.email} / ${SHOP_A.password}`);
  return shop;
}

/** The Marketplace plus every other Meridian demo site. */
export async function seedMeridian(): Promise<{ id: string }> {
  const shop = await seedShopA();
  console.log("\nMeridian demo sites:");
  for (const def of MERIDIAN_PROVIDERS) await seedProvider(def);
  console.log(`    Portal logins: <site>@nexusid.demo / ${SHOP_A.password}`);
  return shop;
}

/** Verifier ids of every Meridian demo site (used by demo reset). */
export async function meridianVerifierIds(): Promise<string[]> {
  const rows = await prisma.verifier.findMany({
    where: {
      domain: {
        in: [SHOP_A.domain, ...MERIDIAN_PROVIDERS.map((p) => p.domain)],
      },
    },
    select: { id: true },
  });
  return rows.map((r) => r.id);
}

async function main(): Promise<void> {
  console.log("\nNexusID demo seed\n");
  await seedIssuers();
  await seedMeridian();
  console.log("\nDone.\n");
}

// Run only when executed directly (`npm run seed:demo`), not when imported.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main()
    .catch((err) => {
      console.error("seed:demo failed:", err);
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}
