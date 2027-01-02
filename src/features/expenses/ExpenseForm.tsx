import { useState } from "react";
import { activeMembers, memberLabel } from "../../lib/groups";
import { categories } from "./constants";
import { useStore } from "../../store/useStore";
import { Button } from "../../components/ui/button";
import { today } from "../../lib/utils";
import {
  allocate,
  cents,
  decimalUnits,
  expenseAllocations,
  payerAllocations,
  payerIds,
  splitMethods,
  validateExpense,
  validDate,
} from "../../lib/expense-engine";
import { balances } from "../../lib/finance";
import { duplicateDraft, nextRecurringDate } from "../../lib/recurrence";
import { SplitEditor, type DraftItem } from "./SplitEditor";
import { SplitPreview } from "./SplitPreview";
import { ReceiptAttachments } from "./ReceiptAttachments";
import type {
  Expense,
  Category,
  SplitMethod,
  ExpenseSplit,
  ExpenseRecurrence,
} from "../../types";
export function ExpenseForm({
  expense,
  onDone,
  initialGroup,
  duplicate = false,
}: {
  expense?: Expense;
  onDone: (action?: "saved" | "deleted") => void;
  initialGroup?: string;
  duplicate?: boolean;
}) {
  const store = useStore();
  const { groups, profile, saveExpense, deleteExpense } = store;
  const [original] = useState(() =>
    duplicate && expense ? duplicateDraft(expense, today()) : expense,
  );
  const [id] = useState(() => original?.id || crypto.randomUUID());
  const requested = groups.find(
    (g) => g.id === (original?.groupId || initialGroup),
  );
  const initial =
    original && !duplicate
      ? requested
      : requested && !requested.archivedAt
        ? requested
        : groups.find((g) => !g.archivedAt);
  const [groupId, setGroup] = useState(initial?.id || "");
  const group = groups.find((g) => g.id === groupId);
  const historical =
    !duplicate && expense?.groupId === groupId
      ? [...payerIds(expense), ...expense.participants]
      : [];
  const available = group
    ? group.members.filter(
        (key) => activeMembers(group).includes(key) || historical.includes(key),
      )
    : [];
  const needsReview = !!(
    duplicate &&
    expense &&
    [...payerIds(expense), ...expense.participants].some(
      (key) => !initial || !activeMembers(initial).includes(key),
    )
  );
  const [title, setTitle] = useState(original?.title || "");
  const [amount, setAmount] = useState(original ? String(original.amount) : "");
  const [date, setDate] = useState(original?.date || today());
  const [category, setCategory] = useState<Category>(
    original?.category || "Other",
  );
  const [notes, setNotes] = useState(original?.notes || "");
  const [people, setPeople] = useState(
    original?.participants.filter(
      (key) =>
        !duplicate || (!!initial && activeMembers(initial).includes(key)),
    ) || (initial ? activeMembers(initial) : []),
  );
  const [paidBy, setPaidBy] = useState(
    needsReview ? "You" : original?.paidBy || "You",
  );
  const [multiple, setMultiple] = useState(
    !needsReview && !!original?.payers && original.payers.length > 1,
  );
  const [payerMembers, setPayerMembers] = useState(
    needsReview ? ["You"] : original ? payerIds(original) : ["You"],
  );
  const [payerValues, setPayerValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      original?.payers?.map((p) => [p.memberId, String(p.amount)]) || [
        [paidBy, amount],
      ],
    ),
  );
  const [method, setMethod] = useState<SplitMethod>(
    needsReview ? "equal" : original?.split?.method || "equal",
  );
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      Object.entries(original?.split?.values || {}).map(([key, value]) => [
        key,
        String(value),
      ]),
    ),
  );
  const [items, setItems] = useState<DraftItem[]>(
    () =>
      original?.split?.items?.map((item) => ({
        ...item,
        amount: String(item.amount),
        participants: [...item.participants],
      })) || [],
  );
  const [tax, setTax] = useState(String(original?.split?.tax || 0));
  const [tip, setTip] = useState(String(original?.split?.tip || 0));
  const [receipts, setReceipts] = useState(original?.receipts || []);
  const [receiptBusy, setReceiptBusy] = useState(false);
  const [repeat, setRepeat] = useState(!!original?.recurring);
  const [frequency, setFrequency] = useState<ExpenseRecurrence["frequency"]>(
    original?.recurring?.frequency || "monthly",
  );
  const [interval, setInterval] = useState(
    String(original?.recurring?.interval || 1),
  );
  const [nextDate, setNextDate] = useState(original?.recurring?.nextDate || "");
  const [endDate, setEndDate] = useState(original?.recurring?.endDate || "");
  const [anchor, setAnchor] = useState(original?.recurring?.anchorDate || date);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const distribute = (which = method) => {
    try {
      const units =
        which === "percentage"
          ? 10000
          : which === "shares"
            ? people.length
            : cents(amount);
      const portions = allocate(
        units,
        people.map(() => 1),
      );
      setValues(
        Object.fromEntries(
          people.map((key, index) => [
            key,
            String(which === "shares" ? 1 : portions[index] / 100),
          ]),
        ),
      );
    } catch {
      setValues(
        Object.fromEntries(
          people.map((key) => [key, which === "shares" ? "1" : "0"]),
        ),
      );
    }
  };
  const build = (): Expense => {
    const total = cents(amount);
    let split: ExpenseSplit | undefined;
    if (method === "items")
      split = {
        method,
        items: items.map((item) => ({
          ...item,
          amount: cents(item.amount, "Item amount") / 100,
        })),
        tax: cents(tax || "0", "Tax") / 100,
        tip: cents(tip || "0", "Tip") / 100,
      };
    else if (method !== "equal")
      split = {
        method,
        values: Object.fromEntries(
          people.map((key) => [
            key,
            decimalUnits(
              values[key] ?? "",
              method === "shares" ? 4 : 2,
              "Split value",
              method === "percentage" ? 100 : 1_000_000,
            ) /
              10 ** (method === "shares" ? 4 : 2),
          ]),
        ),
      };
    const payers = multiple
      ? payerMembers.map((memberId) => ({
          memberId,
          amount: cents(payerValues[memberId] ?? "", "Paid amount") / 100,
        }))
      : undefined;
    const recurrence = repeat
      ? {
          frequency,
          interval: Number(interval),
          nextDate,
          anchorDate: anchor,
          endDate: endDate || undefined,
          paused: original?.recurring?.paused,
        }
      : undefined;
    return {
      id,
      title: title.trim(),
      amount: total / 100,
      groupId,
      paidBy: multiple ? payers?.[0]?.memberId || "" : paidBy,
      payers,
      participants: people,
      split,
      category,
      date,
      notes: notes.trim() || undefined,
      receipts: receipts.length ? receipts : undefined,
      sourceReceiptId: original?.sourceReceiptId,
      recurring: recurrence,
      recurringSourceId: original?.recurringSourceId,
      recurringOccurrence: original?.recurringOccurrence,
    };
  };
  let draft: Expense | undefined,
    previewError: string | undefined,
    afterBalance: number | undefined;
  try {
    const candidate = build();
    expenseAllocations(candidate);
    payerAllocations(candidate);
    draft = candidate;
    afterBalance =
      balances(
        {
          ...store,
          expenses: [candidate, ...store.expenses.filter((e) => e.id !== id)],
        },
        groupId,
      ).You || 0;
  } catch (cause) {
    previewError = (cause as Error).message;
  }
  const useBillTotal = () => {
    try {
      if (!items.length) throw new Error("Add at least one bill item first.");
      const sum =
        items.reduce(
          (total, item) => total + cents(item.amount, "Item amount"),
          0,
        ) +
        cents(tax || "0", "Tax") +
        cents(tip || "0", "Tip");
      if (sum <= 0 || sum > 100000000)
        throw new Error("The bill total must be between $0.01 and $1,000,000.");
      setAmount(String(sum / 100));
      setError("");
    } catch (cause) {
      setError((cause as Error).message);
    }
  };
  const changeGroup = (value: string) => {
    const selected = groups.find((g) => g.id === value)!;
    setGroup(value);
    setPeople(activeMembers(selected));
    setPaidBy("You");
    setMultiple(false);
    setPayerMembers(["You"]);
    setMethod("equal");
    setValues({});
    setItems([]);
    setTax("0");
    setTip("0");
  };
  const resetNext = (unit = frequency, count = interval) => {
    if (!validDate(date)) return;
    try {
      setAnchor(date);
      setNextDate(
        nextRecurringDate({
          frequency: unit,
          interval: Number(count),
          nextDate: date,
          anchorDate: date,
        }),
      );
    } catch {
      setNextDate("");
    }
  };
  if (group?.archivedAt && !duplicate)
    return (
      <div className="archived-expense">
        <p className="archive-notice">
          This group is archived. Restore the group before changing its
          financial history.
        </p>
        <dl>
          <dt>Expense</dt>
          <dd>{expense?.title}</dd>
          <dt>Amount</dt>
          <dd>
            {expense?.amount.toLocaleString("en-US", {
              style: "currency",
              currency: "USD",
            })}
          </dd>
          <dt>Date</dt>
          <dd>{expense?.date}</dd>
          <dt>Category</dt>
          <dd>{expense?.category}</dd>
          <dt>Notes</dt>
          <dd>{expense?.notes || "No notes."}</dd>
        </dl>
        <SplitPreview expense={expense} group={group} profile={profile} />
        <ReceiptAttachments value={expense?.receipts || []} readOnly />
      </div>
    );
  return (
    <form
      className="form-grid expense-form"
      onSubmit={async (event) => {
        event.preventDefault();
        if (busy || receiptBusy) return;
        setError("");
        try {
          const entry = build();
          validateExpense(entry, group);
          if (!group) throw new Error("Choose an existing group.");
          setBusy(true);
          await saveExpense(entry);
          onDone();
        } catch (cause) {
          setError((cause as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      {duplicate && (
        <p className="copy-notice full">
          Review this copy before saving. The original expense and its recurring
          schedule stay unchanged.
        </p>
      )}
      {needsReview && (
        <p className="copy-notice full">
          Some members are no longer active. Review the participants and payers
          before saving.
        </p>
      )}
      <label className="full">
        What was it for?
        <input
          name="title"
          placeholder="e.g. Dinner with the crew"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
          maxLength={90}
          autoFocus
        />
      </label>
      <label>
        Amount (USD)
        <input
          name="amount"
          type="number"
          inputMode="decimal"
          step="0.01"
          min="0.01"
          max="1000000"
          placeholder="0.00"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          required
        />
      </label>
      <label>
        Date
        <input
          name="date"
          type="date"
          min="0001-01-01"
          max="9999-12-31"
          value={date}
          onChange={(e) => {
            const value = e.target.value;
            setDate(value);
            if (repeat && !original?.recurring && validDate(value)) {
              setAnchor(value);
              try {
                setNextDate(
                  nextRecurringDate({
                    frequency,
                    interval: Number(interval),
                    nextDate: value,
                    anchorDate: value,
                  }),
                );
              } catch {
                setNextDate("");
              }
            }
          }}
          required
        />
      </label>
      <label>
        Group
        <select
          value={groupId}
          onChange={(e) => changeGroup(e.target.value)}
          required
        >
          {groups
            .filter((g) => !g.archivedAt)
            .map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
        </select>
      </label>
      <label>
        Category
        <select
          name="category"
          value={category}
          onChange={(e) => setCategory(e.target.value as Category)}
        >
          {categories.map((value) => (
            <option key={value}>{value}</option>
          ))}
        </select>
      </label>
      <section className="expense-section full">
        <div className="expense-section-title">
          <h3>Who paid?</h3>
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={multiple}
              onChange={(e) => {
                setMultiple(e.target.checked);
                if (e.target.checked) {
                  setPayerMembers([paidBy]);
                  setPayerValues({ [paidBy]: amount });
                }
              }}
            />
            Multiple payers
          </label>
        </div>
        {!multiple ? (
          <label>
            Paid by
            <select value={paidBy} onChange={(e) => setPaidBy(e.target.value)}>
              {available.map((key) => (
                <option key={key} value={key}>
                  {memberLabel(group, key, profile)}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <div className="multi-payer-editor">
            <p className="form-hint">
              Payers may differ from participants. Contributions must equal the
              total.
            </p>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                try {
                  const parts = allocate(
                    cents(amount),
                    payerMembers.map(() => 1),
                  );
                  setPayerValues(
                    Object.fromEntries(
                      payerMembers.map((key, i) => [
                        key,
                        String(parts[i] / 100),
                      ]),
                    ),
                  );
                  setError("");
                } catch (cause) {
                  setError((cause as Error).message);
                }
              }}
            >
              Split payment evenly
            </Button>
            {available.map((key) => (
              <div className="multi-payer-row" key={key}>
                <label>
                  <input
                    type="checkbox"
                    aria-label={`Payer ${memberLabel(group, key, profile)}`}
                    checked={payerMembers.includes(key)}
                    onChange={(e) => {
                      setPayerMembers(
                        e.target.checked
                          ? [...payerMembers, key]
                          : payerMembers.filter((id) => id !== key),
                      );
                      if (e.target.checked)
                        setPayerValues({ ...payerValues, [key]: "0" });
                    }}
                  />
                  {memberLabel(group, key, profile)}
                </label>
                {payerMembers.includes(key) && (
                  <input
                    aria-label={`Paid by ${memberLabel(group, key, profile)} (USD)`}
                    type="number"
                    inputMode="decimal"
                    min="0.01"
                    step="0.01"
                    max="1000000"
                    required
                    value={payerValues[key] ?? ""}
                    onChange={(e) =>
                      setPayerValues({ ...payerValues, [key]: e.target.value })
                    }
                  />
                )}
              </div>
            ))}
          </div>
        )}
      </section>
      <fieldset className="expense-section full">
        <legend>Split between</legend>
        <p className="form-hint">
          Select exactly who shares this expense. A payer does not have to
          participate.
        </p>
        <div className="participant-shortcuts">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => {
              const selected = group ? activeMembers(group) : [];
              setPeople(selected);
              setItems(
                items.map((item) => ({
                  ...item,
                  participants: item.participants.filter((key) =>
                    selected.includes(key),
                  ),
                })),
              );
            }}
          >
            Select all active members
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => {
              setPeople([]);
              setItems(items.map((item) => ({ ...item, participants: [] })));
            }}
          >
            Clear selection
          </Button>
        </div>
        <div className="people-checks">
          {available.map((key) => (
            <label key={key}>
              <input
                type="checkbox"
                checked={people.includes(key)}
                onChange={(e) => {
                  const selected = e.target.checked
                    ? [...people, key]
                    : people.filter((id) => id !== key);
                  setPeople(selected);
                  setItems(
                    items.map((item) => ({
                      ...item,
                      participants: item.participants.filter((id) =>
                        selected.includes(id),
                      ),
                    })),
                  );
                }}
              />
              {memberLabel(group, key, profile)}
            </label>
          ))}
        </div>
      </fieldset>
      <section className="expense-section full">
        <label>
          Split method
          <select
            value={method}
            onChange={(e) => {
              const selected = e.target.value as SplitMethod;
              setMethod(selected);
              if (selected !== "items" && selected !== "equal")
                distribute(selected);
            }}
          >
            {splitMethods.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        {group && (
          <SplitEditor
            group={group}
            profile={profile}
            people={people}
            method={method}
            values={values}
            setValues={setValues}
            items={items}
            setItems={setItems}
            tax={tax}
            setTax={setTax}
            tip={tip}
            setTip={setTip}
            onEven={() => distribute()}
            onUseTotal={useBillTotal}
          />
        )}
      </section>
      <div className="full">
        <SplitPreview
          expense={draft}
          group={group}
          profile={profile}
          error={amount ? previewError : undefined}
          afterBalance={afterBalance}
        />
      </div>
      <label className="full">
        Notes (optional)
        <textarea
          name="notes"
          rows={3}
          maxLength={2000}
          placeholder="Helpful details, kept with this expense"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </label>
      <div className="full">
        <ReceiptAttachments
          value={receipts}
          onChange={setReceipts}
          onBusy={setReceiptBusy}
        />
      </div>
      <section className="expense-section full">
        <label className="checkbox-label">
          <input
            type="checkbox"
            checked={repeat}
            onChange={(e) => {
              setRepeat(e.target.checked);
              if (e.target.checked && (!original?.recurring || !nextDate))
                resetNext();
            }}
          />
          Repeat this expense
        </label>
        {repeat && (
          <div className="recurrence-fields">
            <label>
              Frequency
              <select
                value={frequency}
                onChange={(e) => {
                  const value = e.target
                    .value as ExpenseRecurrence["frequency"];
                  setFrequency(value);
                  resetNext(value);
                }}
              >
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
                <option value="yearly">Yearly</option>
              </select>
            </label>
            <label>
              Every (interval)
              <input
                type="number"
                min="1"
                max="12"
                step="1"
                required
                value={interval}
                onChange={(e) => {
                  setInterval(e.target.value);
                  if (
                    Number(e.target.value) >= 1 &&
                    Number(e.target.value) <= 12
                  )
                    resetNext(frequency, e.target.value);
                }}
              />
            </label>
            <label>
              Next occurrence
              <input
                type="date"
                min="0001-01-01"
                max="9999-12-31"
                required
                value={nextDate}
                onChange={(e) => setNextDate(e.target.value)}
              />
            </label>
            <label>
              End date (optional)
              <input
                type="date"
                min={date}
                max="9999-12-31"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </label>
            <p className="form-hint">
              Future entries are recorded only when you review and confirm them
              in Recurring expenses. Nothing posts while the app is closed.{" "}
              {original?.recurring?.paused
                ? "This schedule is currently paused."
                : ""}
            </p>
          </div>
        )}
      </section>
      {error && (
        <p className="form-error full" role="alert">
          {error}
        </p>
      )}
      <div className="form-actions full">
        {expense && !duplicate && (
          <Button
            type="button"
            variant="ghost"
            disabled={busy || receiptBusy}
            onClick={async () => {
              setBusy(true);
              setError("");
              try {
                await deleteExpense(expense.id);
                onDone("deleted");
              } catch (cause) {
                setError((cause as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            Delete expense
          </Button>
        )}
        <Button type="submit" disabled={busy || receiptBusy}>
          {busy
            ? "Saving…"
            : expense && !duplicate
              ? "Save changes"
              : "Add expense"}
        </Button>
      </div>
    </form>
  );
}
