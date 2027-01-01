import { useState } from "react";
import { memberName, memberLabel } from "../../lib/groups";
import { initials } from "../../lib/workspace";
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
  lockedGroup,
  filter,
  setFilter,
  query,
  setQuery,
  openExpense,
  exportCSV,
  onEdit,
}: {
  overview: boolean;
  lockedGroup?: string;
  filter: string;
  setFilter: (id: string) => void;
  query: string;
  setQuery: (q: string) => void;
  openExpense: () => void;
  exportCSV: () => void;
  onEdit: (e: Expense) => void;
}) {
  const { groups, expenses, profile } = useStore();
  const [historyCategory, setHistoryCategory] = useState("all");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [person, setPerson] = useState("all");
  const invalidRange = !!(startDate && endDate && startDate > endDate);
  const hasHistoryFilters =
    !!lockedGroup &&
    (historyCategory !== "all" || !!startDate || !!endDate || person !== "all");
  const actualFilter = lockedGroup || filter;
  const selectedGroup = groups.find((g) => g.id === actualFilter);
  const page = overview ? "overview" : "expenses";
  const visible = expenses
    .filter(
      (e) =>
        (actualFilter === "all" || e.groupId === actualFilter) &&
        (!lockedGroup ||
          (!invalidRange &&
            (historyCategory === "all" || e.category === historyCategory) &&
            (!startDate || e.date >= startDate) &&
            (!endDate || e.date <= endDate) &&
            (person === "all" ||
              e.paidBy === person ||
              e.participants.includes(person)))) &&
        `${e.title} ${memberName(
          groups.find((g) => g.id === e.groupId),
          e.paidBy,
          profile,
        )} ${e.category}`
          .toLowerCase()
          .includes(query.toLowerCase()),
    )
    .sort((a, b) => b.date.localeCompare(a.date));
  return (
    <section className="expenses-section">
      <div className="section-title">
        <div>
          <h2>
            {lockedGroup
              ? "Expense history"
              : page === "overview"
                ? "Recent activity"
                : "All expenses"}
          </h2>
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
            disabled={
              !expenses.some((e) => !lockedGroup || e.groupId === lockedGroup)
            }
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
          {!lockedGroup && (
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
          )}
        </div>
        {lockedGroup && (
          <div className="history-filters">
            <label>
              Category
              <select
                aria-label="History category"
                value={historyCategory}
                onChange={(e) => setHistoryCategory(e.target.value)}
              >
                <option value="all">All categories</option>
                {categories.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <label>
              Member
              <select
                aria-label="History member"
                value={person}
                onChange={(e) => setPerson(e.target.value)}
              >
                <option value="all">All members</option>
                {selectedGroup?.members.map((id) => (
                  <option key={id} value={id}>
                    {memberLabel(selectedGroup, id, profile)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              From
              <input
                aria-label="History start date"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </label>
            <label>
              To
              <input
                aria-label="History end date"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </label>
            <Button
              variant="ghost"
              onClick={() => {
                setQuery("");
                setHistoryCategory("all");
                setPerson("all");
                setStartDate("");
                setEndDate("");
              }}
            >
              Reset filters
            </Button>
            {invalidRange && (
              <p className="form-error" role="alert">
                Choose an end date on or after the start date.
              </p>
            )}
          </div>
        )}
        <div className="table-scroll">
          <table>
            <caption>
              Shared expenses, their groups, payers, totals, and your shares.
              Select a description to view details or edit an active group’s
              expense.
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
                          aria-label={`${group?.archivedAt ? "View" : "Edit"} ${e.title}`}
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
                            {initials(memberName(group, e.paidBy, profile))}
                          </span>
                          {memberLabel(group, e.paidBy, profile)}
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
                  : hasHistoryFilters
                    ? "No expenses match these filters"
                    : expenses.length && actualFilter !== "all"
                      ? "This group has a clean slate"
                      : "Your first expense starts here"
              }
              description={
                query
                  ? "Try another description, person, or category. You can also clear your filters."
                  : hasHistoryFilters
                    ? "Try another category, member, or date range. Resetting the filters will show the full group history."
                    : selectedGroup?.archivedAt
                      ? "This archived group has no expenses. Restore it from its group page to add new ones."
                      : groups.length
                        ? "Add something you’ve shared. Choose who paid and who joined in—we’ll calculate each person’s share."
                        : "Create a group first, then record a shared expense. Your spending and balances will grow from real entries."
              }
              action={
                query
                  ? "Clear search and filters"
                  : hasHistoryFilters
                    ? "Reset history filters"
                    : selectedGroup?.archivedAt
                      ? undefined
                      : groups.some((g) => !g.archivedAt)
                        ? "Add your first expense"
                        : "Create your first group"
              }
              onAction={
                query
                  ? () => {
                      setQuery("");
                      if (!lockedGroup) setFilter("all");
                    }
                  : hasHistoryFilters
                    ? () => {
                        setHistoryCategory("all");
                        setPerson("all");
                        setStartDate("");
                        setEndDate("");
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
