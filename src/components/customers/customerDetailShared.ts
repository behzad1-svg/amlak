/** تاریخ ISO برای N روز بعد — همان فرمتی که JalaliDatePicker برمی‌گرداند */
export function isoInDays(n: number): string {
  return new Date(Date.now() + n * 86_400_000).toISOString();
}

/** ترکیب تاریخ انتخاب‌شده با ساعت — همان الگوی دفترچه یادداشت و کارت جلسه. */
export function combineDateTime(dateIso: string | null, time: string): string | null {
  if (!dateIso) return null;
  const [hh, mm] = time.split(":").map((v) => parseInt(v, 10));
  const at = new Date(dateIso);
  at.setHours(Number.isNaN(hh) ? 12 : hh, Number.isNaN(mm) ? 0 : mm, 0, 0);
  return at.toISOString();
}

/** ساعت HH:mm از یک تاریخ ISO (به وقت محلی مرورگر) — همان الگوی دفترچه یادداشت. */
export function timeFromIso(iso: string | null): string {
  if (!iso) return "12:00";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "12:00";
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/** ثبت سریع نتیجه تماس: برچسب فعالیت، روزهای تا پیگیری بعدی، مرحله جدید (در صورت نیاز) */
export const QUICK_CALLS = [
  { key: "answered", label: "جواب داد", days: 1, desc: "تماس: جواب داد", stage: null as string | null },
  { key: "noanswer", label: "جواب نداد", days: 2, desc: "تماس: جواب نداد", stage: null as string | null },
  { key: "viewing", label: "قرار بازدید گذاشت", days: 1, desc: "تماس: قرار بازدید گذاشته شد", stage: "VIEWING" as string | null },
  { key: "callback", label: "گفت خودش زنگ می‌زند", days: 3, desc: "تماس: گفت خودش زنگ می‌زند", stage: null as string | null },
];

export type Customer = Record<string, unknown> & {
  id: string; name: string; phone: string; type: string; stage: string; temperature: string;
  source: string | null; notes: string | null;
  preferredType: string | null; preferredDealType: string | null; preferredArea: string | null; preferredAreas: string[]; description: string | null; tags: string[];
  preferredBeds: number | null; preferredSizeMin: number | null; preferredSizeMax: number | null;
  budgetMin: string | null; budgetMax: string | null;
  nextFollowUpAt: string | null; needsManagerReview: boolean; managerReviewReason: string | null;
  lostReasonCategory: string | null; lostReasonDetail: string | null;
  assignedAgent: { id: string; name: string } | null;
  createdAt: string; updatedAt: string;
  transfers?: TransferHistory[];
};

export type TransferHistory = {
  id: string; createdAt: string;
  fromAgent: { id: string; name: string; active: boolean } | null;
  toAgent: { id: string; name: string; active: boolean } | null;
  byUser: { id: string; name: string } | null;
};

export type Activity = { id: string; type: string; description: string | null; createdAt: string; agent: { name: string } };
export type FollowUp = { id: string; dueAt: string; note: string | null; done: boolean };

export type Viewing = {
  id: string;
  startAt: string;
  endAt?: string | null;
  status: string;
  feedback?: string | null;
  rating?: string | null;
  reportComment?: string | null;
  property?: { id: string; title: string; code?: string | null } | null;
  agent?: { id: string; name: string } | null;
};

export type CustomerForm = {
  name: string;
  phone: string;
  notes: string;
  description: string;
  nextFollowUpAt: string;
  stage: string;
  temperature: string;
  type: string;
  source: string;
  preferredType: string;
  preferredDealType: string;
  preferredArea: string;
  preferredAreas: string[];
  tags: string[];
  preferredBeds: string;
  preferredSizeMin: string;
  preferredSizeMax: string;
  budgetMin: string;
  budgetMax: string;
  budgetMaxMonthly: string;
  lostReasonCategory: string;
  lostReasonDetail: string;
  needsManagerReview: string;
  managerReviewReason: string;
};
