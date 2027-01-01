import { describe, it, expect } from "vitest";
import { balances, debts } from "./finance";
import type { AppData } from "../types";
const data: AppData = {
  groups: [],
  settlements: [],
  expenses: [
    {
      id: "1",
      title: "Dinner",
      amount: 10,
      groupId: "g",
      paidBy: "You",
      participants: ["You", "Alex", "Sarah"],
      category: "Food & drinks",
      date: "2027-01-01",
    },
  ],
};
describe("expense accounting", () => {
  it("allocates every cent and keeps balances zero sum", () => {
    const b = balances(data);
    expect(b).toEqual({ You: 6.66, Alex: -3.33, Sarah: -3.33 });
    expect(Object.values(b).reduce((a, b) => a + b, 0)).toBe(0);
  });
  it("settles balances without creating or losing money", () => {
    const payments = debts(data, "g");
    expect(payments).toHaveLength(2);
    const settled = {
      ...data,
      settlements: payments.map((p, i) => ({
        ...p,
        id: String(i),
        date: "2027-01-01",
        groupId: "g",
      })),
    };
    expect(Object.values(balances(settled)).every((n) => n === 0)).toBe(true);
  });
  it("keeps groups separate", () => {
    expect(balances(data, "another")).toEqual({});
    expect(debts(data, "another")).toEqual([]);
  });
  it("handles people who paid without participating", () => {
    const modified = {
      ...data,
      expenses: [{ ...data.expenses[0], participants: ["Alex"] }],
    };
    expect(balances(modified)).toEqual({ You: 10, Alex: -10 });
  });
});

it("preserves cents in displayed shares despite floating point representation", async () => {
  const { expenseShare } = await import("./finance");
  const expense = { ...data.expenses[0], amount: 0.29, participants: ["You"] };
  expect(expenseShare(expense, "You")).toBe(0.29);
});
