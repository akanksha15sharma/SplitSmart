import { describe, it, expect } from "vitest";
import type { Expense } from "../types";
import { legacyFixture } from "../test/legacyFixture";
import {
  cents,
  decimalUnits,
  allocate,
  expenseAllocations,
  payerAllocations,
  validateExpense,
  validDate,
  validateReceipts,
} from "./expense-engine";
import { balances, expensePaid, expenseShare } from "./finance";
import { groupAnalytics } from "./groups";
import { parseBackup, serializeBackup } from "./backup";
const base: Expense = {
  ...legacyFixture.expenses[0],
  id: "calc",
  amount: 10,
  participants: ["You", "Alex", "Sarah"],
};
const make = (patch: Partial<Expense> = {}): Expense => ({ ...base, ...patch });
describe("decimal monetary input", () => {
  it.each([
    ["0.29", 29],
    [".5", 50],
    ["1.01", 101],
    ["1000000", 100000000],
    ["0001.00", 100],
  ])("parses %s exactly", (value, result) => expect(cents(value)).toBe(result));
  it.each([
    "-1",
    "NaN",
    "Infinity",
    "1e2",
    "1.001",
    "0x10",
    "1,000",
    "$12",
    "",
    "1000000.01",
  ])("rejects invalid money %s", (value) =>
    expect(() => cents(value)).toThrow(),
  );
  it("rejects floating point noise instead of silently changing the submitted amount", () => {
    expect(() => cents(0.1 + 0.2)).toThrow();
    expect(decimalUnits("0.0001", 4, "Shares")).toBe(1);
  });
  it("validates real calendar dates including leap years and old records", () => {
    expect(validDate("2024-02-29")).toBe(true);
    expect(validDate("2027-02-29")).toBe(false);
    expect(validDate("2027-02-30")).toBe(false);
    expect(validDate("0001-01-01")).toBe(true);
    expect(validDate("2027-1-1")).toBe(false);
  });
});
describe("split engine", () => {
  it("preserves legacy equal splits and their cent order", () => {
    expect(expenseAllocations(make())).toEqual({
      You: 334,
      Alex: 333,
      Sarah: 333,
    });
    expect(expenseAllocations(make({ amount: 0.01 }))).toEqual({
      You: 1,
      Alex: 0,
      Sarah: 0,
    });
    expect(expenseShare(make(), "You")).toBe(3.34);
  });
  it("supports exact unequal amounts including zero shares", () => {
    expect(
      expenseAllocations(
        make({
          split: {
            method: "unequal",
            values: { You: 2.01, Alex: 7.99, Sarah: 0 },
          },
        }),
      ),
    ).toEqual({ You: 201, Alex: 799, Sarah: 0 });
  });
  it("uses percentages totaling exactly 100 with deterministic rounding", () => {
    expect(
      expenseAllocations(
        make({
          amount: 12.01,
          split: {
            method: "percentage",
            values: { You: 33.34, Alex: 33.33, Sarah: 33.33 },
          },
        }),
      ),
    ).toEqual({ You: 401, Alex: 400, Sarah: 400 });
  });
  it("accepts fractional relative shares and handles large weights exactly", () => {
    expect(
      expenseAllocations(
        make({
          split: { method: "shares", values: { You: 2, Alex: 1, Sarah: 0.5 } },
        }),
      ),
    ).toEqual({ You: 571, Alex: 286, Sarah: 143 });
    const a = expenseAllocations(
      make({
        amount: 1000000,
        split: {
          method: "shares",
          values: { You: 999999.9999, Alex: 0.0001, Sarah: 1 },
        },
      }),
    );
    expect(Object.values(a).reduce((x, y) => x + y, 0)).toBe(100000000);
  });
  it("allocates items, tax and tip without dropping a cent", () => {
    const e = make({
      amount: 39,
      split: {
        method: "items",
        items: [
          { id: "a", name: "Meal", amount: 10, participants: ["You"] },
          {
            id: "b",
            name: "Shared dish",
            amount: 15,
            participants: ["You", "Alex"],
          },
          { id: "c", name: "Drink", amount: 5, participants: ["Sarah"] },
        ],
        tax: 3,
        tip: 6,
      },
    });
    expect(expenseAllocations(e)).toEqual({ You: 2275, Alex: 975, Sarah: 650 });
  });
  it("handles a one-cent item shared by more people than there are cents", () => {
    const e = make({
      amount: 0.03,
      participants: ["You", "Alex"],
      split: {
        method: "items",
        items: [
          {
            id: "a",
            name: "Small item",
            amount: 0.01,
            participants: ["You", "Alex"],
          },
        ],
        tax: 0.01,
        tip: 0.01,
      },
    });
    expect(expenseAllocations(e)).toEqual({ You: 3, Alex: 0 });
  });
  it.each([
    { split: { method: "unequal", values: { You: 1, Alex: 1, Sarah: 1 } } },
    {
      split: {
        method: "percentage",
        values: { You: 33.33, Alex: 33.33, Sarah: 33.33 },
      },
    },
    {
      split: { method: "percentage", values: { You: 101, Alex: 0, Sarah: 0 } },
    },
    { split: { method: "shares", values: { You: 0, Alex: 0, Sarah: 0 } } },
    { split: { method: "shares", values: { You: -1, Alex: 1, Sarah: 1 } } },
    { split: { method: "unequal", values: { You: 5, Alex: 5 } } },
    {
      split: {
        method: "unequal",
        values: { You: 5, Alex: 5, Sarah: 0, Unknown: 0 },
      },
    },
    { participants: ["You", "You"] },
    { participants: [] },
    { amount: 0 },
    { split: { method: "items", items: [] } },
    {
      split: {
        method: "items",
        items: [{ id: "a", name: "Unassigned", amount: 10, participants: [] }],
      },
    },
    {
      split: {
        method: "items",
        items: [
          { id: "a", name: "Outside", amount: 10, participants: ["Missing"] },
        ],
      },
    },
    {
      split: {
        method: "items",
        items: [
          { id: "a", name: "Mismatch", amount: 9, participants: ["You"] },
        ],
      },
    },
  ] as Partial<Expense>[])(
    "rejects invalid or inconsistent allocations %#",
    (patch) => expect(() => expenseAllocations(make(patch))).toThrow(),
  );
  it("conserves cents across a deterministic sweep of amounts and weight combinations", () => {
    for (let total = 1; total < 500; total += 7) {
      for (const weights of [
        [1, 1, 1],
        [0, 1, 5],
        [1, 7, 100],
        [10000000000, 1, 1000],
      ]) {
        const a = allocate(total, weights);
        expect(a.every((n) => Number.isInteger(n) && n >= 0)).toBe(true);
        expect(a.reduce((x, y) => x + y, 0)).toBe(total);
        expect(allocate(total, weights)).toEqual(a);
      }
    }
  });
  it("uses safe own properties for unusual participant names", () => {
    const a = expenseAllocations(
      make({
        participants: ["__proto__", "constructor"],
        split: {
          method: "percentage",
          values: { ["__proto__"]: 50, constructor: 50 },
        },
      }),
    );
    expect(a).toEqual({ ["__proto__"]: 500, constructor: 500 });
  });
});
describe("multiple payers and balanced ledger", () => {
  const multi = make({
    payers: [
      { memberId: "You", amount: 4 },
      { memberId: "Alex", amount: 6 },
    ],
  });
  it("credits each payer only for their actual contribution", () => {
    expect(payerAllocations(multi)).toEqual({ You: 400, Alex: 600 });
    expect(expensePaid(multi, "Alex")).toBe(6);
    const data = { ...legacyFixture, expenses: [multi], settlements: [] };
    expect(balances(data, "saved-group")).toEqual({
      You: 0.66,
      Alex: 2.67,
      Sarah: -3.33,
    });
    expect(
      Object.values(balances(data))
        .map((value) => Math.round(value * 100))
        .reduce((a, b) => a + b, 0),
    ).toBe(0);
    expect(
      groupAnalytics(data, data.groups[0]).memberStats.find(
        (m) => m.id === "Alex",
      )!.paidCents,
    ).toBe(600);
  });
  it("allows a payer who is not a participant", () => {
    const e = make({
      participants: ["Alex", "Sarah"],
      payers: [{ memberId: "You", amount: 10 }],
    });
    validateExpense(e, legacyFixture.groups[0]);
    expect(
      balances({ ...legacyFixture, expenses: [e], settlements: [] }),
    ).toEqual({ You: 10, Alex: -5, Sarah: -5 });
  });
  const badPayers: NonNullable<Expense["payers"]>[] = [
    [{ memberId: "You", amount: 5 }],
    [
      { memberId: "You", amount: 0 },
      { memberId: "Alex", amount: 10 },
    ],
    [
      { memberId: "You", amount: 5 },
      { memberId: "You", amount: 5 },
    ],
    [{ memberId: "Alex", amount: 10 }],
  ];
  it.each(badPayers.map((payers) => ({ payers })))(
    "rejects mismatched, zero, duplicate or inconsistent payers %#",
    ({ payers }) => expect(() => payerAllocations(make({ payers }))).toThrow(),
  );
  it("rejects notes, dates, member references and category errors at the validation boundary", () => {
    expect(() => validateExpense(make({ notes: "x".repeat(2001) }))).toThrow(
      "notes",
    );
    expect(() => validateExpense(make({ date: "2027-02-30" }))).toThrow("date");
    expect(() =>
      validateExpense(
        make({
          payers: [{ memberId: "Missing", amount: 10 }],
          paidBy: "Missing",
        }),
        legacyFixture.groups[0],
      ),
    ).toThrow("group members");
  });
  it("round trips advanced financial metadata and rejects inconsistent backup splits", () => {
    const data = {
      ...legacyFixture,
      expenses: [
        {
          ...multi,
          split: {
            method: "unequal" as const,
            values: { You: 2, Alex: 3, Sarah: 5 },
          },
          notes: "Real details",
        },
      ],
    };
    expect(parseBackup(serializeBackup(data))).toEqual(data);
    expect(() =>
      parseBackup(
        serializeBackup({
          ...data,
          expenses: [
            make({
              split: {
                method: "percentage",
                values: { You: 50, Alex: 10, Sarah: 10 },
              },
            }),
          ],
        }),
      ),
    ).toThrow("100%");
  });
  it("validates local receipt metadata and rejects remote references or wrong sizes", () => {
    validateReceipts([
      {
        id: "r",
        name: "receipt.pdf",
        type: "application/pdf",
        dataUrl: "data:application/pdf;base64,aGVsbG8=",
        size: 5,
      },
    ]);
    expect(() =>
      validateReceipts([
        {
          id: "r",
          name: "receipt.pdf",
          type: "application/pdf",
          dataUrl: "https://example.test/receipt.pdf",
          size: 5,
        },
      ]),
    ).toThrow("local");
    expect(() =>
      validateReceipts([
        {
          id: "r",
          name: "receipt.pdf",
          type: "application/pdf",
          dataUrl: "data:application/pdf;base64,aGVsbG8=",
          size: 6,
        },
      ]),
    ).toThrow("size");
  });
});
