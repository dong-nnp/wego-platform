-- CreateEnum
DO $$ BEGIN
  CREATE TYPE "LocationMode" AS ENUM ('LINKED', 'STAY_AT_PREVIOUS', 'UNSPECIFIED');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- AlterTable
ALTER TABLE "TripPlace" ADD COLUMN IF NOT EXISTS "locationMode" "LocationMode" NOT NULL DEFAULT 'LINKED';
ALTER TABLE "TripPlace" ADD COLUMN IF NOT EXISTS "activityTitle" VARCHAR(255);
