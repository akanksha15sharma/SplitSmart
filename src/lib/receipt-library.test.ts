import { expect, it } from "vitest";
import {
  receiptEntries,
  receiptExpense,
  saveLibraryReceipt,
  validateStoredReceipt,
} from "./receipt-library";
import { receiptFixture } from "../test/receiptFixture";
import { legacyFixture } from "../test/legacyFixture";
import { expenseAllocations } from "./expense-engine";
import { parseBackup, serializeBackup, mergeBackup } from "./backup";
const options = {
  groupId: "saved-group",
  paidBy: "You",
  participants: ["You", "Alex"],
  items: false,
  assignments: {},
};
it("preserves old attachment history without inventing an OCR result", () => {
  const data = {
      ...legacyFixture,
      expenses: [
        { ...legacyFixture.expenses[0], receipts: [receiptFixture.original] },
      ],
    },
    snapshot = JSON.stringify(data);
  const entries = receiptEntries(data);
  expect(entries).toHaveLength(1);
  expect(entries[0]).toMatchObject({
    legacy: true,
    expenseIds: ["saved-expense"],
  });
  expect(entries[0].record.rawText).toBe("");
  expect(JSON.stringify(data)).toBe(snapshot);
  const adopted = saveLibraryReceipt(data, entries[0].record);
  expect(receiptEntries(adopted)).toHaveLength(1);
  expect(() => receiptExpense(adopted, entries[0].record.id, options)).toThrow(
    "already attached",
  );
});
it("deduplicates identical bytes, preserves originals on edits and validates backups", () => {
  const saved = saveLibraryReceipt(legacyFixture, receiptFixture);
  expect(() =>
    saveLibraryReceipt(saved, { ...receiptFixture, id: "different" }),
  ).toThrow("already saved");
  expect(() =>
    saveLibraryReceipt(saved, {
      ...receiptFixture,
      original: {
        ...receiptFixture.original,
        dataUrl: "data:image/png;base64,d29ybGQ=",
      },
    }),
  ).toThrow("cannot be replaced");
  expect(parseBackup(serializeBackup(saved))).toEqual(saved);
  expect(mergeBackup(saved, legacyFixture).receiptLibrary).toEqual(
    saved.receiptLibrary,
  );
  expect(mergeBackup(legacyFixture, saved).receiptLibrary).toEqual(
    saved.receiptLibrary,
  );
});
it("builds a reviewed equal expense with an original attachment and stable linkage", () => {
  const data = saveLibraryReceipt(legacyFixture, receiptFixture),
    expense = receiptExpense(data, receiptFixture.id, options);
  expect(expense).toMatchObject({
    sourceReceiptId: "scan-one",
    amount: 9,
    title: "CORNER CAFE",
    category: "Other",
    date: "2026-12-01",
    receipts: [receiptFixture.original],
  });
  expect(expenseAllocations(expense)).toEqual({ You: 450, Alex: 450 });
  expect(data.expenses).toEqual(legacyFixture.expenses);
  expect(() =>
    receiptExpense(
      { ...data, expenses: [expense, ...data.expenses] },
      receiptFixture.id,
      options,
    ),
  ).toThrow("already attached");
});
it("allocates discounts proportionally in exact cents and assigns tax and tip by item costs", () => {
  const data = saveLibraryReceipt(legacyFixture, receiptFixture),
    expense = receiptExpense(data, receiptFixture.id, {
      ...options,
      items: true,
      assignments: { coffee: ["You"], sandwich: ["Alex"] },
    });
  expect(expense.split?.items?.map((i) => i.amount)).toEqual([3.2, 4.8]);
  expect(expenseAllocations(expense)).toEqual({ You: 360, Alex: 540 });
  expect(expense.notes).toContain("Discount allocated proportionally");
});
it("rejects mismatches, missing assignments, zero net items, removed members and stale reviews", () => {
  const data = saveLibraryReceipt(legacyFixture, receiptFixture);
  expect(() => receiptExpense(data, "missing", options)).toThrow(
    "Save the reviewed",
  );
  expect(() =>
    receiptExpense(data, receiptFixture.id, {
      ...options,
      expectedUpdatedAt: "old",
    }),
  ).toThrow("changed");
  expect(() =>
    receiptExpense(data, receiptFixture.id, {
      ...options,
      items: true,
      assignments: {},
    }),
  ).toThrow();
  for (const details of [
    { ...receiptFixture.details, total: "12" },
    { ...receiptFixture.details, total: "1", discount: "10" },
  ]) {
    const current = {
      ...data,
      receiptLibrary: [{ ...receiptFixture, details }],
    };
    expect(() =>
      receiptExpense(current, receiptFixture.id, {
        ...options,
        items: true,
        assignments: { coffee: ["You"], sandwich: ["Alex"] },
      }),
    ).toThrow();
  }
  const archived = {
    ...data,
    groups: [{ ...data.groups[0], archivedAt: "2027-01-01" }],
  };
  expect(() => receiptExpense(archived, receiptFixture.id, options)).toThrow(
    "active group",
  );
  const removed = {
    ...data,
    groups: [
      {
        ...data.groups[0],
        memberProfiles: { Alex: { name: "Alex", removedAt: "2027-01-01" } },
      },
    ],
  };
  expect(() => receiptExpense(removed, receiptFixture.id, options)).toThrow(
    "active group members",
  );
});
it("rejects malformed stored metadata and never silently discards invalid imports", () => {
  for (const patch of [
    { rawText: "x".repeat(100001) },
    { confidence: 101 },
    { updatedAt: "invalid" },
    { original: { ...receiptFixture.original, size: 6 } },
    { details: { ...receiptFixture.details, total: "-9" } },
  ])
    expect(() =>
      validateStoredReceipt({ ...receiptFixture, ...patch }),
    ).toThrow();
  expect(() =>
    parseBackup(
      serializeBackup({
        ...legacyFixture,
        receiptLibrary: [{ ...receiptFixture, confidence: NaN }],
      }),
    ),
  ).toThrow();
});
