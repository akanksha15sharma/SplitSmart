import { useState, useEffect } from "react";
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
  Copy,
  Paperclip,
  Repeat,
} from "lucide-react";
import { Button } from "../../components/ui/button";
import { useStore } from "../../store/useStore";
import { money } from "../../lib/utils";
import { expenseShare } from "../../lib/finance";
import { payerIds, splitMethods } from "../../lib/expense-engine";
import { searchExpenses, type ExpenseFilters } from "../../lib/expense-search";
import { RecurringExpenses } from "./RecurringExpenses";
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
  onEdit: (e: Expense, duplicate?: boolean) => void;
}) {
  const store = useStore();
  const { groups, expenses, profile } = store;
  const [view, setView] = useState("expenses");
  const [category, setCategory] = useState("all");
  const [person, setPerson] = useState("all");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [min, setMin] = useState("");
  const [max, setMax] = useState("");
  const [method, setMethod] = useState("all");
  const [attachments, setAttachments] =
    useState<ExpenseFilters["receipt"]>("all");
  const [recurring, setRecurring] =
    useState<ExpenseFilters["recurring"]>("all");
  const [sort, setSort] = useState<ExpenseFilters["sort"]>("newest");
  const actualFilter = lockedGroup || filter;
  const selectedGroup = groups.find((g) => g.id === actualFilter);
  useEffect(() => setPerson("all"), [actualFilter]);
  const [personGroup, personId] =
    person === "all" ? ["", "all"] : (JSON.parse(person) as string[]);
  const hasFilters =
    category !== "all" ||
    person !== "all" ||
    !!start ||
    !!end ||
    !!min ||
    !!max ||
    method !== "all" ||
    attachments !== "all" ||
    recurring !== "all";
  const reset = () => {
    setQuery("");
    setCategory("all");
    setPerson("all");
    setStart("");
    setEnd("");
    setMin("");
    setMax("");
    setMethod("all");
    setAttachments("all");
    setRecurring("all");
  };
  let visible: Expense[] = [];
  let error = "";
  try {
    visible = overview
      ? searchExpenses(store, { groupId: actualFilter, query, sort: "newest" })
      : searchExpenses(store, {
          groupId: actualFilter,
          query,
          category,
          person: personId,
          memberGroup: personGroup,
          startDate: start,
          endDate: end,
          minAmount: min,
          maxAmount: max,
          method,
          receipt: attachments,
          recurring,
          sort,
        });
  } catch (cause) {
    error = (cause as Error).message;
  }
  const heading = lockedGroup
    ? "Expense history"
    : overview
      ? "Recent activity"
      : "All expenses";
  const recurringCount = expenses.filter(
    (e) => e.recurring && (!lockedGroup || e.groupId === lockedGroup),
  ).length;
  return (
    <section className="expenses-section">
      <div className="section-title">
        <div>
          <h2>{heading}</h2>
          <p>
            {overview
              ? "The little things, all accounted for."
              : "Search your ledger. Every share, payment and receipt stays on this device."}
          </p>
        </div>
        {overview ? (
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
      {!overview && (
        <div className="expense-view-switch" aria-label="Expense views">
          <button
            aria-pressed={view === "expenses"}
            onClick={() => setView("expenses")}
          >
            <Receipt size={15} />
            Expenses
          </button>
          <button
            aria-pressed={view === "recurring"}
            onClick={() => setView("recurring")}
          >
            <Repeat size={15} />
            Recurring <span>{recurringCount}</span>
          </button>
        </div>
      )}
      {!overview && view === "recurring" ? (
        <RecurringExpenses
          groupId={lockedGroup}
          onEdit={onEdit}
          onCreate={openExpense}
        />
      ) : (
        <div className="expense-panel">
          <div className="expense-toolbar">
            <label className="search-field">
              <Search size={17} />
              <input
                aria-label="Search expenses"
                placeholder="Search expenses, people, notes…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            {!lockedGroup && (
              <select
                aria-label="Filter by group"
                value={filter}
                onChange={(e) => {
                  setFilter(e.target.value);
                  setPerson("all");
                }}
              >
                <option value="all">All groups</option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                    {g.archivedAt ? " · archived" : ""}
                  </option>
                ))}
              </select>
            )}
            {!overview && (
              <select
                aria-label="Sort expenses"
                value={sort}
                onChange={(e) =>
                  setSort(e.target.value as ExpenseFilters["sort"])
                }
              >
                <option value="newest">Newest first</option>
                <option value="oldest">Oldest first</option>
                <option value="highest">Highest amount</option>
                <option value="lowest">Lowest amount</option>
                <option value="title">Description A–Z</option>
              </select>
            )}
          </div>
          {!overview && (
            <details
              className="advanced-expense-filters"
              open={lockedGroup ? true : undefined}
            >
              <summary>
                Advanced filters{hasFilters ? " · applied" : ""}
              </summary>
              <div className="history-filters">
                <label>
                  Category
                  <select
                    aria-label={
                      lockedGroup ? "History category" : "Filter category"
                    }
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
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
                    aria-label={
                      lockedGroup ? "History member" : "Filter member"
                    }
                    value={person}
                    onChange={(e) => setPerson(e.target.value)}
                  >
                    <option value="all">All members</option>
                    {groups
                      .filter(
                        (g) => actualFilter === "all" || g.id === actualFilter,
                      )
                      .flatMap((g) =>
                        g.members.map((id) => (
                          <option
                            key={g.id + id}
                            value={JSON.stringify([g.id, id])}
                          >
                            {memberLabel(g, id, profile)}
                            {actualFilter === "all" ? ` · ${g.name}` : ""}
                          </option>
                        )),
                      )}
                  </select>
                </label>
                <label>
                  From
                  <input
                    aria-label={
                      lockedGroup ? "History start date" : "Expense start date"
                    }
                    type="date"
                    min="0001-01-01"
                    max="9999-12-31"
                    value={start}
                    onChange={(e) => setStart(e.target.value)}
                  />
                </label>
                <label>
                  To
                  <input
                    aria-label={
                      lockedGroup ? "History end date" : "Expense end date"
                    }
                    type="date"
                    min="0001-01-01"
                    max="9999-12-31"
                    value={end}
                    onChange={(e) => setEnd(e.target.value)}
                  />
                </label>
                <label>
                  Minimum (USD)
                  <input
                    aria-label="Minimum expense amount"
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="0.01"
                    max="1000000"
                    value={min}
                    onChange={(e) => setMin(e.target.value)}
                  />
                </label>
                <label>
                  Maximum (USD)
                  <input
                    aria-label="Maximum expense amount"
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="0.01"
                    max="1000000"
                    value={max}
                    onChange={(e) => setMax(e.target.value)}
                  />
                </label>
                <label>
                  Split
                  <select
                    aria-label="Filter split method"
                    value={method}
                    onChange={(e) => setMethod(e.target.value)}
                  >
                    <option value="all">All split methods</option>
                    {splitMethods.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Receipts
                  <select
                    aria-label="Filter attachments"
                    value={attachments}
                    onChange={(e) =>
                      setAttachments(
                        e.target.value as ExpenseFilters["receipt"],
                      )
                    }
                  >
                    <option value="all">All expenses</option>
                    <option value="yes">With receipts</option>
                    <option value="no">Without receipts</option>
                  </select>
                </label>
                <label>
                  Recurrence
                  <select
                    aria-label="Filter recurrence"
                    value={recurring}
                    onChange={(e) =>
                      setRecurring(
                        e.target.value as ExpenseFilters["recurring"],
                      )
                    }
                  >
                    <option value="all">Any recurrence</option>
                    <option value="yes">Recurring entries</option>
                    <option value="no">One-time expenses</option>
                  </select>
                </label>
                <Button variant="ghost" onClick={reset}>
                  Reset filters
                </Button>
              </div>
            </details>
          )}
          {error && (
            <p className="filter-error form-error" role="alert">
              {error}
            </p>
          )}
          <div className="table-scroll">
            <table>
              <caption>
                Shared expenses, groups, payer contributions, totals and your
                shares. Select a description to view or edit; duplicate active
                expenses to review a new copy.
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
                {visible.slice(0, overview ? 4 : undefined).map((e) => {
                  const Icon =
                    categoryIcons[categories.indexOf(e.category)] || Receipt;
                  const group = groups.find((g) => g.id === e.groupId);
                  const names = payerIds(e)
                    .map((id) => memberName(group, id, profile))
                    .join(", ");
                  return (
                    <tr key={e.id} onClick={() => onEdit(e)}>
                      <td>
                        <div className="expense-row-actions">
                          <button
                            className="expense-name"
                            aria-label={`${group?.archivedAt ? "View" : "Edit"} ${e.title}`}
                            onClick={(event) => {
                              event.stopPropagation();
                              onEdit(e);
                            }}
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
                                ·{" "}
                                {
                                  splitMethods.find(
                                    (m) =>
                                      m.value === (e.split?.method || "equal"),
                                  )?.label
                                }
                              </small>
                              <span className="expense-meta-badges">
                                {!!e.receipts?.length && (
                                  <span>
                                    <Paperclip size={10} />
                                    {e.receipts.length} receipts
                                  </span>
                                )}
                                {(e.recurring || e.recurringSourceId) && (
                                  <span>
                                    <Repeat size={10} />
                                    Recurring
                                  </span>
                                )}
                              </span>
                            </span>
                          </button>
                          {!group?.archivedAt && (
                            <button
                              className="duplicate-expense"
                              aria-label={`Duplicate ${e.title}`}
                              title="Review a new copy"
                              onClick={(event) => {
                                event.stopPropagation();
                                onEdit(e, true);
                              }}
                            >
                              <Copy size={15} />
                            </button>
                          )}
                        </div>
                      </td>
                      <td data-label="Group">
                        <span className="table-group">
                          {group?.emoji} {group?.name}
                        </span>
                      </td>
                      <td data-label="Paid by">
                        <span className="paid-by" title={names}>
                          <span
                            className={`avatar ${e.paidBy === "You" ? "you" : "avatar-1"}`}
                          >
                            {initials(memberName(group, e.paidBy, profile))}
                          </span>
                          <span className="payer-names">{names}</span>
                        </span>
                      </td>
                      <td data-label="Amount" className="amount-cell">
                        {money(e.amount)}
                      </td>
                      <td data-label="Your share" className="share-cell">
                        {e.participants.includes("You")
                          ? money(expenseShare(e, "You"))
                          : "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {!visible.length && !error && (
              <EmptyState
                icon={Receipt}
                title={
                  query
                    ? "No expenses match your search"
                    : hasFilters
                      ? "No expenses match these filters"
                      : expenses.length && actualFilter !== "all"
                        ? "This group has a clean slate"
                        : "Your first expense starts here"
                }
                description={
                  query || hasFilters
                    ? "Try another description, person, category or date range. Clear your filters to see more."
                    : selectedGroup?.archivedAt
                      ? "Restore this group from its group page to add new expenses."
                      : "Add a shared expense, choose who paid, and customize how everyone splits it."
                }
                action={
                  query
                    ? "Clear search and filters"
                    : hasFilters
                      ? "Reset history filters"
                      : selectedGroup?.archivedAt
                        ? undefined
                        : groups.some((g) => !g.archivedAt)
                          ? "Add your first expense"
                          : "Create your first group"
                }
                onAction={
                  query || hasFilters
                    ? () => {
                        reset();
                        if (!lockedGroup) setFilter("all");
                      }
                    : openExpense
                }
              />
            )}
          </div>
          <div className="table-footer">
            <ShieldCheck size={14} />
            Your expenses stay on this device.
            <span>
              {visible.length} expenses ·{" "}
              {money(
                visible.reduce(
                  (sum, e) => sum + Math.round(e.amount * 100),
                  0,
                ) / 100,
              )}
            </span>
          </div>
        </div>
      )}
    </section>
  );
}
