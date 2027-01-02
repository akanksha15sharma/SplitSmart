import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { createWorkspaceStore } from "./useStore";
import * as db from "../lib/db";
import { legacyFixture } from "../test/legacyFixture";
import { receiptFixture } from "../test/receiptFixture";
const options = {
  groupId: "saved-group",
  paidBy: "You",
  participants: ["You", "Alex"],
  items: false,
  assignments: {},
};
beforeEach(async () => {
  await db.writeData(legacyFixture);
});
afterEach(() => vi.restoreAllMocks());
it("preserves receipt library through unrelated writes, refresh, backup merge and hydration", async () => {
  const store = createWorkspaceStore();
  await store.getState().init();
  await store.getState().saveReceipt(receiptFixture);
  await store.getState().saveProfile("River");
  await store.getState().importBackup(legacyFixture);
  await store.getState().refresh();
  expect(store.getState().receiptLibrary).toHaveLength(1);
  expect((await db.readData())!.expenses).toEqual(legacyFixture.expenses);
  const second = createWorkspaceStore();
  await second.getState().init();
  expect(second.getState().receiptLibrary).toEqual(
    store.getState().receiptLibrary,
  );
});
it("rejects exact duplicate imports and double conversion across independently loaded tabs atomically", async () => {
  const a = createWorkspaceStore(),
    b = createWorkspaceStore();
  await Promise.all([a.getState().init(), b.getState().init()]);
  const saves = await Promise.allSettled([
    a.getState().saveReceipt(receiptFixture),
    b.getState().saveReceipt({ ...receiptFixture, id: "other" }),
  ]);
  expect(saves.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
  const conversions = await Promise.allSettled([
    a.getState().convertReceipt(receiptFixture.id, options),
    b.getState().convertReceipt(receiptFixture.id, options),
  ]);
  expect(conversions.map((r) => r.status).sort()).toEqual([
    "fulfilled",
    "rejected",
  ]);
  expect((await db.readData())!.expenses).toHaveLength(2);
  expect((await db.readData())!.settlements).toEqual(legacyFixture.settlements);
});
it("blocks stale receipt confirmations and deletion of linked records", async () => {
  const store = createWorkspaceStore();
  await store.getState().init();
  await store.getState().saveReceipt(receiptFixture);
  await expect(
    store.getState().convertReceipt(receiptFixture.id, {
      ...options,
      expectedUpdatedAt: "old",
    }),
  ).rejects.toThrow("changed");
  await store.getState().convertReceipt(receiptFixture.id, options);
  await expect(
    store.getState().deleteReceipt(receiptFixture.id),
  ).rejects.toThrow("attached");
  expect((await db.readData())!.receiptLibrary).toHaveLength(1);
});
it("never advances memory or financial state after a failed receipt save or conversion", async () => {
  const store = createWorkspaceStore();
  await store.getState().init();
  vi.spyOn(db, "updateData").mockRejectedValueOnce(new Error("Quota exceeded"));
  await expect(store.getState().saveReceipt(receiptFixture)).rejects.toThrow(
    "Quota",
  );
  expect(store.getState().receiptLibrary).toBeUndefined();
  await store.getState().saveReceipt(receiptFixture);
  vi.spyOn(db, "updateData").mockRejectedValueOnce(new Error("Storage full"));
  await expect(
    store.getState().convertReceipt(receiptFixture.id, options),
  ).rejects.toThrow("Storage full");
  expect(store.getState().expenses).toEqual(legacyFixture.expenses);
  expect((await db.readData())!.expenses).toEqual(legacyFixture.expenses);
});
it("deletes only an unlinked receipt without changing existing history", async () => {
  const store = createWorkspaceStore();
  await store.getState().init();
  await store.getState().saveReceipt(receiptFixture);
  await store.getState().deleteReceipt(receiptFixture.id);
  expect((await db.readData())!.receiptLibrary).toEqual([]);
  expect(store.getState().expenses).toEqual(legacyFixture.expenses);
});
