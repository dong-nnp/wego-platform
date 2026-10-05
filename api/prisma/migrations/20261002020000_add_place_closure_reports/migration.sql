CREATE TYPE "ClosureReportReason" AS ENUM ('CLOSED_TEMPORARILY', 'CLOSED_PERMANENTLY');
CREATE TYPE "ClosureReportStatus" AS ENUM ('PENDING', 'RESOLVED', 'DISMISSED');

CREATE TABLE "PlaceClosureReport" (
    "id" SERIAL NOT NULL,
    "reporterId" INTEGER NOT NULL,
    "placeCacheId" INTEGER NOT NULL,
    "reason" "ClosureReportReason" NOT NULL,
    "comment" VARCHAR(1000),
    "status" "ClosureReportStatus" NOT NULL DEFAULT 'PENDING',
    "resolvedById" INTEGER,
    "resolutionNote" VARCHAR(1000),
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlaceClosureReport_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PlaceClosureReport_reporterId_placeCacheId_reason_key"
ON "PlaceClosureReport"("reporterId", "placeCacheId", "reason");
CREATE INDEX "PlaceClosureReport_status_createdAt_idx"
ON "PlaceClosureReport"("status", "createdAt");
CREATE INDEX "PlaceClosureReport_placeCacheId_status_idx"
ON "PlaceClosureReport"("placeCacheId", "status");
CREATE INDEX "PlaceClosureReport_resolvedById_idx"
ON "PlaceClosureReport"("resolvedById");

ALTER TABLE "PlaceClosureReport"
ADD CONSTRAINT "PlaceClosureReport_reporterId_fkey"
FOREIGN KEY ("reporterId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PlaceClosureReport"
ADD CONSTRAINT "PlaceClosureReport_resolvedById_fkey"
FOREIGN KEY ("resolvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "PlaceClosureReport"
ADD CONSTRAINT "PlaceClosureReport_placeCacheId_fkey"
FOREIGN KEY ("placeCacheId") REFERENCES "PlaceCache"("id") ON DELETE CASCADE ON UPDATE CASCADE;
