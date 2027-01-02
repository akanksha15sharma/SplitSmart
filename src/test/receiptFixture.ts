import type { StoredReceipt } from "../types";
export const receiptText =
  "CORNER CAFE\n2026-12-01\nCoffee 4.00\nSandwich 6.00\nSubtotal 10.00\nTax 1.00\nDiscount -2.00\nGrand Total 9.00\nCash 10.00\nChange 1.00";
export const receiptFixture: StoredReceipt = {
  id: "scan-one",
  createdAt: "2027-01-01T10:00:00.000Z",
  updatedAt: "2027-01-01T10:00:00.000Z",
  original: {
    id: "image-one",
    name: "receipt.png",
    type: "image/png",
    dataUrl: "data:image/png;base64,aGVsbG8=",
    size: 5,
  },
  rawText: receiptText,
  confidence: 92,
  details: {
    merchant: "CORNER CAFE",
    date: "2026-12-01",
    total: "9.00",
    tax: "1.00",
    discount: "2.00",
    tip: "0",
    items: [
      { id: "coffee", name: "Coffee", amount: "4.00" },
      { id: "sandwich", name: "Sandwich", amount: "6.00" },
    ],
    warnings: [],
  },
};
