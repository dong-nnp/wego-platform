-- Align the package enum with the published pricing plan.
ALTER TYPE "TripPackageCode" RENAME VALUE 'PREMIUM' TO 'GROUP';

-- Every newly-created account receives one free trip. Existing users are not
-- modified because the offer explicitly applies to new users.
ALTER TABLE "User" ALTER COLUMN "remainingTrips" SET DEFAULT 1;

CREATE UNIQUE INDEX "TripPackage_code_key" ON "TripPackage"("code");

INSERT INTO "TripPackage" (
  "code",
  "name",
  "tripCount",
  "price",
  "description",
  "isActive",
  "createdAt",
  "updatedAt"
)
VALUES
  (
    'STARTER',
    'Starter Pack',
    3,
    39000,
    '3 trip credits',
    true,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
  ),
  (
    'EXPLORER',
    'Explorer Pack',
    10,
    99000,
    '10 trip credits',
    true,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
  ),
  (
    'GROUP',
    'Group Pack',
    20,
    169000,
    '20 trip credits',
    true,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
  )
ON CONFLICT ("name") DO UPDATE SET
  "code" = EXCLUDED."code",
  "tripCount" = EXCLUDED."tripCount",
  "price" = EXCLUDED."price",
  "description" = EXCLUDED."description",
  "isActive" = true,
  "updatedAt" = CURRENT_TIMESTAMP;
