-- AlterTable
ALTER TABLE "NotificationOutbox" ADD COLUMN IF NOT EXISTS "claimedAt" TIMESTAMP(3);
ALTER TABLE "NotificationOutbox" ADD COLUMN IF NOT EXISTS "claimToken" VARCHAR(64);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "NotificationOutbox_status_claimedAt_idx" ON "NotificationOutbox"("status", "claimedAt");
