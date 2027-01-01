import { useState } from "react";
import { Link, useSearchParams, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  Plus,
  Settings,
  Archive,
  RotateCcw,
  Users,
  Receipt,
  ChartNoAxesCombined,
  ArrowRight,
  Check,
  UserRound,
  ShieldCheck,
} from "lucide-react";
import { useStore } from "../../store/useStore";
import {
  activeMembers,
  groupAnalytics,
  groupCategoryLabel,
  memberName,
  memberLabel,
} from "../../lib/groups";
import { balances, debts } from "../../lib/finance";
import { initials } from "../../lib/workspace";
import { money, today } from "../../lib/utils";
import { downloadFile } from "../../lib/backup";
import { Button } from "../../components/ui/button";
import { Dialog } from "../../components/ui/dialog";
import { EmptyState } from "../../components/EmptyState";
import { GroupForm } from "./GroupForm";
import { MemberForm } from "./MemberForm";
import { BudgetProgress, GroupAnalytics } from "./GroupAnalytics";
import { ExpensesSection } from "../expenses/ExpensesSection";
import type { Expense } from "../../types";
export function GroupDetail({
  id,
  onExpense,
  onEditExpense,
}: {
  id: string;
  onExpense: () => void;
  onEditExpense: (expense: Expense) => void;
}) {
  const store = useStore();
  const group = store.groups.find((g) => g.id === id);
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const tab = ["overview", "members", "history", "analytics"].includes(
    params.get("tab") || "",
  )
    ? params.get("tab")!
    : "overview";
  const [editing, setEditing] = useState(false);
  const [member, setMember] = useState<{ id?: string } | null>(null);
  const [confirm, setConfirm] = useState<{
    kind: "archive" | "remove" | "restore" | "payment";
    id?: string;
    payment?: { from: string; to: string; amount: number };
  } | null>(null);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(false);
  if (!group)
    return (
      <EmptyState
        icon={Users}
        title="This group isn’t here"
        description="It may not exist on this device. Your other groups are still available."
        action="Back to groups"
        onAction={() => {
          navigate("/groups");
        }}
      />
    );
  const a = groupAnalytics(store, group);
  const b = balances(store, group.id);
  const archived = !!group.archivedAt;
  const active = activeMembers(group);
  const past = group.members.filter((key) => !active.includes(key));
  const outstanding = debts(store, group.id);
  const showSuccess = (message: string) => {
    setSuccess(message);
    setError("");
  };
  const exportGroup = () => {
    const escape = (s: string) =>
      '"' + (/^[=+@\-\t\r]/.test(s) ? "'" + s : s).replace(/"/g, '""') + '"';
    try {
      downloadFile(
        [
          "Date,Expense,Amount (USD),Paid by,Participants",
          ...a.expenses.map((e) =>
            [
              e.date,
              e.title,
              e.amount.toFixed(2),
              memberName(group, e.paidBy, store.profile),
              e.participants
                .map((key) => memberName(group, key, store.profile))
                .join("; "),
            ]
              .map(escape)
              .join(","),
          ),
        ].join("\r\n"),
        "splitsmart-group-expenses.csv",
        "text/csv;charset=utf-8;",
      );
      showSuccess("Group expense download started.");
    } catch {
      setError("The export could not be downloaded. Please try again.");
    }
  };
  const renderMember = (key: string) => {
    const detail = group.memberProfiles?.[key],
      net = b[key] || 0,
      removed = !!detail?.removedAt;
    return (
      <article className="member-card" key={key}>
        <div className="member-card-top">
          {detail?.avatar ? (
            <img className="member-photo" src={detail.avatar} alt="" />
          ) : (
            <span className="member-photo member-initials">
              {initials(memberName(group, key, store.profile))}
            </span>
          )}
          <div>
            <h3>{memberLabel(group, key, store.profile)}</h3>
            <p>
              {removed
                ? "Past member"
                : key === "You"
                  ? "Your local profile"
                  : "Local member profile"}
            </p>
          </div>
        </div>
        {detail?.email && <p className="member-email">{detail.email}</p>}
        {detail?.note && <p className="member-note">{detail.note}</p>}
        <div
          className={`member-net ${net > 0 ? "positive" : net < 0 ? "negative" : ""}`}
        >
          <span>
            {net > 0 ? "Gets back" : net < 0 ? "Owes" : "Settled balance"}
          </span>
          <strong>{money(Math.abs(net))}</strong>
        </div>
        <div className="member-card-actions">
          {key === "You" ? (
            <Button
              variant="outline"
              size="sm"
              disabled={archived}
              onClick={() => {
                setError("");
                setMember({ id: key });
              }}
            >
              Edit profile
            </Button>
          ) : (
            <>
              <Button
                variant="outline"
                size="sm"
                disabled={archived}
                onClick={() => {
                  setError("");
                  setMember({ id: key });
                }}
              >
                Edit profile
              </Button>
              {removed ? (
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={archived}
                  onClick={() => {
                    setError("");
                    setConfirm({ kind: "restore", id: key });
                  }}
                >
                  <RotateCcw size={13} />
                  Restore member
                </Button>
              ) : (
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={archived || Math.round(net * 100) !== 0}
                  onClick={() => {
                    setError("");
                    setConfirm({ kind: "remove", id: key });
                  }}
                >
                  Remove member
                </Button>
              )}
            </>
          )}
        </div>
        {key !== "You" && !removed && net !== 0 && (
          <p className="form-hint removal-blocked">
            Settle this balance before removing this member.
          </p>
        )}
      </article>
    );
  };
  return (
    <div className="group-detail">
      <Link to="/groups" className="group-back">
        <ArrowLeft size={15} />
        All groups
      </Link>
      <section
        className={`group-detail-cover ${group.color} ${group.coverImage ? "has-image" : ""}`}
      >
        {group.coverImage && (
          <img src={group.coverImage} alt={`${group.name} cover`} />
        )}
        <div className="group-cover-content">
          <span className="group-type-pill">
            {group.emoji} {groupCategoryLabel(group)}
            {archived && <span>· Archived</span>}
          </span>
          <h1>{group.name}</h1>
          <p>
            {group.description ||
              "A shared space for your people and everything you split."}
          </p>
          <span className="group-cover-meta">
            {active.length} active {active.length === 1 ? "member" : "members"}
            {past.length > 0 && ` · ${past.length} past`} · {a.expenses.length}{" "}
            expenses
          </span>
        </div>
        <div className="group-cover-actions">
          {archived ? (
            <Button
              variant="outline"
              onClick={() => {
                setError("");
                setConfirm({ kind: "archive" });
              }}
            >
              <RotateCcw size={15} />
              Restore group
            </Button>
          ) : (
            <>
              <Button onClick={onExpense}>
                <Plus size={15} />
                Add expense
              </Button>
              <Button variant="outline" onClick={() => setEditing(true)}>
                <Settings size={15} />
                Edit group
              </Button>
            </>
          )}
        </div>
      </section>
      {archived && (
        <div className="archive-notice">
          <Archive size={18} />
          <p>
            This group is archived. History and balances are preserved. Restore
            it to edit expenses, budgets, or members. Existing payments can
            still be recorded below.
          </p>
        </div>
      )}
      {error && (
        <div className="error-banner" role="alert">
          {error}
        </div>
      )}
      {success && (
        <div className="inline-notice" role="status">
          <Check size={16} />
          {success}
          <button
            aria-label="Dismiss group notification"
            onClick={() => setSuccess("")}
          >
            ×
          </button>
        </div>
      )}
      <nav className="group-tabs" aria-label="Group sections">
        {[
          { key: "overview", label: "Overview", icon: Users },
          { key: "members", label: "Members", icon: UserRound },
          { key: "history", label: "Expense history", icon: Receipt },
          { key: "analytics", label: "Analytics", icon: ChartNoAxesCombined },
        ].map((item) => (
          <Link
            key={item.key}
            to={`?tab=${item.key}`}
            aria-current={tab === item.key ? "page" : undefined}
          >
            <item.icon size={16} />
            {item.label}
          </Link>
        ))}
      </nav>
      {tab === "overview" && (
        <>
          <div className="group-metrics">
            <div>
              <span>Total spending</span>
              <strong>{money(a.totalCents / 100)}</strong>
              <small>All expenses · all time</small>
            </div>
            <div>
              <span>Your balance</span>
              <strong>{money(Math.abs(b.You || 0))}</strong>
              <small>
                {(b.You || 0) > 0
                  ? "Owed to you"
                  : (b.You || 0) < 0
                    ? "You owe"
                    : "All settled"}
              </small>
            </div>
            <div>
              <span>Payments recorded</span>
              <strong>{a.settlements.length}</strong>
              <small>No money transferred in SplitSmart</small>
            </div>
          </div>
          <BudgetProgress group={group} onEdit={() => setEditing(true)} />
          <section className="group-panel">
            <div className="section-title">
              <div>
                <h2>Who owes what</h2>
                <p>Simplified payments within this group.</p>
              </div>
              <Link className="text-link" to="?tab=members">
                Individual balances
                <ArrowRight size={14} />
              </Link>
            </div>
            {outstanding.length ? (
              <div className="group-debts">
                {outstanding.map((debt, i) => (
                  <div key={i}>
                    <span>
                      {memberName(group, debt.from, store.profile)}
                      <ArrowRight size={14} />
                      {memberName(group, debt.to, store.profile)}
                    </span>
                    <strong>{money(debt.amount)}</strong>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={busy}
                      onClick={() => {
                        setError("");
                        setConfirm({ kind: "payment", payment: debt });
                      }}
                    >
                      Record payment
                    </Button>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState
                icon={ShieldCheck}
                title={a.expenses.length ? "All settled up" : "No balances yet"}
                description={
                  a.expenses.length
                    ? "Every recorded share is accounted for. Your history stays available."
                    : "Add a shared expense to see how much each person owes."
                }
              />
            )}
          </section>
          <section className="group-panel">
            <div className="section-title">
              <h2>Recent expenses</h2>
              <Link className="text-link" to="?tab=history">
                Full history
                <ArrowRight size={14} />
              </Link>
            </div>
            {a.expenses.length ? (
              <div className="group-recent">
                {[...a.expenses]
                  .sort((x, y) => y.date.localeCompare(x.date))
                  .slice(0, 5)
                  .map((expense) => (
                    <button
                      key={expense.id}
                      onClick={() => onEditExpense(expense)}
                    >
                      <span className="expense-category">
                        <Receipt size={18} />
                      </span>
                      <span>
                        <strong>{expense.title}</strong>
                        <small>
                          {expense.date} · Paid by{" "}
                          {memberName(group, expense.paidBy, store.profile)}
                        </small>
                      </span>
                      <strong>{money(expense.amount)}</strong>
                      <ArrowRight size={14} />
                    </button>
                  ))}
              </div>
            ) : (
              <EmptyState
                icon={Receipt}
                title="Your first shared expense"
                description={
                  archived
                    ? "Restore this group when you’re ready to add expenses."
                    : "Add something you shared and keep the details together."
                }
                action={archived ? undefined : "Add your first expense"}
                onAction={onExpense}
              />
            )}
          </section>
        </>
      )}
      {tab === "members" && (
        <section>
          <div className="section-title">
            <div>
              <h2>
                Your people <span className="count-badge">{active.length}</span>
              </h2>
              <p>
                Profiles are local labels. No accounts, invites, or shared
                access.
              </p>
            </div>
            <Button
              disabled={archived || active.length >= 30}
              onClick={() => {
                setError("");
                setMember({});
              }}
            >
              <Plus size={15} />
              Add member
            </Button>
          </div>
          <div className="member-grid">{active.map(renderMember)}</div>
          {past.length > 0 && (
            <details className="past-members">
              <summary>
                Past members ({past.length}) · financial history kept
              </summary>
              <div className="member-grid">{past.map(renderMember)}</div>
            </details>
          )}
        </section>
      )}
      {tab === "history" && (
        <>
          <ExpensesSection
            overview={false}
            lockedGroup={group.id}
            filter={group.id}
            setFilter={() => {}}
            query={query}
            setQuery={setQuery}
            openExpense={onExpense}
            exportCSV={exportGroup}
            onEdit={onEditExpense}
          />
          <section className="group-panel group-payment-history">
            <div className="section-title">
              <h2>Recorded payments</h2>
              <span>External payments · no money transferred here</span>
            </div>
            {a.settlements.length ? (
              <div className="group-recent">
                {[...a.settlements]
                  .sort((x, y) => y.date.localeCompare(x.date))
                  .map((payment) => (
                    <div className="group-payment-row" key={payment.id}>
                      <Check size={17} />
                      <span>
                        <strong>
                          {memberName(group, payment.from, store.profile)} →{" "}
                          {memberName(group, payment.to, store.profile)}
                        </strong>
                        <small>{payment.date}</small>
                      </span>
                      <strong>{money(payment.amount)}</strong>
                    </div>
                  ))}
              </div>
            ) : (
              <EmptyState
                icon={Receipt}
                title="No payments recorded"
                description="When a balance is paid outside SplitSmart, record it from the group overview. Every recorded payment will stay in this history."
              />
            )}
          </section>
        </>
      )}
      {tab === "analytics" && (
        <>
          <BudgetProgress group={group} onEdit={() => setEditing(true)} />
          <GroupAnalytics group={group} />
        </>
      )}
      <Dialog
        open={editing}
        onOpenChange={setEditing}
        title="Edit group details"
        description="Update your group’s details and budget. Members and financial history stay intact."
      >
        <GroupForm
          group={group}
          onDone={() => {
            setEditing(false);
            showSuccess("Group details saved.");
          }}
        />
      </Dialog>
      <Dialog
        open={!!member}
        onOpenChange={(value) => {
          if (!value) setMember(null);
        }}
        title={member?.id ? "Member profile" : "Add a member"}
        description="Keep a local profile without changing any financial references."
      >
        {member && (
          <MemberForm
            key={member.id || "new"}
            group={group}
            memberId={member.id}
            onDone={() => {
              setMember(null);
              showSuccess("Member profile saved.");
            }}
          />
        )}
      </Dialog>
      <Dialog
        open={!!confirm}
        busy={busy}
        onOpenChange={(value) => {
          if (!value && !busy) {
            setConfirm(null);
            setError("");
          }
        }}
        title={
          confirm?.kind === "payment"
            ? "Record an external payment"
            : confirm?.kind === "archive"
              ? archived
                ? "Restore this group?"
                : "Archive this group?"
              : confirm?.kind === "remove"
                ? "Remove this member?"
                : "Restore this member?"
        }
        description={
          confirm?.kind === "payment"
            ? "Confirm a payment already made outside SplitSmart. No money is transferred."
            : confirm?.kind === "archive"
              ? "Expenses, members, balances, and recorded payments will all be preserved."
              : confirm?.kind === "remove"
                ? "They will be excluded from new expenses. Their profile and all financial history will remain available."
                : "The same member profile and historical references will be used again."
        }
      >
        {confirm?.kind === "archive" && !archived && outstanding.length > 0 && (
          <p className="confirmation-copy">
            This group still has outstanding balances. They remain visible and
            can be settled while the group is archived.
          </p>
        )}
        {confirm?.kind === "payment" && (
          <p className="confirmation-copy">
            {(() => {
              const payment = confirm.payment;
              return payment
                ? `${memberName(group, payment.from, store.profile)} → ${memberName(group, payment.to, store.profile)} · ${money(payment.amount)}`
                : "This balance has changed. Close this dialog and try again.";
            })()}
          </p>
        )}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="form-actions">
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => {
              setConfirm(null);
              setError("");
            }}
          >
            Cancel
          </Button>
          <Button
            disabled={busy}
            onClick={async () => {
              if (!confirm) return;
              setBusy(true);
              setError("");
              try {
                if (confirm.kind === "payment") {
                  const payment = confirm.payment;
                  if (!payment)
                    throw new Error(
                      "This balance has changed. Close this dialog and try again.",
                    );
                  await store.settle({
                    ...payment,
                    id: crypto.randomUUID(),
                    groupId: group.id,
                    date: today(),
                  });
                  showSuccess("Payment recorded.");
                } else if (confirm.kind === "archive") {
                  await store.archiveGroup(group.id, !archived);
                  showSuccess(
                    archived
                      ? "Group restored."
                      : "Group archived. History is preserved.",
                  );
                } else if (confirm.kind === "remove") {
                  await store.removeMember(group.id, confirm.id!);
                  showSuccess(
                    "Member removed from new expenses. History is preserved.",
                  );
                } else {
                  await store.restoreMember(group.id, confirm.id!);
                  showSuccess("Member restored.");
                }
                setConfirm(null);
                setTimeout(
                  () =>
                    document
                      .querySelector<HTMLElement>(
                        '.group-tabs a[aria-current="page"]',
                      )
                      ?.focus(),
                  0,
                );
              } catch (cause) {
                setError((cause as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy
              ? "Saving…"
              : confirm?.kind === "payment"
                ? "Confirm payment"
                : confirm?.kind === "archive"
                  ? archived
                    ? "Restore group"
                    : "Archive group"
                  : confirm?.kind === "remove"
                    ? "Remove member"
                    : "Restore member"}
          </Button>
        </div>
      </Dialog>
      {!archived && (
        <div className="group-archive-action">
          <p>
            Finished with this group? Archive it to keep your history without
            cluttering your active groups.
          </p>
          <Button
            variant="ghost"
            onClick={() => {
              setError("");
              setConfirm({ kind: "archive" });
            }}
          >
            <Archive size={15} />
            Archive group
          </Button>
        </div>
      )}
    </div>
  );
}
