-- CreateEnum
DO $$ BEGIN
  CREATE TYPE "TripItemType" AS ENUM ('PLACE', 'ACTIVITY');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- AlterTable
ALTER TABLE "TripPlace" ADD COLUMN IF NOT EXISTS "itemType" "TripItemType" NOT NULL DEFAULT 'PLACE';
