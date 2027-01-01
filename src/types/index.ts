export interface Group {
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
