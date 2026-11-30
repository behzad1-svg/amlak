/// دسته‌بندی نتیجهٔ جستجوی شماره در فرم «مشتری جدید»:
/// یک شماره می‌تواند هم به‌عنوان مالک (OWNER) و هم به‌عنوان مشتری
/// (BUYER/SELLER/TENANT) ثبت شده باشد — و پروفایل مشتری به‌ازای هر مشاور
/// جداست: یکتایی مشتری روی (phone, type, assignedAgentId) است، نه روی
/// phone تنها. مشتریِ غیرمالک «همان مشاور» همیشه بر مالک اولویت دارد:
/// اگر شماره برای همان مشاور مشتری شده باشد، ساخت دوباره مسدود می‌شود؛
/// اگر فقط مالک باشد، تبدیل دستی پیشنهاد می‌شود. مالک سراسری است و
/// فیلتر مشاور روی آن اثر نمی‌گذارد.
export type PhoneHit = { id: string; name: string; phone: string; type: string; assignedAgentId: string };

export function classifyPhoneHits(
  list: PhoneHit[],
  phone: string,
  agentId?: string | null
): { customer: PhoneHit | null; owner: PhoneHit | null } {
  const hits = list.filter((x) => x.phone === phone);
  return {
    customer:
      hits.find((x) => x.type !== "OWNER" && (!agentId || x.assignedAgentId === agentId)) ?? null,
    owner: hits.find((x) => x.type === "OWNER") ?? null,
  };
}
