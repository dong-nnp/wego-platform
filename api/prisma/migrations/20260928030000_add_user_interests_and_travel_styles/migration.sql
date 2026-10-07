-- AlterTable
ALTER TABLE "User" ADD COLUMN "interests" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN "travelStyles" TEXT[] DEFAULT ARRAY[]::TEXT[];
