-- چک‌لیست تحویل ملک («کارت جلسه و تحویل»)
CREATE TYPE "HandoverKind" AS ENUM ('TENANT', 'BUYER', 'RETURN');

CREATE TABLE "Handover" (
    "id" TEXT NOT NULL,
    "kind" "HandoverKind" NOT NULL DEFAULT 'TENANT',
    "parentId" TEXT,
    "advisorId" TEXT NOT NULL,
    "customerId" TEXT,
    "propertyId" TEXT,
    "address" TEXT,
    "delivererName" TEXT NOT NULL,
    "delivererPhone" TEXT,
    "receiverName" TEXT NOT NULL,
    "receiverPhone" TEXT,
    "items" JSONB NOT NULL,
    "delivererSignature" TEXT,
    "receiverSignature" TEXT,
    "notes" TEXT,
    "handedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Handover_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "Handover_advisorId_createdAt_idx" ON "Handover"("advisorId", "createdAt");
CREATE INDEX "Handover_customerId_idx" ON "Handover"("customerId");
CREATE INDEX "Handover_propertyId_idx" ON "Handover"("propertyId");
CREATE INDEX "Handover_parentId_idx" ON "Handover"("parentId");

ALTER TABLE "Handover" ADD CONSTRAINT "Handover_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "Handover"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Handover" ADD CONSTRAINT "Handover_advisorId_fkey" FOREIGN KEY ("advisorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Handover" ADD CONSTRAINT "Handover_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Handover" ADD CONSTRAINT "Handover_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE SET NULL ON UPDATE CASCADE;
