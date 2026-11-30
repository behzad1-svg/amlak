import { describe, expect, it } from "vitest";
import { classifyPhoneHits, type PhoneHit } from "./customerDup";

const owner: PhoneHit = { id: "o1", name: "مالک نمونه", phone: "09170000001", type: "OWNER", assignedAgentId: "u-a" };
const buyer: PhoneHit = { id: "b1", name: "خریدار نمونه", phone: "09170000001", type: "BUYER", assignedAgentId: "u-a" };
const buyerOtherAgent: PhoneHit = { id: "b2", name: "خریدار نمونه", phone: "09170000001", type: "BUYER", assignedAgentId: "u-b" };
const other: PhoneHit = { id: "o2", name: "دیگری", phone: "09170000002", type: "OWNER", assignedAgentId: "u-a" };

describe("classifyPhoneHits", () => {
  it("شمارهٔ فقط-مالک را به‌عنوان مالک برمی‌گرداند", () => {
    expect(classifyPhoneHits([owner, other], "09170000001")).toEqual({ customer: null, owner });
  });

  it("شمارهٔ مشتری را به‌عنوان مشتری برمی‌گرداند", () => {
    expect(classifyPhoneHits([buyer, other], "09170000001")).toEqual({ customer: buyer, owner: null });
  });

  it("وقتی شماره هم مالک و هم مشتری است، مشتری اولویت دارد", () => {
    const r = classifyPhoneHits([owner, buyer], "09170000001");
    expect(r.customer).toEqual(buyer);
    expect(r.owner).toEqual(owner);
  });

  it("شمارهٔ ناموجود هیچ‌کدام را برنمی‌گرداند", () => {
    expect(classifyPhoneHits([owner, buyer], "09170000009")).toEqual({ customer: null, owner: null });
  });

  it("شماره‌های دیگر لیست نادیده گرفته می‌شوند", () => {
    expect(classifyPhoneHits([other], "09170000001")).toEqual({ customer: null, owner: null });
  });

  it("با فیلتر مشاور، مشتریِ مشاور دیگر مسدود نمی‌شود (پروفایل جداست)", () => {
    expect(classifyPhoneHits([buyerOtherAgent], "09170000001", "u-a")).toEqual({ customer: null, owner: null });
  });

  it("با فیلتر مشاور، مشتریِ همان مشاور برگردانده می‌شود", () => {
    expect(classifyPhoneHits([buyer, buyerOtherAgent], "09170000001", "u-a")).toEqual({ customer: buyer, owner: null });
  });

  it("فیلتر مشاور روی مالک اثر نمی‌گذارد (مالک سراسری است)", () => {
    expect(classifyPhoneHits([owner], "09170000001", "u-b")).toEqual({ customer: null, owner });
  });
});
