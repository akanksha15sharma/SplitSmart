import { it, expect } from "vitest";
import { readData, writeData } from "./db";
import { seed } from "./seed";
it("persists groups, expenses and settlements in IndexedDB", async () => {
  await writeData(seed);
  expect(await readData()).toEqual(seed);
});
