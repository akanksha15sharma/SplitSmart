import { expect, it } from "vitest";
import { legacyFixture } from "../test/legacyFixture";
import {
  paymentLimit,
  recordSettlement,
  settlementReceipt,
  settlementSummary,
  validateSettlement,
} from "./settlements";
import { ledgerBalancesCents } from "./debt-network";
import { parseBackup, serializeBackup } from "./backup";
import type { Settlement } from "../types";
const payment: Settlement = {
  id: "partial",
  requestId: "request",
  groupId: "saved-group",
  from: "Sarah",
  to: "You",
  amount: 2.01,
  date: "2027-01-01",
  method: "bank",
  reference: " ref-1 ",
  note: " Rent ",
};
it("records exact partial snapshots and preserves old expenses, members and history", () => {
  const data = recordSettlement(legacyFixture, payment, {
    fromCents: -600,
    toCents: 1200,
  });
  expect(data.settlements[0]).toMatchObject({
    reference: "ref-1",
    note: "Rent",
    balanceBefore: { fromCents: -600, toCents: 1200 },
    balanceAfter: { fromCents: -399, toCents: 999 },
  });
  expect(data.settlements[0].recordedAt).toBeTruthy();
  expect(data.settlements.slice(1)).toEqual(legacyFixture.settlements);
  expect(data.expenses).toBe(legacyFixture.expenses);
  expect(ledgerBalancesCents(data, "saved-group")).toEqual({
    You: 999,
    Alex: 0,
    Sarah: -399,
    Mike: -600,
  });
  expect(paymentLimit(data, "saved-group", "Sarah", "You").maxCents).toBe(399);
  expect(parseBackup(serializeBackup(data))).toEqual(data);
});
it.each([0, -1, 6.01, 1.001, NaN, Infinity])(
  "rejects invalid or excessive payment %s",
  (amount) => {
    expect(() =>
      recordSettlement(legacyFixture, { ...payment, amount }),
    ).toThrow();
  },
);
it.each([
  { from: "You", to: "Sarah" },
  { from: "Sarah", to: "Sarah" },
  { from: "outsider" },
  { to: "Alex" },
  { groupId: "missing" },
  { date: "9999-12-31" },
  { date: "2026-02-30" },
  { method: "fake" },
  { reference: "x".repeat(121) },
  { note: "x".repeat(1001) },
])("rejects invalid payment fields %j", (fields) => {
  expect(() =>
    recordSettlement(legacyFixture, { ...payment, ...fields } as Settlement),
  ).toThrow();
});
it("blocks duplicate IDs, confirmation requests and case-insensitive references", () => {
  const data = recordSettlement(legacyFixture, payment);
  for (const fields of [
    { id: "partial", requestId: "new", reference: undefined },
    { id: "new", requestId: "request", reference: undefined },
    { id: "new", requestId: "new", reference: "REF-1" },
  ])
    expect(() => recordSettlement(data, { ...payment, ...fields })).toThrow(
      /already recorded/,
    );
  // Distinct real payments may legitimately have the same amount and date.
  expect(
    recordSettlement(data, {
      ...payment,
      id: "new",
      requestId: "new",
      reference: undefined,
    }).settlements,
  ).toHaveLength(3);
});
it("rejects stale partial confirmations even when the new amount would fit", () => {
  const data = recordSettlement(legacyFixture, {
    ...payment,
    reference: undefined,
  });
  expect(() =>
    recordSettlement(
      data,
      { ...payment, id: "second", requestId: "second", reference: undefined },
      { fromCents: -600, toCents: 1200 },
    ),
  ).toThrow("balance has changed");
});
it("allows completing archived debts and never reverses balances", () => {
  const data = structuredClone(legacyFixture);
  data.groups[0].archivedAt = "2027-01-01";
  const result = recordSettlement(data, { ...payment, amount: 6 });
  expect(paymentLimit(result, "saved-group", "Sarah", "You").maxCents).toBe(0);
  expect(() =>
    recordSettlement(result, {
      ...payment,
      id: "other",
      requestId: "other",
      reference: undefined,
      amount: 0.01,
    }),
  ).toThrow();
  expect(result.groups).toEqual(data.groups);
});
it("calculates actual personal summaries separately across groups", () => {
  const data = structuredClone(legacyFixture);
  data.groups.push({ ...data.groups[0], id: "other" });
  data.expenses.push({
    ...data.expenses[0],
    id: "other",
    groupId: "other",
    paidBy: "Alex",
  });
  expect(settlementSummary(data)).toEqual({
    owedCents: 1200,
    owingCents: 600,
    recordedCount: 1,
    paidCents: 0,
    receivedCents: 600,
  });
});
it("rejects tampered or malformed snapshots while accepting old history", () => {
  expect(() =>
    validateSettlement(legacyFixture.settlements[0], legacyFixture.groups[0]),
  ).not.toThrow();
  const saved = recordSettlement(legacyFixture, payment).settlements[0];
  for (const balanceAfter of [
    { fromCents: 0, toCents: 0 },
    null,
    [],
    { fromCents: -399.1, toCents: 999 },
  ])
    expect(() =>
      validateSettlement({ ...saved, balanceAfter } as Settlement),
    ).toThrow();
  expect(() =>
    validateSettlement({ ...saved, balanceBefore: undefined }),
  ).toThrow();
  expect(() =>
    parseBackup(
      serializeBackup({
        ...legacyFixture,
        settlements: [{ ...saved, balanceAfter: { fromCents: 0, toCents: 0 } }],
      }),
    ),
  ).toThrow();
});
it("generates printable receipts with escaped actual data and honest legacy metadata", () => {
  const group = {
    ...legacyFixture.groups[0],
    name: '<script>alert("group")</script>',
  };
  const saved = recordSettlement(legacyFixture, {
    ...payment,
    note: '<img src=x onerror="alert(1)">',
  }).settlements[0];
  const receipt = settlementReceipt(saved, group);
  expect(receipt).toContain("&lt;script&gt;");
  expect(receipt).toContain("&lt;img");
  expect(receipt).not.toContain("<script>");
  expect(receipt).not.toContain("<img");
  expect(receipt).toContain("$2.01");
  expect(receipt).toContain("Bank transfer");
  expect(receipt).toContain("not a bank confirmation");
  expect(settlementReceipt(legacyFixture.settlements[0], group)).toContain(
    "Not recorded in this older entry",
  );
});
