import { expenseAllocations, payerAllocations } from "./expense-engine";
import { ledgerBalancesCents, debtNetwork } from "./debt-network";
import type { AppData } from "../types";
export const balanceCents = ledgerBalancesCents;
export function balances(data: AppData, groupId?: string) {
  return Object.fromEntries(
    Object.entries(balanceCents(data, groupId)).map(([id, cents]) => [
      id,
      cents / 100,
    ]),
  );
}
export function debts(data: AppData, groupId: string) {
  return debtNetwork(data, groupId).after.map((edge) => ({
    from: edge.from,
    to: edge.to,
    amount: edge.cents / 100,
  }));
}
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
