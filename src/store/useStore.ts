import { create } from "zustand";
import type { AppData, Expense, Group, Settlement } from "../types";
import { seed } from "../lib/seed";
import { readData, writeData } from "../lib/db";
interface State extends AppData {
  ready: boolean;
  error: string;
  init: () => Promise<void>;
  saveExpense: (expense: Expense) => Promise<void>;
  deleteExpense: (id: string) => Promise<void>;
  addGroup: (group: Group) => Promise<void>;
  settle: (settlement: Settlement) => Promise<void>;
}
let queue = Promise.resolve();
let initialization: Promise<void> | undefined;
export const useStore = create<State>((set, get) => {
  const data = (): AppData => ({
    groups: get().groups,
    expenses: get().expenses,
    settlements: get().settlements,
  });
  // Read the latest state inside the queue so overlapping writes cannot overwrite each other.
  const persist = (update: (current: AppData) => AppData) => {
    const task = queue.then(async () => {
      const next = update(data());
      await writeData(next);
      set({ ...next, error: "" });
    });
    queue = task.catch(() => {});
    return task.catch(() => {
      set({
        error:
          "Your changes could not be saved. Check browser storage and try again.",
      });
      throw new Error("Storage unavailable");
    });
  };
  return {
    ...seed,
    ready: false,
    error: "",
    init: () =>
      initialization ??
      (initialization = (async () => {
        try {
          const saved = await readData();
          if (!saved) await writeData(seed);
          set({ ...saved, ready: true });
        } catch {
          set({
            ready: true,
            error:
              "Local storage is unavailable. Your changes cannot be saved.",
          });
        }
      })()),
    saveExpense: (e) =>
      persist((current) => ({
        ...current,
        expenses: [e, ...current.expenses.filter((x) => x.id !== e.id)],
      })),
    deleteExpense: (id) =>
      persist((current) => ({
        ...current,
        expenses: current.expenses.filter((e) => e.id !== id),
      })),
    addGroup: (g) =>
      persist((current) => ({ ...current, groups: [...current.groups, g] })),
    settle: (s) =>
      persist((current) => ({
        ...current,
        settlements: [s, ...current.settlements],
      })),
  };
});
