-- بایگانی و حذف نرم قرارداد: فقط ستون تازهٔ nullable اضافه می‌شود تا با
-- نسخهٔ قبلی کد هنگام دیپلوی سازگار باشد و هیچ قرارداد موجودی تغییر نکند.
-- ایندکس‌های یکتای جزئی Baseline دست نمی‌خورند.

-- AlterTable
ALTER TABLE "Contract" ADD COLUMN "archivedAt" TIMESTAMP(3),
ADD COLUMN "archivedById" TEXT,
ADD COLUMN "deletedAt" TIMESTAMP(3),
ADD COLUMN "deletedById" TEXT;

-- CreateIndex
CREATE INDEX "Contract_createdById_archivedAt_deletedAt_idx" ON "Contract"("createdById", "archivedAt", "deletedAt");

-- CreateIndex
CREATE INDEX "Contract_archivedById_idx" ON "Contract"("archivedById");

-- CreateIndex
CREATE INDEX "Contract_deletedById_idx" ON "Contract"("deletedById");

-- AddForeignKey
ALTER TABLE "Contract" ADD CONSTRAINT "Contract_archivedById_fkey" FOREIGN KEY ("archivedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Contract" ADD CONSTRAINT "Contract_deletedById_fkey" FOREIGN KEY ("deletedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
