import {
  saveLibraryReceipt,
  receiptExpense,
  receiptEntries,
} from "../lib/receipt-library";
import { recordSettlement } from "../lib/settlements";
import {
  validateExpense,
  validateRecurringIdentities,
  payerIds,
} from "../lib/expense-engine";
import { nextRecurringDate, recurringComplete } from "../lib/recurrence";
import { today } from "../lib/utils";
import {
  activeMembers,
  assertRemovedMembersSettled,
  requireGroup,
  validateGroupDetails,
  validateMember,
  memberName,
  memberProfile,
} from "../lib/groups";
import { balances } from "../lib/finance";
import { mergeBackup } from "../lib/backup";
import { create } from "zustand";
import type {
  AppData,
  Expense,
  Group,
  Settlement,
  SettlementSnapshot,
  Profile,
  MemberProfile,
  StoredReceipt,
} from "../types";
import {
  emptyWorkspace,
  validateProfile,
  validateWorkspace,
} from "../lib/workspace";
import { readData, updateData } from "../lib/db";
export interface State extends AppData {
  saveReceipt: (record: StoredReceipt) => Promise<void>;
  deleteReceipt: (id: string) => Promise<void>;
  convertReceipt: (
    id: string,
    options: Parameters<typeof receiptExpense>[2],
  ) => Promise<void>;
  importBackup: (data: AppData) => Promise<void>;
  ready: boolean;
  loadError: boolean;
  error: string;
  init: () => Promise<void>;
  saveProfile: (name: string) => Promise<void>;
  completeOnboarding: (name: string, group?: Group) => Promise<void>;
  saveExpense: (expense: Expense) => Promise<void>;
  deleteExpense: (id: string) => Promise<void>;
  postRecurring: (
    id: string,
    expectedDate: string,
    skip?: boolean,
  ) => Promise<void>;
  pauseRecurring: (id: string, paused: boolean) => Promise<void>;
  addGroup: (group: Group) => Promise<void>;
  updateGroup: (
    id: string,
    patch: Partial<
      Pick<
        Group,
        | "name"
        | "description"
        | "emoji"
        | "color"
        | "category"
        | "customCategory"
        | "coverImage"
        | "budget"
      >
    >,
  ) => Promise<void>;
  archiveGroup: (id: string, archived: boolean) => Promise<void>;
  saveMember: (
    groupId: string,
    id: string | undefined,
    profile: MemberProfile,
  ) => Promise<void>;
  removeMember: (groupId: string, id: string) => Promise<void>;
  restoreMember: (groupId: string, id: string) => Promise<void>;
  settle: (
    settlement: Settlement,
    expected?: SettlementSnapshot,
  ) => Promise<void>;
  refresh: () => Promise<void>;
}
// A factory keeps initialization and write queues isolated in tests and future workspaces.
export function createWorkspaceStore() {
  let queue = Promise.resolve();
  let initialization: Promise<void> | undefined;
  return create<State>((set, get) => {
    const data = (): AppData => ({
      profile: get().profile,
      groups: get().groups,
      expenses: get().expenses,
      settlements: get().settlements,
      ...(get().receiptLibrary !== undefined
        ? { receiptLibrary: get().receiptLibrary }
        : {}),
    });
    const persist = (update: (current: AppData) => AppData) => {
      const task = queue.then(async () => {
        if (!get().ready || get().loadError)
          throw new Error("Workspace is not ready");
        const next = await updateData(update, data());
        set({ ...next, error: "" });
      });
      queue = task.catch(() => {});
      return task.catch((cause: unknown) => {
        const message =
          cause instanceof Error && cause.message !== "Workspace is not ready"
            ? cause.message
            : "Your changes could not be saved. Please try again.";
        set({ error: message });
        throw new Error(message);
      });
    };
    return {
      ...emptyWorkspace(),
      receiptLibrary: undefined,
      ready: false,
      loadError: false,
      error: "",
      init: () => {
        if (initialization) return initialization;
        if (get().ready && !get().loadError) return Promise.resolve();
        set({ ready: false, error: "", loadError: false });
        initialization = (async () => {
          try {
            const saved = await readData();
            if (saved) validateWorkspace(saved);
            set({
              ...emptyWorkspace(),
              profile: undefined,
              receiptLibrary: undefined,
              ...saved,
              ready: true,
              loadError: false,
            });
          } catch {
            set({
              ready: true,
              loadError: true,
              error:
                "We couldn’t open your saved workspace. Check browser storage permissions, then retry. Your saved data has not been replaced.",
            });
          } finally {
            initialization = undefined;
          }
        })();
        return initialization;
      },
      saveReceipt: (record) =>
        persist((current) => saveLibraryReceipt(current, record)),
      deleteReceipt: (id) =>
        persist((current) => {
          if (
            receiptEntries(current).find((e) => e.record.id === id)?.expenseIds
              .length
          )
            throw new Error(
              "This receipt is attached to an expense. Its history must be preserved.",
            );
          return {
            ...current,
            receiptLibrary: (current.receiptLibrary || []).filter(
              (r) => r.id !== id,
            ),
          };
        }),
      convertReceipt: (id, options) =>
        persist((current) => {
          const expense = receiptExpense(current, id, options);
          const next = { ...current, expenses: [expense, ...current.expenses] };
          assertRemovedMembersSettled(next, expense.groupId);
          return next;
        }),
      importBackup: (incoming) =>
        persist((current) => mergeBackup(current, incoming)),
      saveProfile: (name) =>
        persist((current) => ({
          ...current,
          profile: {
            name: validateProfile(name),
            createdAt: current.profile?.createdAt || new Date().toISOString(),
          },
        })),
      completeOnboarding: (name, group) =>
        persist((current) => {
          const profile: Profile = {
            name: validateProfile(name),
            createdAt: current.profile?.createdAt || new Date().toISOString(),
          };
          return {
            ...current,
            profile,
            groups: group ? [...current.groups, group] : current.groups,
          };
        }),
      saveExpense: (e) =>
        persist((current) => {
          const g = requireGroup(current, e.groupId);
          validateExpense(e, g);
          const previous = current.expenses.find((x) => x.id === e.id);
          if (previous) {
            requireGroup(current, previous.groupId);
          }
          if (
            !g.members.includes(e.paidBy) ||
            !e.participants.length ||
            e.participants.some((id) => !g.members.includes(id)) ||
            new Set(e.participants).size !== e.participants.length
          )
            throw new Error("Choose valid group members for this expense.");
          const inactive = [...payerIds(e), ...e.participants].filter(
            (id) => !activeMembers(g).includes(id),
          );
          if (
            inactive.some(
              (id) =>
                !previous ||
                previous.groupId !== g.id ||
                ![...payerIds(previous), ...previous.participants].includes(id),
            )
          )
            throw new Error(
              "Restore removed members before including them in new expenses.",
            );
          const next = {
            ...current,
            expenses: [e, ...current.expenses.filter((x) => x.id !== e.id)],
          };
          validateRecurringIdentities(next.expenses);
          assertRemovedMembersSettled(next, g.id);
          if (previous && previous.groupId !== g.id)
            assertRemovedMembersSettled(next, previous.groupId);
          return next;
        }),
      pauseRecurring: (id, paused) =>
        persist((current) => {
          const e = current.expenses.find((e) => e.id === id);
          if (!e?.recurring) throw new Error("Recurring expense not found.");
          requireGroup(current, e.groupId);
          return {
            ...current,
            expenses: current.expenses.map((x) =>
              x.id === id
                ? { ...x, recurring: { ...e.recurring!, paused } }
                : x,
            ),
          };
        }),
      postRecurring: (id, expectedDate, skip = false) =>
        persist((current) => {
          const template = current.expenses.find((e) => e.id === id);
          if (!template?.recurring)
            throw new Error("Recurring expense not found.");
          const r = template.recurring;
          const group = requireGroup(current, template.groupId);
          if (
            r.paused ||
            recurringComplete(template) ||
            r.nextDate !== expectedDate ||
            r.nextDate > today()
          )
            throw new Error(
              "This occurrence is not due or has changed. Refresh and review it again.",
            );
          const nextDate = nextRecurringDate(r);
          let expenses = current.expenses.map((e) =>
            e.id === id ? { ...e, recurring: { ...r, nextDate } } : e,
          );
          if (!skip) {
            if (
              expenses.some(
                (e) =>
                  e.recurringSourceId === id &&
                  e.recurringOccurrence === r.nextDate,
              )
            )
              throw new Error(
                "This occurrence is already recorded. Skip it to advance the schedule.",
              );
            const entry = {
              ...structuredClone(template),
              id: crypto.randomUUID(),
              date: r.nextDate,
              recurring: undefined,
              receipts: undefined,
              recurringSourceId: id,
              recurringOccurrence: r.nextDate,
            };
            validateExpense(entry, group);
            if (
              [...entry.participants, ...payerIds(entry)].some(
                (key) => !activeMembers(group).includes(key),
              )
            )
              throw new Error(
                "Restore removed members or edit the recurring expense before recording another occurrence.",
              );
            expenses = [entry, ...expenses];
          }
          return { ...current, expenses };
        }),
      deleteExpense: (id) =>
        persist((current) => {
          const old = current.expenses.find((e) => e.id === id);
          if (!old) return current;
          requireGroup(current, old.groupId);
          const next = {
            ...current,
            expenses: current.expenses.filter((e) => e.id !== id),
          };
          assertRemovedMembersSettled(next, old.groupId);
          return next;
        }),
      addGroup: (g) =>
        persist((current) => {
          validateGroupDetails(g);
          return { ...current, groups: [...current.groups, g] };
        }),
      updateGroup: (id, patch) =>
        persist((current) => {
          const g = requireGroup(current, id);
          const updated = {
            ...g,
            ...patch,
            name: (patch.name ?? g.name).trim(),
          };
          validateGroupDetails(updated);
          return {
            ...current,
            groups: current.groups.map((group) =>
              group.id === id ? updated : group,
            ),
          };
        }),
      archiveGroup: (id, archived) =>
        persist((current) => {
          const g = requireGroup(current, id, false);
          return {
            ...current,
            groups: current.groups.map((group) =>
              group.id === g.id
                ? {
                    ...group,
                    archivedAt: archived ? new Date().toISOString() : undefined,
                  }
                : group,
            ),
          };
        }),
      saveMember: (groupId, id, input) =>
        persist((current) => {
          const g = requireGroup(current, groupId);
          if (id && !g.members.includes(id))
            throw new Error("This member could not be found.");
          if (!id && activeMembers(g).length >= 30)
            throw new Error("A group can have up to 30 active members.");
          const detail = validateMember(
            id === "You"
              ? { ...input, name: memberName(g, "You", current.profile) }
              : input,
          );
          if (
            id !== "You" &&
            g.members.some(
              (key) =>
                key !== id &&
                memberName(g, key, current.profile).toLocaleLowerCase() ===
                  detail.name.toLocaleLowerCase(),
            )
          )
            throw new Error(
              "A member already uses this name. Edit or restore their existing profile.",
            );
          const key = id || `member:${crypto.randomUUID()}`;
          const updated = {
            ...g,
            members: id ? g.members : [...g.members, key],
            memberProfiles: {
              ...g.memberProfiles,
              [key]: {
                ...detail,
                removedAt: memberProfile(g, key)?.removedAt,
              },
            },
          };
          return {
            ...current,
            groups: current.groups.map((group) =>
              group.id === groupId ? updated : group,
            ),
          };
        }),
      removeMember: (groupId, id) =>
        persist((current) => {
          const g = requireGroup(current, groupId);
          if (id === "You")
            throw new Error("You cannot remove yourself from your workspace.");
          if (!g.members.includes(id))
            throw new Error("This member could not be found.");
          if (Math.round((balances(current, groupId)[id] || 0) * 100) !== 0)
            throw new Error(
              "Settle this member’s outstanding balance before removing them.",
            );
          const updated = {
            ...g,
            memberProfiles: {
              ...g.memberProfiles,
              [id]: {
                name: memberName(g, id, current.profile),
                ...memberProfile(g, id),
                removedAt: new Date().toISOString(),
              },
            },
          };
          return {
            ...current,
            groups: current.groups.map((group) =>
              group.id === groupId ? updated : group,
            ),
          };
        }),
      restoreMember: (groupId, id) =>
        persist((current) => {
          const g = requireGroup(current, groupId);
          if (!g.members.includes(id))
            throw new Error("This member could not be found.");
          if (activeMembers(g).length >= 30)
            throw new Error("A group can have up to 30 active members.");
          const updated = {
            ...g,
            memberProfiles: {
              ...g.memberProfiles,
              [id]: {
                name: memberName(g, id, current.profile),
                ...memberProfile(g, id),
                removedAt: undefined,
              },
            },
          };
          return {
            ...current,
            groups: current.groups.map((group) =>
              group.id === groupId ? updated : group,
            ),
          };
        }),
      refresh: () => {
        const task = queue.then(async () => {
          const saved = await readData();
          if (saved) {
            validateWorkspace(saved);
            set({
              ...emptyWorkspace(),
              profile: undefined,
              receiptLibrary: undefined,
              ...saved,
              error: "",
            });
          }
        });
        queue = task.catch(() => {});
        return task.catch(() => {
          throw new Error(
            "Could not refresh balances. Check browser storage and try again.",
          );
        });
      },
      settle: (s, expected) =>
        persist((current) => recordSettlement(current, s, expected)),
    };
  });
}
export const useStore = createWorkspaceStore();
