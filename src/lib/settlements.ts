import type {
  AppData,
  Group,
  Profile,
  Settlement,
  SettlementSnapshot,
  PaymentMethod,
} from "../types";
import { decimalUnits, validDate } from "./expense-engine";
import { ledgerBalancesCents } from "./debt-network";
import { memberName } from "./groups";
import { today, money } from "./utils";
export const paymentMethods: { value: PaymentMethod; label: string }[] = [
  { value: "cash", label: "Cash" },
  { value: "bank", label: "Bank transfer" },
  { value: "upi", label: "UPI" },
  { value: "card", label: "Card" },
  { value: "paypal", label: "PayPal" },
  { value: "other", label: "Other" },
];
export const paymentMethodLabel = (method?: PaymentMethod) =>
  paymentMethods.find((m) => m.value === method)?.label || "Not recorded";
export const paymentCents = (amount: number) =>
  decimalUnits(amount, 2, "Payment amount", 1_000_000_000_000);
const timestamp = (value: unknown) =>
  typeof value === "string" &&
  /^\d{4}-\d{2}-\d{2}T/.test(value) &&
  !Number.isNaN(Date.parse(value));
export function validateSettlement(s: Settlement, group?: Group) {
  if (
    !s ||
    typeof s.id !== "string" ||
    !s.id.trim() ||
    s.id.length > 200 ||
    typeof s.groupId !== "string" ||
    !s.groupId ||
    typeof s.from !== "string" ||
    typeof s.to !== "string" ||
    !s.from ||
    !s.to ||
    s.from === s.to ||
    typeof s.amount !== "number" ||
    paymentCents(s.amount) <= 0 ||
    !validDate(s.date)
  )
    throw new Error(
      "Choose distinct group members, a positive payment amount, and a valid date.",
    );
  if (
    group &&
    (!group.members.includes(s.from) || !group.members.includes(s.to))
  )
    throw new Error("Choose members from the same group.");
  if (
    s.method !== undefined &&
    !paymentMethods.some((m) => m.value === s.method)
  )
    throw new Error("Choose a supported payment method.");
  if (
    s.reference !== undefined &&
    (typeof s.reference !== "string" ||
      !s.reference.trim() ||
      s.reference.length > 120)
  )
    throw new Error("Keep payment references between 1 and 120 characters.");
  if (
    s.note !== undefined &&
    (typeof s.note !== "string" || s.note.length > 1000)
  )
    throw new Error("Keep payment notes under 1,001 characters.");
  if (
    s.requestId !== undefined &&
    (typeof s.requestId !== "string" ||
      !s.requestId ||
      s.requestId.length > 200)
  )
    throw new Error("Invalid payment confirmation ID.");
  if (s.recordedAt !== undefined && !timestamp(s.recordedAt))
    throw new Error("Invalid payment recording date.");
  if ((s.balanceBefore === undefined) !== (s.balanceAfter === undefined))
    throw new Error("Payment balance snapshots must be paired.");
  if (s.balanceBefore !== undefined && s.balanceAfter !== undefined) {
    if (
      !s.balanceBefore ||
      !s.balanceAfter ||
      typeof s.balanceBefore !== "object" ||
      typeof s.balanceAfter !== "object" ||
      Array.isArray(s.balanceBefore) ||
      Array.isArray(s.balanceAfter)
    )
      throw new Error("Invalid payment balance snapshots.");
    const a = s.balanceBefore,
      b = s.balanceAfter,
      amount = paymentCents(s.amount);
    if (
      ![a.fromCents, a.toCents, b.fromCents, b.toCents].every(
        Number.isSafeInteger,
      ) ||
      a.fromCents >= 0 ||
      a.toCents <= 0 ||
      b.fromCents !== a.fromCents + amount ||
      b.toCents !== a.toCents - amount ||
      b.fromCents > 0 ||
      b.toCents < 0
    )
      throw new Error("Payment balance snapshots are inconsistent.");
  }
}
export function validateSettlementHistory(
  settlements: Settlement[],
  groups: Group[],
) {
  const ids = new Set<string>(),
    requests = new Set<string>(),
    references = new Set<string>();
  for (const s of settlements) {
    validateSettlement(
      s,
      groups.find((g) => g.id === s.groupId),
    );
    if (!groups.some((g) => g.id === s.groupId))
      throw new Error("The payment group could not be found.");
    if (ids.has(s.id) || (s.requestId && requests.has(s.requestId)))
      throw new Error("This payment is already recorded.");
    ids.add(s.id);
    if (s.requestId) requests.add(s.requestId);
    if (s.reference) {
      const key = JSON.stringify([
        s.groupId,
        s.method || "",
        s.reference.trim().toLocaleLowerCase(),
      ]);
      if (references.has(key))
        throw new Error(
          "This payment reference is already recorded in the group.",
        );
      references.add(key);
    }
  }
}
export function paymentLimit(
  data: AppData,
  groupId: string,
  from: string,
  to: string,
) {
  const net = ledgerBalancesCents(data, groupId);
  return {
    fromCents: net[from] || 0,
    toCents: net[to] || 0,
    maxCents: Math.max(0, Math.min(-(net[from] || 0), net[to] || 0)),
  };
}
export function recordSettlement(
  data: AppData,
  input: Settlement,
  expected?: SettlementSnapshot,
): AppData {
  const group = data.groups.find((g) => g.id === input.groupId);
  if (!group) throw new Error("This group could not be found.");
  const s = {
    ...input,
    reference: input.reference?.trim() || undefined,
    note: input.note?.trim() || undefined,
    balanceBefore: undefined,
    balanceAfter: undefined,
    recordedAt: undefined,
  };
  validateSettlement(s, group);
  if (s.date > today())
    throw new Error(
      "Record a payment only after it has been made. Choose today or an earlier date.",
    );
  validateSettlementHistory([...data.settlements, s], data.groups);
  const limit = paymentLimit(data, s.groupId, s.from, s.to),
    amount = paymentCents(s.amount);
  if (
    expected &&
    (!Number.isSafeInteger(expected.fromCents) ||
      !Number.isSafeInteger(expected.toCents) ||
      expected.fromCents !== limit.fromCents ||
      expected.toCents !== limit.toCents)
  )
    throw new Error(
      "This balance has changed. Refresh and review the payment again.",
    );
  if (amount > limit.maxCents || limit.fromCents >= 0 || limit.toCents <= 0)
    throw new Error(
      "This balance has changed or this payment exceeds the outstanding balance. Refresh and review it again.",
    );
  const before = { fromCents: limit.fromCents, toCents: limit.toCents },
    after = {
      fromCents: limit.fromCents + amount,
      toCents: limit.toCents - amount,
    };
  const payment: Settlement = {
    ...s,
    recordedAt: new Date().toISOString(),
    balanceBefore: before,
    balanceAfter: after,
  };
  validateSettlement(payment, group);
  const result = { ...data, settlements: [payment, ...data.settlements] };
  const netBefore = ledgerBalancesCents(data, s.groupId),
    netAfter = ledgerBalancesCents(result, s.groupId);
  for (const id of new Set([
    ...Object.keys(netBefore),
    ...Object.keys(netAfter),
  ])) {
    const delta = id === s.from ? amount : id === s.to ? -amount : 0;
    if ((netAfter[id] || 0) !== (netBefore[id] || 0) + delta)
      throw new Error("This payment would create inconsistent balances.");
  }
  return result;
}
export function settlementSummary(data: AppData) {
  let owed = 0,
    owing = 0;
  for (const group of data.groups) {
    const value = ledgerBalancesCents(data, group.id).You || 0;
    owed += Math.max(0, value);
    owing += Math.max(0, -value);
  }
  const yours = data.settlements.filter(
    (s) => s.from === "You" || s.to === "You",
  );
  return {
    owedCents: owed,
    owingCents: owing,
    recordedCount: yours.length,
    paidCents: yours
      .filter((s) => s.from === "You")
      .reduce((sum, s) => sum + paymentCents(s.amount), 0),
    receivedCents: yours
      .filter((s) => s.to === "You")
      .reduce((sum, s) => sum + paymentCents(s.amount), 0),
  };
}
const escape = (text: string) =>
  text.replace(
    /[&<>"']/g,
    (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        char
      ]!,
  );
export function settlementReceipt(
  s: Settlement,
  group: Group,
  profile?: Profile,
) {
  validateSettlement(s, group);
  const rows = [
    ["Receipt ID", s.id],
    ["Group", group.name],
    ["Paid by", memberName(group, s.from, profile)],
    ["Paid to", memberName(group, s.to, profile)],
    ["Amount (USD)", money(s.amount)],
    ["Payment date", s.date],
    ["Method", paymentMethodLabel(s.method)],
    ["Reference", s.reference || "Not recorded"],
    ["Notes", s.note || "None"],
    [
      "Recorded on this device",
      s.recordedAt || "Not recorded in this older entry",
    ],
  ];
  if (s.balanceAfter) {
    rows.push(
      [
        "Payer’s remaining amount owed",
        money(Math.max(0, -s.balanceAfter.fromCents) / 100),
      ],
      [
        "Recipient’s remaining amount owed to them",
        money(Math.max(0, s.balanceAfter.toCents) / 100),
      ],
    );
  }
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>SplitSmart settlement receipt</title><style>body{font-family:system-ui,sans-serif;max-width:650px;margin:50px auto;padding:25px;color:#29372e}h1{font-size:30px;letter-spacing:-1px}p{color:#68755e;line-height:1.8;font-size:13px}dl{margin:30px 0}dl>div{display:grid;grid-template-columns:1fr 1.6fr;border-top:1px solid #e5e9df;padding:14px 0;gap:25px}dt{font-size:12px;color:#68755e}dd{margin:0;font-size:13px;white-space:pre-wrap;overflow-wrap:anywhere}.badge{display:inline-block;background:#eaf1e1;padding:7px 11px;border-radius:5px;font-size:11px}@media print{body{margin:0;padding:15px}dl>div{break-inside:avoid}}</style></head><body><span class="badge">LOCAL LEDGER RECORD</span><h1>SplitSmart settlement receipt</h1><p>A record of an external payment entered in your workspace.</p><dl>${rows.map(([key, value]) => `<div><dt>${escape(key)}</dt><dd>${escape(value)}</dd></div>`).join("")}</dl><p>No money was processed or transferred by SplitSmart. This personal ledger receipt is not a bank confirmation. You can print this page or save it as PDF using your browser.</p></body></html>`;
}
