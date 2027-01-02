import type { AppData, Group, GroupBudget, Category } from "../types";
import { categories } from "../features/expenses/constants";
import { decimalUnits, validDate } from "./expense-engine";
import { cents, monthDays, sumCents } from "./analytics";
export function validateBudget(b: GroupBudget) {
  if (
    !b ||
    !["monthly", "total"].includes(b.period) ||
    typeof b.amount !== "number" ||
    decimalUnits(b.amount, 2, "budget amount", 1_000_000) < 1
  )
    throw new Error(
      "Enter a budget from $0.01 to $1,000,000 with at most two decimal places.",
    );
  if (b.categoryLimits !== undefined) {
    if (
      !b.categoryLimits ||
      typeof b.categoryLimits !== "object" ||
      Array.isArray(b.categoryLimits)
    )
      throw new Error("Invalid category limits.");
    for (const [category, amount] of Object.entries(b.categoryLimits)) {
      if (
        !categories.includes(category as Category) ||
        typeof amount !== "number" ||
        decimalUnits(amount, 2, "Category limit", 1_000_000) < 1
      )
        throw new Error(
          "Choose a supported category and a positive category limit.",
        );
    }
    if (
      sumCents(
        Object.values(b.categoryLimits).map((n) =>
          decimalUnits(n!, 2, "Category limit", 1_000_000),
        ),
      ) > decimalUnits(b.amount, 2, "budget amount", 1_000_000)
    )
      throw new Error("Category limits must fit within the overall budget.");
  }
}
export function budgetSnapshot(data: AppData, group: Group, asOf: string) {
  if (!validDate(asOf)) throw new Error("Invalid budget date.");
  if (!group.budget) return undefined;
  validateBudget(group.budget);
  const budget = group.budget;
  const expenses = data.expenses.filter(
    (e) =>
      e.groupId === group.id &&
      e.date <= asOf &&
      (budget.period !== "monthly" || e.date.startsWith(asOf.slice(0, 7))),
  );
  const elapsed = Number(asOf.slice(8, 10)),
    days = monthDays(Number(asOf.slice(0, 4)), Number(asOf.slice(5, 7)));
  const make = (limit: number, category?: Category) => {
    const history = expenses.filter(
        (e) => !category || e.category === category,
      ),
      spentCents = sumCents(history.map(cents)),
      limitCents = decimalUnits(limit, 2, "Budget limit", 1_000_000);
    const projectedCents =
      budget.period === "monthly" && history.length
        ? Math.round((spentCents / elapsed) * days)
        : undefined;
    return {
      category,
      limitCents,
      spentCents,
      remainingCents: limitCents - spentCents,
      percent: (spentCents / limitCents) * 100,
      projectedCents,
      over: spentCents > limitCents,
      warning: spentCents >= limitCents * 0.8,
    };
  };
  return {
    total: make(budget.amount),
    categories: Object.entries(budget.categoryLimits || {}).map(
      ([category, limit]) => make(limit!, category as Category),
    ),
    elapsed,
    days,
  };
}
