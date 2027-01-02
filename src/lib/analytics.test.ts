import { expect, it } from "vitest";
import { legacyFixture } from "../test/legacyFixture";
import {
  spendingAnalytics,
  periodRange,
  previousRange,
  shiftDate,
  sumCents,
  spendingChange,
} from "./analytics";
import { analyticsCSV } from "./analytics-export";
import type { AppData } from "../types";
const filter = {
  start: "2026-01-01",
  end: "2026-12-31",
  view: "group" as const,
};
it("derives exact group and personal allocations without counting settlements", () => {
  const before = JSON.stringify(legacyFixture),
    a = spendingAnalytics(legacyFixture, filter);
  expect(a.totalCents).toBe(2400);
  expect(a.personalCents).toBe(600);
  expect(a.averageCents).toBe(2400);
  expect(a.members.find((m) => m.id === "Alex")).toMatchObject({
    paidCents: 0,
    shareCents: 600,
  });
  expect(a.series).toHaveLength(12);
  expect(a.series[11].cents).toBe(2400);
  expect(
    spendingAnalytics(legacyFixture, { ...filter, view: "personal" })
      .totalCents,
  ).toBe(600);
  expect(JSON.stringify(legacyFixture)).toBe(before);
});
it("reconciles custom shares, multiple payers and category totals to the cent", () => {
  const data: AppData = {
    ...legacyFixture,
    expenses: [
      {
        ...legacyFixture.expenses[0],
        amount: 10.01,
        participants: ["You", "Alex", "Sarah"],
        payers: [
          { memberId: "You", amount: 6 },
          { memberId: "Mike", amount: 4.01 },
        ],
        split: { method: "unequal", values: { You: 1.01, Alex: 3, Sarah: 6 } },
      },
    ],
  };
  const a = spendingAnalytics(data, filter);
  expect(a.totalCents).toBe(1001);
  expect(a.personalCents).toBe(101);
  expect(a.members.reduce((n, m) => n + m.paidCents, 0)).toBe(1001);
  expect(a.members.reduce((n, m) => n + m.shareCents, 0)).toBe(1001);
  expect(a.categories[0].cents).toBe(1001);
});
it("keeps same named members separate across groups and includes archived histories", () => {
  const data = structuredClone(legacyFixture);
  data.groups.push({
    ...data.groups[0],
    id: "other",
    archivedAt: "2027-01-01",
  });
  data.expenses.push({ ...data.expenses[0], id: "other", groupId: "other" });
  const a = spendingAnalytics(data, filter);
  expect(a.members.filter((m) => m.id === "Alex")).toHaveLength(2);
  expect(a.totalCents).toBe(4800);
  expect(
    spendingAnalytics(data, { ...filter, groupId: "other" }).totalCents,
  ).toBe(2400);
});
it("filters inclusive dates and excludes expenses with no personal share", () => {
  const data = {
    ...legacyFixture,
    expenses: [
      legacyFixture.expenses[0],
      { ...legacyFixture.expenses[0], id: "outside", date: "2025-12-31" },
      {
        ...legacyFixture.expenses[0],
        id: "not-yours",
        participants: ["Alex"],
        date: "2026-12-01",
      },
    ],
  };
  const a = spendingAnalytics(data, {
    start: "2026-12-01",
    end: "2026-12-01",
    view: "personal",
  });
  expect(a.count).toBe(1);
  expect(a.totalCents).toBe(600);
  expect(a.groupCents).toBe(4800);
});
it("uses complete calendar comparisons and leap-safe date arithmetic", () => {
  expect(periodRange("month", "2024-02-29", [])).toEqual({
    start: "2024-02-01",
    end: "2024-02-29",
  });
  expect(periodRange("month", "2027-02-20", []).end).toBe("2027-02-28");
  expect(shiftDate("2024-02-29", -12)).toBe("2023-02-28");
  expect(shiftDate("2027-01-31", 1)).toBe("2027-02-28");
  expect(previousRange("2027-01-01", "2027-01-31", "month")).toEqual({
    start: "2026-12-01",
    end: "2026-12-31",
  });
  expect(previousRange("2024-01-01", "2024-12-31", "year")).toEqual({
    start: "2023-01-01",
    end: "2023-12-31",
  });
  expect(previousRange("2027-01-10", "2027-01-12", "custom")).toEqual({
    start: "2027-01-07",
    end: "2027-01-09",
  });
  expect(previousRange("0001-01-01", "0001-01-31", "month")).toBeUndefined();
  expect(previousRange("2027-01-01", "2027-01-31", "all")).toBeUndefined();
  expect(periodRange("all", "2027-01-01", legacyFixture.expenses)).toEqual({
    start: "2026-12-01",
    end: "2026-12-01",
  });
});
it("provides annual series for long ranges and no fabricated comparisons", () => {
  const a = spendingAnalytics(legacyFixture, {
    ...filter,
    start: "2020-01-01",
    end: "2027-12-31",
  });
  expect(a.monthly).toBe(false);
  expect(a.series).toHaveLength(8);
  expect(a.series[6].cents).toBe(2400);
  expect(spendingChange(100, 0)).toBeUndefined();
  expect(spendingChange(200, 100)).toBe(100);
  expect(spendingChange(0, 100)).toBe(-100);
});
it.each([
  { start: "2027-02-30" },
  { start: "2027-01-01", end: "2026-01-01" },
  { end: "" },
])("rejects invalid range %j", (patch) => {
  expect(() =>
    spendingAnalytics(legacyFixture, { ...filter, ...patch }),
  ).toThrow();
});
it("guards precision overflow and exports actual filtered report rows safely", () => {
  expect(() => sumCents([Number.MAX_SAFE_INTEGER, 1])).toThrow();
  const data = structuredClone(legacyFixture);
  data.expenses[0].title = '=HYPERLINK("bad")';
  data.groups[0].name = "Group, with comma";
  const report = analyticsCSV(data, filter);
  expect(report).toContain('"\'=HYPERLINK(""bad"")"');
  expect(report).toContain('"Group, with comma"');
  expect(report).toContain('"24.00"');
  expect(report).toContain('"6.00"');
  expect(report).toContain("Settlements are excluded");
  expect(
    analyticsCSV(data, { ...filter, start: "2027-01-01", end: "2027-01-31" }),
  ).not.toContain("HYPERLINK");
});
