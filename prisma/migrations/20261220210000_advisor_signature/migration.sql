-- امضای ثابت مشاور: روی کاربر ذخیره می‌شود؛ نسخه‌اش در هر صورتجلسه تحویل ثبت می‌شود
ALTER TABLE "User" ADD COLUMN "signature" TEXT;
ALTER TABLE "Handover" ADD COLUMN "advisorSignature" TEXT;
