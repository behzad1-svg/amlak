// مناطق بوشهر — قابل ویرایش از صفحه تنظیمات (DB: AppSetting)
export const DEFAULT_BUSHEHR_REGIONS = [
  "بهمنی",
  "سنگی",
  "عاشوری",
  "دواس",
  "جفره",
  "هلالی",
  "بیسیم",
  "مخ بلند",
  "صلح‌آباد",
  "نیایش",
  "باغ زهرا",
  "تنگک",
  "شغاب",
  "امامزاده",
  "چهارباندی",
  "باهنر",
  "ریشهر",
  "امام خمینی",
  "ساحلی",
  "دیگری",
] as const;

// برای سازگاری با کدهای موجود
export const BUSHEHR_REGIONS = DEFAULT_BUSHEHR_REGIONS;

/** نرخ پیش‌فرض مالیات ارزش افزوده (٪) — از تنظیمات قابل تغییر است (DB: AppSetting key=taxRate) */
export const DEFAULT_TAX_RATE_PCT = 10;

/** تنظیمات پیش‌فرض حضور و غیاب — از صفحهٔ «حضور و غیاب» قابل تغییر است (DB: AppSetting key=attendance).
 *  مرکز دفتر را بهزاد از روی لینک گوگل‌مپ خودش تایید کرده است: ۲۸٫۹۶۲۴۶۰، ۵۰٫۸۳۸۹۷۱. */
export const DEFAULT_ATTENDANCE_SETTINGS = {
  officeLat: 28.96246,
  officeLng: 50.838971,
  radiusM: 100,
  // آی‌پی استاتیک دفتر در تنظیمات ذخیره‌شده (AppSetting) می‌نشیند، نه اینجا؛
  // null یعنی ورود با IP خاموش است تا وقتی مدیر آن را ثبت کند.
  officeIp: null,
  morningStart: "09:00",
  morningEnd: "13:00",
  eveningStart: "17:00",
  eveningEnd: "21:00",
  fridayOff: true,
} as const;

// نوع ملک — قابل توسعه از تنظیمات
export const DEFAULT_PROPERTY_TYPES: { value: string; label: string }[] = [
  { value: "APARTMENT", label: "آپارتمان" },
  { value: "VILLA", label: "ویلایی" },
  { value: "KOLANGI", label: "کلنگی" },
  { value: "LAND", label: "زمین" },
  { value: "SHOP", label: "مغازه" },
  { value: "OFFICE", label: "اداری" },
  { value: "COMMERCIAL", label: "تجاری" },
];

export const PROPERTY_TYPE_LABELS: Record<string, string> = Object.fromEntries(
  DEFAULT_PROPERTY_TYPES.map((x) => [x.value, x.label])
);

/** رنگ پس‌زمینه کارت فایل بر اساس نوع ملک — برای پیدا کردن سریع نوع فایل در لیست */
export const PROPERTY_TYPE_CARD: Record<string, string> = {
  APARTMENT: "bg-[var(--sea-soft)] border-[var(--line)]",
  VILLA: "bg-[var(--amber-soft)] border-[var(--line)]",
  KOLANGI: "bg-[var(--paper-2)] border-[var(--line)]",
  LAND: "bg-[var(--paper-2)] border-[var(--line)]",
  SHOP: "bg-[var(--pomegranate-soft)] border-[var(--line)]",
  OFFICE: "bg-[var(--sea-soft)] border-[var(--line)]",
  COMMERCIAL: "bg-[var(--pomegranate-soft)] border-[var(--line)]",
};

