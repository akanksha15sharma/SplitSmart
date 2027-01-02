import type { AppData, Category, Expense } from "../types";
import {
  decimalUnits,
  expenseAllocations,
  payerAllocations,
  validDate,
} from "./expense-engine";
export type SpendingView = "group" | "personal";
export interface AnalyticsFilter {
  start: string;
  end: string;
  groupId?: string;
  view: SpendingView;
}
export const cents = (e: Expense) =>
  decimalUnits(e.amount, 2, "Expense amount", 1_000_000_000_000);
export function sumCents(values: number[]) {
  return values.reduce((sum, value) => {
    const next = sum + value;
    if (!Number.isSafeInteger(next))
      throw new Error("Spending totals exceed supported monetary precision.");
    return next;
  }, 0);
}
export const dateUTC = (date: string) => {
  const d = new Date(0);
  d.setUTCFullYear(
    Number(date.slice(0, 4)),
    Number(date.slice(5, 7)) - 1,
    Number(date.slice(8, 10)),
  );
  d.setUTCHours(0, 0, 0, 0);
  return d;
};
export const isoDate = (date: Date) =>
  `${String(date.getUTCFullYear()).padStart(4, "0")}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
export function monthDays(year: number, month: number) {
  const d = new Date(0);
  d.setUTCFullYear(year, month, 0);
  return d.getUTCDate();
}
export function shiftDate(date: string, months: number) {
  const d = dateUTC(date),
    day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  d.setUTCDate(
    Math.min(day, monthDays(d.getUTCFullYear(), d.getUTCMonth() + 1)),
  );
  return isoDate(d);
}
export function periodRange(
  mode: "month" | "year" | "all",
  anchor: string,
  expenses: Expense[],
) {
  if (mode === "all") {
    const dates = expenses.map((e) => e.date).sort();
    return { start: dates[0] || anchor, end: dates.at(-1) || anchor };
  }
  const year = Number(anchor.slice(0, 4)),
    month = Number(anchor.slice(5, 7));
  return mode === "year"
    ? {
        start: `${anchor.slice(0, 4)}-01-01`,
        end: `${anchor.slice(0, 4)}-12-31`,
      }
    : {
        start: `${anchor.slice(0, 7)}-01`,
        end: `${anchor.slice(0, 7)}-${monthDays(year, month)}`,
      };
}
export function previousRange(start: string, end: string, mode: string) {
  if (mode === "all") return undefined;
  if (mode === "month" || mode === "year") {
    const anchor = shiftDate(start, mode === "year" ? -12 : -1);
    if (anchor.startsWith("0000")) return undefined;
    return periodRange(mode, anchor, []);
  }
  const duration = dateUTC(end).getTime() - dateUTC(start).getTime() + 86400000;
  const before = new Date(dateUTC(start).getTime() - 86400000),
    first = new Date(dateUTC(start).getTime() - duration);
  if (first.getUTCFullYear() < 1) return undefined;
  return { start: isoDate(first), end: isoDate(before) };
}
export function spendingAnalytics(data: AppData, filter: AnalyticsFilter) {
  if (
    !validDate(filter.start) ||
    !validDate(filter.end) ||
    filter.start > filter.end
  )
    throw new Error(
      "Choose a valid date range with the end on or after the start.",
    );
  const expenses = data.expenses.filter(
    (e) =>
      (!filter.groupId || e.groupId === filter.groupId) &&
      e.date >= filter.start &&
      e.date <= filter.end,
  );
  const value = (e: Expense) =>
    filter.view === "personal" ? expenseAllocations(e).You || 0 : cents(e);
  const rows = expenses.filter((e) => value(e) > 0);
  const totalCents = sumCents(rows.map(value)),
    personalCents = sumCents(
      expenses.map((e) => expenseAllocations(e).You || 0),
    ),
    groupCents = sumCents(expenses.map(cents));
  const byCategory = new Map<Category, number>();
  for (const e of rows)
    byCategory.set(
      e.category,
      sumCents([byCategory.get(e.category) || 0, value(e)]),
    );
  const monthly =
    Number(filter.end.slice(0, 4)) * 12 +
      Number(filter.end.slice(5, 7)) -
      Number(filter.start.slice(0, 4)) * 12 -
      Number(filter.start.slice(5, 7)) <=
    23;
  const series: { key: string; label: string; cents: number }[] = [];
  if (monthly) {
    let key = filter.start.slice(0, 7);
    while (key <= filter.end.slice(0, 7)) {
      series.push({ key, label: key, cents: 0 });
      const next = shiftDate(key + "-01", 1);
      if (next.length !== 10) break;
      key = next.slice(0, 7);
    }
  } else {
    for (
      let year = Number(filter.start.slice(0, 4));
      year <= Number(filter.end.slice(0, 4));
      year++
    )
      series.push({
        key: String(year).padStart(4, "0"),
        label: String(year),
        cents: 0,
      });
  }
  const seriesMap = new Map(series.map((row) => [row.key, row]));
  for (const e of rows) {
    const bucket = seriesMap.get(e.date.slice(0, monthly ? 7 : 4));
    if (bucket) bucket.cents = sumCents([bucket.cents, value(e)]);
  }
  const members = new Map<
    string,
    {
      key: string;
      groupId: string;
      id: string;
      paidCents: number;
      shareCents: number;
    }
  >();
  for (const e of expenses) {
    const shares = expenseAllocations(e),
      paid = payerAllocations(e);
    for (const id of new Set([...Object.keys(shares), ...Object.keys(paid)])) {
      const key = JSON.stringify([e.groupId, id]);
      const row = members.get(key) || {
        key,
        groupId: e.groupId,
        id,
        paidCents: 0,
        shareCents: 0,
      };
      row.paidCents = sumCents([row.paidCents, paid[id] || 0]);
      row.shareCents = sumCents([row.shareCents, shares[id] || 0]);
      members.set(key, row);
    }
  }
  const largest = [...rows].sort(
    (a, b) => value(b) - value(a) || b.date.localeCompare(a.date),
  )[0];
  return {
    expenses: rows,
    totalCents,
    personalCents,
    groupCents,
    count: rows.length,
    averageCents: rows.length ? Math.round(totalCents / rows.length) : 0,
    categories: [...byCategory]
      .map(([category, cents]) => ({ category, cents }))
      .sort((a, b) => b.cents - a.cents),
    series,
    monthly,
    members: [...members.values()].sort((a, b) => b.shareCents - a.shareCents),
    largest,
    value,
  };
}
export function spendingChange(current: number, previous: number) {
  return previous ? ((current - previous) / previous) * 100 : undefined;
}
