import { it, expect } from "vitest";
import { parseBackup, serializeBackup, mergeBackup } from "./backup";
import { legacyFixture } from "../test/legacyFixture";
import { emptyWorkspace } from "./workspace";
it("round trips the whole legacy workspace including settlements", () => {
  expect(parseBackup(serializeBackup(legacyFixture))).toEqual(legacyFixture);
});
it("merges new records and keeps current records with matching IDs", () => {
  const current = {
    ...legacyFixture,
    profile: { name: "River", createdAt: "2027-01-01" },
    expenses: [{ ...legacyFixture.expenses[0], amount: 30 }],
  };
  const incoming = {
    ...legacyFixture,
    profile: { name: "Other", createdAt: "2026-01-01" },
    expenses: [
      ...legacyFixture.expenses,
      { ...legacyFixture.expenses[0], id: "new", amount: 5 },
    ],
  };
  const merged = mergeBackup(current, incoming);
  expect(merged.profile).toEqual(current.profile);
  expect(merged.expenses).toHaveLength(2);
  expect(merged.expenses[0].amount).toBe(30);
  expect(mergeBackup(merged, incoming)).toEqual(merged);
});
it("rejects malformed, unsupported, and financially invalid backups", () => {
  expect(() => parseBackup("{")).toThrow();
  expect(() =>
    parseBackup(JSON.stringify({ version: 2, workspace: emptyWorkspace() })),
  ).toThrow("version");
  expect(() =>
    parseBackup(
      serializeBackup({
        ...legacyFixture,
        expenses: [{ ...legacyFixture.expenses[0], amount: -5 }],
      }),
    ),
  ).toThrow("invalid expense");
  expect(() =>
    parseBackup(
      serializeBackup({
        ...legacyFixture,
        expenses: [
          { ...legacyFixture.expenses[0], participants: ["Missing person"] },
        ],
      }),
    ),
  ).toThrow("invalid expense");
});
