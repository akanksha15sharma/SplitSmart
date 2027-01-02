import type { Expense, ExpenseSplit, Group } from "../types";
import { categories } from "../features/expenses/constants";
export const splitMethods = [
  { value: "equal", label: "Equally" },
  { value: "unequal", label: "Exact amounts" },
  { value: "percentage", label: "Percentages" },
  { value: "shares", label: "Shares" },
  { value: "items", label: "By item" },
] as const;
const fail = (message: string): never => {
  throw new Error(message);
};
/** Parse decimal text without binary-float arithmetic or exponent notation. */
export function decimalUnits(
  value: string | number,
  places: number,
  label: string,
  max = 1_000_000,
): number {
  if (
    !Number.isInteger(places) ||
    places < 1 ||
    places > 4 ||
    !Number.isSafeInteger(max) ||
    max < 0
  )
    fail("Invalid decimal precision or limit.");
  const raw = String(value).trim();
  const text = raw.startsWith(".") ? "0" + raw : raw;
  if (!new RegExp(`^\\d+(?:\\.\\d{1,${places}})?$`).test(text))
    return fail(
      `${label} must be a nonnegative number with at most ${places} decimal places.`,
    );
  const [whole, fraction = ""] = text.split(".");
  const scaled =
    BigInt(whole) * 10n ** BigInt(places) +
    BigInt(fraction.padEnd(places, "0"));
  if (scaled > BigInt(max) * 10n ** BigInt(places))
    return fail(`${label} cannot exceed ${max.toLocaleString("en-US")}.`);
  if (scaled > BigInt(Number.MAX_SAFE_INTEGER))
    fail(`${label} exceeds the supported precision.`);
  return Number(scaled);
}
export const cents = (value: string | number, label = "Amount") =>
  decimalUnits(value, 2, label);
export const validDate = (value: unknown): value is string =>
  typeof value === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  value >= "0001-01-01" &&
  value <= "9999-12-31" &&
  !Number.isNaN(Date.parse(value + "T12:00:00Z")) &&
  new Date(value + "T12:00:00Z").toISOString().slice(0, 10) === value;
