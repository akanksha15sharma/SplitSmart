export type GroupCategory =
  "roommates" | "trip" | "couple" | "family" | "custom";
export interface MemberProfile {
  name: string;
  email?: string;
  note?: string;
  avatar?: string;
  removedAt?: string;
}
export interface GroupBudget {
  amount: number;
  period: "monthly" | "total";
}
export interface Group {
  category?: GroupCategory;
  customCategory?: string;
  coverImage?: string;
  budget?: GroupBudget;
  archivedAt?: string;
  memberProfiles?: Record<string, MemberProfile>;
  id: string;
  name: string;
  emoji: string;
  color: string;
  members: string[];
  description: string;
}
export type Category =
  "Food & drinks" | "Travel" | "Shopping" | "Home" | "Entertainment" | "Other";
export interface Expense {
  id: string;
  title: string;
  amount: number;
  groupId: string;
  paidBy: string;
  participants: string[];
  category: Category;
  date: string;
}
export interface Settlement {
  id: string;
  groupId: string;
  from: string;
  to: string;
  amount: number;
  date: string;
}
export interface Profile {
  name: string;
  createdAt: string;
}
export interface AppData {
  profile?: Profile;
  groups: Group[];
  expenses: Expense[];
  settlements: Settlement[];
}
