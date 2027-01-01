import type { AppData } from "../types";
export function balances(data: AppData, groupId?: string) {
  const result: Record<string, number> = Object.create(null);
  const add = (name: string, cents: number) => {
    result[name] = (result[name] || 0) + cents;
  };
  for (const e of data.expenses.filter(
    (e) => !groupId || e.groupId === groupId,
  )) {
    const cents = Math.round(e.amount * 100),
      base = Math.floor(cents / e.participants.length),
      remainder = cents % e.participants.length;
    add(e.paidBy, cents);
    e.participants.forEach((name, i) =>
      add(name, -base - (i < remainder ? 1 : 0)),
    );
  }
  for (const s of data.settlements.filter(
    (s) => !groupId || s.groupId === groupId,
  )) {
    add(s.from, Math.round(s.amount * 100));
    add(s.to, -Math.round(s.amount * 100));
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
  const index = expense.participants.indexOf(person);
  if (index < 0) return 0;
  const cents = Math.round(expense.amount * 100),
    count = expense.participants.length;
  return (Math.floor(cents / count) + (index < cents % count ? 1 : 0)) / 100;
}
