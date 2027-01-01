import { NavLink } from "react-router-dom";
import {
  ArrowRight,
  Download,
  Search,
  Receipt,
  ShieldCheck,
  Utensils,
  Plane,
  ShoppingBag,
  House,
  Popcorn,
} from "lucide-react";
import { Button } from "../../components/ui/button";
import { useStore } from "../../store/useStore";
import { money } from "../../lib/utils";
import { expenseShare } from "../../lib/finance";
import type { Expense } from "../../types";
import { categories } from "./constants";
const categoryIcons = [Utensils, Plane, ShoppingBag, House, Popcorn, Receipt];
export function ExpensesSection({
  overview,
  filter,
  setFilter,
  query,
  setQuery,
  openExpense,
  exportCSV,
  onEdit,
}: {
  overview: boolean;
  filter: string;
  setFilter: (id: string) => void;
  query: string;
  setQuery: (q: string) => void;
  openExpense: () => void;
  exportCSV: () => void;
  onEdit: (e: Expense) => void;
}) {
  const { groups, expenses } = useStore();
  const page = overview ? "overview" : "expenses";
  const visible = expenses
    .filter(
      (e) =>
        (filter === "all" || e.groupId === filter) &&
        `${e.title} ${e.paidBy} ${e.category}`
          .toLowerCase()
          .includes(query.toLowerCase()),
    )
    .sort((a, b) => b.date.localeCompare(a.date));
  return (
    <section className="expenses-section">
      <div className="section-title">
        <div>
          <h2>{page === "overview" ? "Recent activity" : "All expenses"}</h2>
          <p>The little things, all accounted for.</p>
        </div>
        {page === "overview" ? (
          <NavLink className="text-link" to="/expenses">
            View all expenses
            <ArrowRight size={15} />
          </NavLink>
        ) : (
          <Button variant="outline" onClick={exportCSV}>
            <Download size={16} />
            Export CSV
          </Button>
        )}
      </div>
      <div className="expense-panel">
        <div className="expense-toolbar">
          <label className="search-field">
            <Search size={17} />
            <input
              aria-label="Search expenses"
              placeholder="Search expenses…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <select
            aria-label="Filter by group"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            <option value="all">All groups</option>
            {groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        </div>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>EXPENSE</th>
                <th>GROUP</th>
                <th>PAID BY</th>
                <th>AMOUNT</th>
                <th>YOUR SHARE</th>
              </tr>
            </thead>
            <tbody>
              {visible
                .slice(0, page === "overview" ? 4 : undefined)
                .map((e) => {
                  const Icon = categoryIcons[categories.indexOf(e.category)];
                  const group = groups.find((g) => g.id === e.groupId);
                  return (
                    <tr
                      key={e.id}
                      onClick={() => {
                        onEdit(e);
                      }}
                    >
                      <td>
                        <button className="expense-name">
                          <span
                            className={`expense-category category-${categories.indexOf(e.category)}`}
                          >
                            <Icon size={18} />
                          </span>
                          <span>
                            <strong>{e.title}</strong>
                            <small>
                              {new Date(
                                e.date + "T12:00:00",
                              ).toLocaleDateString("en-US", {
                                month: "short",
                                day: "numeric",
                                year: "numeric",
                              })}{" "}
                              · {e.category}
                            </small>
                          </span>
                        </button>
                      </td>
                      <td>
                        <span className="table-group">
                          {group?.emoji} {group?.name}
                        </span>
                      </td>
                      <td>
                        <span className="paid-by">
                          <span
                            className={`avatar ${e.paidBy === "You" ? "you" : "avatar-1"}`}
                          >
                            {e.paidBy === "You" ? "JD" : e.paidBy[0]}
                          </span>
                          {e.paidBy}
                        </span>
                      </td>
                      <td className="amount-cell">{money(e.amount)}</td>
                      <td className="share-cell">
                        {e.participants.includes("You")
                          ? money(expenseShare(e, "You"))
                          : "—"}
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
          {!visible.length && (
            <div className="empty-state">
              <Receipt />
              <h3>No expenses found</h3>
              <p>Try another search or add your first expense.</p>
              <Button onClick={openExpense}>Add expense</Button>
            </div>
          )}
        </div>
        <div className="table-footer">
          <ShieldCheck size={14} />
          Your expenses stay on this device.
          <span>{visible.length} expenses</span>
        </div>
      </div>
    </section>
  );
}
