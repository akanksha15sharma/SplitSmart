import type {
  AppData,
  ReceiptAttachment,
  StoredReceipt,
  Expense,
} from "../types";
import { validateReceipts, validateExpense, allocate } from "./expense-engine";
import { validateExtraction, extractionTotals } from "./receipt-parser";
import { activeMembers } from "./groups";
export function validateStoredReceipt(r: StoredReceipt) {
  if (
    !r ||
    typeof r.id !== "string" ||
    !r.id ||
    r.id.length > 300 ||
    typeof r.createdAt !== "string" ||
    Number.isNaN(Date.parse(r.createdAt)) ||
    typeof r.updatedAt !== "string" ||
    Number.isNaN(Date.parse(r.updatedAt)) ||
    typeof r.rawText !== "string" ||
    r.rawText.length > 100000 ||
    (r.confidence !== undefined &&
      (!Number.isFinite(r.confidence) ||
        r.confidence < 0 ||
        r.confidence > 100))
  )
    throw new Error("Invalid saved receipt.");
  validateReceipts([r.original]);
  if (r.processed !== undefined) validateReceipts([r.processed]);
  validateExtraction(r.details);
}
export function validateLibrary(library: StoredReceipt[] | undefined) {
  if (library === undefined) return;
  if (!Array.isArray(library)) throw new Error("Invalid receipt library.");
  const ids = new Set<string>();
  for (const r of library) {
    validateStoredReceipt(r);
    if (ids.has(r.id)) throw new Error("Duplicate receipt ID.");
    ids.add(r.id);
  }
}
const sameBytes = (a: ReceiptAttachment, b: ReceiptAttachment) =>
  a.dataUrl.split(",")[1] === b.dataUrl.split(",")[1];
export function receiptEntries(data: AppData) {
  const entries = (data.receiptLibrary || []).map((record) => ({
    record,
    legacy: false,
    expenseIds: data.expenses
      .filter(
        (e) =>
          e.sourceReceiptId === record.id ||
          e.receipts?.some((a) => sameBytes(a, record.original)),
      )
      .map((e) => e.id),
  }));
  for (const expense of data.expenses)
    for (const attachment of expense.receipts || []) {
      if (entries.some((e) => sameBytes(e.record.original, attachment)))
        continue;
      entries.push({
        legacy: true,
        expenseIds: data.expenses
          .filter((e) => e.receipts?.some((a) => sameBytes(a, attachment)))
          .map((e) => e.id),
        record: {
          id: `attachment:${expense.id}:${attachment.id}`,
          original: attachment,
          createdAt: expense.date + "T12:00:00.000Z",
          updatedAt: expense.date + "T12:00:00.000Z",
          rawText: "",
          details: {
            merchant: expense.title,
            date: expense.date,
            total: String(expense.amount),
            tax: "0",
            tip: "0",
            discount: "0",
            items: [],
            warnings: [
              "Existing attachment. Expense details are shown for reference; OCR has not run on this file.",
            ],
          },
        },
      });
    }
  return entries;
}
export function saveLibraryReceipt(
  data: AppData,
  record: StoredReceipt,
): AppData {
  validateStoredReceipt(record);
  const entries = receiptEntries(data);
  if (
    entries.some(
      (e) =>
        e.record.id !== record.id &&
        sameBytes(e.record.original, record.original),
    )
  )
    throw new Error(
      "This exact receipt is already saved. Open it from the library.",
    );
  const existing = (data.receiptLibrary || []).find((r) => r.id === record.id);
  if (existing && !sameBytes(existing.original, record.original))
    throw new Error(
      "The original receipt cannot be replaced. Import a new receipt instead.",
    );
  return {
    ...data,
    receiptLibrary: [
      {
        ...record,
        createdAt: existing?.createdAt || record.createdAt,
        updatedAt: new Date().toISOString(),
      },
      ...(data.receiptLibrary || []).filter((r) => r.id !== record.id),
    ],
  };
}
export function receiptExpense(
  data: AppData,
  receiptId: string,
  options: {
    groupId: string;
    paidBy: string;
    participants: string[];
    items: boolean;
    assignments: Record<string, string[]>;
    expectedUpdatedAt?: string;
  },
): Expense {
  const record = data.receiptLibrary?.find((r) => r.id === receiptId);
  if (!record)
    throw new Error("Save the reviewed receipt before creating an expense.");
  validateStoredReceipt(record);
  if (
    options.expectedUpdatedAt &&
    options.expectedUpdatedAt !== record.updatedAt
  )
    throw new Error(
      "This receipt changed. Close and reopen it to review the latest information before converting.",
    );
  validateExtraction(record.details, true);
  if (
    receiptEntries(data).find((e) => e.record.id === receiptId)?.expenseIds
      .length
  )
    throw new Error(
      "This receipt is already attached to an expense. Open the existing expense instead.",
    );
  const group = data.groups.find((g) => g.id === options.groupId);
  if (!group || group.archivedAt) throw new Error("Choose an active group.");
  if (
    [...options.participants, options.paidBy].some(
      (id) => !activeMembers(group).includes(id),
    )
  )
    throw new Error("Choose active group members.");
  const v = record.details,
    t = extractionTotals({ ...v, total: v.total || "0" });
  const e: Expense = {
    id: crypto.randomUUID(),
    sourceReceiptId: receiptId,
    title: v.merchant.trim(),
    date: v.date,
    amount: t.total / 100,
    groupId: group.id,
    paidBy: options.paidBy,
    participants: options.participants,
    category: "Other",
    receipts: [record.original],
    notes: `Created from reviewed receipt. Tax: USD ${(t.tax / 100).toFixed(2)}; tip: USD ${(t.tip / 100).toFixed(2)}; discount: USD ${(t.discount / 100).toFixed(2)}.${options.items && t.discount ? " Discount allocated proportionally across item amounts." : ""}`,
  };
  if (options.items) {
    if (!v.items.length || t.calculated !== t.total || t.discount > t.items)
      throw new Error(
        "Items plus tax and tip minus discount must match the receipt total.",
      );
    const discounts = allocate(
      t.discount,
      v.items.map((i) => Math.round(Number(i.amount) * 100)),
    );
    e.split = {
      method: "items",
      tax: t.tax / 100,
      tip: t.tip / 100,
      items: v.items.map((item, i) => {
        const net = Math.round(Number(item.amount) * 100) - discounts[i];
        if (net <= 0)
          throw new Error(
            "Discount leaves a zero-value item. Combine it with another item before splitting.",
          );
        return {
          id: item.id,
          name: item.name,
          amount: net / 100,
          participants: options.assignments[item.id] || [],
        };
      }),
    };
  }
  validateExpense(e, group);
  return e;
}
