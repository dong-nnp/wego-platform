CREATE TYPE "ContentTargetType" AS ENUM ('POST', 'COMMENT', 'REVIEW', 'PLACE_PHOTO');
CREATE TYPE "ContentReportReason" AS ENUM ('SPAM', 'HARASSMENT', 'INAPPROPRIATE', 'MISINFORMATION', 'COPYRIGHT', 'OTHER');
CREATE TYPE "ContentReportStatus" AS ENUM ('PENDING', 'RESOLVED', 'DISMISSED');

CREATE TABLE "ContentReport" (
    "id" SERIAL NOT NULL,
    "reporterId" INTEGER NOT NULL,
    "targetType" "ContentTargetType" NOT NULL,
    "targetId" INTEGER NOT NULL,
    "reason" "ContentReportReason" NOT NULL,
    "note" VARCHAR(1000),
    "status" "ContentReportStatus" NOT NULL DEFAULT 'PENDING',
    "resolvedById" INTEGER,
    "resolutionNote" VARCHAR(1000),
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ContentReport_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ContentReport_reporterId_targetType_targetId_reason_key"
ON "ContentReport"("reporterId", "targetType", "targetId", "reason");
CREATE INDEX "ContentReport_status_createdAt_idx" ON "ContentReport"("status", "createdAt");
CREATE INDEX "ContentReport_targetType_targetId_status_idx" ON "ContentReport"("targetType", "targetId", "status");
CREATE INDEX "ContentReport_resolvedById_idx" ON "ContentReport"("resolvedById");

ALTER TABLE "ContentReport"
ADD CONSTRAINT "ContentReport_reporterId_fkey"
FOREIGN KEY ("reporterId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ContentReport"
ADD CONSTRAINT "ContentReport_resolvedById_fkey"
FOREIGN KEY ("resolvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
