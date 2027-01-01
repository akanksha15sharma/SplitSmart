import { GroupDetail } from "../features/groups/GroupDetail";
import { memberLabel, memberName } from "../lib/groups";
import { useMobileNavigation } from "../hooks/useMobileNavigation";
import { downloadFile } from "../lib/backup";
import { initials } from "../lib/workspace";
import { EmptyState } from "../components/EmptyState";
import { GroupForm } from "../features/groups/GroupForm";
import { SettingsPanel } from "../features/settings/SettingsPanel";
import { DashboardInsights } from "../features/dashboard/DashboardInsights";
import { GroupsSection } from "../features/groups/GroupsSection";
import { ExpensesSection } from "../features/expenses/ExpensesSection";
import { BalanceSummary } from "../features/dashboard/BalanceSummary";
import { useEffect, useState } from "react";
import {
  NavLink,
  useLocation,
  useNavigate,
  useSearchParams,
  useParams,
} from "react-router-dom";
import {
  ArrowRight,
  Plus,
  LayoutDashboard,
  Users,
  Receipt,
  ArrowLeftRight,
  Settings,
  ChevronRight,
  UsersRound,
  Sun,
  Moon,
  Check,
  AlertCircle,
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
  { to: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { to: "/groups", label: "My groups", icon: Users },
  { to: "/expenses", label: "All expenses", icon: Receipt },
  { to: "/balances", label: "Balances", icon: ArrowLeftRight },
];
export default function Workspace({
  dark,
  onTheme,
}: {
  dark: boolean;
  onTheme: () => void;
}) {
  const store = useStore();
  const { groups, expenses, settlements, profile, error } = store;
  const name = profile?.name || "You";
  const avatar = initials(name);
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { groupId: detailId } = useParams();
  const page = detailId
    ? "group-detail"
    : pathname === "/dashboard"
      ? "overview"
      : pathname.slice(1);
  const activeGroups = groups.filter((g) => !g.archivedAt);
  const [menu, setMenu] = useState(false);
  const { mobile, sidebar } = useMobileNavigation(menu, () => setMenu(false));
  const [query, setQuery] = useState("");
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedGroup = searchParams.get("group");
  const filter = groups.some((g) => g.id === requestedGroup)
    ? requestedGroup!
    : "all";
  const setFilter = (id: string) =>
    setSearchParams(id === "all" ? {} : { group: id });
  const selectGroup = (id: string) =>
    navigate(`/groups/${encodeURIComponent(id)}`);
  const [expenseModal, setExpenseModal] = useState(false);
  const [edit, setEdit] = useState<Expense>();
  const [groupModal, setGroupModal] = useState(false);
  const [settleModal, setSettleModal] = useState(false);
  const [notice, setNotice] = useState<{
    message: string;
    kind: "success" | "error";
  } | null>(null);
  const notify = (message: string, kind: "success" | "error" = "success") =>
    setNotice({ message, kind });
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    setMenu(false);
    setQuery("");
    document.getElementById("workspace-content")?.focus();
  }, [pathname]);
  useEffect(() => {
    if (notice) {
      const t = setTimeout(() => setNotice(null), 4000);
      return () => clearTimeout(t);
    }
  }, [notice]);
  const groupBalances = groups.map((g) => ({
    group: g,
    balance: balances(store, g.id).You || 0,
  }));
  const owed = groupBalances.reduce((s, g) => s + Math.max(0, g.balance), 0);
  const owing = groupBalances.reduce((s, g) => s + Math.max(0, -g.balance), 0);
  const total =
    expenses.reduce((s, e) => s + Math.round(e.amount * 100), 0) / 100;
  const openExpense = () => {
    setEdit(undefined);
    if (!activeGroups.length) {
      setGroupModal(true);
      return;
    }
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
          memberName(
            groups.find((g) => g.id === e.groupId),
            e.paidBy,
            profile,
          ),
          e.participants
            .map((key) =>
              memberName(
                groups.find((g) => g.id === e.groupId),
                key,
                profile,
              ),
            )
            .join("; "),
        ]
          .map((v) => escape(String(v)))
          .join(","),
      ),
    ].join("\r\n");
    try {
      downloadFile(
        "\uFEFF" + content,
        "splitsmart-expenses.csv",
        "text/csv;charset=utf-8;",
      );
    } catch {
      notify(
        "Your browser could not export this file. Please try again.",
        "error",
      );
      return;
    }
    notify("Expenses download started.");
  };
  return (
    <div className="app-shell">
      <a className="skip-link" href="#workspace-content">
        Skip to content
      </a>
      <aside
        role={mobile && menu ? "dialog" : undefined}
        aria-label="Workspace menu"
        aria-modal={mobile && menu ? true : undefined}
        ref={sidebar}
        inert={mobile && !menu}
        id="workspace-sidebar"
        className={`sidebar ${menu ? "mobile-open" : ""}`}
      >
        <NavLink
          to="/dashboard"
          className="brand"
          aria-label="SplitSmart workspace"
        >
          <span className="brand-mark">
            <ArrowLeftRight size={22} />
          </span>
          SplitSmart<span className="brand-dot">.</span>
        </NavLink>
        {mobile && (
          <button
            className="sidebar-close"
            aria-label="Close navigation"
            onClick={() => setMenu(false)}
          >
            <X size={20} />
          </button>
        )}
        <div className="workspace-label">YOUR WORKSPACE</div>
        <nav aria-label="Workspace navigation">
          {links.map((l) => (
            <NavLink
              key={l.to}
              to={l.to}
              onClick={() => setMenu(false)}
              end
              className={({ isActive }) =>
                `nav-link ${isActive || (l.to === "/groups" && detailId) ? "active" : ""}`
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
              onClick={() => {
                setMenu(false);
                setGroupModal(true);
              }}
            >
              <Plus size={15} />
            </button>
          </div>
          {activeGroups.map((g) => (
            <button
              className="mini-group"
              aria-current={
                detailId === g.id || (page === "expenses" && filter === g.id)
                  ? "page"
                  : undefined
              }
              key={g.id}
              onClick={() => {
                selectGroup(g.id);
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
          <NavLink
            to="/settings"
            className="nav-link"
            onClick={() => setMenu(false)}
          >
            <Settings size={19} />
            Settings
          </NavLink>
          <button
            className="profile"
            onClick={() => {
              setMenu(false);
              navigate("/settings");
            }}
            aria-label="Edit your profile"
          >
            <span className="avatar you">{avatar}</span>
            <span>
              <strong>{name}</strong>
              <small>Personal workspace</small>
            </span>
            <ChevronRight size={15} />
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
      <div className="main-shell" inert={mobile && menu}>
        <header className="topbar">
          <div className="breadcrumb">
            <button
              className="mobile-toggle"
              aria-label="Toggle navigation"
              aria-expanded={menu}
              aria-controls="workspace-sidebar"
              onClick={() => setMenu(!menu)}
            >
              {menu ? <X /> : <Menu />}
            </button>
            <span>Workspace</span>
            <span className="slash">/</span>
            <strong>
              {page === "group-detail"
                ? groups.find((g) => g.id === detailId)?.name
                : page === "overview"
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
              onClick={onTheme}
            >
              {dark ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            <span className="avatar you small">{avatar}</span>
          </div>
        </header>
        <main id="workspace-content" tabIndex={-1}>
          {error && (
            <div className="error-banner" role="alert">
              {error}
            </div>
          )}
          <>
            {page !== "group-detail" && (
              <div className="page-heading">
                <div>
                  <div className="eyebrow">
                    A LITTLE LESS OWING. A LOT MORE LIVING.
                  </div>
                  <h1>
                    {page === "overview"
                      ? `Welcome${expenses.length ? " back" : ""}, ${name.split(" ")[0]}.`
                      : page === "groups" || page === "group-detail"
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
                      : page === "groups" || page === "group-detail"
                        ? "Shared adventures start with a group."
                        : page === "expenses"
                          ? "All your shared spending, in one tidy place."
                          : page === "balances"
                            ? "Simple balances. More time for the good stuff."
                            : "Your workspace, your preferences, your data."}
                  </p>
                </div>
                <Button onClick={openExpense}>
                  <Plus size={17} />
                  {activeGroups.length
                    ? "Add expense"
                    : groups.length
                      ? "Create a group"
                      : "Create your first group"}
                </Button>
              </div>
            )}
            {page === "group-detail" && detailId && (
              <GroupDetail
                key={detailId}
                id={detailId}
                onExpense={openExpense}
                onEditExpense={(e) => {
                  setEdit(e);
                  setExpenseModal(true);
                }}
              />
            )}
            {page === "overview" && (
              <>
                <BalanceSummary
                  owed={owed}
                  owing={owing}
                  total={total}
                  groupCount={groups.length}
                />
                <DashboardInsights
                  onCreateGroup={() => setGroupModal(true)}
                  onAddExpense={openExpense}
                />
              </>
            )}
            {(page === "overview" || page === "groups") && (
              <GroupsSection
                overview={page === "overview"}
                onCreate={() => setGroupModal(true)}
                onSelect={(id) => {
                  selectGroup(id);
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
                    Settlements record payments you’ve made outside SplitSmart.
                  </p>
                  <Button
                    disabled={
                      !groups.some((g) =>
                        debts(store, g.id).some(
                          (d) => d.from === "You" || d.to === "You",
                        ),
                      )
                    }
                    onClick={() => setSettleModal(true)}
                  >
                    <ArrowLeftRight size={17} />
                    Settle up
                  </Button>
                </div>
                {!groups.length && (
                  <EmptyState
                    icon={UsersRound}
                    title="Balances start with your people"
                    description="Create a group and add an expense. We’ll work out who owes what, down to the last cent."
                    action="Create your first group"
                    onAction={() => setGroupModal(true)}
                  />
                )}
                <div className="balance-grid">
                  {activeGroups.map((g) => (
                    <div className="balance-card" key={g.id}>
                      <h2>
                        {g.emoji} {g.name}
                      </h2>
                      {debts(store, g.id).length ? (
                        debts(store, g.id).map((d, i) => (
                          <div className="debt-row" key={i}>
                            <span>
                              {memberLabel(g, d.from, profile)}{" "}
                              <ArrowRight size={14} />{" "}
                              {memberLabel(g, d.to, profile)}
                            </span>
                            <strong>{money(d.amount)}</strong>
                          </div>
                        ))
                      ) : (
                        <p className="green-text">
                          {expenses.some((e) => e.groupId === g.id)
                            ? "All settled up."
                            : "No expenses yet. Add one to start tracking this group."}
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
                        {memberLabel(
                          groups.find((g) => g.id === s.groupId),
                          s.from,
                          profile,
                        )}{" "}
                        paid{" "}
                        {memberLabel(
                          groups.find((g) => g.id === s.groupId),
                          s.to,
                          profile,
                        )}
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
              <SettingsPanel
                dark={dark}
                onTheme={onTheme}
                exportCSV={exportCSV}
                onNotice={notify}
              />
            )}
            {![
              "overview",
              "groups",
              "expenses",
              "balances",
              "settings",
              "group-detail",
            ].includes(page) && (
              <NavLink to="/dashboard">Return to overview →</NavLink>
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
        </main>
      </div>
      <Dialog
        open={expenseModal}
        onOpenChange={setExpenseModal}
        title={
          edit
            ? groups.find((g) => g.id === edit.groupId)?.archivedAt
              ? "Expense details"
              : "Edit expense"
            : "Add an expense"
        }
        description="The good times are shared. The math is on us."
      >
        {expenseModal && groups.length > 0 && (
          <ExpenseForm
            key={edit?.id || "new"}
            expense={edit}
            initialGroup={detailId || (filter !== "all" ? filter : undefined)}
            onDone={() => {
              setExpenseModal(false);
              notify(edit ? "Expense updated" : "Expense added");
            }}
          />
        )}
      </Dialog>
      <Dialog
        open={groupModal}
        onOpenChange={setGroupModal}
        title="A new group, a new adventure"
        description="Bring your people together. You can start splitting right away."
      >
        <GroupForm
          onDone={(id) => {
            setGroupModal(false);
            notify("Your group is ready. Add your first shared expense.");
            selectGroup(id);
          }}
        />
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
                      {memberLabel(g, d.from, profile)} →{" "}
                      {memberLabel(g, d.to, profile)}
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
                        notify("Payment recorded. All looking better!");
                      } catch {
                        notify(
                          "Could not save payment. Please try again.",
                          "error",
                        );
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
        <div
          className={`toast ${notice.kind === "error" ? "toast-error" : ""}`}
          role={notice.kind === "error" ? "alert" : "status"}
        >
          {notice.kind === "error" ? (
            <AlertCircle size={17} />
          ) : (
            <Check size={17} />
          )}
          {notice.message}
          <button
            aria-label="Dismiss notification"
            onClick={() => setNotice(null)}
          >
            <X size={15} />
          </button>
        </div>
      )}
    </div>
  );
}
