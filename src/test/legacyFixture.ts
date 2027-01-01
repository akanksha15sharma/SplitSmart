import type { AppData } from "../types";
// Represents an existing v1 workspace without a profile. Never shipped as initial data.
export const legacyFixture: AppData = {
  groups: [
    {
      id: "saved-group",
      name: "Existing group",
      emoji: "🏡",
      color: "sage",
      members: ["You", "Alex", "Sarah", "Mike"],
      description: "",
    },
  ],
  expenses: [
    {
      id: "saved-expense",
      title: "Existing shared expense",
      amount: 24,
      groupId: "saved-group",
      paidBy: "You",
      participants: ["You", "Alex", "Sarah", "Mike"],
      category: "Other",
      date: "2026-12-01",
    },
  ],
  settlements: [
    {
      id: "saved-settlement",
      groupId: "saved-group",
      from: "Alex",
      to: "You",
      amount: 6,
      date: "2026-12-02",
    },
  ],
};
