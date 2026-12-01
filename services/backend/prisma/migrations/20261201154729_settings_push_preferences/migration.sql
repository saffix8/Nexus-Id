-- AlterTable
ALTER TABLE "users" ADD COLUMN     "notify_credential_revoked" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "notify_verification_requests" BOOLEAN NOT NULL DEFAULT true;
