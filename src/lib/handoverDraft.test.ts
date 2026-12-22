import { describe, expect, it } from "vitest";
import { emptyHandoverItems } from "./handover";
import {
  clearHandoverDraft,
  handoverDraftKey,
  isHandoverDraftMeaningful,
  parseHandoverDraft,
  readHandoverDraft,
  saveHandoverDraft,
  type HandoverDraft,
} from "./handoverDraft";

function draft(over: Partial<HandoverDraft> = {}): HandoverDraft {
  return {
    savedAt: 1_800_000_000_000,
    editingId: null, parentId: null, parentItems: null, kind: "TENANT",
    dealId: "", customerId: "", propertyId: "", address: "",
    delivererName: "", delivererPhone: "", receiverName: "", receiverPhone: "",
    items: emptyHandoverItems(),
    delivererSignature: null, receiverSignature: null, advisorSignature: null,
    advisorManual: false, notes: "",
    ...over,
  };
}

function fakeStorage(quota = Infinity) {
  const map = new Map<string, string>();
  return {
    map,
    setItem(k: string, v: string) {
      if (v.length > quota) throw new Error("QuotaExceededError");
      map.set(k, v);
    },
    getItem: (k: string) => map.get(k) ?? null,
    removeItem: (k: string) => { map.delete(k); },
  };
}

describe("handover draft", () => {
  it("key is scoped per user", () => {
    expect(handoverDraftKey("u1")).not.toBe(handoverDraftKey("u2"));
    expect(handoverDraftKey("u1")).toContain("u1");
  });

  it("pristine form is not meaningful; one checked item is", () => {
    expect(isHandoverDraftMeaningful(draft())).toBe(false);
    const items = emptyHandoverItems();
    items[0] = { ...items[0], status: "OK" };
    expect(isHandoverDraftMeaningful(draft({ items }))).toBe(true);
    expect(isHandoverDraftMeaningful(draft({ receiverName: "کریمی" }))).toBe(true);
  });

  it("round-trips through storage and clears", () => {
    const st = fakeStorage();
    const key = handoverDraftKey("u1");
    const items = emptyHandoverItems();
    items[3] = { ...items[3], status: "DEFECTIVE", note: "ترک دارد", photos: ["data:image/jpeg;base64,AAA"] };
    expect(saveHandoverDraft(st, key, draft({ items, receiverName: "کریمی" }))).toBe("full");
    const back = readHandoverDraft(st, key);
    expect(back?.receiverName).toBe("کریمی");
    expect(back?.items[3].status).toBe("DEFECTIVE");
    expect(back?.items[3].photos).toHaveLength(1);
    clearHandoverDraft(st, key);
    expect(readHandoverDraft(st, key)).toBeNull();
  });

  it("quota: drops photos first, keeps items and names, flags it", () => {
    const big = "data:image/jpeg;base64," + "A".repeat(50_000);
    const items = emptyHandoverItems();
    items[0] = { ...items[0], status: "OK", photos: [big] };
    const d = draft({ items, receiverName: "کریمی", delivererSignature: "data:image/png;base64,BBB" });
    const st = fakeStorage(JSON.stringify(d).length - 1_000);
    expect(saveHandoverDraft(st, "k", d)).toBe("no-photos");
    const back = readHandoverDraft(st, "k");
    expect(back?.photosDropped).toBe(true);
    expect(back?.items[0].status).toBe("OK");
    expect(back?.items[0].photos).toHaveLength(0);
    expect(back?.receiverName).toBe("کریمی");
    expect(back?.delivererSignature).toBeTruthy();
  });

  it("quota: drops signatures too when still too big; fails cleanly when nothing fits", () => {
    const items = emptyHandoverItems();
    items[0] = { ...items[0], status: "OK", photos: ["data:image/jpeg;base64," + "A".repeat(50_000)] };
    const d = draft({ items, delivererSignature: "data:image/png;base64," + "B".repeat(50_000) });
    const st = fakeStorage(20_000);
    expect(saveHandoverDraft(st, "k", d)).toBe("no-photos-signatures");
    expect(readHandoverDraft(st, "k")?.signaturesDropped).toBe(true);
    expect(saveHandoverDraft(fakeStorage(10), "k", d)).toBe("failed");
  });

  it("invalid stored value parses to null", () => {
    expect(parseHandoverDraft(null)).toBeNull();
    expect(parseHandoverDraft("not json")).toBeNull();
    expect(parseHandoverDraft(JSON.stringify({ kind: "X", items: [] }))).toBeNull();
  });
});
