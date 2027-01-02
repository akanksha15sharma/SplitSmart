import { validateLibrary } from "./receipt-library";
import type { AppData, Group, Profile } from "../types";
export const emptyWorkspace = (): AppData => ({
  groups: [],
  expenses: [],
  settlements: [],
});
export function initials(name: string) {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => Array.from(part)[0])
      .join("")
      .toLocaleUpperCase() || "Y"
  );
}
export const personLabel = (person: string, profile?: Profile) =>
  person === "You" ? (profile ? `${profile.name} (you)` : "You") : person;
export function makeGroup(
  name: string,
  membersInput: string,
  emoji: string,
  index: number,
  ownName = "",
): Group {
  const nameValue = name.trim();
  if (!nameValue || nameValue.length > 50)
    throw new Error("Enter a group name between 1 and 50 characters.");
  const members = ["You"];
  const seen = new Set(
    ["you", ownName.trim().toLocaleLowerCase()].filter(Boolean),
  );
  for (const entry of membersInput.split(",")) {
    const member = entry.trim();
    if (!member) continue;
    if (member.length > 40)
      throw new Error("Keep each member’s name under 41 characters.");
    const key = member.toLocaleLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      members.push(member);
    }
  }
  if (members.length < 2)
    throw new Error("Add at least one other person, separated by commas.");
  if (members.length > 30)
    throw new Error("A group can have up to 30 people, including you.");
  return {
    id: crypto.randomUUID(),
    name: nameValue,
    emoji,
    color: ["sage", "peach", "lavender"][index % 3],
    members,
    description: "",
    category: "custom",
  };
}
export function validateProfile(name: string) {
  const value = name.trim().replace(/\s+/g, " ");
  if (!value || value.length > 60)
    throw new Error("Enter your name using 1 to 60 characters.");
  return value;
}
// Only validate the envelope. Never silently discard or replace saved records.
export function validateWorkspace(value: unknown): asserts value is AppData {
  if (!value || typeof value !== "object")
    throw new Error("Unrecognized workspace data");
  const data = value as AppData;
  validateLibrary(data.receiptLibrary);
  if (
    data.profile !== undefined &&
    (!data.profile ||
      typeof data.profile.name !== "string" ||
      !data.profile.name.trim() ||
      typeof data.profile.createdAt !== "string")
  )
    throw new Error("Unrecognized workspace profile");
  if (
    !Array.isArray(data.groups) ||
    !Array.isArray(data.expenses) ||
    !Array.isArray(data.settlements)
  )
    throw new Error("Unrecognized workspace data");
}
