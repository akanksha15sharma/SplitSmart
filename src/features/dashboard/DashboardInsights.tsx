import { Link } from "react-router-dom";
import {
  Check,
  Users,
  Receipt,
  ArrowRight,
  ChartNoAxesCombined,
} from "lucide-react";
import { Button } from "../../components/ui/button";
import { useStore } from "../../store/useStore";
import { money, today } from "../../lib/utils";
import { expenseShare } from "../../lib/finance";
import { categories } from "../expenses/constants";
export function DashboardInsights({
  onCreateGroup,
  onAddExpense,
}: {
  onCreateGroup: () => void;
  onAddExpense: () => void;
}) {
  const { groups, expenses } = useStore();
  const activeGroups = groups.filter((g) => !g.archivedAt);
  if (!expenses.length)
    return (
      <section className="getting-started">
        <div>
          <span className="eyebrow">YOUR WORKSPACE, FROM THE GROUND UP</span>
          <h2>
            {activeGroups.length
              ? "Your people are here. Add the first expense."
              : "Good things start with your people."}
          </h2>
          <p>
            {activeGroups.length
              ? "Dinner, groceries, or the start of an adventure. Record what you paid and we’ll handle each share."
              : "Make a group for the people you share spending with. Your balances will appear when you add an expense."}
          </p>
          <Button onClick={activeGroups.length ? onAddExpense : onCreateGroup}>
            {activeGroups.length
              ? "Add your first expense"
              : "Create your first group"}
            <ArrowRight size={16} />
          </Button>
        </div>
        <ol className="start-checklist">
          <li className="done">
            <span>
              <Check size={15} />
            </span>
            Your workspace is ready
          </li>
          <li className={activeGroups.length ? "done" : ""}>
            <span>
              {activeGroups.length ? <Check size={15} /> : <Users size={15} />}
            </span>
            Bring your people together
          </li>
          <li>
            <span>
              <Receipt size={15} />
            </span>
            Add your first shared expense
          </li>
        </ol>
      </section>
    );
  const month = today().slice(0, 7);
  const monthly = expenses.filter((e) => e.date.startsWith(month));
  const personalCents = monthly.reduce(
    (sum, e) => sum + Math.round(expenseShare(e, "You") * 100),
    0,
  );
  const totals = categories
    .map((category) => ({
      category,
      cents: monthly
        .filter((e) => e.category === category)
        .reduce((sum, e) => sum + Math.round(e.amount * 100), 0),
    }))
    .filter((row) => row.cents > 0)
    .sort((a, b) => b.cents - a.cents);
  const sum = totals.reduce((value, row) => value + row.cents, 0);
  return (
    <section className="insights-grid" aria-label="Monthly spending insights">
      <div className="personal-spending">
        <span className="eyebrow">YOUR SHARE THIS MONTH</span>
        <h2>{money(personalCents / 100)}</h2>
        <p>
          {new Date().toLocaleDateString("en-US", {
            month: "long",
            year: "numeric",
          })}{" "}
          · Your allocated shares across {monthly.length}{" "}
          {monthly.length === 1 ? "expense" : "expenses"}
        </p>
        <Link className="text-link" to="/analytics">
          Explore analytics & budgets →
        </Link>
        <Button variant="outline" onClick={onAddExpense}>
          <Receipt size={15} />
          Add an expense
        </Button>
      </div>
      <div className="category-spending">
        <div className="section-title">
          <h2>
            <ChartNoAxesCombined size={18} />
            Where your groups spent
          </h2>
          <span>This month</span>
        </div>
        {totals.length ? (
          <div className="category-bars">
            {totals.map((row, i) => (
              <div key={row.category}>
                <div>
                  <span>{row.category}</span>
                  <strong>{money(row.cents / 100)}</strong>
                </div>
                <div
                  className="category-track"
                  role="meter"
                  aria-label={row.category}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round((row.cents / sum) * 100)}
                  aria-valuetext={`${money(row.cents / 100)}, ${Math.round((row.cents / sum) * 100)} percent of group spending`}
                >
                  <span
                    className={`bar-tone-${i % 3}`}
                    style={{ width: `${(row.cents / sum) * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="no-monthly-spend">
            No expenses this month yet. Your all-time balances are shown above.
          </p>
        )}
      </div>
    </section>
  );
}
