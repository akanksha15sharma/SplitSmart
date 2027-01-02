import { it, expect } from "vitest";
import { searchExpenses } from "./expense-search";
import { legacyFixture } from "../test/legacyFixture";
import type { AppData } from "../types";
const data: AppData = {
  ...legacyFixture,
  expenses: [
    {
      ...legacyFixture.expenses[0],
      id: "a",
      title: "Dinner out",
      amount: 12,
      date: "2027-01-02",
      notes: "Birthday meal",
      payers: [
        { memberId: "You", amount: 5 },
        { memberId: "Sarah", amount: 7 },
      ],
      receipts: [
        {
          id: "r",
          name: "bistro.pdf",
          type: "application/pdf",
          dataUrl: "data:application/pdf;base64,aGVsbG8=",
          size: 5,
        },
      ],
    },
    {
      ...legacyFixture.expenses[0],
      id: "b",
      title: "Internet",
      amount: 40,
      date: "2027-01-01",
      category: "Home",
      recurring: {
        frequency: "monthly",
        interval: 1,
        anchorDate: "2027-01-01",
        nextDate: "2027-02-01",
      },
    },
  ],
};
it("searches notes, all payers, group names and receipts with AND terms", () => {
  expect(
    searchExpenses(data, { query: "Sarah birthday bistro" }).map((e) => e.id),
  ).toEqual(["a"]);
  expect(
    searchExpenses(data, { query: "Existing Internet" }).map((e) => e.id),
  ).toEqual(["b"]);
});
it("combines amount, dates, category, member, attachments and recurring filters", () => {
  expect(
    searchExpenses(data, {
      person: "Sarah",
      receipt: "yes",
      minAmount: "10",
      maxAmount: "20",
      startDate: "2027-01-01",
      endDate: "2027-01-31",
    }).map((e) => e.id),
  ).toEqual(["a"]);
  expect(
    searchExpenses(data, { category: "Home", recurring: "yes" }).map(
      (e) => e.id,
    ),
  ).toEqual(["b"]);
  expect(
    searchExpenses(data, { memberGroup: "missing", person: "Sarah" }),
  ).toEqual([]);
});
it("sorts stably and rejects inconsistent ranges", () => {
  expect(searchExpenses(data, { sort: "highest" }).map((e) => e.id)).toEqual([
    "b",
    "a",
  ]);
  expect(searchExpenses(data, { sort: "oldest" }).map((e) => e.id)).toEqual([
    "b",
    "a",
  ]);
  expect(searchExpenses(data, { sort: "title" }).map((e) => e.id)).toEqual([
    "a",
    "b",
  ]);
  expect(() =>
    searchExpenses(data, { minAmount: "20", maxAmount: "10" }),
  ).toThrow("Minimum");
  expect(() =>
    searchExpenses(data, { startDate: "2027-02-01", endDate: "2027-01-01" }),
  ).toThrow("end date");
});
