/*
  Warnings:

  - You are about to drop the column `photoReference` on the `PlacePhoto` table. All the data in the column will be lost.
  - Added the required column `url` to the `PlacePhoto` table without a default value. This is not possible if the table is not empty.

*/
-- CreateEnum
CREATE TYPE "PhotoSource" AS ENUM ('SEED_WIKIMEDIA', 'SEED_UNSPLASH', 'USER_UPLOAD', 'OWNER_UPLOAD');

-- AlterTable
ALTER TABLE "PlacePhoto" DROP COLUMN "photoReference",
ADD COLUMN     "isIllustrative" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "source" "PhotoSource" NOT NULL DEFAULT 'USER_UPLOAD',
ADD COLUMN     "uploadedById" INTEGER,
ADD COLUMN     "url" TEXT NOT NULL;

-- CreateTable
CREATE TABLE "PlaceReviewPhoto" (
    "id" SERIAL NOT NULL,
    "reviewId" INTEGER NOT NULL,
    "url" TEXT NOT NULL,
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PlaceReviewPhoto_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PlaceReviewPhoto_reviewId_idx" ON "PlaceReviewPhoto"("reviewId");

-- CreateIndex
CREATE INDEX "PlacePhoto_uploadedById_idx" ON "PlacePhoto"("uploadedById");

-- AddForeignKey
ALTER TABLE "PlacePhoto" ADD CONSTRAINT "PlacePhoto_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlaceReviewPhoto" ADD CONSTRAINT "PlaceReviewPhoto_reviewId_fkey" FOREIGN KEY ("reviewId") REFERENCES "PlaceReview"("id") ON DELETE CASCADE ON UPDATE CASCADE;
