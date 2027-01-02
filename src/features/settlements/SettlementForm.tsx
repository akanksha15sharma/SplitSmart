import { useState } from "react";
import { Check, ArrowRight, RefreshCw, ShieldCheck } from "lucide-react";
import { useStore } from "../../store/useStore";
import { balanceCents, debts } from "../../lib/finance";
import { decimalUnits } from "../../lib/expense-engine";
import { memberLabel } from "../../lib/groups";
import { money, today } from "../../lib/utils";
import {
  paymentLimit,
  paymentMethods,
  paymentMethodLabel,
  recordSettlement,
} from "../../lib/settlements";
import { Button } from "../../components/ui/button";
import type {
  PaymentMethod,
  Settlement,
  SettlementSnapshot,
} from "../../types";
export function SettlementForm({
  initialGroupId,
  initialFrom,
  initialTo,
  initialAmount,
  onDone,
  onBusyChange,
}: {
  initialGroupId?: string;
  initialFrom?: string;
  initialTo?: string;
  initialAmount?: number;
  onDone: (payment: Settlement) => void;
  onBusyChange?: (busy: boolean) => void;
}) {
  const store = useStore();
  const firstGroup =
    store.groups.find((g) => g.id === initialGroupId) ||
    store.groups.find((g) => debts(store, g.id).length) ||
    store.groups[0];
  const [groupId, setGroup] = useState(firstGroup?.id || "");
  const group = store.groups.find((g) => g.id === groupId);
  const suggested = firstGroup ? debts(store, firstGroup.id) : [];
  const first =
    suggested.find((d) => d.from === "You" || d.to === "You") || suggested[0];
  const [from, setFrom] = useState(initialFrom || first?.from || "");
  const [to, setTo] = useState(initialTo || first?.to || "");
  const [partial, setPartial] = useState(() => {
    const suggestedAmount = initialAmount ?? first?.amount;
    return (
      suggestedAmount !== undefined &&
      Math.round(suggestedAmount * 100) <
        paymentLimit(store, groupId, from, to).maxCents
    );
  });
  const [amount, setAmount] = useState(
    String(initialAmount || first?.amount || ""),
  );
  const [date, setDate] = useState(today());
  const [method, setMethod] = useState<PaymentMethod | "">("");
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [id] = useState(() => crypto.randomUUID());
  const [requestId] = useState(() => crypto.randomUUID());
  const [review, setReview] = useState<{
    payment: Settlement;
    snapshot: SettlementSnapshot;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const net = balanceCents(store, groupId),
    limit = paymentLimit(store, groupId, from, to);
  const label = (key: string) => memberLabel(group, key, store.profile);
  if (!group)
    return (
      <p className="form-error" role="alert">
        Choose or create a group before recording a payment.
      </p>
    );
  if (review) {
    const s = review.payment,
      paid = decimalUnits(s.amount, 2, "Payment amount", 1_000_000_000_000);
    return (
      <div className="payment-review">
        <span className="review-kicker">
          <ShieldCheck size={16} />
          REVIEW YOUR RECORD
        </span>
        <h3>
          {label(s.from)} <ArrowRight size={18} /> {label(s.to)}
        </h3>
        <div className="payment-review-amount">{money(s.amount)}</div>
        <dl>
          <div>
            <dt>Group</dt>
            <dd>{group.name}</dd>
          </div>
          <div>
            <dt>Payment date</dt>
            <dd>{s.date}</dd>
          </div>
          <div>
            <dt>Method</dt>
            <dd>{paymentMethodLabel(s.method)}</dd>
          </div>
          {s.reference && (
            <div>
              <dt>Reference</dt>
              <dd>{s.reference}</dd>
            </div>
          )}
          {s.note && (
            <div>
              <dt>Note</dt>
              <dd>{s.note}</dd>
            </div>
          )}
        </dl>
        <div className="payment-review-balances">
          <span>After recording</span>
          <p>
            {label(s.from)} owes{" "}
            <strong>{money((-review.snapshot.fromCents - paid) / 100)}</strong>
          </p>
          <p>
            {label(s.to)} is owed{" "}
            <strong>{money((review.snapshot.toCents - paid) / 100)}</strong>
          </p>
        </div>
        <p className="local-payment-note">
          Confirm only if this payment has already happened outside SplitSmart.
          No money will be sent or processed here.
        </p>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="payment-review-actions">
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => {
              setReview(null);
              setError("");
            }}
          >
            Edit payment
          </Button>
          <Button
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              onBusyChange?.(true);
              setError("");
              try {
                await store.settle(s, review.snapshot);
                const saved = useStore
                  .getState()
                  .settlements.find((p) => p.id === id);
                if (!saved)
                  throw new Error(
                    "The payment could not be found after saving. Refresh your workspace.",
                  );
                onDone(saved);
              } catch (cause) {
                setError((cause as Error).message);
              } finally {
                setBusy(false);
                onBusyChange?.(false);
              }
            }}
          >
            {busy ? "Recording…" : "Confirm payment"}
            <Check size={16} />
          </Button>
        </div>
        {error && (
          <Button
            variant="ghost"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              onBusyChange?.(true);
              try {
                await store.refresh();
                setReview(null);
                setError("");
              } catch (cause) {
                setError((cause as Error).message);
              } finally {
                setBusy(false);
                onBusyChange?.(false);
              }
            }}
          >
            <RefreshCw size={14} />
            Refresh balances
          </Button>
        )}
      </div>
    );
  }
  return (
    <form
      className="form-grid settlement-form"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        setError("");
        setBusy(true);
        onBusyChange?.(true);
        try {
          const entered = partial
            ? decimalUnits(amount, 2, "Payment amount", 1_000_000_000_000)
            : limit.maxCents;
          await store.refresh();
          const latest = useStore.getState();
          const fresh = paymentLimit(latest, groupId, from, to);
          if (!partial && fresh.maxCents !== limit.maxCents)
            throw new Error(
              "The available amount changed. Review the current balances, then try again.",
            );
          const payment: Settlement = {
            id,
            requestId,
            groupId,
            from,
            to,
            amount: entered / 100,
            date,
            method: method || undefined,
            reference: reference.trim() || undefined,
            note: note.trim() || undefined,
          };
          if (!method)
            throw new Error(
              "Choose the method used for this external payment.",
            );
          recordSettlement(latest, payment, {
            fromCents: fresh.fromCents,
            toCents: fresh.toCents,
          });
          setReview({
            payment,
            snapshot: { fromCents: fresh.fromCents, toCents: fresh.toCents },
          });
        } catch (cause) {
          setError((cause as Error).message);
        } finally {
          setBusy(false);
          onBusyChange?.(false);
        }
      }}
    >
      <p className="form-hint full">
        Record an external payment in USD. SplitSmart keeps a local record and
        does not transfer money.
      </p>
      <label className="full">
        Payment group
        <select
          value={groupId}
          required
          onChange={(e) => {
            const g = store.groups.find((g) => g.id === e.target.value)!;
            const plan = debts(store, g.id);
            const suggestion =
              plan.find((d) => d.from === "You" || d.to === "You") || plan[0];
            setGroup(g.id);
            setFrom(suggestion?.from || "");
            setTo(suggestion?.to || "");
            setAmount(String(suggestion?.amount || ""));
            setPartial(
              !!suggestion &&
                Math.round(suggestion.amount * 100) <
                  paymentLimit(store, g.id, suggestion.from, suggestion.to)
                    .maxCents,
            );
            setError("");
          }}
        >
          {store.groups.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
              {g.archivedAt ? " · archived" : ""}
            </option>
          ))}
        </select>
      </label>
      <label>
        Paid by
        <select
          aria-label="Payment from"
          required
          value={from}
          onChange={(e) => {
            setFrom(e.target.value);
            setError("");
          }}
        >
          <option value="" disabled>
            Choose who paid
          </option>
          {group.members
            .filter((key) => (net[key] || 0) < 0 || key === from)
            .map((key) => (
              <option key={key} value={key} disabled={(net[key] || 0) >= 0}>
                {label(key)} · owes {money(Math.max(0, -(net[key] || 0)) / 100)}
              </option>
            ))}
        </select>
      </label>
      <label>
        Paid to
        <select
          aria-label="Payment to"
          required
          value={to}
          onChange={(e) => {
            setTo(e.target.value);
            setError("");
          }}
        >
          <option value="" disabled>
            Choose who received
          </option>
          {group.members
            .filter((key) => (net[key] || 0) > 0 || key === to)
            .map((key) => (
              <option key={key} value={key} disabled={(net[key] || 0) <= 0}>
                {label(key)} · owed {money(Math.max(0, net[key] || 0) / 100)}
              </option>
            ))}
        </select>
      </label>
      <fieldset className="full payment-size">
        <legend>Payment size</legend>
        <label>
          <input
            type="radio"
            name="payment-size"
            checked={!partial}
            onChange={() => setPartial(false)}
          />
          Full available amount
        </label>
        <label>
          <input
            type="radio"
            name="payment-size"
            checked={partial}
            onChange={() => {
              setPartial(true);
              setAmount(String(limit.maxCents / 100));
            }}
          />
          Partial payment
        </label>
      </fieldset>
      <label>
        Payment amount (USD)
        <input
          type="number"
          inputMode="decimal"
          min="0.01"
          max={limit.maxCents / 100}
          step="0.01"
          required
          readOnly={!partial}
          value={partial ? amount : String(limit.maxCents / 100)}
          onChange={(e) => setAmount(e.target.value)}
        />
      </label>
      <label>
        Payment date
        <input
          type="date"
          min="0001-01-01"
          max={today()}
          value={date}
          onChange={(e) => setDate(e.target.value)}
          required
        />
      </label>
      <p className="form-hint full">
        Maximum for this pair: {money(limit.maxCents / 100)}. Payments can
        reduce balances but never reverse them.
      </p>
      <label className="full">
        Payment method
        <select
          value={method}
          onChange={(e) => setMethod(e.target.value as PaymentMethod)}
          required
        >
          <option value="" disabled>
            Choose the method used
          </option>
          {paymentMethods.map((m) => (
            <option key={m.value} value={m.value}>
              {m.label}
            </option>
          ))}
        </select>
      </label>
      <label className="full">
        Payment reference (optional)
        <input
          maxLength={120}
          value={reference}
          onChange={(e) => setReference(e.target.value)}
          placeholder="An external transaction ID, if you have one"
        />
      </label>
      <p className="form-hint full">
        A reference can be used once per method within this group. Leave it
        blank for separate payments without a reference.
      </p>
      <label className="full">
        Payment note (optional)
        <textarea
          rows={3}
          maxLength={1000}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Details to keep with your payment record"
        />
      </label>
      {group.archivedAt && (
        <p className="archive-notice full">
          This group is archived. Recording a real payment is still allowed; its
          expense history stays intact.
        </p>
      )}
      {error && (
        <p className="form-error full" role="alert">
          {error}
        </p>
      )}
      <div className="form-actions full">
        <Button type="submit" disabled={busy || !limit.maxCents}>
          {busy ? "Checking balances…" : "Review payment"}
          <ArrowRight size={15} />
        </Button>
      </div>
    </form>
  );
}
