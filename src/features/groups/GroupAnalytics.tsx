import { Link } from "react-router-dom";
import type { Group } from "../../types";
import { useStore } from "../../store/useStore";
import { groupAnalytics, memberName } from "../../lib/groups";
import { money } from "../../lib/utils";
import { EmptyState } from "../../components/EmptyState";
import { ChartNoAxesCombined } from "lucide-react";
export function BudgetProgress({
  group,
  onEdit,
}: {
  group: Group;
  onEdit: () => void;
}) {
  const data = useStore();
  const a = groupAnalytics(data, group);
  if (!group.budget)
    return (
      <section className="group-budget no-budget">
        <div>
          <span className="eyebrow">A LITTLE PLANNING GOES A LONG WAY</span>
          <h2>No budget set</h2>
          <p>
            Set a shared spending target for the whole group or each calendar
            month.
          </p>
        </div>
        {!group.archivedAt && (
          <button className="text-link" onClick={onEdit}>
            Set a budget →
          </button>
        )}
      </section>
    );
  const over = a.spentCents > a.budgetCents;
  return (
    <section className={`group-budget ${over ? "over-budget" : ""}`}>
      <div className="budget-heading">
        <div>
          <span className="eyebrow">
            {group.budget.period === "monthly"
              ? new Date().toLocaleDateString("en-US", {
                  month: "long",
                  year: "numeric",
                })
              : "ALL-TIME GROUP BUDGET"}
          </span>
          <h2>
            {money(a.spentCents / 100)}{" "}
            <small>of {money(a.budgetCents / 100)}</small>
          </h2>
        </div>
        <span>
          {money(Math.abs(a.budgetCents - a.spentCents) / 100)}{" "}
          {over ? "over budget" : "remaining"}
        </span>
      </div>
      <div
        className="budget-track"
        role="meter"
        aria-label="Group budget used"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.min(100, Math.round(a.budgetPercent))}
        aria-valuetext={`${Math.round(a.budgetPercent)} percent used, ${money(a.spentCents / 100)} of ${money(a.budgetCents / 100)}`}
      >
        <span style={{ width: `${Math.min(100, a.budgetPercent)}%` }} />
      </div>
      <div className="budget-foot">
        <span>{Math.round(a.budgetPercent)}% used · expenses only</span>
        {!group.archivedAt && (
          <button className="text-link" onClick={onEdit}>
            Edit budget
          </button>
        )}
      </div>
    </section>
  );
}
export function GroupAnalytics({ group }: { group: Group }) {
  const data = useStore();
  const a = groupAnalytics(data, group);
  if (!a.expenses.length)
    return (
      <EmptyState
        icon={ChartNoAxesCombined}
        title="A clear picture starts with an expense"
        description="Your category breakdown, spending timeline, and member contributions will appear here as you record real expenses."
      />
    );
  const max = Math.max(...a.months.map((m) => m.cents), 1);
  return (
    <div className="group-analytics">
      <Link
        className="text-link"
        to={`/analytics?group=${encodeURIComponent(group.id)}`}
      >
        Explore interactive analytics & category budgets →
      </Link>
      <section className="group-panel">
        <div className="section-title">
          <h2>Spending by category</h2>
          <span>All time</span>
        </div>
        <div className="category-bars">
          {a.byCategory.map(([category, cents], i) => (
            <div key={category}>
              <div>
                <span>{category}</span>
                <strong>{money(cents / 100)}</strong>
              </div>
              <div
                className="category-track"
                role="meter"
                aria-label={category}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round((cents / a.totalCents) * 100)}
              >
                <span
                  className={`bar-tone-${i % 3}`}
                  style={{ width: `${(cents / a.totalCents) * 100}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </section>
      <section className="group-panel">
        <div className="section-title">
          <h2>Spending over time</h2>
          <span>Last 6 months</span>
        </div>
        <div className="monthly-chart">
          {a.months.map((month) => (
            <div key={month.key}>
              <span className="chart-value">{money(month.cents / 100)}</span>
              <div className="monthly-bar-track">
                <span style={{ height: `${(month.cents / max) * 100}%` }} />
              </div>
              <span>{month.label}</span>
            </div>
          ))}
        </div>
      </section>
      <section className="group-panel contributions">
        <div className="section-title">
          <h2>Member contributions</h2>
          <span>All time · includes past members</span>
        </div>
        <div className="contribution-table">
          <div className="contribution-head">
            <span>Member</span>
            <span>Paid for expenses</span>
            <span>Expense shares</span>
          </div>
          {a.memberStats.map((row) => (
            <div key={row.id}>
              <span>
                {memberName(group, row.id, data.profile)}
                {group.memberProfiles?.[row.id]?.removedAt && (
                  <small>Past member</small>
                )}
              </span>
              <strong>{money(row.paidCents / 100)}</strong>
              <strong>{money(row.shareCents / 100)}</strong>
            </div>
          ))}
        </div>
        <p className="form-hint">
          Payments recorded as settlements affect balances, not spending or
          expense shares.
        </p>
      </section>
    </div>
  );
}
