import { useState } from "react";
import { initials } from "../../lib/workspace";
import {
  activeMembers,
  groupCategories,
  groupCategoryLabel,
  memberName,
  groupAnalytics,
} from "../../lib/groups";
import { EmptyState } from "../../components/EmptyState";
import { NavLink } from "react-router-dom";
import { ArrowRight, Plus, Users, Archive, Search } from "lucide-react";
import { Button } from "../../components/ui/button";
import { useStore } from "../../store/useStore";
import { balances } from "../../lib/finance";
import { money } from "../../lib/utils";
export function GroupsSection({
  overview,
  onCreate,
  onSelect,
}: {
  overview: boolean;
  onCreate: () => void;
  onSelect: (id: string) => void;
}) {
  const store = useStore();
  const { groups, expenses, profile } = store;
  const [archived, setArchived] = useState(false);
  const [category, setCategory] = useState("all");
  const [query, setQuery] = useState("");
  const visible = groups.filter(
    (g) =>
      !!g.archivedAt === archived &&
      (category === "all" || (g.category || "custom") === category) &&
      `${g.name} ${g.description}`
        .toLocaleLowerCase()
        .includes(query.toLocaleLowerCase()),
  );
  const activeCount = groups.filter((g) => !g.archivedAt).length;
  return (
    <section className="groups-section">
      <div className="section-title">
        <div>
          <h2>
            Your groups{" "}
            <span className="count-badge">
              {overview ? activeCount : groups.length}
            </span>
          </h2>
          <p>
            {overview
              ? "Different plans. Same good people."
              : "A shared space for every chapter, with all your history kept."}
          </p>
        </div>
        {overview ? (
          <NavLink className="text-link" to="/groups">
            View all groups
            <ArrowRight size={15} />
          </NavLink>
        ) : (
          <Button variant="outline" onClick={onCreate}>
            <Plus size={16} />
            Create group
          </Button>
        )}
      </div>
      {!overview && (
        <div className="group-list-toolbar">
          <div className="group-status-toggle" aria-label="Group status">
            <button aria-pressed={!archived} onClick={() => setArchived(false)}>
              Active <span>{activeCount}</span>
            </button>
            <button aria-pressed={archived} onClick={() => setArchived(true)}>
              <Archive size={14} />
              Archived <span>{groups.length - activeCount}</span>
            </button>
          </div>
          <label className="search-field">
            <Search size={16} />
            <input
              aria-label="Search groups"
              placeholder="Search groups…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <select
            aria-label="Filter group category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            <option value="all">All categories</option>
            {groupCategories.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
      )}
      {!visible.length ? (
        <EmptyState
          icon={archived ? Archive : Users}
          title={
            query || category !== "all"
              ? "No groups match these filters"
              : archived
                ? "No archived groups"
                : groups.length
                  ? "Ready for a new chapter?"
                  : "A space for your people"
          }
          description={
            query || category !== "all"
              ? "Try another name or category. Clearing the filters will show every group in this view."
              : archived
                ? "Groups you archive will appear here, with members, expenses, and balances preserved."
                : "Create a group for a trip, a shared home, or the people you split with. Your past groups remain available in the archived view."
          }
          action={
            query || category !== "all"
              ? "Clear filters"
              : archived
                ? undefined
                : "Create a group"
          }
          onAction={
            query || category !== "all"
              ? () => {
                  setQuery("");
                  setCategory("all");
                }
              : onCreate
          }
        />
      ) : (
        <div className="groups-grid">
          {visible.map((g) => {
            const balance = balances(store, g.id).You || 0,
              members = activeMembers(g),
              a = groupAnalytics(store, g);
            return (
              <button
                key={g.id}
                className="group-card"
                onClick={() => onSelect(g.id)}
                aria-label={`Open ${g.name}`}
              >
                <div
                  className={`group-cover ${g.color} ${g.coverImage ? "has-image" : ""}`}
                >
                  {g.coverImage && <img src={g.coverImage} alt="" />}
                  <span className="cover-shape" />
                  <span className="group-emoji">{g.emoji}</span>
                  <span className="cover-caption">
                    {groupCategoryLabel(g)}
                    {g.archivedAt ? " · Archived" : ""}
                  </span>
                </div>
                <div className="group-info">
                  <h3>{g.name}</h3>
                  <p>
                    {members.length} active members · {a.expenses.length}{" "}
                    expenses
                  </p>
                  <div className="group-card-bottom">
                    <div className="avatar-stack">
                      {members.slice(0, 3).map((key, i) =>
                        g.memberProfiles?.[key]?.avatar ? (
                          <img
                            key={key}
                            className="avatar"
                            src={g.memberProfiles[key].avatar}
                            alt=""
                          />
                        ) : (
                          <span key={key} className={`avatar avatar-${i}`}>
                            {initials(memberName(g, key, profile))}
                          </span>
                        ),
                      )}
                      {members.length > 3 && (
                        <span className="avatar overflow">
                          +{members.length - 3}
                        </span>
                      )}
                    </div>
                    <span
                      className={
                        balance >= 0 ? "balance-positive" : "balance-negative"
                      }
                    >
                      {balance === 0
                        ? expenses.some((e) => e.groupId === g.id)
                          ? "All settled up"
                          : "No expenses yet"
                        : balance > 0
                          ? `You get ${money(balance)}`
                          : `You owe ${money(-balance)}`}
                    </span>
                  </div>
                  {g.budget && (
                    <div className="card-budget">
                      <div>
                        <span>
                          {g.budget.period === "monthly"
                            ? "This month"
                            : "Group budget"}
                        </span>
                        <span>{Math.round(a.budgetPercent)}% used</span>
                      </div>
                      <span className="card-budget-track">
                        <span
                          style={{
                            width: `${Math.min(100, a.budgetPercent)}%`,
                          }}
                        />
                      </span>
                    </div>
                  )}
                </div>
              </button>
            );
          })}
          {!archived && (
            <button className="new-group-card" onClick={onCreate}>
              <span>
                <Plus size={23} />
              </span>
              <strong>A new adventure?</strong>
              <p>Make a group. Make some plans.</p>
              <span className="text-link">
                Create a group
                <ArrowRight size={15} />
              </span>
            </button>
          )}
        </div>
      )}
    </section>
  );
}