function ids(value: string[], label: string) {
  if (
    !Array.isArray(value) ||
    !value.length ||
    value.some(
      (id) => typeof id !== "string" || !id.trim() || id.length > 300,
    ) ||
    new Set(value).size !== value.length
  )
    fail(`${label}: select at least one participant, without duplicates.`);
}
/** Largest-remainder allocation, with ties in participant order. Always conserves cents. */
export function allocate(total: number, weights: number[]): number[] {
  if (
    !Number.isSafeInteger(total) ||
    total < 0 ||
    !weights.length ||
    weights.some((w) => !Number.isSafeInteger(w) || w < 0)
  )
    return fail("Allocation inputs must be nonnegative integers.");
  const sum = weights.reduce((value, w) => value + BigInt(w), 0n);
  if (sum === 0n) return fail("Enter at least one positive share.");
  const rows = weights.map((w, index) => {
    const product = BigInt(total) * BigInt(w);
    return { index, value: Number(product / sum), remainder: product % sum };
  });
  let leftover = total - rows.reduce((value, row) => value + row.value, 0);
  const order = [...rows].sort((a, b) =>
    a.remainder === b.remainder
      ? a.index - b.index
      : a.remainder > b.remainder
        ? -1
        : 1,
  );
  for (const row of order) {
    if (leftover-- <= 0) break;
    row.value++;
  }
  return rows.map((row) => row.value);
}
export function expenseAllocations(expense: Expense): Record<string, number> {
  ids(expense.participants, "Split");
  if (typeof expense.amount !== "number")
    fail("Expense amounts must be numeric.");
  const total = cents(expense.amount);
  if (!total) fail("Enter an amount greater than $0.00.");
  if (
    expense.split !== undefined &&
    (!expense.split ||
      typeof expense.split !== "object" ||
      Array.isArray(expense.split))
  )
    fail("Choose a valid split configuration.");
  const split: ExpenseSplit = expense.split || { method: "equal" };
  const people = expense.participants;
  let values: number[];
  if (split.method === "equal") {
    values = allocate(
      total,
      people.map(() => 1),
    );
  } else if (["unequal", "percentage", "shares"].includes(split.method)) {
    if (
      !split.values ||
      typeof split.values !== "object" ||
      Array.isArray(split.values) ||
      Object.keys(split.values).length !== people.length ||
      Object.keys(split.values).some((id) => !people.includes(id)) ||
      people.some((id) => !Object.hasOwn(split.values!, id))
    )
      fail(
        "Enter a split value for every selected participant and no one else.",
      );
    if (people.some((id) => typeof split.values![id] !== "number"))
      fail("Split values must be numeric.");
    const weights = people.map((id) =>
      split.method === "unequal"
        ? cents(split.values![id], "Exact share")
        : decimalUnits(
            split.values![id],
            split.method === "percentage" ? 2 : 4,
            split.method === "percentage" ? "Percentage" : "Shares",
            split.method === "percentage" ? 100 : 1_000_000,
          ),
    );
    if (split.method === "unequal") {
      if (weights.reduce((a, b) => a + b, 0) !== total)
        fail("Exact amounts must add up to the expense total.");
      values = weights;
    } else {
      if (
        split.method === "percentage" &&
        weights.reduce((a, b) => a + b, 0) !== 10000
      )
        fail("Percentages must add up to exactly 100%.");
      values = allocate(total, weights);
    }
  } else if (split.method === "items") {
    if (
      !Array.isArray(split.items) ||
      !split.items.length ||
      split.items.length > 100
    )
      fail("Add between 1 and 100 bill items.");
    const map = Object.fromEntries(people.map((id) => [id, 0]));
    const itemIds = new Set<string>();
    let subtotal = 0;
    for (const item of split.items!) {
      if (
        !item ||
        typeof item.id !== "string" ||
        !item.id ||
        itemIds.has(item.id) ||
        typeof item.name !== "string" ||
        !item.name.trim() ||
        item.name.length > 80
      )
        fail("Give every item a name and a unique ID.");
      itemIds.add(item.id);
      ids(item.participants, "Item split");
      if (item.participants.some((id) => !people.includes(id)))
        fail("Assign items only to the selected expense participants.");
      if (typeof item.amount !== "number")
        fail("Item amounts must be numeric.");
      const cost = cents(item.amount, "Item amount");
      if (!cost) fail("Each item must cost at least $0.01.");
      subtotal += cost;
      const shares = allocate(
        cost,
        item.participants.map(() => 1),
      );
      item.participants.forEach((id, i) => {
        map[id] += shares[i];
      });
    }
    if (
      (split.tax !== undefined && typeof split.tax !== "number") ||
      (split.tip !== undefined && typeof split.tip !== "number")
    )
      fail("Tax and tip must be numeric.");
    const extras = cents(split.tax ?? 0, "Tax") + cents(split.tip ?? 0, "Tip");
    if (subtotal + extras !== total)
      fail("Items, tax and tip must add up to the expense total.");
    const additions = allocate(
      extras,
      people.map((id) => map[id]),
    );
    values = people.map((id, i) => map[id] + additions[i]);
  } else return fail("Choose a supported split method.");
  if (values.reduce((a, b) => a + b, 0) !== total)
    return fail("The split does not balance.");
  return Object.fromEntries(people.map((id, i) => [id, values[i]]));
}
export function payerAllocations(e: Expense): Record<string, number> {
  const total = cents(e.amount);
  if (!total) fail("Enter an amount greater than $0.00.");
  if (e.payers === undefined) {
    if (typeof e.paidBy !== "string" || !e.paidBy.trim())
      fail("Choose a payer.");
    return { [e.paidBy]: total };
  }
  if (!Array.isArray(e.payers) || !e.payers.length)
    return fail("Choose at least one payer.");
  if (e.payers.some((p) => !p || typeof p.memberId !== "string"))
    fail("Choose valid payers.");
  const keys = e.payers.map((p) => p.memberId);
  ids(keys, "Payers");
  if (e.paidBy !== keys[0])
    fail("The primary payer must match the first payment.");
  const values = e.payers.map((p) => {
    if (typeof p.amount !== "number")
      fail("Payer contributions must be numeric.");
    const value = cents(p.amount, "Paid amount");
    if (!value) fail("Each payer must contribute at least $0.01.");
    return value;
  });
  if (values.reduce((a, b) => a + b, 0) !== total)
    fail("Payer contributions must add up to the expense total.");
  return Object.fromEntries(keys.map((id, i) => [id, values[i]]));
}
export const payerIds = (e: Expense) =>
  e.payers ? e.payers.map((p) => p.memberId) : [e.paidBy];
