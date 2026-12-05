-- issuer_registry.category (NFR-021, BR-010)
--
-- The attribute category an issuer signs used to live in a hardcoded map in
-- credentials.service.ts, keyed by the four known issuer IDs. That made
-- NFR-021 ("a new Credential Issuer shall be addable without code changes")
-- impossible: a registry-only issuer had no category, so API-014 refused its
-- credential records with CATEGORY_MISMATCH. The category belongs with the
-- issuer, so it moves into the registry here.
--
-- Added nullable, backfilled from the map it replaces, then constrained and
-- made NOT NULL — so an existing database keeps its four issuers and a new one
-- cannot hold a category the predicate catalog does not define.

-- 1. The column, nullable for the moment.
ALTER TABLE "issuer_registry" ADD COLUMN "category" TEXT;

-- 2. Backfill, exactly the pairs the removed ISSUER_CATEGORY map held.
UPDATE "issuer_registry" SET "category" = 'identity'   WHERE "issuer_id" = 'nadra.gov.pk';
UPDATE "issuer_registry" SET "category" = 'education'  WHERE "issuer_id" = 'hec.gov.pk';
UPDATE "issuer_registry" SET "category" = 'enrollment' WHERE "issuer_id" = 'au.edu.pk';
UPDATE "issuer_registry" SET "category" = 'employment' WHERE "issuer_id" = 'linkedin.com';

-- 3. Fail loudly rather than guess, if a row this migration does not know about
--    is present. Mislabelling an issuer's category would let it vouch for the
--    wrong predicates (BR-010), which is worse than a failed migration.
DO $$
DECLARE unknown_rows INT;
BEGIN
  SELECT COUNT(*) INTO unknown_rows FROM "issuer_registry" WHERE "category" IS NULL;
  IF unknown_rows > 0 THEN
    RAISE EXCEPTION
      'issuer_registry holds % row(s) with no known category. Set issuer_registry.category for them by hand (identity, education, enrollment or employment), then re-run this migration.',
      unknown_rows;
  END IF;
END $$;

-- 4. The four categories the predicate catalog defines
--    (packages/sd-jwt/src/predicates.ts PredicateCategory), and the same four
--    the API-014 request schema accepts.
ALTER TABLE "issuer_registry"
  ADD CONSTRAINT "issuer_registry_category_check"
  CHECK ("category" IN ('identity', 'education', 'enrollment', 'employment'));

-- 5. Required from now on.
ALTER TABLE "issuer_registry" ALTER COLUMN "category" SET NOT NULL;
