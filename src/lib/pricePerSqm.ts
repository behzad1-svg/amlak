// محاسبه دوطرفه قیمت کل و قیمت هر متر.
// رشته خالی ("") یعنی «پاک کن» — وقتی یک فیلد پاک شد، فیلد مشتق‌شده هم پاک می‌شود؛
// null یعنی «دست نزن» (بدون متراژ مبنا یا عدد نامعتبر، مقدار کهنه می‌ماند).

/** قیمت هر متر از قیمت کل و متراژ مبنا */
export function calcPerMetre(total: string, baseSize: number): string | null {
  if (total === "") return "";
  if (!(baseSize > 0)) return null;
  const n = Math.round(Number(total) / baseSize);
  return Number.isFinite(n) && n > 0 ? String(n) : null;
}

/** قیمت کل از قیمت هر متر و متراژ مبنا */
export function calcTotal(perMetre: string, baseSize: number): string | null {
  if (perMetre === "") return "";
  if (!(baseSize > 0)) return null;
  const n = Math.round(Number(perMetre) * baseSize);
  return Number.isFinite(n) && n > 0 ? String(n) : null;
}

/**
 * متراژ مبنا برای متری — همان قانون فرم ثبت/ویرایش فایل:
 * زمین/ویلا/کلنگی → متراژ زمین، بقیه → متراژ بنا.
 * اگر متراژ زمین خالی باشد، متراژ بنا جایگزین می‌شود تا ویلا/زمینِ
 * بدون متراژ زمین هم متری نشان بدهد (یافته m-14) — نه اینکه هیچی ندهد.
 */
export function baseSizeForPerSqm(
  type: string | null | undefined,
  sizeSqm?: number | null,
  landSizeSqm?: number | null,
): number | null {
  if (type === "VILLA" || type === "KOLANGI" || type === "LAND") {
    return firstPositiveSize(landSizeSqm, sizeSqm);
  }
  return firstPositiveSize(sizeSqm);
}

/** اولین متراژ معتبر و مثبت از فهرست؛ هیچ‌کدام معتبر نباشد یعنی null. */
function firstPositiveSize(...values: Array<number | null | undefined>): number | null {
  for (const v of values) {
    if (typeof v === "number" && Number.isFinite(v) && v > 0) return v;
  }
  return null;
}

/**
 * قیمت هر متر (تومان، گرد شده) برای نمایش روی کارت فایل — فقط فروش.
 * برای رهن، یا وقتی قیمت/متراژ نیست یا معتبر نیست، null برمی‌گردد
 * (کارت چیزی اضافه نشان نمی‌دهد).
 */
export function cardPerSqmToman(input: {
  dealType?: string | null;
  type?: string | null;
  salePriceToman?: bigint | string | number | null;
  sizeSqm?: number | null;
  landSizeSqm?: number | null;
}): number | null {
  if (input.dealType !== "SALE") return null;
  const price = toPositiveNumber(input.salePriceToman);
  if (price == null) return null;
  const area = baseSizeForPerSqm(input.type, input.sizeSqm, input.landSizeSqm);
  if (area == null) return null;
  return Math.round(price / area);
}

function toPositiveNumber(value: bigint | string | number | null | undefined): number | null {
  if (value == null || value === "") return null;
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return null;
  return num;
}
