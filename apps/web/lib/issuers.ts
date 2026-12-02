// Authored by Hussain Abdullah
// apps/web/lib/issuers.ts
//
// IF-001 from the browser wallet: attribute values go straight from this
// browser to the issuer registered for their category (BR-010) and never to
// the NexusID backend (BR-011, FR-006 AC2). The backend learns only the
// credential's ID, issuer, category and expiry, through API-014
// (registerCredentialRecord below).
//
// Issuer addresses come from NEXT_PUBLIC_*_ISSUER_URL (inlined at build time),
// defaulting to the local dev ports in CLAUDE.md.

import type { SDJWTCredential } from "@nexusid/types";

export type AttributeCategory = "identity" | "education" | "enrollment";

const ISSUER_URLS: Record<AttributeCategory, string> = {
  identity: (
    process.env.NEXT_PUBLIC_NADRA_ISSUER_URL ?? "http://localhost:4001"
  ).replace(/\/$/, ""),
  education: (
    process.env.NEXT_PUBLIC_HEC_ISSUER_URL ?? "http://localhost:4002"
  ).replace(/\/$/, ""),
  enrollment: (
    process.env.NEXT_PUBLIC_AU_ISSUER_URL ?? "http://localhost:4003"
  ).replace(/\/$/, ""),
};

const ROUTE_PREFIX: Record<AttributeCategory, string> = {
  identity: "/api/v1/credentials/nadra",
  education: "/api/v1/credentials/hec",
  enrollment: "/api/v1/credentials/au",
};

/** The single place an issuer URL is built: a category reaches its own issuer only. */
function issuerUrl(category: AttributeCategory, path: string): string {
  return `${ISSUER_URLS[category]}${ROUTE_PREFIX[category]}${path}`;
}

/**
 * POST to an issuer. No cookies are sent (`credentials: "omit"`): the issuer
 * gets the attribute values and the holder's public key, nothing else.
 */
export async function issuerPost<T>(
  category: AttributeCategory,
  path: string,
  body: unknown,
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(issuerUrl(category, path), {
      method: "POST",
      credentials: "omit",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error(
      "Couldn't reach the issuer. Check your connection and try again.",
    );
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || data?.success === false) {
    throw new Error(
      data?.error ??
        data?.message ??
        `The issuer answered ${res.status}. Try again.`,
    );
  }
  if (data && typeof data === "object" && "success" in data && "data" in data)
    return data.data as T;
  return data as T;
}

/** The signed `jti` — the credential ID the registry, API-014 and proofs use. */
export function credentialJti(credential: SDJWTCredential): string | null {
  try {
    const part = credential.sd_jwt.split("~")[0].split(".")[1] ?? "";
    const json = atob(part.replace(/-/g, "+").replace(/_/g, "/"));
    const jti = (JSON.parse(json) as { jti?: unknown }).jti;
    return typeof jti === "string" && jti ? jti : null;
  } catch {
    return null;
  }
}

/** API-014 (FR-007 AC4): metadata only. Already registered (409) counts as done. */
export async function registerCredentialRecord(
  credential: SDJWTCredential,
): Promise<void> {
  const credential_id = credentialJti(credential);
  if (!credential_id) throw new Error("The credential has no ID to register.");
  const res = await fetch("/api/v1/credential-records", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      credential_id,
      issuer_id: credential.issuer,
      category: credential.type,
      expires_at: credential.expires_at,
    }),
  });
  if (res.ok || res.status === 409) return;
  const data = await res.json().catch(() => null);
  throw new Error(data?.error ?? `The NexusID server answered ${res.status}.`);
}
