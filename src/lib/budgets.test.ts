import { expect, it } from "vitest";
import { budgetSnapshot, validateBudget } from "./budgets";
import { legacyFixture } from "../test/legacyFixture";
import { parseBackup, serializeBackup } from "./backup";
import type { GroupBudget } from "../types";
const group = {
  ...legacyFixture.groups[0],
  budget: {
    amount: 30,
    period: "monthly" as const,
    categoryLimits: { Other: 20 },
  },
};
it("calculates category remaining, overspending and actual calendar pace", () => {
  const a = budgetSnapshot(legacyFixture, group, "2026-12-10")!;
  expect(a.total).toMatchObject({
    spentCents: 2400,
    remainingCents: 600,
    percent: 80,
    warning: true,
    over: false,
    projectedCents: 7440,
  });
  expect(a.categories[0]).toMatchObject({
    spentCents: 2400,
    remainingCents: -400,
    over: true,
    projectedCents: 7440,
  });
});
it("excludes future entries and settlements and resets monthly budgets", () => {
  const data = {
    ...legacyFixture,
    expenses: [
      ...legacyFixture.expenses,
      {
        ...legacyFixture.expenses[0],
        id: "future",
        date: "2026-12-20",
        amount: 100,
      },
    ],
  };
  expect(budgetSnapshot(data, group, "2026-12-10")!.total.spentCents).toBe(
    2400,
  );
  expect(budgetSnapshot(data, group, "2027-01-10")!.total).toMatchObject({
    spentCents: 0,
    remainingCents: 3000,
    projectedCents: undefined,
  });
});
it("keeps lifetime budgets without pretending to know an end date", () => {
  const a = budgetSnapshot(
    legacyFixture,
    { ...group, budget: { ...group.budget, period: "total" } },
    "2027-01-10",
  )!;
  expect(a.total.spentCents).toBe(2400);
  expect(a.total.projectedCents).toBeUndefined();
  expect(
    budgetSnapshot(legacyFixture, legacyFixture.groups[0], "2027-01-10"),
  ).toBeUndefined();
});
it("uses leap month days and supports old budget backup records", () => {
  const data = {
    ...legacyFixture,
    expenses: [
      { ...legacyFixture.expenses[0], date: "2024-02-01", amount: 10 },
    ],
  };
  expect(budgetSnapshot(data, group, "2024-02-10")!.total.projectedCents).toBe(
    2900,
  );
  const workspace = { ...legacyFixture, groups: [group] };
  expect(parseBackup(serializeBackup(workspace))).toEqual(workspace);
  expect(() => validateBudget({ amount: 10, period: "total" })).not.toThrow();
});
it.each([
  { amount: 0 },
  { amount: 1.001 },
  { amount: NaN },
  { amount: 1000001 },
  { period: "fake" },
  { categoryLimits: { Other: 31 } },
  { categoryLimits: { Fake: 1 } },
  { categoryLimits: { Other: -1 } },
  { categoryLimits: { Other: 1.001 } },
  { categoryLimits: null },
  { categoryLimits: [] },
])("rejects inconsistent budget %j", (patch) => {
  expect(() =>
    validateBudget({ ...group.budget, ...patch } as GroupBudget),
  ).toThrow();
});
