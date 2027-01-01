import { it, expect } from "vitest";
import { makeGroup, initials, validateProfile } from "./workspace";
it("normalizes members, includes you exactly once, and rejects incomplete groups", () => {
  expect(
    makeGroup(" Our home ", "River, You, Alex, alex, Sarah", "🏡", 0, "River")
      .members,
  ).toEqual(["You", "Alex", "Sarah"]);
  expect(() => makeGroup("Home", "you", "🏡", 0)).toThrow("other person");
  expect(() => makeGroup("  ", "Alex", "🏡", 0)).toThrow("group name");
});
it("personalizes names without assuming a fixed identity", () => {
  expect(initials("River Lee")).toBe("RL");
  expect(initials("  Élodie  ")).toBe("É");
  expect(validateProfile(" River   Lee ")).toBe("River Lee");
  expect(() => validateProfile("   ")).toThrow("your name");
});
