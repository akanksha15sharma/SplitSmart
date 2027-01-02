import type { AppData } from "../types";
import {
  expenseAllocations,
  payerAllocations,
  decimalUnits,
} from "./expense-engine";
import {
  simplifyTransfers,
  transferBalances,
  type DebtTransfer,
} from "./debt-algorithm";
const safe = (value: number) => {
  if (!Number.isSafeInteger(value))
    throw new Error("This balance exceeds the supported monetary precision.");
  return value;
};
export function ledgerBalancesCents(
  data: AppData,
  groupId?: string,
): Record<string, number> {
  const result: Record<string, number> = Object.create(null);
  const add = (id: string, value: number) => {
    result[id] = safe((result[id] || 0) + value);
  };
  for (const expense of data.expenses.filter(
    (e) => !groupId || e.groupId === groupId,
  )) {
    for (const [id, value] of Object.entries(payerAllocations(expense)))
      add(id, value);
    for (const [id, value] of Object.entries(expenseAllocations(expense)))
      add(id, -value);
  }
  for (const settlement of data.settlements.filter(
    (s) => !groupId || s.groupId === groupId,
  )) {
    const value = decimalUnits(
      settlement.amount,
      2,
      "Payment amount",
      1_000_000_000_000,
    );
    add(settlement.from, value);
    add(settlement.to, -value);
  }
  return Object.fromEntries(Object.entries(result));
}
/** Match each expense’s exact shares and funding, offsetting each payer’s own share first. */
export function directDebts(data: AppData, groupId: string): DebtTransfer[] {
  const pairBalances = new Map<string, number>();
  const add = (from: string, to: string, value: number) => {
    if (!value || from === to) return;
    const [a, b] = from < to ? [from, to] : [to, from],
      key = JSON.stringify([a, b]);
    pairBalances.set(
      key,
      safe((pairBalances.get(key) || 0) + (from === a ? value : -value)),
    );
  };
  for (const expense of data.expenses.filter((e) => e.groupId === groupId)) {
    const need = expenseAllocations(expense),
      funds = payerAllocations(expense);
    const payers = Object.keys(funds);
    for (const id of payers) {
      const self = Math.min(need[id] || 0, funds[id]);
      if (Object.hasOwn(need, id)) need[id] -= self;
      funds[id] -= self;
    }
    for (const id of expense.participants)
      for (const payer of payers) {
        const amount = Math.min(need[id], funds[payer]);
        if (amount) {
          add(id, payer, amount);
          need[id] -= amount;
          funds[payer] -= amount;
        }
      }
    if (Object.values(need).some(Boolean) || Object.values(funds).some(Boolean))
      throw new Error("Expense shares and funding do not balance.");
  }
  for (const payment of data.settlements.filter((s) => s.groupId === groupId))
    add(
      payment.to,
      payment.from,
      decimalUnits(payment.amount, 2, "Payment amount", 1_000_000_000_000),
    );
  return [...pairBalances]
    .filter(([, value]) => value !== 0)
    .map(([key, value]) => {
      const [a, b] = JSON.parse(key) as string[];
      return {
        from: value > 0 ? a : b,
        to: value > 0 ? b : a,
        cents: Math.abs(value),
      };
    });
}
export function debtNetwork(data: AppData, groupId: string) {
  const group = data.groups.find((g) => g.id === groupId);
  const before = directDebts(data, groupId);
  const net = ledgerBalancesCents(data, groupId);
  const members = [
    ...new Set([...(group?.members || []), ...Object.keys(net)]),
  ];
  const after = simplifyTransfers(before, members);
  const directNet = transferBalances(before, members),
    optimizedNet = transferBalances(after, members);
  if (
    members.some(
      (id) =>
        (net[id] || 0) !== (directNet[id] || 0) ||
        (net[id] || 0) !== (optimizedNet[id] || 0),
    )
  )
    throw new Error("Debt graph balances do not match saved financial data.");
  return {
    before,
    after,
    net: Object.fromEntries(members.map((id) => [id, net[id] || 0])),
    members,
    savedTransactions: before.length - after.length,
  };
}
