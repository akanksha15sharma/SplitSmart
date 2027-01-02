import type { AppData, Expense } from "../types";
import { memberName } from "./groups";
import { payerIds, splitMethods, cents, validDate } from "./expense-engine";
export interface ExpenseFilters {
  groupId?: string;
  query?: string;
  category?: string;
  person?: string;
  memberGroup?: string;
  startDate?: string;
  endDate?: string;
  minAmount?: string;
  maxAmount?: string;
  method?: string;
  receipt?: "all" | "yes" | "no";
  recurring?: "all" | "yes" | "no";
  sort?: "newest" | "oldest" | "highest" | "lowest" | "title";
}
export function searchExpenses(
  data: AppData,
  filter: ExpenseFilters,
): Expense[] {
  if (
    (filter.startDate && !validDate(filter.startDate)) ||
    (filter.endDate && !validDate(filter.endDate))
  )
    throw new Error("Choose valid filter dates.");
  const min = filter.minAmount
      ? cents(filter.minAmount, "Minimum amount")
      : undefined,
    max = filter.maxAmount
      ? cents(filter.maxAmount, "Maximum amount")
      : undefined;
  if (min !== undefined && max !== undefined && min > max)
    throw new Error("Minimum amount cannot exceed maximum amount.");
  if (filter.startDate && filter.endDate && filter.startDate > filter.endDate)
    throw new Error("Choose an end date on or after the start date.");
  const tokens = (filter.query || "")
    .toLocaleLowerCase()
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  return data.expenses
    .filter((e) => {
      const group = data.groups.find((g) => g.id === e.groupId);
      const participants = [...new Set([...payerIds(e), ...e.participants])];
      const haystack = [
        e.title,
        e.notes || "",
        e.category,
        e.date,
        group?.name || "",
        splitMethods.find((m) => m.value === (e.split?.method || "equal"))
          ?.label || "",
        ...participants.map((id) => memberName(group, id, data.profile)),
        ...(e.receipts || []).map((r) => r.name),
      ]
        .join(" ")
        .toLocaleLowerCase();
      return (
        (!filter.groupId ||
          filter.groupId === "all" ||
          e.groupId === filter.groupId) &&
        (!filter.category ||
          filter.category === "all" ||
          e.category === filter.category) &&
        (!filter.memberGroup || e.groupId === filter.memberGroup) &&
        (!filter.person ||
          filter.person === "all" ||
          participants.includes(filter.person)) &&
        (!filter.startDate || e.date >= filter.startDate) &&
        (!filter.endDate || e.date <= filter.endDate) &&
        (min === undefined || cents(e.amount) >= min) &&
        (max === undefined || cents(e.amount) <= max) &&
        (!filter.method ||
          filter.method === "all" ||
          (e.split?.method || "equal") === filter.method) &&
        (!filter.receipt ||
          filter.receipt === "all" ||
          (e.receipts?.length ? "yes" : "no") === filter.receipt) &&
        (!filter.recurring ||
          filter.recurring === "all" ||
          (e.recurring || e.recurringSourceId ? "yes" : "no") ===
            filter.recurring) &&
        tokens.every((token) => haystack.includes(token))
      );
    })
    .sort((a, b) =>
      filter.sort === "oldest"
        ? a.date.localeCompare(b.date) || a.id.localeCompare(b.id)
        : filter.sort === "highest"
          ? cents(b.amount) - cents(a.amount) || b.date.localeCompare(a.date)
          : filter.sort === "lowest"
            ? cents(a.amount) - cents(b.amount) || b.date.localeCompare(a.date)
            : filter.sort === "title"
              ? a.title.localeCompare(b.title) || b.date.localeCompare(a.date)
              : b.date.localeCompare(a.date) || a.id.localeCompare(b.id),
    );
}
