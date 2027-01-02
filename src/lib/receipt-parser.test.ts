import { expect, it } from "vitest";
import {
  parseReceiptText,
  extractionTotals,
  validateExtraction,
} from "./receipt-parser";
import { receiptText, receiptFixture } from "../test/receiptFixture";
it("extracts actual merchant, date, total, line items, tax and discount while excluding tenders and subtotals", () => {
  const parsed = parseReceiptText(receiptText);
  expect(parsed).toMatchObject({
    merchant: "CORNER CAFE",
    date: "2026-12-01",
    total: "9.00",
    tax: "1",
    discount: "2",
    tip: "0",
  });
  expect(parsed.items.map((i) => [i.name, i.amount])).toEqual([
    ["Coffee", "4.00"],
    ["Sandwich", "6.00"],
  ]);
  expect(extractionTotals(parsed)).toMatchObject({
    items: 1000,
    tax: 100,
    discount: 200,
    calculated: 900,
    total: 900,
  });
});
it("handles thousands, alternate numeric date orders, service charges and missing fields without guessing totals", () => {
  const parsed = parseReceiptText(
    "SHOP\n02/03/2026\nFurniture 1,200.00\nService charge 10.00\nTotal $1,210.00",
    "dmy",
  );
  expect(parsed.date).toBe("2026-03-02");
  expect(parsed.total).toBe("1210.00");
  expect(parsed.tip).toBe("10");
  expect(parsed.warnings.join(" ")).toContain("ambiguous");
  expect(parseReceiptText("Shop\n31/12/2026\nTOTAL 5.00").date).toBe(
    "2026-12-31",
  );
  const missing = parseReceiptText("");
  expect(missing.total).toBe("");
  expect(missing.date).toBe("");
  expect(missing.items).toEqual([]);
  expect(missing.warnings.join(" ")).toContain("No reliable total");
});
it("never substitutes the highest item or cash amount for a missing printed total", () => {
  const p = parseReceiptText("MARKET\nItem 4.00\nCash 20.00\nChange 16.00");
  expect(p.total).toBe("");
  expect(p.items).toHaveLength(1);
});
it("warns on foreign currencies and invalid dates", () => {
  const p = parseReceiptText("STORE\n2026-02-30\nTotal €12.00");
  expect(p.date).toBe("");
  expect(p.warnings.join(" ")).toContain("converted USD");
  expect(p.total).toBe("12.00");
});
it("allows an incomplete library review but requires valid financial fields for conversion", () => {
  expect(() => validateExtraction(parseReceiptText(""))).not.toThrow();
  expect(() => validateExtraction(parseReceiptText(""), true)).toThrow();
  expect(() => validateExtraction(receiptFixture.details, true)).not.toThrow();
  for (const patch of [
    { total: "-1" },
    { tax: "NaN" },
    { discount: "1.001" },
    { date: "2026-02-30" },
    { items: [{ id: "x", name: "", amount: "1" }] },
    {
      items: [
        { id: "x", name: "A", amount: "1" },
        { id: "x", name: "B", amount: "1" },
      ],
    },
  ])
    expect(() =>
      validateExtraction({ ...receiptFixture.details, ...patch }),
    ).toThrow();
});
