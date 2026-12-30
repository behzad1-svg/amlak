-- روش ورود و دقت GPS حضور و غیاب + منبع یادگیری آی‌پی دفتر (گزینه ۳)
ALTER TABLE "Attendance" ADD COLUMN "checkInMethod" TEXT;
ALTER TABLE "Attendance" ADD COLUMN "checkInAccuracyM" INTEGER;
ALTER TABLE "Attendance" ADD COLUMN "checkOutAccuracyM" INTEGER;
ALTER TABLE "LearnedOfficeIp" ADD COLUMN "source" TEXT NOT NULL DEFAULT 'GPS';
