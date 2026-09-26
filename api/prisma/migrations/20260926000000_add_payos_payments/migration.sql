-- Extend the existing payment domain with payOS provider metadata.
ALTER TYPE "PaymentMethod" ADD VALUE 'PAYOS';
ALTER TYPE "PaymentStatus" ADD VALUE 'CANCELLED';
ALTER TYPE "PaymentStatus" ADD VALUE 'EXPIRED';

ALTER TABLE "Payment"
ADD COLUMN "providerPaymentId" VARCHAR(255),
ADD COLUMN "checkoutUrl" TEXT,
ADD COLUMN "expiresAt" TIMESTAMP(3);

CREATE UNIQUE INDEX "Payment_providerPaymentId_key" ON "Payment"("providerPaymentId");
