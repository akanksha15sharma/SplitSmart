import type { Expense } from "../../types";
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Download, ArrowUpRight, ChartNoAxesCombined, X } from "lucide-react";
import { useStore } from "../../store/useStore";
import {
  periodRange,
  previousRange,
  spendingAnalytics,
  spendingChange,
  type SpendingView,
} from "../../lib/analytics";
import { analyticsCSV } from "../../lib/analytics-export";
import { downloadFile } from "../../lib/backup";
import { validDate } from "../../lib/expense-engine";
import { memberName } from "../../lib/groups";
import { today, money } from "../../lib/utils";
import { Button } from "../../components/ui/button";
import { EmptyState } from "../../components/EmptyState";
import { BudgetManager } from "./BudgetManager";
type Drill = {
  kind: "category" | "period" | "member";
  key: string;
  label: string;
};
export default function AnalyticsDashboard({
  fixedGroupId,
  onViewExpense,
}: {
  fixedGroupId?: string;
  onViewExpense?: (expense: Expense) => void;
}) {
  const store = useStore(),
    [params, setParams] = useSearchParams();
  const groupId =
    fixedGroupId ||
    (store.groups.some((g) => g.id === params.get("group"))
      ? params.get("group")!
      : undefined);
  const [mode, setMode] = useState<"month" | "year" | "all" | "custom">(
      "month",
    ),
    [anchor, setAnchor] = useState(today()),
    [customStart, setStart] = useState(today().slice(0, 7) + "-01"),
    [customEnd, setEnd] = useState(today()),
    [view, setView] = useState<SpendingView>("group"),
    [drill, setDrill] = useState<Drill>(),
    [notice, setNotice] = useState(""),
    [error, setError] = useState("");
  const available = store.expenses.filter(
      (e) => !groupId || e.groupId === groupId,
    ),
    range =
      mode === "custom"
        ? { start: customStart, end: customEnd }
        : periodRange(mode, anchor, available);
  const invalid =
    !validDate(range.start) ||
    !validDate(range.end) ||
    range.start > range.end ||
    !validDate(anchor);
  let a: ReturnType<typeof spendingAnalytics> | undefined,
    prior: ReturnType<typeof spendingAnalytics> | undefined,
    calculationError = "";
  if (!invalid)
    try {
      a = spendingAnalytics(store, { ...range, groupId, view });
      const previous = previousRange(range.start, range.end, mode);
      if (previous)
        prior = spendingAnalytics(store, { ...previous, groupId, view });
    } catch (e) {
      calculationError = (e as Error).message;
    }
  const seriesMax = a ? Math.max(...a.series.map((row) => row.cents), 1) : 1;
  const change =
    a && prior ? spendingChange(a.totalCents, prior.totalCents) : undefined;
  const details =
    a?.expenses
      .filter(
        (e) =>
          !drill ||
          (drill.kind === "category"
            ? e.category === drill.key
            : drill.kind === "period"
              ? e.date.startsWith(drill.key)
              : a!.members.some(
                  (m) =>
                    m.key === drill.key &&
                    m.groupId === e.groupId &&
                    (e.participants.includes(m.id) ||
                      e.payers?.some((p) => p.memberId === m.id) ||
                      e.paidBy === m.id),
                )),
      )
      .sort((a, b) => b.date.localeCompare(a.date)) || [];
  const reset = () => {
    setDrill(undefined);
    setNotice("");
  };
  const exportReport = () => {
    setError("");
    try {
      downloadFile(
        analyticsCSV(store, { ...range, groupId, view }),
        `splitsmart-spending-${range.start}-${range.end}.csv`,
        "text/csv;charset=utf-8;",
      );
      setNotice(
        "Spending report downloaded with summaries, member totals and matching expenses.",
      );
    } catch (e) {
      setError((e as Error).message);
    }
  };
  return (
    <div className="analytics-dashboard">
      <section className="analytics-intro">
        <div>
          <span className="eyebrow">EVERY DOLLAR, IN PERSPECTIVE</span>
          <h2>Understand your spending.</h2>
          <p>
            Explore recorded expenses, see what changed, and plan your next
            month.
          </p>
        </div>
        <Button variant="outline" disabled={!a} onClick={exportReport}>
          <Download size={16} />
          Download report
        </Button>
      </section>
      <section className="analytics-filters" aria-label="Spending filters">
        <label>
          Period
          <select
            value={mode}
            onChange={(e) => {
              setMode(e.target.value as typeof mode);
              reset();
            }}
          >
            <option value="month">Monthly</option>
            <option value="year">Yearly</option>
            <option value="all">All time</option>
            <option value="custom">Custom range</option>
          </select>
        </label>
        {mode !== "all" && mode !== "custom" && (
          <label>
            {mode === "month" ? "Month" : "Year"}
            <input
              aria-label="Period anchor date"
              type="date"
              min="0001-01-01"
              max="9999-12-31"
              value={anchor}
              onChange={(e) => {
                setAnchor(e.target.value);
                reset();
              }}
            />
          </label>
        )}
        {mode === "custom" && (
          <>
            <label>
              Start date
              <input
                type="date"
                min="0001-01-01"
                max="9999-12-31"
                value={customStart}
                onChange={(e) => {
                  setStart(e.target.value);
                  reset();
                }}
              />
            </label>
            <label>
              End date
              <input
                type="date"
                min="0001-01-01"
                max="9999-12-31"
                value={customEnd}
                onChange={(e) => {
                  setEnd(e.target.value);
                  reset();
                }}
              />
            </label>
          </>
        )}
        {!fixedGroupId && (
          <label>
            Group
            <select
              value={groupId || "all"}
              onChange={(e) => {
                setParams(
                  e.target.value === "all" ? {} : { group: e.target.value },
                );
                reset();
              }}
            >
              <option value="all">All saved groups</option>
              {store.groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                  {g.archivedAt ? " · archived" : ""}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          Spending view
          <select
            value={view}
            onChange={(e) => {
              setView(e.target.value as SpendingView);
              reset();
            }}
          >
            <option value="group">Total group spending</option>
            <option value="personal">Your allocated shares</option>
          </select>
        </label>
      </section>
      <p className="analytics-range">
        {range.start} — {range.end} · USD · archived groups included ·
        settlements excluded
      </p>
      {(invalid || calculationError || error) && (
        <p className="form-error" role="alert">
          {invalid
            ? "Choose a valid range with the end on or after the start."
            : calculationError || error}
        </p>
      )}
      {notice && (
        <p className="inline-success" role="status">
          {notice}
        </p>
      )}
      {a && (
        <>
          <div className="analytics-kpis" aria-label="Spending totals">
            <article>
              <span>
                {view === "personal"
                  ? "Your selected shares"
                  : "Selected group spending"}
              </span>
              <strong>{money(a.totalCents / 100)}</strong>
              <small>
                {a.count} {a.count === 1 ? "expense" : "expenses"}
              </small>
            </article>
            <article>
              <span>Your allocated shares</span>
              <strong>{money(a.personalCents / 100)}</strong>
              <small>Of {money(a.groupCents / 100)} in group expenses</small>
            </article>
            <article>
              <span>Average per expense</span>
              <strong>{money(a.averageCents / 100)}</strong>
              <small>In the selected spending view</small>
            </article>
            <article>
              <span>
                Change vs previous{" "}
                {mode === "month"
                  ? "month"
                  : mode === "year"
                    ? "year"
                    : "period"}
              </span>
              <strong>
                {change === undefined
                  ? "—"
                  : `${change > 0 ? "+" : ""}${change.toFixed(1)}%`}
              </strong>
              <small>
                {!prior
                  ? "All-time has no prior comparison"
                  : change === undefined
                    ? prior.totalCents === 0 && a.totalCents > 0
                      ? "New spending; prior period was $0.00"
                      : "No spending in either period"
                    : `${money(prior.totalCents / 100)} previously`}
              </small>
            </article>
          </div>
          {!a.count ? (
            <EmptyState
              icon={ChartNoAxesCombined}
              title="No spending in this view"
              description="Try another date range or group, or record an expense to start your spending history."
              action="View all recorded spending"
              onAction={() => {
                setMode("all");
                setView("group");
                reset();
              }}
            />
          ) : (
            <>
              <div className="analytics-chart-grid">
                <section className="analytics-panel">
                  <div className="section-title">
                    <div>
                      <h2>Spending over time</h2>
                      <p>
                        {a.monthly ? "Monthly" : "Yearly"} totals · select a bar
                        to explore
                      </p>
                    </div>
                  </div>
                  <div
                    className="analytics-timeline"
                    role="group"
                    aria-label="Spending timeline"
                  >
                    {a.series.map((row) => (
                      <button
                        key={row.key}
                        className={`timeline-column ${drill?.kind === "period" && drill.key === row.key ? "is-selected" : ""}`}
                        title={`${row.label}: ${money(row.cents / 100)}`}
                        aria-label={`Explore ${row.label}: ${money(row.cents / 100)}`}
                        onClick={() =>
                          setDrill({
                            kind: "period",
                            key: row.key,
                            label: row.label,
                          })
                        }
                      >
                        <span className="chart-tooltip" role="tooltip">
                          {money(row.cents / 100)}
                        </span>
                        <span className="timeline-track">
                          <span
                            style={{
                              height: `${(row.cents / seriesMax) * 100}%`,
                            }}
                          />
                        </span>
                        <span>{row.label}</span>
                      </button>
                    ))}
                  </div>
                </section>
                <section className="analytics-panel">
                  <div className="section-title">
                    <div>
                      <h2>Category breakdown</h2>
                      <p>Select a category to inspect its expenses</p>
                    </div>
                  </div>
                  <div className="analytics-category-chart">
                    {a.categories.map((row, i) => (
                      <button
                        key={row.category}
                        className={
                          drill?.key === row.category ? "is-selected" : ""
                        }
                        title={`${row.category}: ${money(row.cents / 100)}, ${((row.cents / a!.totalCents) * 100).toFixed(1)}%`}
                        onClick={() =>
                          setDrill({
                            kind: "category",
                            key: row.category,
                            label: row.category,
                          })
                        }
                      >
                        <span>
                          <span>
                            <i className={`category-dot tone-${i % 3}`} />
                            {row.category}
                          </span>
                          <strong>{money(row.cents / 100)}</strong>
                        </span>
                        <span className="analytics-category-track">
                          <span
                            style={{
                              width: `${(row.cents / a!.totalCents) * 100}%`,
                            }}
                          />
                        </span>
                        <small>
                          {((row.cents / a!.totalCents) * 100).toFixed(1)}% of
                          selected spending
                        </small>
                      </button>
                    ))}
                  </div>
                </section>
              </div>
              <section
                className="analytics-insight-strip"
                aria-label="Financial insights"
              >
                <div>
                  <ArrowUpRight size={19} />
                  <p>
                    <strong>{a.categories[0].category}</strong> accounts for{" "}
                    {((a.categories[0].cents / a.totalCents) * 100).toFixed(1)}%
                    of this view.
                  </p>
                </div>
                <div>
                  <p>
                    Largest expense: <strong>{a.largest?.title}</strong> ·{" "}
                    {money(a.value(a.largest!) / 100)} in this view.
                  </p>
                </div>
                <div>
                  <p>
                    Your shares are{" "}
                    <strong>
                      {a.groupCents
                        ? ((a.personalCents / a.groupCents) * 100).toFixed(1)
                        : 0}
                      %
                    </strong>{" "}
                    of total group spending. Paying a bill and bearing its cost
                    are tracked separately.
                  </p>
                </div>
              </section>
              <section className="analytics-panel">
                <div className="section-title">
                  <div>
                    <h2>Member-wise spending</h2>
                    <p>
                      Selected dates and group · all members, including past
                      members. Identities stay separate across groups.
                    </p>
                  </div>
                </div>
                <div className="analytics-table-scroll">
                  <table className="analytics-table">
                    <thead>
                      <tr>
                        <th>Member / group</th>
                        <th>Paid for expenses</th>
                        <th>Allocated shares</th>
                        <th>Explore</th>
                      </tr>
                    </thead>
                    <tbody>
                      {a.members.map((row) => {
                        const g = store.groups.find(
                            (g) => g.id === row.groupId,
                          ),
                          name = memberName(g, row.id, store.profile);
                        return (
                          <tr key={row.key}>
                            <td>
                              {name}
                              <small>{g?.name}</small>
                            </td>
                            <td>{money(row.paidCents / 100)}</td>
                            <td>{money(row.shareCents / 100)}</td>
                            <td>
                              <button
                                className="text-link"
                                aria-label={`Explore ${name} in ${g?.name}`}
                                onClick={() =>
                                  setDrill({
                                    kind: "member",
                                    key: row.key,
                                    label: `${name} · ${g?.name}`,
                                  })
                                }
                              >
                                View expenses →
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <p className="form-hint">
                  This member table always shows all group members in the date
                  range, even when the charts show only your shares.
                </p>
              </section>
              <section
                className="analytics-panel"
                aria-label="Expense drill-down"
              >
                <div className="section-title">
                  <div>
                    <h2>
                      {drill
                        ? `Explore: ${drill.label}`
                        : "Expenses behind the numbers"}
                    </h2>
                    <p>
                      {details.length} matching expenses · amounts follow the
                      selected spending view
                    </p>
                  </div>
                  {drill && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setDrill(undefined)}
                    >
                      <X size={14} />
                      Clear drill-down
                    </Button>
                  )}
                </div>
                {details.length ? (
                  <div className="analytics-expense-list">
                    {details.map((e) => (
                      <Link
                        key={e.id}
                        to={`/expenses?group=${encodeURIComponent(e.groupId)}`}
                        onClick={(event) => {
                          if (onViewExpense) {
                            event.preventDefault();
                            onViewExpense(e);
                          }
                        }}
                      >
                        <span>
                          <strong>{e.title}</strong>
                          <small>
                            {e.date} ·{" "}
                            {store.groups.find((g) => g.id === e.groupId)?.name}{" "}
                            · {e.category}
                          </small>
                        </span>
                        <strong>{money(a!.value(e) / 100)}</strong>
                        <ArrowUpRight size={15} />
                      </Link>
                    ))}
                  </div>
                ) : (
                  <p className="analytics-empty">
                    No expenses in this chart segment.
                  </p>
                )}
                <p className="form-hint">
                  Download report includes the entire filtered period.
                  Drill-down selections only narrow this list.
                </p>
              </section>
            </>
          )}
        </>
      )}
      <BudgetManager groupId={groupId} />
    </div>
  );
}
