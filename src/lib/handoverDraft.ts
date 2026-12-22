// پیش‌نویس خودکار کارت تحویل روی همان گوشی (localStorage) — تا خروج خودکار،
// قطعی یا بستن صفحه، کار یک‌ساعتهٔ مشاور را از بین نبرد. پیش‌نویس برای هر
// کاربر جداست تا روی گوشی مشترک، مشاور دیگری پیش‌نویس همکارش را نبیند.
// عکس‌ها data URL فشرده‌اند و تا وقتی جا باشد ذخیره می‌شوند؛ اگر حافظهٔ
// مرورگر پر شود، اول عکس‌ها و بعد امضاها کنار گذاشته می‌شوند و بقیهٔ فرم
// (قلم‌ها، توضیح‌ها، نام‌ها) حتماً می‌ماند — و این موضوع به کاربر گفته می‌شود.
import type { HandoverItem } from "./handover";

export interface HandoverDraft {
  savedAt: number;
  editingId: string | null;
  parentId: string | null;
  parentItems: HandoverItem[] | null;
  kind: "TENANT" | "BUYER" | "RETURN";
  dealId: string;
  customerId: string;
  propertyId: string;
  address: string;
  delivererName: string;
  delivererPhone: string;
  receiverName: string;
  receiverPhone: string;
  items: HandoverItem[];
  delivererSignature: string | null;
  receiverSignature: string | null;
  advisorSignature: string | null;
  advisorManual: boolean;
  notes: string;
  /** عکس‌ها به‌خاطر پر بودن حافظهٔ گوشی ذخیره نشده‌اند. */
  photosDropped?: boolean;
  /** امضاها هم به‌خاطر پر بودن حافظهٔ گوشی ذخیره نشده‌اند. */
  signaturesDropped?: boolean;
}

export function handoverDraftKey(userId: string): string {
  return `saj-handover-draft-v1-${userId}`;
}

/** فرم دست‌نخورده پیش‌نویس نمی‌سازد تا پیش‌نویس قبلی بی‌دلیل پاک/جایگزین نشود. */
export function isHandoverDraftMeaningful(d: HandoverDraft): boolean {
  if (
    d.editingId || d.parentId || d.dealId || d.customerId || d.propertyId ||
    d.address.trim() || d.delivererName.trim() || d.delivererPhone.trim() ||
    d.receiverName.trim() || d.receiverPhone.trim() || d.notes.trim() ||
    d.delivererSignature || d.receiverSignature
  ) return true;
  return d.items.some((i) => i.status !== null || i.note.trim() !== "" || i.photos.length > 0);
}

export type DraftSaveResult = "full" | "no-photos" | "no-photos-signatures" | "failed";

interface DraftStorage {
  setItem(key: string, value: string): void;
  getItem(key: string): string | null;
  removeItem(key: string): void;
}

export function saveHandoverDraft(storage: DraftStorage, key: string, draft: HandoverDraft): DraftSaveResult {
  try {
    storage.setItem(key, JSON.stringify(draft));
    return "full";
  } catch { /* حافظه پر است — پلهٔ بعدی */ }
  try {
    const slim: HandoverDraft = {
      ...draft,
      items: draft.items.map((i) => ({ ...i, photos: [] })),
      photosDropped: true,
    };
    storage.setItem(key, JSON.stringify(slim));
    return "no-photos";
  } catch { /* پلهٔ بعدی */ }
  try {
    const slim: HandoverDraft = {
      ...draft,
      items: draft.items.map((i) => ({ ...i, photos: [] })),
      delivererSignature: null,
      receiverSignature: null,
      advisorSignature: null,
      photosDropped: true,
      signaturesDropped: true,
    };
    storage.setItem(key, JSON.stringify(slim));
    return "no-photos-signatures";
  } catch {
    return "failed";
  }
}

export function parseHandoverDraft(raw: string | null): HandoverDraft | null {
  if (!raw) return null;
  try {
    const d = JSON.parse(raw) as Partial<HandoverDraft>;
    if (!d || typeof d !== "object" || !Array.isArray(d.items)) return null;
    if (d.kind !== "TENANT" && d.kind !== "BUYER" && d.kind !== "RETURN") return null;
    const str = (v: unknown) => (typeof v === "string" ? v : "");
    const strOrNull = (v: unknown) => (typeof v === "string" && v ? v : null);
    return {
      savedAt: typeof d.savedAt === "number" ? d.savedAt : 0,
      editingId: strOrNull(d.editingId),
      parentId: strOrNull(d.parentId),
      parentItems: Array.isArray(d.parentItems) ? (d.parentItems as HandoverItem[]) : null,
      kind: d.kind,
      dealId: str(d.dealId),
      customerId: str(d.customerId),
      propertyId: str(d.propertyId),
      address: str(d.address),
      delivererName: str(d.delivererName),
      delivererPhone: str(d.delivererPhone),
      receiverName: str(d.receiverName),
      receiverPhone: str(d.receiverPhone),
      items: d.items as HandoverItem[],
      delivererSignature: strOrNull(d.delivererSignature),
      receiverSignature: strOrNull(d.receiverSignature),
      advisorSignature: strOrNull(d.advisorSignature),
      advisorManual: d.advisorManual === true,
      notes: str(d.notes),
      photosDropped: d.photosDropped === true,
      signaturesDropped: d.signaturesDropped === true,
    };
  } catch {
    return null;
  }
}

export function readHandoverDraft(storage: DraftStorage, key: string): HandoverDraft | null {
  try {
    return parseHandoverDraft(storage.getItem(key));
  } catch {
    return null;
  }
}

export function clearHandoverDraft(storage: DraftStorage, key: string): void {
  try {
    storage.removeItem(key);
  } catch { /* نادیده بگیر */ }
}
