import { useState } from "react";
import { Repeat, Pause, Play, CalendarClock, ArrowRight } from "lucide-react";
import { useStore } from "../../store/useStore";
import { recurringComplete } from "../../lib/recurrence";
import { today, money } from "../../lib/utils";
import { Button } from "../../components/ui/button";
import { Dialog } from "../../components/ui/dialog";
import { EmptyState } from "../../components/EmptyState";
import type { Expense } from "../../types";
export function RecurringExpenses({
  groupId,
  onEdit,
  onCreate,
}: {
  groupId?: string;
  onEdit: (expense: Expense, duplicate?: boolean) => void;
  onCreate: () => void;
}) {
  const store = useStore();
  const archived = !!(
    groupId && store.groups.find((g) => g.id === groupId)?.archivedAt
  );
  const schedules = store.expenses.filter(
    (e) => e.recurring && (!groupId || e.groupId === groupId),
  );
  const [selected, setSelected] = useState<{
    expense: Expense;
    date: string;
    skip: boolean;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  return (
    <section className="recurring-expenses">
      <div className="section-title">
        <div>
          <h2>
            <Repeat size={17} />
            Recurring expenses{" "}
            <span className="count-badge">{schedules.length}</span>
          </h2>
          <p>
            Review each occurrence before it enters your ledger. Nothing runs in
            the background.
          </p>
        </div>
        <Button variant="outline" disabled={archived} onClick={onCreate}>
          Add an expense
        </Button>
      </div>
      {notice && (
        <p className="inline-success" role="status">
          {notice}
        </p>
      )}
      {error && !selected && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {schedules.length ? (
        <div className="recurring-list">
          {schedules
            .sort((a, b) =>
              a.recurring!.nextDate.localeCompare(b.recurring!.nextDate),
            )
            .map((e) => {
              const r = e.recurring!,
                group = store.groups.find((g) => g.id === e.groupId);
              const completed = recurringComplete(e);
              const due =
                !r.paused &&
                !completed &&
                r.nextDate <= today() &&
                !group?.archivedAt;
              return (
                <article key={e.id} className="recurring-card">
                  <span className="recurring-icon">
                    <CalendarClock size={22} />
                  </span>
                  <div className="recurring-copy">
                    <h3>{e.title}</h3>
                    <p>
                      {group?.name} · Every {r.interval}{" "}
                      {r.frequency === "daily"
                        ? "day"
                        : r.frequency === "weekly"
                          ? "week"
                          : r.frequency === "monthly"
                            ? "month"
                            : "year"}
                      {r.interval > 1 ? "s" : ""} · {money(e.amount)}
                    </p>
                    <span className={`recurring-status ${due ? "is-due" : ""}`}>
                      {group?.archivedAt
                        ? "Archived group"
                        : completed
                          ? "Schedule complete"
                          : r.paused
                            ? "Paused"
                            : due
                              ? `Due ${r.nextDate}`
                              : `Next ${r.nextDate}`}
                    </span>
                  </div>
                  <div className="recurring-actions">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => onEdit(e)}
                    >
                      View / edit
                    </Button>
                    {!completed && !group?.archivedAt && (
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={busy}
                        onClick={async () => {
                          setError("");
                          setBusy(true);
                          try {
                            await store.pauseRecurring(e.id, !r.paused);
                            setNotice(
                              r.paused
                                ? "Schedule resumed. Review any due occurrences."
                                : "Schedule paused. Recorded expenses are unchanged.",
                            );
                          } catch (cause) {
                            setError((cause as Error).message);
                          } finally {
                            setBusy(false);
                          }
                        }}
                      >
                        {r.paused ? <Play size={13} /> : <Pause size={13} />}{" "}
                        {r.paused ? "Resume" : "Pause"}
                      </Button>
                    )}
                    <Button
                      size="sm"
                      disabled={!due || busy}
                      onClick={() => {
                        setError("");
                        setSelected({
                          expense: e,
                          date: r.nextDate,
                          skip: false,
                        });
                      }}
                    >
                      Record occurrence
                      <ArrowRight size={13} />
                    </Button>
                    {due && (
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={busy}
                        onClick={() => {
                          setError("");
                          setSelected({
                            expense: e,
                            date: r.nextDate,
                            skip: true,
                          });
                        }}
                      >
                        Skip occurrence
                      </Button>
                    )}
                  </div>
                </article>
              );
            })}
        </div>
      ) : (
        <EmptyState
          icon={Repeat}
          title="Make regular expenses easier"
          description={
            archived
              ? "Restore this group to create a recurring expense. Existing schedules and history stay on this device."
              : "Enable “Repeat this expense” when adding rent, a subscription, or another regular cost. Future entries appear here for your review."
          }
          action={archived ? undefined : "Create an expense"}
          onAction={onCreate}
        />
      )}
      <Dialog
        open={!!selected}
        onOpenChange={(value) => {
          if (!value && !busy) setSelected(null);
        }}
        busy={busy}
        title={
          selected?.skip ? "Skip this occurrence?" : "Record this occurrence?"
        }
        description={
          selected?.skip
            ? "The schedule moves forward without creating an expense. Recorded history is unchanged."
            : "Confirm this expense belongs in your ledger. The next date advances after saving. Receipts from the original bill are not copied to future entries."
        }
      >
        {selected && (
          <p className="confirmation-copy">
            {selected.expense.title} · {selected.date} ·{" "}
            {money(selected.expense.amount)}
          </p>
        )}
        {error && (
          <p role="alert" className="form-error">
            {error}
          </p>
        )}
        <div className="form-actions">
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => setSelected(null)}
          >
            Cancel
          </Button>
          <Button
            disabled={busy}
            onClick={async () => {
              if (!selected) return;
              setBusy(true);
              setError("");
              try {
                await store.postRecurring(
                  selected.expense.id,
                  selected.date,
                  selected.skip,
                );
                setNotice(
                  selected.skip
                    ? "Occurrence skipped. History is unchanged."
                    : "Recurring expense recorded. Review the next occurrence when it is due.",
                );
                setSelected(null);
              } catch (cause) {
                setError((cause as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy
              ? "Saving…"
              : selected?.skip
                ? "Confirm skip"
                : "Confirm occurrence"}
          </Button>
        </div>
      </Dialog>
    </section>
  );
}
