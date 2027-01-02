import type { AppData } from "../types";
import { spendingAnalytics, type AnalyticsFilter } from "./analytics";
import { budgetSnapshot } from "./budgets";
import { today } from "./utils";
import { memberName } from "./groups";
const cell = (value: string | number) =>
  '"' +
  (/^[\s]*[=+@-]|^[\t\r\n]/.test(String(value)) ? "'" : "") +
  String(value).replace(/"/g, '""') +
  '"';
export function analyticsCSV(data: AppData, filter: AnalyticsFilter) {
  const a = spendingAnalytics(data, filter),
    amount = (n: number) => (n / 100).toFixed(2);
  const rows: (string | number)[][] = [
    ["SplitSmart spending report"],
    ["Start", filter.start],
    ["End", filter.end],
    [
      "Group",
      data.groups.find((g) => g.id === filter.groupId)?.name || "All groups",
    ],
    [
      "View",
      filter.view === "personal"
        ? "Your allocated shares"
        : "Total group spending",
    ],
    ["Currency", "USD"],
    ["Selected spending", amount(a.totalCents)],
    ["Your shares", amount(a.personalCents)],
    ["Group spending", amount(a.groupCents)],
    ["Expense count", a.count],
    [],
    ["Category", "Spending (USD)"],
    ...a.categories.map((r) => [r.category, amount(r.cents)]),
    [],
    ["Period", "Spending (USD)"],
    ...a.series.map((r) => [r.key, amount(r.cents)]),
    [],
    ["Group", "Member", "Paid for expenses (USD)", "Allocated shares (USD)"],
    ...a.members.map((r) => {
      const g = data.groups.find((g) => g.id === r.groupId);
      return [
        g?.name || r.groupId,
        memberName(g, r.id, data.profile),
        amount(r.paidCents),
        amount(r.shareCents),
      ];
    }),
    [],
    [
      "Date",
      "Expense",
      "Group",
      "Category",
      "Selected spending (USD)",
      "Total expense (USD)",
    ],
    ...a.expenses.map((e) => [
      e.date,
      e.title,
      data.groups.find((g) => g.id === e.groupId)?.name || e.groupId,
      e.category,
      amount(a.value(e)),
      amount(Math.round(e.amount * 100)),
    ]),
    [],
    [
      "Settlements are excluded. Personal spending means allocated expense shares, not the amount paid.",
    ],
  ];
  const asOf = today();
  rows.push(
    [],
    ["Budget snapshots through", asOf],
    [
      "Budget periods are independent of report date filters. Pace estimates use current-month spending divided by elapsed days times calendar days.",
    ],
    [
      "Group",
      "Period",
      "Limit category",
      "Limit (USD)",
      "Spent (USD)",
      "Remaining (USD)",
      "Month-end pace (USD)",
    ],
  );
  for (const group of data.groups.filter(
    (g) => !filter.groupId || g.id === filter.groupId,
  )) {
    const snapshot = budgetSnapshot(data, group, asOf);
    if (snapshot)
      for (const row of [snapshot.total, ...snapshot.categories])
        rows.push([
          group.name,
          group.budget!.period,
          row.category || "Overall",
          amount(row.limitCents),
          amount(row.spentCents),
          amount(row.remainingCents),
          row.projectedCents === undefined
            ? "Not estimated"
            : amount(row.projectedCents),
        ]);
  }
  return "\uFEFF" + rows.map((r) => r.map(cell).join(",")).join("\r\n");
}
