-- تأیید قوانین دفتر در اولین ورود: زمان تأیید هر کاربر؛ خالی یعنی هنوز نخوانده
ALTER TABLE "User" ADD COLUMN "rulesAcceptedAt" TIMESTAMP(3);
