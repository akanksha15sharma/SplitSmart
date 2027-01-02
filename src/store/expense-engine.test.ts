import { beforeEach, afterEach, it, expect, vi } from "vitest";
import { createWorkspaceStore } from "./useStore";
import { readData, writeData } from "../lib/db";
import { legacyFixture } from "../test/legacyFixture";
import { expenseAllocations } from "../lib/expense-engine";
import { balances } from "../lib/finance";
import { recurringComplete } from "../lib/recurrence";
import type { Expense } from "../types";
beforeEach(async () => {
  await writeData(legacyFixture);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});
async function load() {
  const store = createWorkspaceStore();
  await store.getState().init();
  return store;
}
const template = (): Expense => ({
  ...legacyFixture.expenses[0],
  recurring: {
    frequency: "monthly",
    interval: 1,
    nextDate: "2027-01-01",
    anchorDate: "2026-12-01",
  },
});
it("rejects inconsistent splits and payers inside the persistence transaction", async () => {
  const s = await load();
  const original = await readData();
  await expect(
    s.getState().saveExpense({
      ...legacyFixture.expenses[0],
      split: {
        method: "percentage",
        values: { You: 25, Alex: 25, Sarah: 25, Mike: 20 },
      },
    }),
  ).rejects.toThrow("100%");
  await expect(
    s.getState().saveExpense({
      ...legacyFixture.expenses[0],
      payers: [{ memberId: "You", amount: 23 }],
    }),
  ).rejects.toThrow("contributions");
  expect(await readData()).toEqual(original);
});
it("updates an existing expense’s split while preserving settlements and other records", async () => {
  const s = await load();
  await s.getState().saveExpense({
    ...legacyFixture.expenses[0],
    payers: [
      { memberId: "You", amount: 12 },
      { memberId: "Sarah", amount: 12 },
    ],
    split: {
      method: "unequal",
      values: { You: 0, Alex: 6, Sarah: 12, Mike: 6 },
    },
  });
  const data = (await readData())!;
  expect(data.settlements).toEqual(legacyFixture.settlements);
  expect(expenseAllocations(data.expenses[0])).toEqual({
    You: 0,
    Alex: 600,
    Sarah: 1200,
    Mike: 600,
  });
  expect(
    Object.values(balances(data))
      .map((value) => Math.round(value * 100))
      .reduce((a, b) => a + b, 0),
  ).toBe(0);
});
it("does not generate due expenses at initialization", async () => {
  await writeData({ ...legacyFixture, expenses: [template()] });
  const s = await load();
  expect(s.getState().expenses).toHaveLength(1);
  expect((await readData())!.expenses).toHaveLength(1);
});
it("records one due occurrence atomically, advances the schedule, and rejects a duplicate confirmation", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2027-01-31T12:00:00Z"));
  await writeData({ ...legacyFixture, expenses: [template()] });
  const one = await load(),
    two = await load();
  await one.getState().postRecurring("saved-expense", "2027-01-01");
  await expect(
    two.getState().postRecurring("saved-expense", "2027-01-01"),
  ).rejects.toThrow("changed");
  const data = (await readData())!;
  expect(data.expenses).toHaveLength(2);
  const occurrence = data.expenses.find((e) => e.recurringSourceId)!;
  expect(occurrence.date).toBe("2027-01-01");
  expect(occurrence.recurringOccurrence).toBe("2027-01-01");
  expect(occurrence.recurring).toBeUndefined();
  expect(
    data.expenses.find((e) => e.id === "saved-expense")!.recurring!.nextDate,
  ).toBe("2027-02-01");
});
it("skips, pauses, resumes and completes schedules without altering recorded history", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2027-01-31T12:00:00Z"));
  await writeData({
    ...legacyFixture,
    expenses: [
      {
        ...template(),
        recurring: { ...template().recurring!, endDate: "2027-01-15" },
      },
    ],
  });
  const s = await load();
  await s.getState().pauseRecurring("saved-expense", true);
  await expect(
    s.getState().postRecurring("saved-expense", "2027-01-01"),
  ).rejects.toThrow("not due");
  await s.getState().pauseRecurring("saved-expense", false);
  await s.getState().postRecurring("saved-expense", "2027-01-01", true);
  const data = (await readData())!;
  expect(data.expenses).toHaveLength(1);
  expect(data.expenses[0].amount).toBe(24);
  expect(recurringComplete(data.expenses[0])).toBe(true);
  await expect(
    s.getState().postRecurring("saved-expense", "2027-02-01"),
  ).rejects.toThrow("not due");
});
it("keeps a recurring cursor unchanged after failed storage", async () => {
  await writeData({ ...legacyFixture, expenses: [template()] });
  const s = await load();
  vi.spyOn(await import("../lib/db"), "updateData").mockRejectedValueOnce(
    new Error("Storage full"),
  );
  await expect(
    s.getState().postRecurring("saved-expense", "2027-01-01"),
  ).rejects.toThrow("Storage full");
  expect(s.getState().expenses[0].recurring!.nextDate).toBe("2027-01-01");
  expect((await readData())!.expenses).toHaveLength(1);
});
it("does not add recurring entries to archived groups or include removed participants", async () => {
  await writeData({ ...legacyFixture, expenses: [template()] });
  const s = await load();
  await s.getState().archiveGroup("saved-group", true);
  await expect(
    s.getState().postRecurring("saved-expense", "2027-01-01"),
  ).rejects.toThrow("Restore this group");
  await s.getState().archiveGroup("saved-group", false);
  await s.getState().removeMember("saved-group", "Alex");
  await expect(
    s.getState().postRecurring("saved-expense", "2027-01-01"),
  ).rejects.toThrow("Restore removed members");
  expect((await readData())!.expenses).toHaveLength(1);
});

it("preserves original receipts, omits them on future entries, and prevents reused occurrence identities", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2027-01-31T12:00:00Z"));
  const receipt = {
    id: "receipt",
    name: "original.pdf",
    type: "application/pdf" as const,
    size: 5,
    dataUrl: "data:application/pdf;base64,aGVsbG8=",
  };
  await writeData({
    ...legacyFixture,
    expenses: [{ ...template(), receipts: [receipt] }],
  });
  const s = await load();
  await s.getState().postRecurring("saved-expense", "2027-01-01");
  const data = (await readData())!;
  expect(data.expenses.find((e) => e.id === "saved-expense")!.receipts).toEqual(
    [receipt],
  );
  const generated = data.expenses.find((e) => e.recurringSourceId)!;
  expect(generated.receipts).toBeUndefined();
  await expect(
    s.getState().saveExpense({ ...generated, id: "duplicate-occurrence" }),
  ).rejects.toThrow("already recorded");
  expect((await readData())!.expenses).toHaveLength(2);
});
it("settles aggregate balances above one expense’s limit with exact cents", async () => {
  const expensive = {
    ...legacyFixture.expenses[0],
    amount: 1000000,
    participants: ["Alex"],
  };
  await writeData({
    ...legacyFixture,
    expenses: [expensive, { ...expensive, id: "second" }],
    settlements: [],
  });
  const s = await load();
  await s.getState().settle({
    id: "large-payment",
    groupId: "saved-group",
    from: "Alex",
    to: "You",
    amount: 2000000,
    date: "2027-01-01",
  });
  const data = (await readData())!;
  expect(balances(data, "saved-group")).toEqual({ You: 0, Alex: 0 });
  const { parseBackup, serializeBackup } = await import("../lib/backup");
  expect(parseBackup(serializeBackup(data))).toEqual(data);
});
