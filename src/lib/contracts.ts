import { getSessionFromCookies } from "./auth";
import { isValidJalaliDate, jalaliToGregorian } from "./jalali";

/** بخش قراردادها فقط برای مدیر (OWNER) و مدیر قرارداد است. */
export async function requireContractAccess() {
  const session = await getSessionFromCookies();
  if (!session) return { error: "وارد نشده‌اید", status: 401 as const, session: null };
  if (session.user.role !== "OWNER" && !session.user.isContractManager) {
    return { error: "دسترسی به بخش قراردادها ندارید", status: 403 as const, session: null };
  }
  return { error: null, status: 200 as const, session };
}

export type ContractPayload = {
  kind: "SALE" | "RENT";
  data: unknown;
  partyAName: string | null;
  partyBName: string | null;
  customerAId: string | null;
  customerBId: string | null;
  propertyId: string | null;
  rentEndAt: Date | null;
};

function str(v: unknown, max = 200): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim().slice(0, max);
  return t ? t : null;
}

/**
 * بدنهٔ درخواست ذخیرهٔ قرارداد را اعتبارسنجی می‌کند.
 * تاریخ پایان اجاره شمسی می‌آید ({ jy, jm, jd }) و اینجا به میلادی
 * تبدیل می‌شود؛ نیمه‌شب UTC ذخیره می‌شود تا روزش جابه‌جا نشود.
 */
export function parseContractPayload(
  body: unknown
): { payload: ContractPayload } | { error: string } {
  if (!body || typeof body !== "object") return { error: "بدنهٔ درخواست معتبر نیست" };
  const b = body as Record<string, unknown>;
  if (b.kind !== "SALE" && b.kind !== "RENT") return { error: "نوع قرارداد معتبر نیست" };
  if (!b.data || typeof b.data !== "object") return { error: "دادهٔ فرم قرارداد نیست" };
  if (JSON.stringify(b.data).length > 200_000) return { error: "دادهٔ قرارداد بیش از حد بزرگ است" };

  let rentEndAt: Date | null = null;
  if (b.kind === "RENT" && b.rentEndJalali) {
    const r = b.rentEndJalali as Record<string, unknown>;
    const jy = Number(r.jy), jm = Number(r.jm), jd = Number(r.jd);
    if (!isValidJalaliDate(jy, jm, jd)) return { error: "تاریخ پایان اجاره معتبر نیست" };
    const g = jalaliToGregorian(jy, jm, jd);
    rentEndAt = new Date(Date.UTC(g.getFullYear(), g.getMonth(), g.getDate()));
  }

  return {
    payload: {
      kind: b.kind,
      data: b.data,
      partyAName: str(b.partyAName),
      partyBName: str(b.partyBName),
      customerAId: str(b.customerAId, 64),
      customerBId: str(b.customerBId, 64),
      propertyId: str(b.propertyId, 64),
      rentEndAt,
    },
  };
}

export const CONTRACT_INCLUDE = {
  customerA: { select: { id: true, name: true, phone: true } },
  customerB: { select: { id: true, name: true, phone: true } },
  property: { select: { id: true, code: true, title: true, region: true, address: true } },
  createdBy: { select: { id: true, name: true } },
} as const;
