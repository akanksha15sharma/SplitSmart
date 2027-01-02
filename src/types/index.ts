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
  categoryLimits?: Partial<Record<Category, number>>;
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
export type SplitMethod =
  "equal" | "unequal" | "percentage" | "shares" | "items";
export interface ExpenseItem {
  id: string;
  name: string;
  amount: number;
  participants: string[];
}
export interface ExpenseSplit {
  method: SplitMethod;
  values?: Record<string, number>;
  items?: ExpenseItem[];
  tax?: number;
  tip?: number;
}
export interface ExpensePayer {
  memberId: string;
  amount: number;
}
export interface ReceiptAttachment {
  id: string;
  name: string;
  type: "image/jpeg" | "image/png" | "image/webp" | "application/pdf";
  dataUrl: string;
  size: number;
}
export interface ExpenseRecurrence {
  frequency: "daily" | "weekly" | "monthly" | "yearly";
  interval: number;
  nextDate: string;
  anchorDate: string;
  endDate?: string;
  paused?: boolean;
}
export interface Expense {
  sourceReceiptId?: string;
  split?: ExpenseSplit;
  payers?: ExpensePayer[];
  notes?: string;
  receipts?: ReceiptAttachment[];
  recurring?: ExpenseRecurrence;
  recurringSourceId?: string;
  recurringOccurrence?: string;
  id: string;
  title: string;
  amount: number;
  groupId: string;
  paidBy: string;
  participants: string[];
  category: Category;
  date: string;
}
export type PaymentMethod =
  "cash" | "bank" | "upi" | "card" | "paypal" | "other";
export interface SettlementSnapshot {
  fromCents: number;
  toCents: number;
}
export interface Settlement {
  method?: PaymentMethod;
  reference?: string;
  note?: string;
  requestId?: string;
  recordedAt?: string;
  balanceBefore?: SettlementSnapshot;
  balanceAfter?: SettlementSnapshot;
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
  receiptLibrary?: StoredReceipt[];
  profile?: Profile;
  groups: Group[];
  expenses: Expense[];
  settlements: Settlement[];
}

export interface StoredReceipt {
  id: string;
  original: ReceiptAttachment;
  processed?: ReceiptAttachment;
  rawText: string;
  confidence?: number;
  details: import("../lib/receipt-parser").ReceiptExtraction;
  createdAt: string;
  updatedAt: string;
}
