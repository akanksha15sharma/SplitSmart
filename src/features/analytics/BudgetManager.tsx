import { useState } from "react";
import { useStore } from "../../store/useStore";
import { budgetSnapshot } from "../../lib/budgets";
import { money, today } from "../../lib/utils";
import { categories } from "../expenses/constants";
import { Button } from "../../components/ui/button";
import { Dialog } from "../../components/ui/dialog";
import type { Group, GroupBudget, Category } from "../../types";
function BudgetEditor({
  group,
  onDone,
  onBusy,
}: {
  group: Group;
  onDone: () => void;
  onBusy: (v: boolean) => void;
}) {
  const store = useStore(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [remove, setRemove] = useState(false);
  const save = async (budget: GroupBudget | undefined) => {
    setBusy(true);
    onBusy(true);
    setError("");
    try {
      await store.updateGroup(group.id, { budget });
      onDone();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      onBusy(false);
    }
  };
  return (
    <form
      className="form-grid"
      onSubmit={(e) => {
        e.preventDefault();
        if (busy) return;
        const form = new FormData(e.currentTarget),
          limits: Partial<Record<Category, number>> = {};
        for (const c of categories) {
          const raw = String(form.get(c) || "");
          if (raw.trim()) limits[c] = Number(raw);
        }
        void save({
          amount: Number(form.get("amount")),
          period: form.get("period") as GroupBudget["period"],
          categoryLimits: limits,
        });
      }}
    >
      <p className="form-hint full">
        Limits apply to total group expenses. Category limits share the overall
        budget; unassigned money remains available for any category.
      </p>
      <label>
        Overall limit (USD)
        <input
          name="amount"
          type="number"
          min="0.01"
          max="1000000"
          step="0.01"
          required
          defaultValue={group.budget?.amount}
        />
      </label>
      <label>
        Budget period
        <select name="period" defaultValue={group.budget?.period || "monthly"}>
          <option value="monthly">Monthly · calendar month</option>
          <option value="total">Entire group · all time</option>
        </select>
      </label>
      <h3 className="full">Category limits</h3>
      <p className="form-hint full">
        Leave a category blank to track it without an individual limit.
      </p>
      {categories.map((c) => (
        <label key={c}>
          {c} limit (USD)
          <input
            name={c}
            type="number"
            min="0.01"
            max="1000000"
            step="0.01"
            defaultValue={group.budget?.categoryLimits?.[c]}
            placeholder="No limit"
          />
        </label>
      ))}
      {error && (
        <p className="form-error full" role="alert">
          {error}
        </p>
      )}
      {remove && (
        <div className="full budget-remove-confirm">
          <p>
            Remove this budget and its category limits? All expenses and
            financial history will stay intact.
          </p>
          <Button
            type="button"
            disabled={busy}
            variant="outline"
            onClick={() => void save(undefined)}
          >
            Confirm removal
          </Button>
          <Button
            type="button"
            disabled={busy}
            variant="ghost"
            onClick={() => setRemove(false)}
          >
            Keep budget
          </Button>
        </div>
      )}
      <div className="form-actions full">
        {group.budget && (
          <Button
            type="button"
            disabled={busy}
            variant="ghost"
            onClick={() => setRemove(true)}
          >
            Remove budget
          </Button>
        )}
        <Button type="submit" disabled={busy}>
          {busy ? "Saving…" : "Save budget"}
        </Button>
      </div>
    </form>
  );
}
export function BudgetManager({ groupId }: { groupId?: string }) {
  const store = useStore(),
    [editing, setEditing] = useState<Group>(),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState("");
  const groups = store.groups.filter((g) => !groupId || g.id === groupId),
    asOf = today();
  return (
    <section className="analytics-budgets" aria-label="Budget management">
      <div className="section-title">
        <div>
          <span className="eyebrow">PLAN WITH CONFIDENCE</span>
          <h2>Budgets & spending pace</h2>
          <p>
            Group expenses through {asOf}. These limits stay independent of the
            chart filters.
          </p>
        </div>
      </div>
      {notice && (
        <p className="inline-success" role="status">
          {notice}
        </p>
      )}
      {!groups.length && (
        <p className="analytics-empty">
          Create a group to set overall and category budgets.
        </p>
      )}
      <div className="budget-cards">
        {groups.map((group) => {
          const snapshot = budgetSnapshot(store, group, asOf);
          return (
            <article key={group.id} className="analytics-budget-card">
              <header>
                <div>
                  <h3>{group.name}</h3>
                  <span>
                    {group.archivedAt ? "Archived · " : ""}
                    {group.budget?.period === "monthly"
                      ? "Current calendar month"
                      : group.budget
                        ? "All time through today"
                        : "No budget set"}
                  </span>
                </div>
                {!group.archivedAt && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setEditing(group)}
                  >
                    {group.budget ? "Edit budget" : "Set budget"}
                  </Button>
                )}
              </header>
              {snapshot ? (
                <>
                  <BudgetMeter label="Overall budget" row={snapshot.total} />
                  {snapshot.categories.map((row) => (
                    <BudgetMeter
                      key={row.category}
                      label={row.category!}
                      row={row}
                    />
                  ))}
                  {!snapshot.categories.length && (
                    <p className="form-hint">
                      Add category limits to plan food, travel and everyday
                      costs individually.
                    </p>
                  )}
                  {group.budget?.period === "monthly" && (
                    <p className="budget-projection-note">
                      Month-end pace = spending through today ÷{" "}
                      {snapshot.elapsed} elapsed days × {snapshot.days} days. An
                      estimate, not a forecast guarantee. Future-dated entries
                      and settlements are excluded.
                    </p>
                  )}
                </>
              ) : (
                <p className="analytics-empty">
                  Set a target for the whole group, then assign optional
                  category limits. Your saved expenses will fill the progress
                  bars.
                </p>
              )}
            </article>
          );
        })}
      </div>
      <Dialog
        open={!!editing}
        busy={busy}
        onOpenChange={(v) => {
          if (!v && !busy) setEditing(undefined);
        }}
        title={`Budget for ${editing?.name || "group"}`}
        description="Update spending limits without changing any expense history."
      >
        {editing && (
          <BudgetEditor
            key={editing.id}
            group={editing}
            onBusy={setBusy}
            onDone={() => {
              setEditing(undefined);
              setNotice("Budget updated. Expense history is unchanged.");
            }}
          />
        )}
      </Dialog>
    </section>
  );
}
function BudgetMeter({
  label,
  row,
}: {
  label: string;
  row: NonNullable<ReturnType<typeof budgetSnapshot>>["total"];
}) {
  return (
    <div
      className={`analytics-budget-meter ${row.over ? "budget-danger" : row.warning ? "budget-warning" : ""}`}
    >
      <div className="budget-meter-label">
        <strong>{label}</strong>
        <span>
          {money(row.spentCents / 100)} / {money(row.limitCents / 100)}
        </span>
      </div>
      <div
        className="budget-track"
        role="meter"
        aria-label={`${label} used`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.min(100, Math.round(row.percent))}
        aria-valuetext={`${row.percent.toFixed(1)} percent used`}
      >
        <span style={{ width: `${Math.min(100, row.percent)}%` }} />
      </div>
      <div className="budget-meter-foot">
        <span>
          {money(Math.abs(row.remainingCents) / 100)}{" "}
          {row.over ? "over budget" : "remaining"} · {row.percent.toFixed(0)}%
          used
        </span>
        {row.warning && (
          <strong>
            {row.over
              ? "Over limit"
              : row.percent >= 100
                ? "Limit reached"
                : "Approaching limit"}
          </strong>
        )}
      </div>
      {row.projectedCents !== undefined && (
        <p className="budget-pace">
          Month-end pace: <strong>{money(row.projectedCents / 100)}</strong>
          {row.projectedCents > row.limitCents && " · on pace to exceed limit"}
        </p>
      )}
    </div>
  );
}
