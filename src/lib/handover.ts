// چک‌لیست تحویل ملک — قالب ۵۳ قلمی نمونه اولیه (بدون وسایل/مبلمان و کنتورها)
export type HandoverItemStatus = "OK" | "DEFECTIVE" | "MISSING" | null;

export interface HandoverItem {
  category: string;
  name: string;
  hint?: string;
  status: HandoverItemStatus;
  note: string;
  photos: string[]; // حداکثر دو عکس اختیاری (data URL فشرده)
}

export const HANDOVER_TEMPLATE: { category: string; items: { name: string; hint?: string }[] }[] = [
  { category: "ورودی و امنیت", items: [
    { name: "درب ورودی واحد" },
    { name: "قفل درب ورودی", hint: "نوع قفل و سلامت مغزی" },
    { name: "کلیدهای تحویلی", hint: "تعداد کلید را در توضیح بنویسید" },
    { name: "آیفون تصویری", hint: "تصویر، صدا و درب‌بازکن" },
    { name: "درب حیاط / ورودی ساختمان" },
    { name: "درب پارکینگ و ریموت", hint: "تعداد ریموت را بنویسید" },
    { name: "انباری و قفل آن", hint: "شماره انباری را بنویسید" },
    { name: "جای پارک", hint: "شماره پارکینگ را بنویسید" },
  ]},
  { category: "پذیرایی و نشیمن", items: [
    { name: "کف‌پوش پذیرایی", hint: "سرامیک / پارکت / موکت و خط‌وخش" },
    { name: "دیوارها و رنگ" },
    { name: "سقف و گچ‌بری" },
    { name: "پنجره‌ها و شیشه‌ها" },
    { name: "پرده و کرکره" },
    { name: "لوستر و روشنایی" },
    { name: "کلید و پریزها" },
    { name: "کولر گازی پذیرایی", hint: "ریموت و سرمایش" },
    { name: "رادیاتور / شوفاژ پذیرایی" },
  ]},
  { category: "آشپزخانه", items: [
    { name: "کابینت‌ها", hint: "درب‌ها، لولاها و دستگیره‌ها" },
    { name: "صفحه روی کابینت" },
    { name: "سینک و شیرآلات آشپزخانه" },
    { name: "اجاق گاز", hint: "شعله‌ها و فندک" },
    { name: "هود" },
    { name: "فر" },
    { name: "شیر آب سرد و گرم" },
    { name: "کاشی و کف آشپزخانه" },
  ]},
  { category: "اتاق خواب‌ها", items: [
    { name: "کمد دیواری اتاق ۱", hint: "درب، ریل و کشوها" },
    { name: "کمد دیواری اتاق ۲" },
    { name: "درب اتاق‌ها و دستگیره" },
    { name: "پنجره اتاق‌ها" },
    { name: "کولر اتاق خواب" },
    { name: "روشنایی و پریز اتاق‌ها" },
    { name: "کف‌پوش اتاق‌ها" },
  ]},
  { category: "حمام و سرویس بهداشتی", items: [
    { name: "توالت فرنگی / ایرانی" },
    { name: "فلاش‌تانک" },
    { name: "روشویی و شیرآلات" },
    { name: "دوش و شیرآلات حمام" },
    { name: "آینه و جاحوله‌ای" },
    { name: "کاشی و سرامیک حمام" },
    { name: "هواکش / تهویه" },
    { name: "کف‌شور و نشتی" },
  ]},
  { category: "تأسیسات", items: [
    { name: "پکیج", hint: "گرمایش و آب گرم، فشار و خطا" },
    { name: "آبگرمکن" },
    { name: "پمپ آب", hint: "صدا، فشار و نشتی" },
    { name: "مخزن / منبع آب" },
    { name: "کولر آبی", hint: "پوشال، پمپ و تسمه" },
    { name: "تابلو برق و فیوزها" },
    { name: "شیر فلکه اصلی آب" },
    { name: "لوله‌کشی و نشتی‌ها" },
  ]},
  { category: "بالکن و حیاط", items: [
    { name: "درب بالکن" },
    { name: "نرده بالکن / حیاط" },
    { name: "کف بالکن و حیاط" },
    { name: "شیر آب حیاط / بالکن" },
    { name: "روشنایی حیاط" },
  ]},
];

export function emptyHandoverItems(): HandoverItem[] {
  return HANDOVER_TEMPLATE.flatMap((c) =>
    c.items.map((i) => ({ category: c.category, name: i.name, hint: i.hint, status: null, note: "", photos: [] })),
  );
}

export const STATUS_LABELS: Record<string, string> = {
  OK: "سالم",
  DEFECTIVE: "معیوب",
  MISSING: "ندارد",
};

export interface HandoverDiff { name: string; category: string; before: HandoverItemStatus; after: HandoverItemStatus }

// اختلاف وضعیت اقلام بین صورتجلسه تحویل و تخلیه (بر اساس نام قلم)
export function diffHandoverItems(before: HandoverItem[], after: HandoverItem[]): HandoverDiff[] {
  const beforeMap = new Map(before.map((i) => [i.name, i]));
  const diffs: HandoverDiff[] = [];
  for (const a of after) {
    const b = beforeMap.get(a.name);
    if (b && b.status !== a.status) diffs.push({ name: a.name, category: a.category, before: b.status, after: a.status });
    if (!b && a.status) diffs.push({ name: a.name, category: a.category, before: null, after: a.status });
  }
  return diffs;
}

export function isValidPhotoDataUrl(s: unknown): s is string {
  return typeof s === "string" && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(s) && s.length <= 2_500_000;
}
