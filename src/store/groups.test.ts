import { beforeEach, it, expect } from "vitest";
import { createWorkspaceStore } from "./useStore";
import { readData, writeData } from "../lib/db";
import { legacyFixture } from "../test/legacyFixture";
import { activeMembers, memberName } from "../lib/groups";
import { balances } from "../lib/finance";
beforeEach(async () => {
  await writeData({
    ...legacyFixture,
    profile: { name: "River", createdAt: "2027-01-01" },
  });
});
async function load() {
  const store = createWorkspaceStore();
  await store.getState().init();
  return store.getState();
}
it("edits categories, details, covers and budgets without changing existing financial records", async () => {
  const s = await load();
  await s.updateGroup("saved-group", {
    name: "Our home",
    description: "A shared space",
    category: "roommates",
    budget: { amount: 500, period: "monthly" },
    coverImage: "data:image/png;base64,aGVsbG8=",
  });
  const saved = (await readData())!;
  expect(saved.groups[0]).toMatchObject({
    name: "Our home",
    category: "roommates",
    budget: { amount: 500, period: "monthly" },
  });
  expect(saved.expenses).toEqual(legacyFixture.expenses);
  expect(saved.settlements).toEqual(legacyFixture.settlements);
});
it("renames a local member profile while retaining references and balances", async () => {
  const s = await load();
  await s.saveMember("saved-group", "Sarah", {
    name: "Taylor",
    email: "taylor@example.test",
    note: "Local note",
  });
  const saved = (await readData())!;
  expect(memberName(saved.groups[0], "Sarah")).toBe("Taylor");
  expect(saved.expenses[0].participants).toContain("Sarah");
  expect(saved.expenses).toEqual(legacyFixture.expenses);
  expect(balances(saved, "saved-group").Sarah).toBe(-6);
});
it("blocks removal with unpaid balances and prevents removing yourself", async () => {
  const s = await load();
  await expect(s.removeMember("saved-group", "Sarah")).rejects.toThrow(
    "outstanding balance",
  );
  await expect(s.removeMember("saved-group", "You")).rejects.toThrow(
    "yourself",
  );
  expect((await readData())!.groups[0].memberProfiles).toBeUndefined();
});
it("removes and restores a settled member without deleting or duplicating history", async () => {
  const s = await load();
  await s.removeMember("saved-group", "Alex");
  let saved = (await readData())!;
  expect(activeMembers(saved.groups[0])).not.toContain("Alex");
  expect(saved.groups[0].members).toContain("Alex");
  expect(saved.expenses).toEqual(legacyFixture.expenses);
  await s.restoreMember("saved-group", "Alex");
  saved = (await readData())!;
  expect(activeMembers(saved.groups[0])).toContain("Alex");
  expect(saved.groups[0].members.filter((id) => id === "Alex")).toHaveLength(1);
  expect(saved.settlements).toEqual(legacyFixture.settlements);
});
it("blocks edits and deletion that recreate debt for a removed member", async () => {
  const s = await load();
  await s.removeMember("saved-group", "Alex");
  await expect(
    s.saveExpense({ ...legacyFixture.expenses[0], amount: 48 }),
  ).rejects.toThrow("removed member");
  await expect(s.deleteExpense("saved-expense")).rejects.toThrow(
    "removed member",
  );
  await expect(
    s.saveExpense({ ...legacyFixture.expenses[0], id: "new" }),
  ).rejects.toThrow("Restore removed members");
  expect((await readData())!.expenses).toEqual(legacyFixture.expenses);
});
it("archives and restores groups, locks edits, and allows settling old balances", async () => {
  const s = await load();
  await s.archiveGroup("saved-group", true);
  await expect(
    s.updateGroup("saved-group", { name: "Changed" }),
  ).rejects.toThrow("Restore this group");
  await expect(
    s.saveMember("saved-group", undefined, { name: "New" }),
  ).rejects.toThrow("Restore this group");
  await expect(
    s.saveExpense({ ...legacyFixture.expenses[0], id: "new" }),
  ).rejects.toThrow("Restore this group");
  await expect(s.deleteExpense("saved-expense")).rejects.toThrow(
    "Restore this group",
  );
  await s.settle({
    id: "payment",
    groupId: "saved-group",
    from: "Sarah",
    to: "You",
    amount: 6,
    date: "2027-01-01",
  });
  await s.archiveGroup("saved-group", false);
  const saved = (await readData())!;
  expect(saved.groups[0].archivedAt).toBeUndefined();
  expect(saved.expenses).toEqual(legacyFixture.expenses);
  expect(saved.settlements).toHaveLength(2);
});
it("adds stable member keys and rejects duplicate display names and invalid budgets", async () => {
  const s = await load();
  await s.saveMember("saved-group", undefined, { name: "Morgan" });
  const g = (await readData())!.groups[0];
  const key = g.members.at(-1)!;
  expect(key).toMatch(/^member:/);
  expect(memberName(g, key)).toBe("Morgan");
  await expect(
    s.saveMember("saved-group", undefined, { name: "morgan" }),
  ).rejects.toThrow("already uses");
  await expect(
    s.updateGroup("saved-group", { budget: { amount: -1, period: "total" } }),
  ).rejects.toThrow("budget");
});
it("rechecks removal after another tab creates an outstanding balance", async () => {
  const first = await load(),
    second = await load();
  await second.saveExpense({
    ...legacyFixture.expenses[0],
    id: "new",
    paidBy: "You",
    participants: ["You", "Alex"],
    amount: 10,
  });
  await expect(first.removeMember("saved-group", "Alex")).rejects.toThrow(
    "outstanding balance",
  );
  expect(
    (await readData())!.groups[0].memberProfiles?.Alex?.removedAt,
  ).toBeUndefined();
});

it("stores your own group-specific profile without overriding your workspace name", async () => {
  const s = await load();
  await s.saveMember("saved-group", "You", {
    name: "Different",
    email: "river@example.test",
    note: "Local note",
  });
  const data = (await readData())!;
  expect(data.profile!.name).toBe("River");
  expect(data.groups[0].memberProfiles!.You.name).toBe("River");
  expect(data.groups[0].memberProfiles!.You.email).toBe("river@example.test");
  expect(data.expenses).toEqual(legacyFixture.expenses);
});

it("allows nonfinancial corrections to history involving a removed member", async () => {
  const s = await load();
  await s.removeMember("saved-group", "Alex");
  await s.saveExpense({
    ...legacyFixture.expenses[0],
    title: "Corrected description",
  });
  const saved = (await readData())!;
  expect(saved.expenses[0].title).toBe("Corrected description");
  expect(saved.expenses[0].participants).toEqual(
    legacyFixture.expenses[0].participants,
  );
  expect(balances(saved, "saved-group").Alex).toBe(0);
});
