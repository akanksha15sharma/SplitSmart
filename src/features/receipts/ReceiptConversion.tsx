import { useState } from "react";
import { useStore } from "../../store/useStore";
import { activeMembers, memberLabel } from "../../lib/groups";
import { receiptExpense } from "../../lib/receipt-library";
import { expenseAllocations } from "../../lib/expense-engine";
import { money } from "../../lib/utils";
import { Button } from "../../components/ui/button";
import type { StoredReceipt } from "../../types";
export function ReceiptConversion({
  record,
  onDone,
  onBusy,
}: {
  record: StoredReceipt;
  onDone: () => void;
  onBusy: (v: boolean) => void;
}) {
  const store = useStore(),
    first = store.groups.find((g) => !g.archivedAt),
    [groupId, setGroup] = useState(first?.id || ""),
    [payer, setPayer] = useState("You"),
    [participants, setParticipants] = useState(
      first ? activeMembers(first) : [],
    ),
    [items, setItems] = useState(false),
    [assignments, setAssignments] = useState<Record<string, string[]>>({}),
    [confirmed, setConfirmed] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const group = store.groups.find((g) => g.id === groupId);
  const options = {
    groupId,
    paidBy: payer,
    participants,
    items,
    assignments,
    expectedUpdatedAt: record.updatedAt,
  };
  let preview: ReturnType<typeof expenseAllocations> | undefined,
    issue = "";
  try {
    preview = expenseAllocations(receiptExpense(store, record.id, options));
  } catch (e) {
    issue = (e as Error).message;
  }
  if (!group)
    return (
      <p className="form-error">
        Create or restore a group before converting a receipt.
      </p>
    );
  const toggle = (id: string, list: string[]) =>
    list.includes(id) ? list.filter((v) => v !== id) : [...list, id];
  return (
    <form
      className="form-grid receipt-conversion"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        setError("");
        setBusy(true);
        onBusy(true);
        try {
          await store.convertReceipt(record.id, options);
          onDone();
        } catch (cause) {
          setError((cause as Error).message);
        } finally {
          setBusy(false);
          onBusy(false);
        }
      }}
    >
      <p className="form-hint full">
        Create one real expense from the saved, reviewed receipt. No financial
        data changes until you confirm. Category defaults to Other and can be
        edited afterwards.
      </p>
      <label>
        Expense group
        <select
          disabled={busy}
          value={groupId}
          onChange={(e) => {
            const next = store.groups.find((g) => g.id === e.target.value)!;
            setGroup(next.id);
            setPayer("You");
            setParticipants(activeMembers(next));
            setAssignments({});
            setConfirmed(false);
          }}
        >
          {store.groups
            .filter((g) => !g.archivedAt)
            .map((g) => (
              <option value={g.id} key={g.id}>
                {g.name}
              </option>
            ))}
        </select>
      </label>
      <label>
        Paid by
        <select
          disabled={busy}
          value={payer}
          onChange={(e) => {
            setPayer(e.target.value);
            setConfirmed(false);
          }}
        >
          {activeMembers(group).map((id) => (
            <option key={id} value={id}>
              {memberLabel(group, id, store.profile)}
            </option>
          ))}
        </select>
      </label>
      <fieldset className="full receipt-participants" disabled={busy}>
        <legend>Expense participants</legend>
        {activeMembers(group).map((id) => (
          <label key={id}>
            <input
              type="checkbox"
              checked={participants.includes(id)}
              onChange={() => {
                const next = toggle(id, participants);
                setParticipants(next);
                setAssignments(
                  Object.fromEntries(
                    Object.entries(assignments).map(([key, list]) => [
                      key,
                      list.filter((id) => next.includes(id)),
                    ]),
                  ),
                );
                setConfirmed(false);
              }}
            />
            {memberLabel(group, id, store.profile)}
          </label>
        ))}
      </fieldset>
      <label className="full">
        Split method
        <select
          disabled={busy}
          value={items ? "items" : "equal"}
          onChange={(e) => {
            setItems(e.target.value === "items");
            setConfirmed(false);
          }}
        >
          <option value="equal">Equal split of reviewed total</option>
          <option value="items">Item-wise split</option>
        </select>
      </label>
      {items && (
        <section className="full receipt-assignment">
          <h3>Assign each item</h3>
          <p className="form-hint">
            Discounts reduce item amounts proportionally in exact cents. Tax and
            tip are shared according to each person's item costs.
          </p>
          {record.details.items.map((item) => (
            <fieldset key={item.id} disabled={busy}>
              <legend>
                {item.name} · {money(Number(item.amount))}
              </legend>
              {participants.map((id) => (
                <label key={id}>
                  <input
                    type="checkbox"
                    checked={(assignments[item.id] || []).includes(id)}
                    onChange={() => {
                      setAssignments({
                        ...assignments,
                        [item.id]: toggle(
                          id,
                          (assignments[item.id] || []).filter((p) =>
                            participants.includes(p),
                          ),
                        ),
                      });
                      setConfirmed(false);
                    }}
                  />
                  {memberLabel(group, id, store.profile)}
                </label>
              ))}
            </fieldset>
          ))}
        </section>
      )}
      {issue && <p className="form-hint full">{issue}</p>}
      {preview && (
        <section
          className="full receipt-conversion-preview"
          aria-label="Receipt split preview"
        >
          <h3>Review allocated shares</h3>
          {Object.entries(preview).map(([id, value]) => (
            <p key={id}>
              <span>{memberLabel(group, id, store.profile)}</span>
              <strong>{money(value / 100)}</strong>
            </p>
          ))}
        </section>
      )}
      {error && (
        <p role="alert" className="form-error full">
          {error}
        </p>
      )}
      <label className="full checkbox-label">
        <input
          type="checkbox"
          disabled={busy || !!issue}
          checked={confirmed}
          onChange={(e) => setConfirmed(e.target.checked)}
        />
        I verified the receipt total, date, payer and participant shares.
      </label>
      <div className="form-actions full">
        <Button type="submit" disabled={busy || !!issue || !confirmed}>
          {busy ? "Creating expense…" : "Confirm & create expense"}
        </Button>
      </div>
    </form>
  );
}
