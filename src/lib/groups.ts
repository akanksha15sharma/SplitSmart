import type {
  AppData,
  Group,
  GroupCategory,
  MemberProfile,
  Profile,
} from "../types";
import { balances, expenseShare, expensePaid } from "./finance";
import { today } from "./utils";
export const groupCategories: {
  value: GroupCategory;
  label: string;
  emoji: string;
}[] = [
  { value: "roommates", label: "Roommates", emoji: "🏡" },
  { value: "trip", label: "Trips", emoji: "✈️" },
  { value: "couple", label: "Couples", emoji: "💛" },
  { value: "family", label: "Families", emoji: "🌿" },
  { value: "custom", label: "Custom", emoji: "✨" },
];
export const groupCategoryLabel = (g: Group) =>
  g.category === "custom" && g.customCategory
    ? g.customCategory
    : groupCategories.find((c) => c.value === (g.category || "custom"))!.label;
export const memberProfile = (
  g: Group | undefined,
  id: string,
): MemberProfile | undefined =>
  g?.memberProfiles && Object.hasOwn(g.memberProfiles, id)
    ? g.memberProfiles[id]
    : undefined;
export const activeMembers = (g: Group) =>
  g.members.filter((id) => !memberProfile(g, id)?.removedAt);
export const memberName = (
  g: Group | undefined,
  id: string,
  profile?: Profile,
) => (id === "You" ? profile?.name || "You" : memberProfile(g, id)?.name || id);
export const memberLabel = (
  g: Group | undefined,
  id: string,
  profile?: Profile,
) =>
  memberName(g, id, profile) + (id === "You" && profile?.name ? " (you)" : "");
export const validLocalImage = (value: unknown) =>
  typeof value === "string" &&
  value.length <= 900_000 &&
  /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(value);
export function validateMember(value: MemberProfile) {
  const name = value.name.trim().replace(/\s+/g, " ");
  if (!name || name.length > 60)
    throw new Error("Enter a member name using 1 to 60 characters.");
  if (
    value.email &&
    (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.email) ||
      value.email.length > 254)
  )
    throw new Error("Enter a valid email address or leave it blank.");
  if (value.note && value.note.length > 500)
    throw new Error("Keep member notes under 501 characters.");
  if (value.avatar && !validLocalImage(value.avatar))
    throw new Error("Choose a supported local profile image.");
  return { ...value, name };
}
export function validateGroupDetails(g: Group) {
  if (!g.name.trim() || g.name.trim().length > 50)
    throw new Error("Enter a group name using 1 to 50 characters.");
  if (g.description.length > 500)
    throw new Error("Keep the group description under 501 characters.");
  if (g.category && !groupCategories.some((c) => c.value === g.category))
    throw new Error("Choose a supported group category.");
  if (g.customCategory && g.customCategory.length > 32)
    throw new Error("Keep the custom category under 33 characters.");
  if (g.coverImage && !validLocalImage(g.coverImage))
    throw new Error("Choose a supported local cover image.");
  if (
    g.budget &&
    (!Number.isFinite(g.budget.amount) ||
      g.budget.amount < 0.01 ||
      g.budget.amount > 1_000_000 ||
      !["monthly", "total"].includes(g.budget.period) ||
      Math.abs(g.budget.amount * 100 - Math.round(g.budget.amount * 100)) >
        0.000001)
  )
    throw new Error(
      "Enter a budget from $0.01 to $1,000,000 with at most two decimal places.",
    );
}
export function requireGroup(data: AppData, id: string, editable = true) {
  const group = data.groups.find((g) => g.id === id);
  if (!group) throw new Error("This group could not be found.");
  if (editable && group.archivedAt)
    throw new Error("Restore this group before making changes.");
  return group;
}
export function assertRemovedMembersSettled(data: AppData, groupId: string) {
  const g = requireGroup(data, groupId, false);
  const b = balances(data, groupId);
  if (
    g.members.some(
      (id) =>
        memberProfile(g, id)?.removedAt && Math.round((b[id] || 0) * 100) !== 0,
    )
  )
    throw new Error(
      "This change would create a balance for a removed member. Restore that member before changing their financial history.",
    );
}
export function groupAnalytics(data: AppData, g: Group) {
  const expenses = data.expenses.filter((e) => e.groupId === g.id),
    settlements = data.settlements.filter((s) => s.groupId === g.id);
  const totalCents = expenses.reduce(
    (sum, e) => sum + Math.round(e.amount * 100),
    0,
  );
  const periodExpenses =
    g.budget?.period === "monthly"
      ? expenses.filter((e) => e.date.startsWith(today().slice(0, 7)))
      : expenses;
  const budgetCents = Math.round((g.budget?.amount || 0) * 100),
    spentCents = periodExpenses.reduce(
      (sum, e) => sum + Math.round(e.amount * 100),
      0,
    );
  const byCategory = Object.entries(
    expenses.reduce<Record<string, number>>((map, e) => {
      map[e.category] = (map[e.category] || 0) + Math.round(e.amount * 100);
      return map;
    }, {}),
  ).sort((a, b) => b[1] - a[1]);
  const months = Array.from({ length: 6 }, (_, i) => {
    const now = new Date();
    const date = new Date(now.getFullYear(), now.getMonth() - 5 + i, 1);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    return {
      key,
      label: date.toLocaleDateString("en-US", {
        month: "short",
        year: "2-digit",
      }),
      cents: expenses
        .filter((e) => e.date.startsWith(key))
        .reduce((sum, e) => sum + Math.round(e.amount * 100), 0),
    };
  });
  const memberStats = g.members.map((id) => ({
    id,
    paidCents: expenses.reduce(
      (sum, e) => sum + Math.round(expensePaid(e, id) * 100),
      0,
    ),
    shareCents: expenses.reduce(
      (sum, e) => sum + Math.round(expenseShare(e, id) * 100),
      0,
    ),
  }));
  return {
    expenses,
    settlements,
    totalCents,
    budgetCents,
    spentCents,
    byCategory,
    months,
    memberStats,
    budgetPercent: budgetCents ? (spentCents / budgetCents) * 100 : 0,
  };
}
