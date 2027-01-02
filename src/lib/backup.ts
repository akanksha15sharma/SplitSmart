import { validateSettlementHistory } from "./settlements";
import {
  validateExpense,
  decimalUnits,
  validDate,
  validateRecurringIdentities,
} from "./expense-engine";
import {
  validateGroupDetails,
  validateMember,
  assertRemovedMembersSettled,
} from "./groups";
import type { AppData, Group, Expense, Settlement } from "../types";
import { validateWorkspace, validateProfile } from "./workspace";
import { categories } from "../features/expenses/constants";
export function downloadFile(content: string, filename: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export const serializeBackup = (data: AppData) =>
  JSON.stringify(
    { version: 1, exportedAt: new Date().toISOString(), workspace: data },
    null,
    2,
  );
const text = (value: unknown, max = 200): value is string =>
  typeof value === "string" && value.trim().length > 0 && value.length <= max;
const amount = (value: unknown): value is number =>
  typeof value === "number" &&
  Number.isFinite(value) &&
  value >= 0.01 &&
  value <= 1_000_000 &&
  Math.abs(value * 100 - Math.round(value * 100)) < 0.000001;
export function parseBackup(raw: string): AppData {
  let wrapper;
  try {
    wrapper = JSON.parse(raw);
  } catch {
    throw new Error("Choose a valid SplitSmart JSON backup.");
  }
  if (wrapper?.version !== 1)
    throw new Error(
      "This backup version is not supported. Choose a SplitSmart workspace backup.",
    );
  const data: unknown = wrapper.workspace;
  validateWorkspace(data);
  if (data.profile) {
    if (!text(data.profile.name, 60))
      throw new Error("The backup profile is incomplete.");
    validateProfile(data.profile.name);
    if (!text(data.profile.createdAt))
      throw new Error("The backup profile is incomplete.");
  }
  const groups = data.groups as Group[];
  const expenses = data.expenses as Expense[];
  const settlements = data.settlements as Settlement[];
  const validGroups = groups.every(
    (g) =>
      g &&
      text(g.id) &&
      text(g.name, 50) &&
      text(g.emoji, 20) &&
      ["sage", "peach", "lavender"].includes(g.color) &&
      typeof g.description === "string" &&
      Array.isArray(g.members) &&
      g.members.includes("You") &&
      g.members.length <= 1000 &&
      g.members.every((m) => text(m, 300)) &&
      new Set(g.members).size === g.members.length,
  );
  if (!validGroups || new Set(groups.map((g) => g.id)).size !== groups.length)
    throw new Error(
      "The backup contains an invalid group. Nothing was imported.",
    );
  for (const g of groups) {
    validateGroupDetails(g);
    if (
      g.archivedAt !== undefined &&
      (typeof g.archivedAt !== "string" ||
        Number.isNaN(Date.parse(g.archivedAt)))
    )
      throw new Error("The backup contains an invalid archive date.");
    if (g.memberProfiles !== undefined) {
      if (
        !g.memberProfiles ||
        typeof g.memberProfiles !== "object" ||
        Array.isArray(g.memberProfiles)
      )
        throw new Error("The backup contains invalid member profiles.");
      for (const [id, detail] of Object.entries(g.memberProfiles)) {
        if (
          !g.members.includes(id) ||
          !detail ||
          typeof detail.name !== "string" ||
          (detail.email !== undefined && typeof detail.email !== "string") ||
          (detail.note !== undefined && typeof detail.note !== "string")
        )
          throw new Error("The backup contains an invalid member profile.");
        validateMember(detail);
        if (
          detail.removedAt !== undefined &&
          (id === "You" ||
            typeof detail.removedAt !== "string" ||
            Number.isNaN(Date.parse(detail.removedAt)))
        )
          throw new Error("The backup contains an invalid removed member.");
      }
    }
  }
  const validExpenses = expenses.every((e) => {
    const g = groups.find((g) => g.id === e?.groupId);
    return (
      e &&
      text(e.id) &&
      text(e.title, 90) &&
      amount(e.amount) &&
      validDate(e.date) &&
      categories.includes(e.category) &&
      g &&
      g.members.includes(e.paidBy) &&
      Array.isArray(e.participants) &&
      e.participants.length > 0 &&
      e.participants.every((p) => g.members.includes(p)) &&
      new Set(e.participants).size === e.participants.length
    );
  });
  const validSettlements = settlements.every((s) => {
    const g = groups.find((g) => g.id === s?.groupId);
    return (
      s &&
      text(s.id) &&
      typeof s.amount === "number" &&
      decimalUnits(s.amount, 2, "Payment amount", 1_000_000_000_000) > 0 &&
      validDate(s.date) &&
      g &&
      s.from !== s.to &&
      g.members.includes(s.from) &&
      g.members.includes(s.to)
    );
  });
  if (
    !validExpenses ||
    !validSettlements ||
    new Set(expenses.map((e) => e.id)).size !== expenses.length ||
    new Set(settlements.map((s) => s.id)).size !== settlements.length
  )
    throw new Error(
      "The backup contains an invalid expense or settlement. Nothing was imported.",
    );
  for (const e of expenses)
    validateExpense(
      e,
      groups.find((g) => g.id === e.groupId),
    );
  validateRecurringIdentities(expenses);
  validateSettlementHistory(settlements, groups);
  for (const group of groups) assertRemovedMembersSettled(data, group.id);
  return data;
}
export function mergeBackup(current: AppData, incoming: AppData): AppData {
  const merge = <T extends { id: string }>(a: T[], b: T[]) => [
    ...a,
    ...b.filter((record) => !a.some((existing) => existing.id === record.id)),
  ];
  const merged = {
    profile: current.profile || incoming.profile,
    groups: merge(current.groups, incoming.groups),
    expenses: merge(current.expenses, incoming.expenses),
    settlements: merge(current.settlements, incoming.settlements),
    ...(current.receiptLibrary !== undefined ||
    incoming.receiptLibrary !== undefined
      ? {
          receiptLibrary: merge(
            current.receiptLibrary || [],
            incoming.receiptLibrary || [],
          ),
        }
      : {}),
  };
  // Conflicting group definitions must never silently invalidate imported expenses.
  parseBackup(serializeBackup(merged));
  return merged;
}
