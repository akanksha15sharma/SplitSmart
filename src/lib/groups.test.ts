import { it, expect, vi, afterEach } from "vitest";
import {
  groupAnalytics,
  groupCategoryLabel,
  memberName,
  activeMembers,
} from "./groups";
import { legacyFixture } from "../test/legacyFixture";
import { parseBackup, serializeBackup } from "./backup";
import { balances } from "./finance";
afterEach(() => vi.useRealTimers());
it("calculates group budgets, monthly totals, categories, and contributions from actual expenses", () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2027-01-15T12:00:00Z"));
  const group = {
    ...legacyFixture.groups[0],
    category: "trip" as const,
    budget: { amount: 20, period: "monthly" as const },
  };
  const data = {
    ...legacyFixture,
    groups: [group],
    expenses: [
      legacyFixture.expenses[0],
      {
        ...legacyFixture.expenses[0],
        id: "jan",
        date: "2027-01-10",
        amount: 30,
        category: "Travel" as const,
      },
    ],
  };
  const a = groupAnalytics(data, group);
  expect(a.totalCents).toBe(5400);
  expect(a.spentCents).toBe(3000);
  expect(a.budgetPercent).toBe(150);
  expect(a.months.at(-1)!.cents).toBe(3000);
  expect(a.byCategory[0]).toEqual(["Travel", 3000]);
  expect(a.memberStats.find((x) => x.id === "You")!.paidCents).toBe(5400);
  expect(groupCategoryLabel(group)).toBe("Trips");
});
it("reads legacy groups with no new metadata and safely handles unusual member keys", () => {
  expect(groupCategoryLabel(legacyFixture.groups[0])).toBe("Custom");
  expect(activeMembers(legacyFixture.groups[0])).toEqual(
    legacyFixture.groups[0].members,
  );
  expect(
    memberName(
      { ...legacyFixture.groups[0], memberProfiles: {} },
      "constructor",
    ),
  ).toBe("constructor");
  const e = {
    ...legacyFixture.expenses[0],
    paidBy: "__proto__",
    participants: ["__proto__", "constructor"],
  };
  expect(
    balances(
      { ...legacyFixture, expenses: [e], settlements: [] },
      "saved-group",
    ),
  ).toEqual({ ["__proto__"]: 12, constructor: -12 });
});
it("backs up new metadata and rejects remote image references", () => {
  const group = {
    ...legacyFixture.groups[0],
    category: "family" as const,
    coverImage: "data:image/png;base64,aGVsbG8=",
    budget: { amount: 500, period: "total" as const },
    archivedAt: "2027-01-01T00:00:00Z",
    memberProfiles: {
      Alex: {
        name: "Alexander",
        removedAt: "2027-01-01T00:00:00Z",
        avatar: "data:image/png;base64,aGVsbG8=",
      },
    },
  };
  const data = { ...legacyFixture, groups: [group] };
  expect(parseBackup(serializeBackup(data))).toEqual(data);
  expect(() =>
    parseBackup(
      serializeBackup({
        ...data,
        groups: [{ ...group, coverImage: "https://example.test/image.jpg" }],
      }),
    ),
  ).toThrow("local cover");
  expect(() =>
    parseBackup(
      serializeBackup({
        ...data,
        groups: [
          {
            ...group,
            memberProfiles: {
              Alex: { name: "Alex", avatar: "https://example.test/avatar.png" },
            },
          },
        ],
      }),
    ),
  ).toThrow("local profile");
});
