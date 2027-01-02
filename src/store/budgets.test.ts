import { beforeEach, afterEach, it, expect, vi } from "vitest";
import { createWorkspaceStore } from "./useStore";
import * as db from "../lib/db";
import { legacyFixture } from "../test/legacyFixture";
import { parseBackup, serializeBackup } from "../lib/backup";
beforeEach(async () => {
  await db.writeData(legacyFixture);
});
afterEach(() => vi.restoreAllMocks());
it("persists category budgets, preserves historical records and validates backups", async () => {
  const store = createWorkspaceStore();
  await store.getState().init();
  await store.getState().updateGroup("saved-group", {
    budget: {
      amount: 100,
      period: "monthly",
      categoryLimits: { Home: 30, Other: 20 },
    },
  });
  await store.getState().updateGroup("saved-group", { name: "Renamed group" });
  const saved = (await db.readData())!;
  expect(saved.groups[0].budget?.categoryLimits).toEqual({
    Home: 30,
    Other: 20,
  });
  expect(saved.expenses).toEqual(legacyFixture.expenses);
  expect(saved.settlements).toEqual(legacyFixture.settlements);
  expect(parseBackup(serializeBackup(saved))).toEqual(saved);
  saved.groups[0].budget!.categoryLimits = { Other: 101 };
  expect(() => parseBackup(serializeBackup(saved))).toThrow("fit within");
});
it("never commits invalid or failed budgets and prevents editing archived groups", async () => {
  const store = createWorkspaceStore();
  await store.getState().init();
  await expect(
    store.getState().updateGroup("saved-group", {
      budget: {
        amount: 10,
        period: "monthly",
        categoryLimits: { Other: 11 },
      },
    }),
  ).rejects.toThrow("fit within");
  expect((await db.readData())!.groups[0].budget).toBeUndefined();
  vi.spyOn(db, "updateData").mockRejectedValueOnce(new Error("Quota exceeded"));
  await expect(
    store.getState().updateGroup("saved-group", {
      budget: { amount: 10, period: "monthly" },
    }),
  ).rejects.toThrow("Quota exceeded");
  expect(store.getState().groups[0].budget).toBeUndefined();
  await store.getState().archiveGroup("saved-group", true);
  await expect(
    store
      .getState()
      .updateGroup("saved-group", { budget: { amount: 10, period: "total" } }),
  ).rejects.toThrow("Restore");
});