export function validateReceipts(receipts: Expense["receipts"]) {
  if (receipts === undefined) return;
  if (!Array.isArray(receipts) || receipts.length > 3)
    fail("Attach at most 3 receipts.");
  const seen = new Set<string>();
  for (const receipt of receipts) {
    if (
      !receipt ||
      typeof receipt.id !== "string" ||
      !receipt.id ||
      seen.has(receipt.id) ||
      typeof receipt.name !== "string" ||
      !receipt.name.trim() ||
      receipt.name.length > 160 ||
      !["image/jpeg", "image/png", "image/webp", "application/pdf"].includes(
        receipt.type,
      ) ||
      !Number.isInteger(receipt.size) ||
      receipt.size <= 0 ||
      receipt.size > 2 * 1024 * 1024 ||
      typeof receipt.dataUrl !== "string" ||
      receipt.dataUrl.length > 2_800_000 ||
      !receipt.dataUrl.startsWith(`data:${receipt.type};base64,`) ||
      !/^data:[a-z]+\/[a-z]+;base64,[A-Za-z0-9+/]*={0,2}$/.test(receipt.dataUrl)
    )
      fail("Choose valid local image or PDF receipts, up to 2 MB each.");
    const encoded = receipt.dataUrl.split(",")[1];
    const bytes =
      (encoded.length * 3) / 4 -
      (encoded.endsWith("==") ? 2 : encoded.endsWith("=") ? 1 : 0);
    if (encoded.length % 4 !== 0 || bytes !== receipt.size)
      fail("Receipt data does not match its size.");
    seen.add(receipt.id);
  }
}
export function validateRecurrence(e: Expense) {
  const r = e.recurring;
  if (!r) return;
  if (
    !["daily", "weekly", "monthly", "yearly"].includes(r.frequency) ||
    !Number.isInteger(r.interval) ||
    r.interval < 1 ||
    r.interval > 12 ||
    !validDate(r.anchorDate) ||
    !validDate(r.nextDate) ||
    r.nextDate <= e.date ||
    r.anchorDate > r.nextDate ||
    (r.endDate !== undefined &&
      (!validDate(r.endDate) || r.endDate < e.date)) ||
    (r.paused !== undefined && typeof r.paused !== "boolean")
  )
    fail(
      "Choose a valid recurrence interval, next date after this expense, and optional end date.",
    );
}
export function validateExpense(e: Expense, group?: Group) {
  if (
    !e ||
    typeof e.id !== "string" ||
    !e.id ||
    e.id.length > 200 ||
    typeof e.groupId !== "string" ||
    !e.groupId ||
    typeof e.title !== "string" ||
    !e.title.trim() ||
    e.title.length > 90 ||
    typeof e.paidBy !== "string" ||
    !e.paidBy ||
    !categories.includes(e.category) ||
    !validDate(e.date)
  )
    fail("Enter a description, valid category, group and date (0001–9999).");
  if (
    e.notes !== undefined &&
    (typeof e.notes !== "string" || e.notes.length > 2000)
  )
    fail("Keep notes under 2,001 characters.");
  if (
    e.sourceReceiptId !== undefined &&
    (typeof e.sourceReceiptId !== "string" ||
      !e.sourceReceiptId ||
      e.sourceReceiptId.length > 300)
  )
    fail("Invalid source receipt ID.");
  expenseAllocations(e);
  payerAllocations(e);
  validateReceipts(e.receipts);
  validateRecurrence(e);
  if (
    group &&
    [...e.participants, ...payerIds(e)].some(
      (id) => !group.members.includes(id),
    )
  )
    fail("Choose valid group members for this expense.");
  if (
    (e.recurringSourceId !== undefined &&
      (typeof e.recurringSourceId !== "string" ||
        !e.recurringSourceId ||
        e.recurringSourceId === e.id)) ||
    (e.recurringOccurrence === undefined) !==
      (e.recurringSourceId === undefined) ||
    (e.recurringOccurrence !== undefined &&
      (!validDate(e.recurringOccurrence) || !e.recurringSourceId))
  )
    fail("Invalid recurring expense reference.");
}

export function validateRecurringIdentities(expenses: Expense[]) {
  const seen = new Set<string>();
  for (const e of expenses) {
    if (!e.recurringSourceId) continue;
    const key = JSON.stringify([e.recurringSourceId, e.recurringOccurrence]);
    if (seen.has(key)) fail("This recurring occurrence is already recorded.");
    seen.add(key);
  }
}
