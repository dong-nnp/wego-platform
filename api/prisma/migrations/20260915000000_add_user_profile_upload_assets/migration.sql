-- AlterTable
ALTER TABLE "User" ALTER COLUMN "dateOfBirth" TYPE DATE USING "dateOfBirth"::date;

-- CreateEnum
CREATE TYPE "UploadPurpose" AS ENUM ('AVATAR', 'REVIEW', 'POST_COVER');

-- CreateEnum
CREATE TYPE "UploadAssetStatus" AS ENUM ('TEMPORARY', 'ATTACHED', 'ORPHANED');

-- CreateTable
CREATE TABLE "UploadAsset" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "provider" VARCHAR(30) NOT NULL DEFAULT 'CLOUDINARY',
    "publicId" VARCHAR(255) NOT NULL,
    "secureUrl" TEXT NOT NULL,
    "purpose" "UploadPurpose" NOT NULL,
    "status" "UploadAssetStatus" NOT NULL DEFAULT 'TEMPORARY',
    "width" INTEGER,
    "height" INTEGER,
    "bytes" INTEGER,
    "format" VARCHAR(20),
    "attachedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UploadAsset_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "UploadAsset_publicId_key" ON "UploadAsset"("publicId");

-- CreateIndex
CREATE UNIQUE INDEX "UploadAsset_secureUrl_key" ON "UploadAsset"("secureUrl");

-- CreateIndex
CREATE INDEX "UploadAsset_userId_purpose_status_idx" ON "UploadAsset"("userId", "purpose", "status");

-- CreateIndex
CREATE INDEX "UploadAsset_status_createdAt_idx" ON "UploadAsset"("status", "createdAt");

-- AddForeignKey
ALTER TABLE "UploadAsset" ADD CONSTRAINT "UploadAsset_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
