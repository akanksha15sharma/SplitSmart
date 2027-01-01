import { initials } from "../../lib/workspace";
import { EmptyState } from "../../components/EmptyState";
import { NavLink } from "react-router-dom";
import { ArrowRight, Plus, Users } from "lucide-react";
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
  const page = overview ? "overview" : "groups";
  const groupBalances = groups.map((group) => ({
    group,
    balance: balances(store, group.id).You || 0,
  }));
  return (
    <section className="groups-section">
      <div className="section-title">
        <div>
          <h2>
            Your groups <span className="count-badge">{groups.length}</span>
          </h2>
          <p>Different plans. Same good people.</p>
        </div>
        {page === "overview" ? (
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
      {!groups.length ? (
        <EmptyState
          icon={Users}
          title="A space for your people"
          description="Create a group for a trip, a shared home, or a regular get-together. Add the people you split with and keep every expense together."
          action="Create a group"
          onAction={onCreate}
        />
      ) : (
        <div className="groups-grid">
          {groups.map((g) => {
            const balance = groupBalances.find(
              (x) => x.group.id === g.id,
            )!.balance;
            return (
              <button
                key={g.id}
                className="group-card"
                onClick={() => {
                  onSelect(g.id);
                }}
              >
                <div className={`group-cover ${g.color}`}>
                  <span className="cover-shape" />
                  <span className="group-emoji">{g.emoji}</span>

                  <span className="cover-caption">
                    {g.description || "YOUR SHARED SPACE"}
                  </span>
                </div>
                <div className="group-info">
                  <h3>{g.name}</h3>
                  <p>
                    {g.members.length} members ·{" "}
                    {expenses.filter((e) => e.groupId === g.id).length} expenses
                  </p>
                  <div className="group-card-bottom">
                    <div className="avatar-stack">
                      {g.members.slice(0, 3).map((m, i) => (
                        <span key={m} className={`avatar avatar-${i}`}>
                          {initials(m === "You" ? profile?.name || "You" : m)}
                        </span>
                      ))}
                      {g.members.length > 3 && (
                        <span className="avatar overflow">
                          +{g.members.length - 3}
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
                </div>
              </button>
            );
          })}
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
        </div>
      )}
    </section>
  );
}
