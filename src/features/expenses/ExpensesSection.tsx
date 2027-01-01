import { initials, personLabel } from "../../lib/workspace";
import { EmptyState } from "../../components/EmptyState";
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
  const { groups, expenses, profile } = useStore();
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
          <Button
            variant="outline"
            onClick={exportCSV}
            disabled={!expenses.length}
          >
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
            <caption>
              Shared expenses, their groups, payers, totals, and your shares.
              Select a description to edit.
            </caption>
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
                  const Icon =
                    categoryIcons[categories.indexOf(e.category)] || Receipt;
                  const group = groups.find((g) => g.id === e.groupId);
                  return (
                    <tr
                      key={e.id}
                      onClick={() => {
                        onEdit(e);
                      }}
                    >
                      <td>
                        <button
                          className="expense-name"
                          onClick={(event) => {
                            event.stopPropagation();
                            onEdit(e);
                          }}
                          aria-label={`Edit ${e.title}`}
                        >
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
                      <td data-label="Group">
                        <span className="table-group">
                          {group?.emoji} {group?.name}
                        </span>
                      </td>
                      <td data-label="Paid by">
                        <span className="paid-by">
                          <span
                            className={`avatar ${e.paidBy === "You" ? "you" : "avatar-1"}`}
                          >
                            {initials(
                              e.paidBy === "You"
                                ? profile?.name || "You"
                                : e.paidBy,
                            )}
                          </span>
                          {personLabel(e.paidBy, profile)}
                        </span>
                      </td>
                      <td className="amount-cell" data-label="Amount">
                        {money(e.amount)}
                      </td>
                      <td className="share-cell" data-label="Your share">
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
            <EmptyState
              icon={Receipt}
              title={
                query
                  ? "No expenses match your search"
                  : expenses.length && filter !== "all"
                    ? "This group has a clean slate"
                    : "Your first expense starts here"
              }
              description={
                query
                  ? "Try another description, person, or category. You can also clear your filters."
                  : groups.length
                    ? "Add something you’ve shared. Choose who paid and who joined in—we’ll calculate each person’s share."
                    : "Create a group first, then record a shared expense. Your spending and balances will grow from real entries."
              }
              action={
                query
                  ? "Clear search and filters"
                  : groups.length
                    ? "Add your first expense"
                    : "Create your first group"
              }
              onAction={
                query
                  ? () => {
                      setQuery("");
                      setFilter("all");
                    }
                  : openExpense
              }
            />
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
