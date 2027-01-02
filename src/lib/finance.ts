import {
  expenseAllocations,
  payerAllocations,
  decimalUnits,
} from "./expense-engine";
import type { AppData } from "../types";
export function balances(data: AppData, groupId?: string) {
  const result: Record<string, number> = Object.create(null);
  const add = (name: string, cents: number) => {
    const next = (result[name] || 0) + cents;
    if (!Number.isSafeInteger(next))
      throw new Error("This balance exceeds the supported monetary precision.");
    result[name] = next;
  };
  for (const e of data.expenses.filter(
    (e) => !groupId || e.groupId === groupId,
  )) {
    for (const [id, amount] of Object.entries(payerAllocations(e)))
      add(id, amount);
    for (const [id, amount] of Object.entries(expenseAllocations(e)))
      add(id, -amount);
  }
  for (const s of data.settlements.filter(
    (s) => !groupId || s.groupId === groupId,
  )) {
    const amount = decimalUnits(
      s.amount,
      2,
      "Payment amount",
      1_000_000_000_000,
    );
    add(s.from, amount);
    add(s.to, -amount);
  }
  return Object.fromEntries(
    Object.entries(result).map(([k, v]) => [k, v / 100]),
  );
}
export function debts(data: AppData, groupId: string) {
  const b = balances(data, groupId);
  const creditors = Object.entries(b)
    .filter(([, v]) => v > 0)
    .map(([name, v]) => ({ name, cents: Math.round(v * 100) }));
  const debtors = Object.entries(b)
    .filter(([, v]) => v < 0)
    .map(([name, v]) => ({ name, cents: Math.round(-v * 100) }));
  const out: { from: string; to: string; amount: number }[] = [];
  for (const d of debtors)
    for (const c of creditors) {
      const n = Math.min(d.cents, c.cents);
      if (n) {
        out.push({ from: d.name, to: c.name, amount: n / 100 });
        d.cents -= n;
        c.cents -= n;
      }
    }
  return out;
}

/** Deterministic equal share, including leftover cents, in participant order. */
export function expenseShare(
  expense: import("../types").Expense,
  person: string,
) {
  return (expenseAllocations(expense)[person] || 0) / 100;
}
export function expensePaid(
  expense: import("../types").Expense,
  person: string,
) {
  return (payerAllocations(expense)[person] || 0) / 100;
}
