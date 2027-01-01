import { personLabel } from "../../lib/workspace";
import { categories } from "./constants";
import { useState } from "react";
import { useStore } from "../../store/useStore";
import { Button } from "../../components/ui/button";
import { today } from "../../lib/utils";
import type { Expense, Category } from "../../types";

export function ExpenseForm({
  expense,
  onDone,
  initialGroup,
}: {
  expense?: Expense;
  onDone: () => void;
  initialGroup?: string;
}) {
  const { groups, profile, saveExpense, deleteExpense } = useStore();
  const [groupId, setGroup] = useState(
    expense?.groupId || initialGroup || groups[0]?.id || "",
  );
  const group = groups.find((g) => g.id === groupId);
  const [paidBy, setPaidBy] = useState(expense?.paidBy || "You");
  const [people, setPeople] = useState(
    expense?.participants || group?.members || [],
  );
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const amount = Number(f.get("amount"));
        const title = String(f.get("title")).trim();
        if (busy) return;
        if (!title) {
          setError("Enter a description for this expense.");
          return;
        }
        if (
          !group ||
          !people.length ||
          !Number.isFinite(amount) ||
          amount <= 0 ||
          amount > 1000000
        ) {
          setError(
            "Enter an amount up to $1,000,000 and select at least one participant.",
          );
          return;
        }
        setBusy(true);
        try {
          await saveExpense({
            id: expense?.id || crypto.randomUUID(),
            title,
            amount: Math.round(amount * 100) / 100,
            groupId,
            paidBy,
            participants: people,
            category: f.get("category") as Category,
            date: String(f.get("date")),
          });
          onDone();
        } catch {
          setError("Could not save. Please try again.");
        } finally {
          setBusy(false);
        }
      }}
      className="form-grid"
    >
      <label className="full">
        What was it for?
        <input
          name="title"
          placeholder="e.g. Dinner with the crew"
          defaultValue={expense?.title}
          required
          maxLength={90}
        />
      </label>
      <label>
        Amount (USD)
        <input
          name="amount"
          type="number"
          step="0.01"
          min="0.01"
          max="1000000"
          placeholder="0.00"
          defaultValue={expense?.amount}
          required
        />
      </label>
      <label>
        Date
        <input
          name="date"
          type="date"
          defaultValue={expense?.date || today()}
          required
        />
      </label>
      <label>
        Group
        <select
          value={groupId}
          onChange={(e) => {
            const g = groups.find((g) => g.id === e.target.value)!;
            setGroup(g.id);
            setPeople(g.members);
            setPaidBy("You");
          }}
        >
          {groups.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Category
        <select name="category" defaultValue={expense?.category || "Other"}>
          {categories.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </label>
      <label className="full">
        Paid by
        <select value={paidBy} onChange={(e) => setPaidBy(e.target.value)}>
          {group?.members.map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
      </label>
      <fieldset className="full">
        <legend>Split equally between</legend>
        <div className="people-checks">
          {group?.members.map((m) => (
            <label key={m}>
              <input
                type="checkbox"
                checked={people.includes(m)}
                onChange={(e) =>
                  setPeople(
                    e.target.checked
                      ? [...people, m]
                      : people.filter((p) => p !== m),
                  )
                }
              />
              {personLabel(m, profile)}
            </label>
          ))}
        </div>
      </fieldset>
      {error && (
        <p role="alert" className="form-error full">
          {error}
        </p>
      )}
      <div className="form-actions full">
        {expense && (
          <Button
            type="button"
            variant="ghost"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await deleteExpense(expense.id);
                onDone();
              } catch {
                setError("Could not delete. Please try again.");
              } finally {
                setBusy(false);
              }
            }}
          >
            Delete expense
          </Button>
        )}
        <Button type="submit" disabled={busy}>
          {busy ? "Saving…" : expense ? "Save changes" : "Add expense"}
        </Button>
      </div>
    </form>
  );
}
