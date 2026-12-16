// جستجوی فارسی — نیم فاصله (U+200C) و ي/ك عربی
// کاربر معمولا بدون نیم فاصله تایپ می‌کند («سهمبندی») ولی داده ذخیره‌شده
// نیم فاصله دارد؛ ILIKE پستگرس آن‌ها را دو کاراکتر متفاوت می‌داند
// و contains ساده هیچ‌وقت نمی‌گیرد. پس از عبارت جستجو چند گونه می‌سازیم:
// خود عبارت، عبارت بدون نیم فاصله، و همان بدون نیم فاصله با یک نیم فاصله
// در هر جای ممکن — تا متنی که نیم فاصله دارد هم پیدا شود.
// توجه: نیم فاصله در این فایل فقط با escape نوشته شده (\u200C) چون
// کاراکتر نامرئی آن در ویرایش گم می‌شود.

export const ZWNJ = "\u200C";

function stripZwnj(s: string): string {
  return s.replace(/\u200C/g, "");
}

// ي/ى عربی → ی فارسی، ك عربی → ک فارسی؛ نیم فاصله‌ها حذف می‌شوند
export function normalizePersianTerm(term: string): string {
  return stripZwnj(term).replace(/ي/g, "ی").replace(/ى/g, "ی").replace(/ك/g, "ک").trim();
}

const FA_DIGITS = "۰۱۲۳۴۵۶۷۸۹";

// رقم فارسی/عربی ↔ لاتین: کد فایل و شماره تلفن فارسی نمایش داده می‌شوند
// ولی در دیتابیس لاتین‌اند؛ جستجو با هر دو رقم باید رکورد را پیدا کند.
function digitVariants(s: string): string[] {
  const en = s.replace(/[۰-۹٠-٩]/g, (d) => {
    const fa = FA_DIGITS.indexOf(d);
    return fa >= 0 ? String(fa) : String("٠١٢٣٤٥٦٧٨٩".indexOf(d));
  });
  const fa = en.replace(/[0-9]/g, (d) => FA_DIGITS[Number(d)]);
  return [en, fa];
}

// گونه‌های جستجو برای یک عبارت: خود عبارت + بدون نیم فاصله + با یک نیم فاصله
// در هر جای ممکن — فقط برای عبارت‌های کوتاه (≤ ۸ کاراکتر)؛ عبارت بلند ۱۶ گونه
// × چند فیلد انفجار ILIKE می‌سازد و با رشد داده کند می‌شود
export function persianSearchVariants(term: string): string[] {
  const raw = term.trim();
  if (!raw) return [];
  const stripped = normalizePersianTerm(raw);
  const set = new Set<string>([raw, stripped, ...digitVariants(raw), ...digitVariants(stripped)]);
  if (stripped.length > 1 && stripped.length <= 8) {
    for (let i = 1; i < stripped.length; i++) {
      set.add(stripped.slice(0, i) + ZWNJ + stripped.slice(i));
    }
  }
  return [...set];
}

// شرایط OR برای Prisma: هر فیلد × هر گونه
export function persianSearchOr(
  fields: string[],
  term: string,
): Record<string, unknown>[] {
  const variants = persianSearchVariants(term);
  const ors: Record<string, unknown>[] = [];
  for (const field of fields) {
    for (const v of variants) {
      ors.push({ [field]: { contains: v, mode: "insensitive" } });
    }
  }
  return ors;
}
