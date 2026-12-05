-- SEC-01: ستون lastActivityAt برای کاربر — بررسی بی‌فعالیتی سمت سرور.
-- فقط همین یک ستون اضافه می‌شود؛ db push کامل اجرا نشود چون
-- schema.prisma هنوز ایندکس یکتای قدیمی Customer را دارد و push کامل
-- می‌خواهد آن را دوباره بسازد (ایندکس‌های جزئی دستی سرور).
-- اجرا روی سرور با DATABASE_URL از .env.local:
--   npx prisma db execute --file prisma/add-last-activity-at.sql --schema prisma/schema.prisma
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "lastActivityAt" TIMESTAMPTZ;
