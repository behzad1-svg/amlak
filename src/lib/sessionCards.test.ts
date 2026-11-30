import { describe, expect, it } from "vitest";
import {
  MAX_SESSION_CARD_CO_ADVISORS,
  filterSessionCardsByOutcome,
  normalizeCoAdvisorIds,
  visibleSessionCardsForDeals,
  type SessionCardListItem,
} from "./sessionCards";

describe("normalizeCoAdvisorIds", () => {
  it("dedupes while keeping order", () => {
    expect(normalizeCoAdvisorIds(["a", "b", "a", "c", "b"])).toEqual(["a", "b", "c"]);
  });

  it("drops the card creator", () => {
    expect(normalizeCoAdvisorIds(["a", "creator", "b"], "creator")).toEqual(["a", "b"]);
  });

  it("drops empty and non-string entries", () => {
    expect(normalizeCoAdvisorIds(["a", "", "  ", 7, null, "b"])).toEqual(["a", "b"]);
  });

  it("returns [] for non-array input", () => {
    expect(normalizeCoAdvisorIds(undefined)).toEqual([]);
    expect(normalizeCoAdvisorIds("a")).toEqual([]);
    expect(normalizeCoAdvisorIds(null)).toEqual([]);
  });
});

describe("MAX_SESSION_CARD_CO_ADVISORS", () => {
  it("is 3", () => {
    expect(MAX_SESSION_CARD_CO_ADVISORS).toBe(3);
  });
});

const CARDS: SessionCardListItem[] = [
  { id: "a", customer: { id: "c1", name: "یک" }, property: null, advisor: { id: "u1", name: "الف" }, scheduledAt: "2026-11-25T10:00:00Z", status: "CONFIRMED", outcome: "SUCCESSFUL" },
  { id: "b", customer: { id: "c2", name: "دو" }, property: null, advisor: { id: "u2", name: "ب" }, scheduledAt: "2026-11-26T10:00:00Z", status: "PENDING", outcome: "UNSUCCESSFUL" },
  { id: "c", customer: { id: "c3", name: "سه" }, property: null, advisor: { id: "u1", name: "الف" }, scheduledAt: "2026-11-27T10:00:00Z", status: "PENDING", outcome: null },
];

describe("filterSessionCardsByOutcome", () => {
  it("returns all cards for 'all'", () => {
    expect(filterSessionCardsByOutcome(CARDS, "all")).toEqual(CARDS);
  });

  it("keeps only successful / unsuccessful cards", () => {
    expect(filterSessionCardsByOutcome(CARDS, "SUCCESSFUL").map((c) => c.id)).toEqual(["a"]);
    expect(filterSessionCardsByOutcome(CARDS, "UNSUCCESSFUL").map((c) => c.id)).toEqual(["b"]);
  });

  it("keeps only cards with no outcome for 'none'", () => {
    expect(filterSessionCardsByOutcome(CARDS, "none").map((c) => c.id)).toEqual(["c"]);
  });
});

describe("visibleSessionCardsForDeals", () => {
  it("owner sees all cards", () => {
    expect(visibleSessionCardsForDeals(CARDS, true, "u1")).toEqual(CARDS);
  });

  it("advisor sees only cards they created — co-advisor/manager cards stay hidden", () => {
    expect(visibleSessionCardsForDeals(CARDS, false, "u1").map((c) => c.id)).toEqual(["a", "c"]);
    expect(visibleSessionCardsForDeals(CARDS, false, "u2").map((c) => c.id)).toEqual(["b"]);
  });
});