/** رنگ برچسب نوع ملک — هم‌خانواده با رنگ کارت */
export const PROPERTY_TYPE_BADGE: Record<string, string> = {
  APARTMENT: "bg-[var(--sea-soft)] border-[var(--line)] text-[var(--sea)]",
  VILLA: "bg-[var(--amber-soft)] border-[var(--line)] text-[var(--amber)]",
  KOLANGI: "bg-[var(--paper-2)] border-[var(--line)] text-[var(--ink-2)]",
  LAND: "bg-[var(--paper-2)] border-[var(--line)] text-[var(--ink-2)]",
  SHOP: "bg-[var(--pomegranate-soft)] border-[var(--pomegranate-line)] text-[var(--pomegranate)]",
  OFFICE: "bg-[var(--sea-soft)] border-[var(--line)] text-[var(--sea)]",
  COMMERCIAL: "bg-[var(--pomegranate-soft)] border-[var(--pomegranate-line)] text-[var(--pomegranate)]",
};

// نوع معامله فایل — فقط فروش یا رهن/اجاره (خرید در فایل معنا ندارد)
export const DEAL_TYPE_LABELS: Record<string, string> = {
  SALE: "فروش",
  RENT: "رهن و اجاره",
};

// وضعیت معامله — برای لیست معامله‌ها
export const DEAL_STATUS_LABELS: Record<string, string> = {
  PENDING: "در انتظار",
  COMPLETED: "قرارداد شده",
  CANCELED: "لغو شده",
};

// وضعیت کارت جلسه — تأیید/لغو مدیر، جدا از نتیجه جلسه
export const SESSION_CARD_STATUS_LABELS: Record<string, string> = {
  PENDING: "در انتظار بررسی",
  CONFIRMED: "تأیید شد",
  CANCELLED: "لغو شد",
};

// نتیجه جلسه — موفق/ناموفق؛ سازنده کارت موقع پر کردن کارت ثبت می‌کند
export const SESSION_CARD_OUTCOME_LABELS: Record<string, string> = {
  SUCCESSFUL: "موفق",
  UNSUCCESSFUL: "ناموفق",
};

export const SESSION_CARD_OUTCOME_BADGE: Record<string, string> = {
  SUCCESSFUL: "bg-[var(--sea-soft)] text-[var(--sea)] border-[var(--sea)]",
  UNSUCCESSFUL: "bg-[var(--pomegranate-soft)] text-[var(--pomegranate)] border-[var(--pomegranate-line)]",
};

// مرحله مشتری — pipeline فروش فقط ۴ ستون اصلی
export const CUSTOMER_STAGE_LABELS: Record<string, string> = {
  NEW: "تماس اولیه",
  INITIAL_CONTACT: "تماس اولیه",
  QUALIFIED: "مذاکره",
  VIEWING: "بازدید",
  CONTRACT: "قرارداد",
  WON: "موفق",
  FAILED: "ناموفق",
  LOST: "بایگانی",
};

export const CUSTOMER_STAGE_ORDER = [
  "INITIAL_CONTACT",
  "VIEWING",
  "QUALIFIED",
  "CONTRACT",
] as const;

/** کانبان فروش — فقط ۴ ستون */
export const CUSTOMER_KANBAN_COLUMNS = [
  "INITIAL_CONTACT",
  "VIEWING",
  "QUALIFIED",
  "CONTRACT",
] as const;

export const CUSTOMER_STAGE_COLORS: Record<string, string> = {
  NEW: "bg-[var(--paper-2)] text-[var(--ink-2)] border-[var(--line)]",
  INITIAL_CONTACT: "bg-[var(--paper-2)] text-[var(--ink-2)] border-[var(--line)]",
  QUALIFIED: "bg-[var(--amber-soft)] text-[var(--amber)] border-[var(--amber-line)]",
  VIEWING: "bg-[var(--sea-soft)] text-[var(--ink-2)] border-[var(--line)]",
  CONTRACT: "bg-[var(--sea-soft)] text-[var(--sea)] border-[var(--sea)]",
  WON: "bg-[var(--sea-soft)] text-[var(--sea)] border-[var(--line)]",
  FAILED: "bg-[var(--pomegranate-soft)] text-[var(--pomegranate)] border-[var(--pomegranate-line)]",
  LOST: "bg-[var(--paper-2)] text-[var(--ink-3)] border-[var(--line)]",
};

