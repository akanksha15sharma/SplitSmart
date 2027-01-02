import { decimalUnits, validDate } from "./expense-engine";
export interface ReceiptExtraction {
  merchant: string;
  date: string;
  total: string;
  tax: string;
  discount: string;
  tip: string;
  items: { id: string; name: string; amount: string }[];
  warnings: string[];
}
const amountAtEnd =
  /(?:[$€£₹]\s*)?(-?\d[\d,]*[.,]\d{2})\s*(?:USD|EUR|GBP|INR)?\s*$/i;
function moneyText(raw: string) {
  const cleaned = raw.replace(/,/g, "");
  return /^-?\d+\.\d{2}$/.test(cleaned) ? cleaned : "";
}
export function parseReceiptText(
  text: string,
  order: "mdy" | "dmy" = "mdy",
): ReceiptExtraction {
  const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean),
    out: ReceiptExtraction = {
      merchant: "",
      date: "",
      total: "",
      tax: "0",
      discount: "0",
      tip: "0",
      items: [],
      warnings: [],
    };
  const totals: { amount: string; priority: number }[] = [],
    taxes: number[] = [],
    discounts: number[] = [],
    tips: number[] = [];
  for (const line of lines) {
    if (!out.date) {
      const iso = line.match(/\b(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b/),
        local = line.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})\b/);
      let date = "";
      if (iso)
        date = `${iso[1]}-${iso[2].padStart(2, "0")}-${iso[3].padStart(2, "0")}`;
      else if (local) {
        let month = order === "mdy" ? local[1] : local[2],
          day = order === "mdy" ? local[2] : local[1];
        if (Number(local[1]) > 12) {
          month = local[2];
          day = local[1];
        } else if (Number(local[2]) > 12) {
          month = local[1];
          day = local[2];
        } else if (local[1] !== local[2])
          out.warnings.push(
            "Numeric date order may be ambiguous. Verify the date against the image.",
          );
        date = `${local[3]}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
      }
      if (validDate(date)) out.date = date;
    }
    const match = line.match(amountAtEnd);
    if (!match) continue;
    const amount = moneyText(match[1]);
    if (!amount) continue;
    const n = Number(amount),
      label = line
        .slice(0, match.index)
        .replace(/[$€£₹]\s*$/, "")
        .trim();
    if (/\b(sub\s*total|subtotal)\b/i.test(label)) continue;
    if (
      /\b(grand\s*total|amount\s*due|balance\s*due|total\s*(?:due|paid)?)\b/i.test(
        label,
      ) &&
      !/\b(tax|saving|discount)\b/i.test(label)
    ) {
      if (n > 0)
        totals.push({
          amount,
          priority: /grand|amount due|balance due/i.test(label) ? 2 : 1,
        });
      continue;
    }
    if (/\b(tax|vat|gst|cgst|sgst)\b/i.test(label)) {
      if (n >= 0) taxes.push(n);
      continue;
    }
    if (/\b(discount|coupon|savings?)\b/i.test(label)) {
      discounts.push(Math.abs(n));
      continue;
    }
    if (/\b(tip|gratuity|service charge)\b/i.test(label)) {
      if (n >= 0) tips.push(n);
      continue;
    }
    if (
      /\b(cash|change|tender|card|credit|debit|payment|visa|mastercard|balance|rounding)\b/i.test(
        label,
      )
    )
      continue;
    if (label && /[a-z]/i.test(label) && n > 0)
      out.items.push({
        id: crypto.randomUUID(),
        name: label.slice(0, 80),
        amount,
      });
  }
  out.merchant = (
    lines
      .slice(0, 6)
      .find(
        (line) =>
          /[a-z]/i.test(line) &&
          !amountAtEnd.test(line) &&
          !/(receipt|invoice|tel|phone|date|www\.|https?:|\d{2}[:/-]\d{2})/i.test(
            line,
          ),
      ) || ""
  ).slice(0, 90);
  out.total = totals.sort((a, b) => b.priority - a.priority)[0]?.amount || "";
  const sum = (values: number[]) =>
    String(values.reduce((n, v) => n + Math.round(v * 100), 0) / 100);
  out.tax = sum(taxes);
  out.discount = sum(discounts);
  out.tip = sum(tips);
  if (out.items.length > 100) {
    out.items = out.items.slice(0, 100);
    out.warnings.push(
      "Only the first 100 item lines are included. Review the full OCR text and combine items if needed.",
    );
  }
  if (!out.total)
    out.warnings.push(
      "No reliable total found. Enter the amount printed on the receipt.",
    );
  if (!out.date)
    out.warnings.push("No supported date found. Enter the receipt date.");
  if (!out.items.length)
    out.warnings.push(
      "No item lines found. Add items manually for an item-wise split.",
    );
  if (/[€£₹]|\b(EUR|GBP|INR)\b/.test(text))
    out.warnings.push(
      "This workspace uses USD. Verify the currency and enter converted USD amounts manually if needed.",
    );
  out.warnings.push(
    "OCR can miss text and repeat tax or discount summaries. Check every amount against the image.",
  );
  return out;
}
export function extractionTotals(value: ReceiptExtraction) {
  const items = value.items.reduce(
      (sum, item) => sum + decimalUnits(item.amount, 2, "Item amount"),
      0,
    ),
    tax = decimalUnits(value.tax || "0", 2, "Tax"),
    discount = decimalUnits(value.discount || "0", 2, "Discount"),
    tip = decimalUnits(value.tip || "0", 2, "Tip");
  return {
    items,
    tax,
    discount,
    tip,
    calculated: items + tax + tip - discount,
    total: decimalUnits(value.total, 2, "Receipt total"),
  };
}
export function validateExtraction(value: ReceiptExtraction, complete = false) {
  if (
    !value ||
    typeof value.merchant !== "string" ||
    value.merchant.length > 90 ||
    typeof value.date !== "string" ||
    (value.date && !validDate(value.date)) ||
    typeof value.total !== "string" ||
    !Array.isArray(value.items) ||
    value.items.length > 100 ||
    !Array.isArray(value.warnings) ||
    value.warnings.some((w) => typeof w !== "string" || w.length > 500) ||
    value.warnings.length > 20
  )
    throw new Error("Invalid receipt details.");
  for (const field of ["total", "tax", "discount", "tip"] as const) {
    if (typeof value[field] !== "string")
      throw new Error("Invalid receipt amount.");
    if (value[field]) decimalUnits(value[field], 2, field);
  }
  const ids = new Set<string>();
  for (const item of value.items) {
    if (
      !item ||
      typeof item.id !== "string" ||
      !item.id ||
      ids.has(item.id) ||
      typeof item.name !== "string" ||
      !item.name.trim() ||
      item.name.length > 80 ||
      typeof item.amount !== "string" ||
      decimalUnits(item.amount, 2, "Item amount") <= 0
    )
      throw new Error("Give every item a name and positive amount.");
    ids.add(item.id);
  }
  if (
    complete &&
    (!value.merchant.trim() ||
      !validDate(value.date) ||
      !value.total ||
      decimalUnits(value.total, 2, "Receipt total") <= 0)
  )
    throw new Error(
      "Review the merchant, date and positive total before creating an expense.",
    );
}
