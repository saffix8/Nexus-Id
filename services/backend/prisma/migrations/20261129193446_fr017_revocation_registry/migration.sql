-- CreateEnum
CREATE TYPE "revocation_subject_type" AS ENUM ('CREDENTIAL', 'DEVICE_KEY');

-- CreateEnum
CREATE TYPE "revocation_source" AS ENUM ('ISSUER_REQUEST', 'ATTRIBUTE_UPDATE', 'ACCOUNT_RECOVERY');

-- CreateTable
CREATE TABLE "revocation_entries" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "subject_type" "revocation_subject_type" NOT NULL,
    "subject_id" TEXT NOT NULL,
    "source" "revocation_source" NOT NULL,
    "issuer_id" TEXT,
    "reason" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "revocation_entries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "revocation_entries_created_at_idx" ON "revocation_entries"("created_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "revocation_entries_subject_type_subject_id_key" ON "revocation_entries"("subject_type", "subject_id");

-- CST-004: the source must match the subject type, and only issuer requests carry an issuer.
ALTER TABLE "revocation_entries" ADD CONSTRAINT "revocation_entries_source_subject_check" CHECK (
    ("source" = 'ISSUER_REQUEST'   AND "subject_type" = 'CREDENTIAL' AND "issuer_id" IS NOT NULL)
 OR ("source" = 'ATTRIBUTE_UPDATE' AND "subject_type" = 'CREDENTIAL' AND "issuer_id" IS NULL)
 OR ("source" = 'ACCOUNT_RECOVERY' AND "subject_type" = 'DEVICE_KEY' AND "issuer_id" IS NULL)
);

-- BR-019 / CST-009: revocation is permanent. No code path may change or remove an entry.
CREATE OR REPLACE FUNCTION revocation_entries_append_only()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'revocation_entries is append-only (BR-019): % refused', TG_OP
    USING ERRCODE = 'insufficient_privilege';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER revocation_entries_no_update_delete
  BEFORE UPDATE OR DELETE ON "revocation_entries"
  FOR EACH ROW EXECUTE FUNCTION revocation_entries_append_only();

CREATE TRIGGER revocation_entries_no_truncate
  BEFORE TRUNCATE ON "revocation_entries"
  FOR EACH STATEMENT EXECUTE FUNCTION revocation_entries_append_only();
