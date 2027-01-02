import type { Expense, ExpenseRecurrence } from "../types";
import { validDate } from "./expense-engine";
const utc = (year: number, month: number, day: number) => {
  const date = new Date(0);
  date.setUTCHours(12, 0, 0, 0);
  date.setUTCFullYear(year, month, day);
  return date;
};
export function nextRecurringDate(
  rule: ExpenseRecurrence,
  from = rule.nextDate,
) {
  if (!validDate(from) || !validDate(rule.anchorDate) || from < rule.anchorDate)
    throw new Error("Choose valid recurring dates.");
  if (
    !["daily", "weekly", "monthly", "yearly"].includes(rule.frequency) ||
    !Number.isInteger(rule.interval) ||
    rule.interval < 1 ||
    rule.interval > 12
  )
    throw new Error("Choose a valid recurrence interval.");
  const [year, month, day] = from.split("-").map(Number);
  const [, anchorMonth, anchorDay] = rule.anchorDate.split("-").map(Number);
  let date: Date;
  if (rule.frequency === "daily" || rule.frequency === "weekly")
    date = utc(
      year,
      month - 1,
      day + rule.interval * (rule.frequency === "weekly" ? 7 : 1),
    );
  else {
    const target = utc(
      year + (rule.frequency === "yearly" ? rule.interval : 0),
      rule.frequency === "yearly" ? anchorMonth - 1 : month - 1 + rule.interval,
      1,
    );
    const max = utc(
      target.getUTCFullYear(),
      target.getUTCMonth() + 1,
      0,
    ).getUTCDate();
    date = utc(
      target.getUTCFullYear(),
      target.getUTCMonth(),
      Math.min(anchorDay, max),
    );
  }
  const result = date.toISOString().slice(0, 10);
  if (!validDate(result))
    throw new Error("The recurrence exceeds the supported date range.");
  return result;
}
export const recurringComplete = (e: Expense) =>
  !!(e.recurring?.endDate && e.recurring.nextDate > e.recurring.endDate);
export function duplicateDraft(e: Expense, date: string): Expense {
  return {
    ...structuredClone(e),
    id: crypto.randomUUID(),
    title: `${e.title.slice(0, 83)} (copy)`,
    date,
    recurring: undefined,
    recurringSourceId: undefined,
    recurringOccurrence: undefined,
  };
}
