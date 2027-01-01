import { activeMembers, memberLabel } from "../../lib/groups";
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
    expense?.groupId ||
      initialGroup ||
      groups.find((g) => !g.archivedAt)?.id ||
      "",
  );
  const group = groups.find((g) => g.id === groupId);
  const historical =
    expense?.groupId === groupId
      ? [expense.paidBy, ...expense.participants]
      : [];
  const available = group
    ? group.members.filter(
        (id) => activeMembers(group).includes(id) || historical.includes(id),
      )
    : [];
  const [paidBy, setPaidBy] = useState(expense?.paidBy || "You");
  const [people, setPeople] = useState(
    expense?.participants || (group ? activeMembers(group) : []),
  );
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  if (group?.archivedAt)
    return (
      <div className="archived-expense">
        <p className="archive-notice">
          This group is archived. Restore the group before changing its
          financial history.
        </p>
        <dl>
          <dt>Expense</dt>
          <dd>{expense?.title}</dd>
          <dt>Amount</dt>
          <dd>
            {expense?.amount.toLocaleString("en-US", {
              style: "currency",
              currency: "USD",
            })}
          </dd>
          <dt>Paid by</dt>
          <dd>{memberLabel(group, paidBy, profile)}</dd>
          <dt>Shared by</dt>
          <dd>
            {people.map((id) => memberLabel(group, id, profile)).join(", ")}
          </dd>
          <dt>Date</dt>
          <dd>{expense?.date}</dd>
          <dt>Category</dt>
          <dd>{expense?.category}</dd>
        </dl>
      </div>
    );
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
        } catch (cause) {
          setError(
            cause instanceof Error
              ? cause.message
              : "Could not save. Please try again.",
          );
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
            setPeople(activeMembers(g));
            setPaidBy("You");
          }}
        >
          {groups
            .filter((g) => !g.archivedAt)
            .map((g) => (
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
          {available.map((m) => (
            <option key={m} value={m}>
              {memberLabel(group, m, profile)}
            </option>
          ))}
        </select>
      </label>
      <fieldset className="full">
        <legend>Split equally between</legend>
        <div className="people-checks">
          {available.map((m) => (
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
              {memberLabel(group, m, profile)}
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
              } catch (cause) {
                setError(
                  cause instanceof Error
                    ? cause.message
                    : "Could not delete. Please try again.",
                );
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
