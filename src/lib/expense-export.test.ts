import { it, expect } from "vitest";
import { expenseCSV } from "./expense-export";
import { legacyFixture } from "../test/legacyFixture";
it("exports payer contributions, exact shares, notes and receipt names without unsafe formula cells", () => {
  const expense = {
    ...legacyFixture.expenses[0],
    title: "=SUM(1,2)",
    amount: 10,
    participants: ["You", "Alex"],
    payers: [
      { memberId: "You", amount: 4 },
      { memberId: "Alex", amount: 6 },
    ],
    split: { method: "unequal" as const, values: { You: 3, Alex: 7 } },
    notes: 'Line one\nLine "two"',
  };
  const csv = expenseCSV({ ...legacyFixture, expenses: [expense] });
  expect(csv).toContain("Payer contributions (USD)");
  expect(csv).toContain("You: 4.00; Alex: 6.00");
  expect(csv).toContain("You: 3.00; Alex: 7.00");
  expect(csv).toContain('"\'=SUM(1,2)"');
  expect(csv).toContain('Line ""two""');
  expect(
    expenseCSV({ ...legacyFixture, expenses: [expense] }, "missing").split(
      "\r\n",
    ),
  ).toHaveLength(1);
});
