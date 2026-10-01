-- CreateTable
CREATE TABLE "DiscoveryPlace" (
    "id" SERIAL NOT NULL,
    "googlePlaceId" VARCHAR(255) NOT NULL,
    "placeCacheId" INTEGER NOT NULL,
    "placeType" VARCHAR(50) NOT NULL,
    "badge" VARCHAR(100) NOT NULL,
    "reason" TEXT NOT NULL,
    "category" VARCHAR(100) NOT NULL,
    "sources" JSONB NOT NULL,
    "displayOrder" INTEGER NOT NULL DEFAULT 0,
    "generatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DiscoveryPlace_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "DiscoveryPlace_isActive_expiresAt_idx" ON "DiscoveryPlace"("isActive", "expiresAt");

-- CreateIndex
CREATE INDEX "DiscoveryPlace_category_idx" ON "DiscoveryPlace"("category");

-- CreateIndex
CREATE INDEX "DiscoveryPlace_placeCacheId_idx" ON "DiscoveryPlace"("placeCacheId");

-- AddForeignKey
ALTER TABLE "DiscoveryPlace" ADD CONSTRAINT "DiscoveryPlace_placeCacheId_fkey" FOREIGN KEY ("placeCacheId") REFERENCES "PlaceCache"("id") ON DELETE CASCADE ON UPDATE CASCADE;
