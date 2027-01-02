import { it, expect } from "vitest";
import { nextRecurringDate, duplicateDraft } from "./recurrence";
import type { ExpenseRecurrence } from "../types";
import { legacyFixture } from "../test/legacyFixture";
const monthly: ExpenseRecurrence = {
  frequency: "monthly",
  interval: 1,
  anchorDate: "2027-01-31",
  nextDate: "2027-01-31",
};
it("clamps month ends and returns to the original anchor day", () => {
  const feb = nextRecurringDate(monthly);
  expect(feb).toBe("2027-02-28");
  expect(nextRecurringDate({ ...monthly, nextDate: feb })).toBe("2027-03-31");
  expect(nextRecurringDate({ ...monthly, interval: 2 })).toBe("2027-03-31");
});
it("keeps yearly leap-day intent and handles intervals across year boundaries", () => {
  const rule = {
    ...monthly,
    frequency: "yearly" as const,
    anchorDate: "2024-02-29",
    nextDate: "2024-02-29",
  };
  expect(nextRecurringDate(rule)).toBe("2025-02-28");
  expect(nextRecurringDate({ ...rule, nextDate: "2027-02-28" })).toBe(
    "2028-02-29",
  );
  expect(
    nextRecurringDate({
      ...monthly,
      frequency: "weekly",
      interval: 2,
      nextDate: "2027-12-25",
    }),
  ).toBe("2028-01-08");
});
it("handles old years without Date.UTC’s 1900 offset and rejects invalid schedules", () => {
  expect(
    nextRecurringDate({
      ...monthly,
      anchorDate: "0001-01-31",
      nextDate: "0001-01-31",
    }),
  ).toBe("0001-02-28");
  expect(() => nextRecurringDate({ ...monthly, interval: 0 })).toThrow(
    "interval",
  );
  expect(() =>
    nextRecurringDate({ ...monthly, nextDate: "2027-02-30" }),
  ).toThrow("dates");
  expect(() =>
    nextRecurringDate({ ...monthly, nextDate: "9999-12-31" }),
  ).toThrow("range");
});
it("duplicates a draft without changing the original or copying its schedule identity", () => {
  const original = {
    ...legacyFixture.expenses[0],
    recurring: { ...monthly, nextDate: "2027-02-28" },
    notes: "Details",
  };
  const before = structuredClone(original);
  const copy = duplicateDraft(original, "2027-02-01");
  expect(copy.id).not.toBe(original.id);
  expect(copy.title).toContain("(copy)");
  expect(copy.recurring).toBeUndefined();
  expect(copy.date).toBe("2027-02-01");
  expect(original).toEqual(before);
});
