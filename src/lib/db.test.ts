import { it, expect } from "vitest";
import { readData, writeData } from "./db";
import { legacyFixture } from "../test/legacyFixture";
it("persists groups, expenses and settlements in IndexedDB", async () => {
  await writeData(legacyFixture);
  expect(await readData()).toEqual(legacyFixture);
});
