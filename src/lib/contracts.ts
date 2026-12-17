import { getSessionFromCookies } from "./auth";
import { canAccessCustomer, hasRestrictedAccess } from "./access";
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


type ContractRefDb = {
  customer: {
    findUnique: (args: unknown) => Promise<{ assignedAgentId: string; deletedAt: Date | null } | null>;
  };
  property: {
    findUnique: (args: unknown) => Promise<{
      id: string;
      listedById: string;
      visibility: string;
      isOfficeFile: boolean;
      deletedAt: Date | null;
    } | null>;
  };
  propertyAccess: {
    findFirst: (args: unknown) => Promise<unknown>;
  };
};

const CONTRACT_REF_ERROR = "مشتری یا ملک انتخاب‌شده در دسترس شما نیست";

/**
 * چک دسترسی ارجاع‌های قرارداد هنگام ساخت/ویرایش — همان قاعده مسیرهای اصلی:
 * مشتری فقط مشاور تخصیص‌یافته یا مدیر (canAccessCustomer)؛ ملک فقط کسی که
 * اطلاعات کاملش را می‌بیند (مدیر، ثبت‌کننده، فایل دفتر، یا دسترسی صریح
 * تیک‌خورده). ملک TEAM_VISIBLE دیگران ماسک است و ارجاع به آن نباید آدرس
 * دقیق را از پاسخ قرارداد لو بدهد. خطا برای رکورد ناموجود و بدون دسترسی
 * یکی است تا وجود رکورد افشا نشود. خروجی: متن خطا یا null.
 */
export async function validateContractReferences(
  db: ContractRefDb,
  user: { id: string; role: string },
  refs: { customerAId: string | null; customerBId: string | null; propertyId: string | null }
): Promise<string | null> {
  for (const customerId of [refs.customerAId, refs.customerBId]) {
    if (!customerId) continue;
    const customer = await db.customer.findUnique({
      where: { id: customerId },
      select: { assignedAgentId: true, deletedAt: true },
    });
    if (!customer || customer.deletedAt || !canAccessCustomer(user, customer)) return CONTRACT_REF_ERROR;
  }
  if (refs.propertyId) {
    const property = await db.property.findUnique({
      where: { id: refs.propertyId },
      select: { id: true, listedById: true, visibility: true, isOfficeFile: true, deletedAt: true },
    });
    if (!property || property.deletedAt) return CONTRACT_REF_ERROR;
    const fullAccess =
      user.role === "OWNER" ||
      property.listedById === user.id ||
      property.isOfficeFile ||
      (await hasRestrictedAccess(db as never, property.id, user.id));
    if (!fullAccess) return CONTRACT_REF_ERROR;
  }
  return null;
}
