import { beforeEach, afterEach, it, expect, vi } from "vitest";
import { createWorkspaceStore } from "./useStore";
import * as db from "../lib/db";
import { emptyWorkspace } from "../lib/workspace";
import { legacyFixture } from "../test/legacyFixture";
beforeEach(async () => {
  await db.writeData(emptyWorkspace());
});
afterEach(() => vi.restoreAllMocks());
it("hydrates an empty database without inserting example records", async () => {
  vi.spyOn(db, "readData").mockResolvedValueOnce(undefined);
  const write = vi.spyOn(db, "writeData");
  const store = createWorkspaceStore();
  await store.getState().init();
  expect(store.getState().groups).toEqual([]);
  expect(store.getState().expenses).toEqual([]);
  expect(write).not.toHaveBeenCalled();
});
it("preserves old data while saving profile and queues overlapping writes", async () => {
  await db.writeData(legacyFixture);
  const store = createWorkspaceStore();
  await store.getState().init();
  await Promise.all([
    store.getState().saveProfile("  River   Lee  "),
    store.getState().addGroup({ ...legacyFixture.groups[0], id: "new" }),
  ]);
  const saved = (await db.readData())!;
  expect(saved.profile!.name).toBe("River Lee");
  expect(saved.groups).toHaveLength(2);
  expect(saved.expenses).toEqual(legacyFixture.expenses);
  expect(saved.settlements).toEqual(legacyFixture.settlements);
});
it("never commits in-memory changes when a storage write fails", async () => {
  const store = createWorkspaceStore();
  await store.getState().init();
  vi.spyOn(db, "updateData").mockRejectedValueOnce(new Error("Quota exceeded"));
  await expect(
    store.getState().completeOnboarding("River", legacyFixture.groups[0]),
  ).rejects.toThrow("Quota exceeded");
  expect(store.getState().profile).toBeUndefined();
  expect(store.getState().groups).toEqual([]);
});

it("preserves writes made by two independently loaded tabs", async () => {
  const first = createWorkspaceStore(),
    second = createWorkspaceStore();
  await Promise.all([first.getState().init(), second.getState().init()]);
  await Promise.all([
    first.getState().addGroup({ ...legacyFixture.groups[0], id: "tab-one" }),
    second.getState().addGroup({ ...legacyFixture.groups[0], id: "tab-two" }),
  ]);
  expect((await db.readData())!.groups.map((g) => g.id).sort()).toEqual([
    "tab-one",
    "tab-two",
  ]);
});

it("rejects a stale duplicate settlement from another tab", async () => {
  await db.writeData(legacyFixture);
  const first = createWorkspaceStore(),
    second = createWorkspaceStore();
  await Promise.all([first.getState().init(), second.getState().init()]);
  const settlement = {
    id: "new-payment",
    groupId: "saved-group",
    from: "Sarah",
    to: "You",
    amount: 6,
    date: "2027-01-01",
  };
  await first.getState().settle(settlement);
  await expect(
    second.getState().settle({ ...settlement, id: "duplicate" }),
  ).rejects.toThrow("balance has changed");
  expect((await db.readData())!.settlements).toHaveLength(2);
});