export const TEMPERATURE_LABELS: Record<string, string> = {
  HOT: "داغ",
  WARM: "گرم",
  COLD: "سرد",
};

export const TEMPERATURE_COLORS: Record<string, string> = {
  HOT: "bg-[var(--pomegranate)]",
  WARM: "bg-[var(--amber)]",
  COLD: "bg-[var(--ink-3)]",
};

export const PROPERTY_STATUS_LABELS: Record<string, string> = {
  ACTIVE: "فعال",
  RESERVED: "رزرو",
  SOLD: "فروخته‌شده",
  RENTED: "اجاره‌رفته",
  ARCHIVED: "بایگانی‌شده",
};

export const LOST_REASON_LABELS: Record<string, string> = {
  CUSTOMER_WITHDREW: "مشتری منصرف شد",
  PRICE_REJECTED: "قیمت را نپذیرفت",
  NO_RESPONSE: "پاسخ نمی‌دهد",
  NO_SUITABLE_PROPERTY: "فایل مناسب نداشتیم",
  OTHER: "سایر",
};

export const CUSTOMER_SOURCE_LABELS: Record<string, string> = {
  INSTAGRAM: "اینستاگرام",
  DIVAR: "دیوار",
  DIRECT_CALL: "تماس مستقیم",
  REFERRAL: "معرفی",
  SIGN_BOARD: "تابلو",
  WEBSITE: "وب‌سایت",
  IN_PERSON: "حضوری",
  ADVERTISEMENT: "آگهی",
  OTHER: "سایر",
  FILE_FINDING: "فایل‌یابی",
};

// گزینه‌های «شیوه آشنایی» در فرم ثبت مشتری — فقط همین ۷ مقدار
// (مقادیر قدیمی SIGN_BOARD و WEBSITE در دیتابیس می‌مانند و در پروفایل نمایش داده می‌شوند)
export const CUSTOMER_SOURCE_OPTIONS = [
  "DIVAR",
  "INSTAGRAM",
  "REFERRAL",
  "DIRECT_CALL",
  "IN_PERSON",
  "ADVERTISEMENT",
  "FILE_FINDING",
] as const;

// برچسب‌های پیش‌فرض مشتری — قابل ویرایش از صفحه تنظیمات (DB: AppSetting با کلید customerTags)
export const DEFAULT_CUSTOMER_TAGS = [
  "نقدی",
  "وام‌دار",
  "فوری",
  "سازنده",
  "خارج از شهر",
] as const;

export const CUSTOMER_TYPE_LABELS: Record<string, string> = {
  BUYER: "خریدار",
  SELLER: "فروشنده",
  TENANT: "مستاجر",
  OWNER: "مالک",
};

/** Phonebook groups (Didar-style grouping): builder, owner, buyer, colleague, other. */
export const PHONEBOOK_GROUP_LABELS: Record<string, string> = {
  BUILDER: "سازنده",
  OWNER: "مالک",
  BUYER: "خریدار",
  COLLEAGUE: "همکار",
  OTHER: "سایر",
};

export const PHONEBOOK_GROUP_OPTIONS = (Object.keys(PHONEBOOK_GROUP_LABELS) as string[]).map((value) => ({
  value,
  label: PHONEBOOK_GROUP_LABELS[value],
}));

/** رنگ پس‌زمینه کارت مشتری بر اساس نوع مشتری — برای پیدا کردن سریع نوع مشتری در کانبان.
 * بهزاد (۱۴۰۵/۰۸/۲۵): فروشنده همان مالک است و مستاجر همان مشتری (خریدار) — پس دو طرف بیشتر نیست:
 * مالک/فروشنده (عرضه) یک رنگ، خریدار/مستاجر (تقاضا) یک رنگ. برچسب روی کارت همچنان نوع دقیق را نشان می‌دهد.
 * بهزاد (۱۴۰۵/۰۹/۰۹): خریدار و مستاجر رنگ متفاوت دارند — خریدار دریایی می‌ماند، مستاجر آبی فولادی شد. */
