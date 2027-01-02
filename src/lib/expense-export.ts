import type { AppData } from "../types";
import { memberName } from "./groups";
import {
  expenseAllocations,
  payerAllocations,
  payerIds,
  splitMethods,
} from "./expense-engine";
const escape = (value: string) =>
  '"' +
  (/^[=+@\-\t\r]/.test(value) ? "'" + value : value).replace(/"/g, '""') +
  '"';
export function expenseCSV(data: AppData, groupId?: string) {
  const rows = data.expenses
    .filter((e) => !groupId || e.groupId === groupId)
    .map((e) => {
      const group = data.groups.find((g) => g.id === e.groupId);
      const namedAmounts = (amounts: Record<string, number>) =>
        Object.entries(amounts)
          .map(
            ([id, amount]) =>
              `${memberName(group, id, data.profile)}: ${(amount / 100).toFixed(2)}`,
          )
          .join("; ");
      return [
        e.date,
        e.title,
        e.amount.toFixed(2),
        group?.name || "",
        payerIds(e)
          .map((id) => memberName(group, id, data.profile))
          .join("; "),
        e.participants
          .map((id) => memberName(group, id, data.profile))
          .join("; "),
        splitMethods.find((m) => m.value === (e.split?.method || "equal"))
          ?.label || "",
        namedAmounts(payerAllocations(e)),
        namedAmounts(expenseAllocations(e)),
        e.notes || "",
        e.receipts?.map((r) => r.name).join("; ") || "",
        e.recurring
          ? `Every ${e.recurring.interval} ${e.recurring.frequency}; next ${e.recurring.nextDate}${e.recurring.paused ? "; paused" : ""}`
          : e.recurringSourceId
            ? "Recurring entry"
            : "One-time expense",
      ]
        .map(escape)
        .join(",");
    });
  return (
    "\uFEFF" +
    [
      "Date,Description,Amount (USD),Group,Paid by,Participants,Split method,Payer contributions (USD),Participant shares (USD),Notes,Receipt names,Recurrence",
      ...rows,
    ].join("\r\n")
  );
}
