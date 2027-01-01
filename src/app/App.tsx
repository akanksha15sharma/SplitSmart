import { readTheme, saveTheme } from "../lib/theme";
import { GroupsSection } from "../features/groups/GroupsSection";
import { ExpensesSection } from "../features/expenses/ExpensesSection";
import { BalanceSummary } from "../features/dashboard/BalanceSummary";
import { WelcomeBanner } from "../features/dashboard/WelcomeBanner";
import { useEffect, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Plus,
  LayoutDashboard,
  Users,
  Receipt,
  ArrowLeftRight,
  Settings,
  ChevronDown,
  Sun,
  Moon,
  Download,
  Check,
  Menu,
  X,
} from "lucide-react";
import { useStore } from "../store/useStore";
import { money, today } from "../lib/utils";
import { balances, debts } from "../lib/finance";
import { Button } from "../components/ui/button";
import { Dialog } from "../components/ui/dialog";
import { ExpenseForm } from "../features/expenses/ExpenseForm";
import type { Expense } from "../types";
const links = [
  { to: "/", label: "Overview", icon: LayoutDashboard },
  { to: "/groups", label: "My groups", icon: Users },
  { to: "/expenses", label: "All expenses", icon: Receipt },
  { to: "/balances", label: "Balances", icon: ArrowLeftRight },
];
export default function App() {
  const store = useStore();
  const { groups, expenses, settlements, ready, error } = store;
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const page = pathname.split("/")[1] || "overview";
  const [dark, setDark] = useState(readTheme);
  const [menu, setMenu] = useState(false);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [expenseModal, setExpenseModal] = useState(false);
  const [edit, setEdit] = useState<Expense>();
  const [groupModal, setGroupModal] = useState(false);
  const [settleModal, setSettleModal] = useState(false);
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    void useStore.getState().init();
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    saveTheme(dark);
  }, [dark]);
  useEffect(() => {
    setMenu(false);
    setQuery("");
  }, [pathname]);
  useEffect(() => {
    if (notice) {
      const t = setTimeout(() => setNotice(""), 4000);
      return () => clearTimeout(t);
    }
  }, [notice]);
  const groupBalances = groups.map((g) => ({
    group: g,
    balance: balances(store, g.id).You || 0,
  }));
  const owed = groupBalances.reduce((s, g) => s + Math.max(0, g.balance), 0);
  const owing = groupBalances.reduce((s, g) => s + Math.max(0, -g.balance), 0);
  const total = expenses.reduce((s, e) => s + e.amount, 0);
  const openExpense = () => {
    setEdit(undefined);
    setExpenseModal(true);
  };
  const exportCSV = () => {
    const escape = (s: string) =>
      '"' + (/^[=+@\-\t\r]/.test(s) ? "'" + s : s).replace(/"/g, '""') + '"';
    const content = [
      "Date,Description,Amount (USD),Group,Paid by,Participants",
      ...expenses.map((e) =>
        [
          e.date,
          e.title,
          e.amount.toFixed(2),
          groups.find((g) => g.id === e.groupId)?.name || "",
          e.paidBy,
          e.participants.join("; "),
        ]
          .map((v) => escape(String(v)))
          .join(","),
      ),
    ].join("\r\n");
    const url = URL.createObjectURL(
      new Blob(["\uFEFF" + content], { type: "text/csv;charset=utf-8;" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "splitsmart-expenses.csv";
    a.click();
    URL.revokeObjectURL(url);
    setNotice("Expenses exported");
  };
  return (
    <div className="app-shell">
      <aside className={`sidebar ${menu ? "mobile-open" : ""}`}>
        <NavLink to="/" className="brand">
          <span className="brand-mark">
            <ArrowLeftRight size={22} />
          </span>
          SplitSmart<span className="brand-dot">.</span>
        </NavLink>
        <div className="workspace-label">YOUR WORKSPACE</div>
        <nav>
          {links.map((l) => (
            <NavLink
              key={l.to}
              to={l.to}
              end
              className={({ isActive }) =>
                `nav-link ${isActive ? "active" : ""}`
              }
            >
              <l.icon size={19} />
              {l.label}
              {l.label === "My groups" && (
                <span className="nav-count">{groups.length}</span>
              )}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-groups">
          <div className="workspace-label">
            YOUR GROUPS
            <button
              aria-label="Create group"
              onClick={() => setGroupModal(true)}
            >
              <Plus size={15} />
            </button>
          </div>
          {groups.map((g) => (
            <button
              className="mini-group"
              key={g.id}
              onClick={() => {
                navigate("/expenses");
                setFilter(g.id);
                setMenu(false);
              }}
            >
              <span>{g.emoji}</span>
              {g.name}
            </button>
          ))}
        </div>
        <div className="sidebar-bottom">
          <div className="sidebar-note">
            <span>
              Good friends.
              <br />
              Clear balances.
            </span>
            <div className="note-doodle">✳</div>
            <p>
              Make room for the memories.
              <br />
              We’ll handle the math.
            </p>
          </div>
          <NavLink to="/settings" className="nav-link">
            <Settings size={19} />
            Settings
          </NavLink>
          <button
            className="profile"
            onClick={() => setNotice("This is your personal, local workspace.")}
          >
            <span className="avatar you">JD</span>
            <span>
              <strong>Jamie Davis</strong>
              <small>Personal workspace</small>
            </span>
            <ChevronDown size={15} />
          </button>
        </div>
      </aside>
      {menu && (
        <button
          className="mobile-scrim"
          aria-label="Close navigation"
          onClick={() => setMenu(false)}
        />
      )}
      <div className="main-shell">
        <header className="topbar">
          <div className="breadcrumb">
            <button
              className="mobile-toggle"
              aria-label="Toggle navigation"
              onClick={() => setMenu(!menu)}
            >
              {menu ? <X /> : <Menu />}
            </button>
            <span>Workspace</span>
            <span className="slash">/</span>
            <strong>
              {page === "overview"
                ? "Overview"
                : page === "groups"
                  ? "My groups"
                  : page === "expenses"
                    ? "All expenses"
                    : page === "balances"
                      ? "Balances"
                      : "Settings"}
            </strong>
          </div>
          <div className="topbar-right">
            <span className="local-status">
              <span />
              All yours, all on-device
            </span>
            <button
              className="theme-toggle"
              aria-label={dark ? "Use light theme" : "Use dark theme"}
              onClick={() => setDark(!dark)}
            >
              {dark ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            <span className="avatar you small">JD</span>
          </div>
        </header>
        <main>
          {error && (
            <div className="error-banner" role="alert">
              {error}
            </div>
          )}
          {!ready ? (
            <div className="loading">Getting your workspace ready…</div>
          ) : (
            <>
              <div className="page-heading">
                <div>
                  <div className="eyebrow">
                    A LITTLE LESS OWING. A LOT MORE LIVING.
                  </div>
                  <h1>
                    {page === "overview"
                      ? "Hey Jamie, all looking good"
                      : page === "groups"
                        ? "Your people. Your plans."
                        : page === "expenses"
                          ? "Every little expense."
                          : page === "balances"
                            ? "Let’s clear things up."
                            : page === "settings"
                              ? "Make yourself at home."
                              : "Page not found"}
                    {page === "overview" && <span className="wave">✳</span>}
                  </h1>
                  <p>
                    {page === "overview"
                      ? "Here’s where things stand with you and your people."
                      : page === "groups"
                        ? "Shared adventures start with a group."
                        : page === "expenses"
                          ? "All your shared spending, in one tidy place."
                          : page === "balances"
                            ? "Simple balances. More time for the good stuff."
                            : "A little workspace that’s entirely yours."}
                  </p>
                </div>
                <Button onClick={openExpense}>
                  <Plus size={17} />
                  Add expense
                </Button>
              </div>
              {page === "overview" && (
                <>
                  <BalanceSummary
                    owed={owed}
                    owing={owing}
                    total={total}
                    groupCount={groups.length}
                  />
                  <WelcomeBanner onCreateGroup={() => setGroupModal(true)} />
                </>
              )}
              {(page === "overview" || page === "groups") && (
                <GroupsSection
                  overview={page === "overview"}
                  onCreate={() => setGroupModal(true)}
                  onSelect={(id) => {
                    navigate("/expenses");
                    setFilter(id);
                  }}
                />
              )}
              {(page === "overview" || page === "expenses") && (
                <ExpensesSection
                  overview={page === "overview"}
                  filter={filter}
                  setFilter={setFilter}
                  query={query}
                  setQuery={setQuery}
                  openExpense={openExpense}
                  exportCSV={exportCSV}
                  onEdit={(e) => {
                    setEdit(e);
                    setExpenseModal(true);
                  }}
                />
              )}
              {page === "balances" && (
                <>
                  <div className="balance-heading">
                    <p>
                      Settlements record payments you’ve made outside
                      SplitSmart.
                    </p>
                    <Button onClick={() => setSettleModal(true)}>
                      <ArrowLeftRight size={17} />
                      Settle up
                    </Button>
                  </div>
                  <div className="balance-grid">
                    {groups.map((g) => (
                      <div className="balance-card" key={g.id}>
                        <h2>
                          {g.emoji} {g.name}
                        </h2>
                        {debts(store, g.id).length ? (
                          debts(store, g.id).map((d, i) => (
                            <div className="debt-row" key={i}>
                              <span>
                                {d.from} <ArrowRight size={14} /> {d.to}
                              </span>
                              <strong>{money(d.amount)}</strong>
                            </div>
                          ))
                        ) : (
                          <p className="green-text">
                            All settled up. Good feeling, right?
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                  <div className="section-title history-title">
                    <h2>Settlement history</h2>
                  </div>
                  {settlements.length ? (
                    settlements.map((s) => (
                      <div className="settlement-row" key={s.id}>
                        <Check size={17} />
                        <span>
                          {s.from} paid {s.to}
                          <small>
                            {groups.find((g) => g.id === s.groupId)?.name} ·{" "}
                            {s.date}
                          </small>
                        </span>
                        <strong>{money(s.amount)}</strong>
                      </div>
                    ))
                  ) : (
                    <div className="empty-state">
                      <ArrowLeftRight />
                      <h3>A fresh start</h3>
                      <p>Your recorded settlements will appear here.</p>
                    </div>
                  )}
                </>
              )}
              {page === "settings" && (
                <div className="settings-card">
                  <h2>Your personal workspace</h2>
                  <p>
                    SplitSmart stores your data in this browser with IndexedDB.
                    There are no accounts, cloud sync, or payment transfers.
                    Clearing browser data removes your workspace.
                  </p>
                  <div className="setting-row">
                    <div>
                      <strong>Appearance</strong>
                      <p>Choose a comfortable view.</p>
                    </div>
                    <Button variant="outline" onClick={() => setDark(!dark)}>
                      {dark ? <Sun size={16} /> : <Moon size={16} />}Use{" "}
                      {dark ? "light" : "dark"} theme
                    </Button>
                  </div>
                  <div className="setting-row">
                    <div>
                      <strong>Export expenses</strong>
                      <p>Download a CSV copy of all your expenses.</p>
                    </div>
                    <Button variant="outline" onClick={exportCSV}>
                      <Download size={16} />
                      Export CSV
                    </Button>
                  </div>
                  <div className="setting-row">
                    <div>
                      <strong>Currency</strong>
                      <p>All expenses and settlements use US dollars (USD).</p>
                    </div>
                    <span className="pill">USD $</span>
                  </div>
                </div>
              )}
              {![
                "overview",
                "groups",
                "expenses",
                "balances",
                "settings",
              ].includes(page) && (
                <NavLink to="/">Return to overview →</NavLink>
              )}
              <footer className="page-footer">
                <span className="footer-brand">
                  <ArrowLeftRight size={14} />
                  SplitSmart
                </span>
                <span>
                  Made for the moments that matter.
                  <span className="footer-flower">✳</span>
                </span>
              </footer>
            </>
          )}
        </main>
      </div>
      <Dialog
        open={expenseModal}
        onOpenChange={setExpenseModal}
        title={edit ? "Edit expense" : "Add an expense"}
        description="The good times are shared. The math is on us."
      >
        <ExpenseForm
          key={edit?.id || "new"}
          expense={edit}
          initialGroup={filter !== "all" ? filter : undefined}
          onDone={() => {
            setExpenseModal(false);
            setNotice(edit ? "Expense updated" : "Expense added");
          }}
        />
      </Dialog>
      <Dialog
        open={groupModal}
        onOpenChange={setGroupModal}
        title="A new group, a new adventure"
        description="Bring your people together. You can start splitting right away."
      >
        <form
          className="form-grid"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            if (!String(f.get("name")).trim()) {
              setNotice("Enter a group name.");
              return;
            }
            const members = Array.from(
              new Set([
                "You",
                ...String(f.get("members"))
                  .split(",")
                  .map((s) => s.trim())
                  .filter(Boolean),
              ]),
            );
            setSaving(true);
            try {
              await store.addGroup({
                id: crypto.randomUUID(),
                name: String(f.get("name")).trim(),
                emoji: String(f.get("emoji")),
                color: ["sage", "peach", "lavender"][groups.length % 3],
                members,
                description: "",
              });
              setGroupModal(false);
              setNotice("Your group is ready");
            } catch {
              setNotice("Could not save group. Please try again.");
            } finally {
              setSaving(false);
            }
          }}
        >
          <label className="full">
            Group name
            <input
              name="name"
              required
              maxLength={50}
              placeholder="e.g. Summer in Italy"
            />
          </label>
          <label className="full">
            Pick a little personality
            <select name="emoji">
              <option>🌴</option>
              <option>🏡</option>
              <option>🍸</option>
              <option>🏕️</option>
              <option>🍕</option>
              <option>✈️</option>
            </select>
          </label>
          <label className="full">
            Friends’ names, separated by commas
            <input
              name="members"
              required
              placeholder="Alex, Sarah, Mike"
              maxLength={300}
            />
          </label>
          <p className="form-hint full">
            You’re included automatically. Names are local labels; no
            invitations are sent.
          </p>
          <div className="form-actions full">
            <Button disabled={saving}>
              {saving ? "Creating…" : "Create group"}
            </Button>
          </div>
        </form>
      </Dialog>
      <Dialog
        open={settleModal}
        onOpenChange={setSettleModal}
        title="A clean slate feels good"
        description="Record a payment you’ve already made. No money is transferred."
      >
        <div className="settle-options">
          {groups.flatMap((g) =>
            debts(store, g.id)
              .filter((d) => d.from === "You" || d.to === "You")
              .map((d, i) => (
                <div className="settle-option" key={g.id + i}>
                  <div>
                    <strong>
                      {d.from} → {d.to}
                    </strong>
                    <small>
                      {g.emoji} {g.name} · {money(d.amount)}
                    </small>
                  </div>
                  <Button
                    disabled={saving}
                    size="sm"
                    onClick={async () => {
                      setSaving(true);
                      try {
                        await store.settle({
                          id: crypto.randomUUID(),
                          groupId: g.id,
                          ...d,
                          date: today(),
                        });
                        setSettleModal(false);
                        setNotice("Payment recorded. All looking better!");
                      } catch {
                        setNotice("Could not save payment. Please try again.");
                      } finally {
                        setSaving(false);
                      }
                    }}
                  >
                    Record payment
                  </Button>
                </div>
              )),
          )}
          {!groups.some((g) =>
            debts(store, g.id).some((d) => d.from === "You" || d.to === "You"),
          ) && <p>You’re all settled up!</p>}
        </div>
      </Dialog>
      {notice && (
        <div className="toast" role="status">
          <Check size={17} />
          {notice}
        </div>
      )}
    </div>
  );
}
