import { debts } from "../lib/finance";
import { mergeBackup } from "../lib/backup";
import { create } from "zustand";
import type { AppData, Expense, Group, Settlement, Profile } from "../types";
import {
  emptyWorkspace,
  validateProfile,
  validateWorkspace,
} from "../lib/workspace";
import { readData, updateData } from "../lib/db";
export interface State extends AppData {
  importBackup: (data: AppData) => Promise<void>;
  ready: boolean;
  loadError: boolean;
  error: string;
  init: () => Promise<void>;
  saveProfile: (name: string) => Promise<void>;
  completeOnboarding: (name: string, group?: Group) => Promise<void>;
  saveExpense: (expense: Expense) => Promise<void>;
  deleteExpense: (id: string) => Promise<void>;
  addGroup: (group: Group) => Promise<void>;
  settle: (settlement: Settlement) => Promise<void>;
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
          if (!current.groups.some((g) => g.id === e.groupId))
            throw new Error("Choose an existing group.");
          return {
            ...current,
            expenses: [e, ...current.expenses.filter((x) => x.id !== e.id)],
          };
        }),
      deleteExpense: (id) =>
        persist((current) => ({
          ...current,
          expenses: current.expenses.filter((e) => e.id !== id),
        })),
      addGroup: (g) =>
        persist((current) => ({ ...current, groups: [...current.groups, g] })),
      settle: (s) =>
        persist((current) => {
          const outstanding = debts(current, s.groupId).find(
            (debt) => debt.from === s.from && debt.to === s.to,
          );
          if (
            !outstanding ||
            Math.round(outstanding.amount * 100) !== Math.round(s.amount * 100)
          )
            throw new Error(
              "This balance has changed. Refresh your workspace before recording the payment.",
            );
          return { ...current, settlements: [s, ...current.settlements] };
        }),
    };
  });
}
export const useStore = createWorkspaceStore();