export const CUSTOMER_TYPE_CARD: Record<string, string> = {
  BUYER: "bg-[var(--sea-soft)] border-[var(--line)]",
  SELLER: "bg-[var(--pomegranate-soft)] border-[var(--line)]",
  TENANT: "bg-[var(--steel-soft)] border-[var(--line)]",
  OWNER: "bg-[var(--pomegranate-soft)] border-[var(--line)]",
};

/** رنگ برچسب نوع مشتری — هم‌خانواده با رنگ کارت */
export const CUSTOMER_TYPE_BADGE: Record<string, string> = {
  BUYER: "bg-[var(--sea-soft)] border-[var(--line)] text-[var(--sea)]",
  SELLER: "bg-[var(--pomegranate-soft)] border-[var(--pomegranate-line)] text-[var(--pomegranate)]",
  TENANT: "bg-[var(--steel-soft)] border-[var(--steel-line)] text-[var(--steel)]",
  OWNER: "bg-[var(--pomegranate-soft)] border-[var(--pomegranate-line)] text-[var(--pomegranate)]",
};

export const ACTIVITY_TYPE_LABELS: Record<string, string> = {
  CALL: "تماس",
  MESSAGE: "پیام",
  MEETING: "جلسه",
  NOTE: "یادداشت",
  APPRAISAL: "کارشناسی",
  ADVERTISED: "آگهی",
  SESSION_CARD: "کارت جلسه",
  VIEWING_DONE: "بازدید انجام‌شده",
  STAGE_CHANGE: "تغییر مرحله",
  OTHER: "سایر",
};

// سقف روزهای بدون فعالیت برای هر مرحله — اگر مشتری بیشتر از این بدون هیچ فعالیتی بماند، «راکد» است.
// مرحله‌های پایانی (WON / FAILED / LOST) سقف ندارند و هرگز راکد حساب نمی‌شوند.
export const STALE_DAY_LIMITS: Record<string, number> = {
  NEW: 3,
  INITIAL_CONTACT: 3,
  QUALIFIED: 7,
  VIEWING: 7,
  CONTRACT: 7,
};

/** اگر مشتری از آخرین فعالیتش بیش از سقف مرحله‌اش گذشته باشد، {days, limit} را برمی‌گرداند؛ وگرنه null */
export function getStaleInfo(
  stage: string,
  lastActivityAt: Date | string | null | undefined,
  now: Date = new Date(),
): { days: number; limit: number } | null {
  const limit = STALE_DAY_LIMITS[stage];
  if (!limit || !lastActivityAt) return null;
  const last = new Date(lastActivityAt).getTime();
  if (Number.isNaN(last)) return null;
  const days = Math.floor((now.getTime() - last) / 86_400_000);
  return days > limit ? { days, limit } : null;
}

/** برچسب‌های گزارش سه‌ضربه‌ای بازدید */
export const VISIT_RATING_LABELS: Record<string, string> = {
  LIKED: "خوشش آمد",
  MIXED: "متوسط",
  NOT_INTERESTED: "خوشش نیامد",
};

/** رنگ برچسب گزارش بازدید */
export const VISIT_RATING_COLORS: Record<string, string> = {
  LIKED: "bg-emerald-100 text-emerald-800 border-emerald-300",
  MIXED: "bg-amber-100 text-amber-800 border-amber-300",
  NOT_INTERESTED: "bg-red-100 text-red-800 border-red-300",
};

export const MATCHING_CONFIG = {
  // بودجه بیشترین وزن را دارد (بهزاد، ۲۵ آبان)
  budgetWeight: 0.6,
  sizeWeight: 0.25,
  bedsWeight: 0.15,
  threshold: 70,
  /** بازار ایران: هر ۳۰ میلیون ودیعه ≈ ۱ میلیون اجاره ماهانه */
  depositToMonthlyDivisor: BigInt("30000000"),
} as const;
