// services/backend/src/lib/issuer-category.ts
//
// The attribute categories an issuer may be registered for (BR-010), and the
// mapping from a predicate's catalog category to one of them.
//
// This used to be a hardcoded map in credentials.service.ts keyed by the four
// known issuer IDs, which made NFR-021 impossible: a new issuer added to the
// registry had no category, so API-014 refused its credential records and
// ALG-002 refused its proofs. The category now lives on the issuer's registry
// row; this module only names the valid values and relates them to the
// predicate catalog.

import { PREDICATE_CATALOG, type PredicateCode } from "@nexusid/sd-jwt";

/**
 * The four attribute categories, matching the CHECK constraint on
 * issuer_registry.category and the API-014 request schema.
 */
export const ISSUER_CATEGORIES = [
  "identity",
  "education",
  "enrollment",
  "employment",
] as const;

export type IssuerCategory = (typeof ISSUER_CATEGORIES)[number];

export function isIssuerCategory(value: unknown): value is IssuerCategory {
  return (
    typeof value === "string" &&
    (ISSUER_CATEGORIES as readonly string[]).includes(value)
  );
}

/**
 * The predicate catalog names its categories in upper case
 * (`NATIONAL_IDENTITY`), while the registry and the API use the lower-case
 * attribute-category names (`identity`). One table, so the two cannot drift.
 */
const CATALOG_TO_ISSUER_CATEGORY = {
  NATIONAL_IDENTITY: "identity",
  EDUCATION: "education",
  ENROLLMENT: "enrollment",
  EMPLOYMENT: "employment",
} as const satisfies Record<string, IssuerCategory>;

/**
 * The issuer category allowed to vouch for this predicate (BR-010). Any active
 * registry issuer of that category may do so — which is what lets a new issuer
 * be added by a registry entry alone (NFR-021).
 */
export function issuerCategoryForPredicate(
  predicate: PredicateCode,
): IssuerCategory {
  return CATALOG_TO_ISSUER_CATEGORY[PREDICATE_CATALOG[predicate].category];
}
