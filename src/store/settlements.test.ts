import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { createWorkspaceStore } from "./useStore";
import * as db from "../lib/db";
import { legacyFixture } from "../test/legacyFixture";
const payment = {
  id: "first",
  requestId: "request",
  groupId: "saved-group",
  from: "Sarah",
  to: "You",
  amount: 2,
  date: "2027-01-01",
  method: "cash" as const,
};
beforeEach(async () => {
  await db.writeData(legacyFixture);
});
afterEach(() => vi.restoreAllMocks());
it("atomically rejects duplicate confirmations across tabs", async () => {
  const a = createWorkspaceStore(),
    b = createWorkspaceStore();
  await Promise.all([a.getState().init(), b.getState().init()]);
  const result = await Promise.allSettled([
    a.getState().settle(payment),
    b.getState().settle(payment),
  ]);
  expect(result.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
  expect((await db.readData())!.settlements).toHaveLength(2);
});
it("atomically rejects a stale partial confirmation and refreshes persisted balances", async () => {
  const a = createWorkspaceStore(),
    b = createWorkspaceStore();
  await Promise.all([a.getState().init(), b.getState().init()]);
  await a.getState().settle(payment, { fromCents: -600, toCents: 1200 });
  await expect(
    b
      .getState()
      .settle(
        { ...payment, id: "second", requestId: "second" },
        { fromCents: -600, toCents: 1200 },
      ),
  ).rejects.toThrow("balance has changed");
  await b.getState().refresh();
  expect(b.getState().settlements).toEqual((await db.readData())!.settlements);
});
it("preserves in-memory and persisted history when settlement storage fails", async () => {
  const store = createWorkspaceStore();
  await store.getState().init();
  vi.spyOn(db, "updateData").mockRejectedValueOnce(new Error("Quota exceeded"));
  await expect(store.getState().settle(payment)).rejects.toThrow(
    "Quota exceeded",
  );
  expect(store.getState().settlements).toEqual(legacyFixture.settlements);
  expect((await db.readData())!.settlements).toEqual(legacyFixture.settlements);
});
