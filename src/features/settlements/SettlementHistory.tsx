import { useState } from "react";
import { Check, Download, Receipt, Search } from "lucide-react";
import { useStore } from "../../store/useStore";
import { memberName } from "../../lib/groups";
import { money } from "../../lib/utils";
import { paymentMethods, paymentMethodLabel } from "../../lib/settlements";
import { downloadSettlementReceipt } from "../../lib/settlement-receipt";
import { EmptyState } from "../../components/EmptyState";
export function SettlementHistory({ groupId }: { groupId?: string }) {
  const store = useStore();
  const [query, setQuery] = useState("");
  const [method, setMethod] = useState("all");
  const [direction, setDirection] = useState("all");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const invalid = !!(start && end && start > end);
  const records = store.settlements
    .filter((s) => {
      const group = store.groups.find((g) => g.id === s.groupId);
      const haystack = [
        memberName(group, s.from, store.profile),
        memberName(group, s.to, store.profile),
        group?.name || "",
        s.reference || "",
        s.note || "",
        paymentMethodLabel(s.method),
      ]
        .join(" ")
        .toLocaleLowerCase();
      return (
        (!groupId || s.groupId === groupId) &&
        (method === "all" || (s.method || "unknown") === method) &&
        (direction === "all" ||
          (direction === "paid" && s.from === "You") ||
          (direction === "received" && s.to === "You")) &&
        (!start || s.date >= start) &&
        (!end || s.date <= end) &&
        query
          .toLocaleLowerCase()
          .trim()
          .split(/\s+/)
          .every((term) => haystack.includes(term))
      );
    })
    .sort(
      (a, b) =>
        b.date.localeCompare(a.date) ||
        (b.recordedAt || "").localeCompare(a.recordedAt || ""),
    );
  return (
    <section className="settlement-history">
      <div className="section-title">
        <div>
          <h2>
            Settlement history{" "}
            <span className="count-badge">{records.length}</span>
          </h2>
          <p>
            Saved records of external payments. Older entries keep their
            original details.
          </p>
        </div>
      </div>
      <div className="settlement-history-filters">
        <label className="search-field">
          <Search size={16} />
          <input
            aria-label="Search settlement history"
            placeholder="Search people, references, notes…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <select
          aria-label="Filter payment method"
          value={method}
          onChange={(e) => setMethod(e.target.value)}
        >
          <option value="all">All methods</option>
          {paymentMethods.map((m) => (
            <option key={m.value} value={m.value}>
              {m.label}
            </option>
          ))}
          <option value="unknown">Not recorded · older entries</option>
        </select>
        <select
          aria-label="Filter payment direction"
          value={direction}
          onChange={(e) => setDirection(e.target.value)}
        >
          <option value="all">Everyone’s payments</option>
          <option value="paid">Paid by you</option>
          <option value="received">Received by you</option>
        </select>
        <label>
          From
          <input
            aria-label="Settlement start date"
            type="date"
            min="0001-01-01"
            max="9999-12-31"
            value={start}
            onChange={(e) => setStart(e.target.value)}
          />
        </label>
        <label>
          To
          <input
            aria-label="Settlement end date"
            type="date"
            min="0001-01-01"
            max="9999-12-31"
            value={end}
            onChange={(e) => setEnd(e.target.value)}
          />
        </label>
        <button
          className="text-link"
          onClick={() => {
            setQuery("");
            setMethod("all");
            setDirection("all");
            setStart("");
            setEnd("");
          }}
        >
          Clear filters
        </button>
      </div>
      {(error || invalid) && (
        <p role="alert" className="form-error">
          {invalid ? "Choose an end date on or after the start date." : error}
        </p>
      )}
      {notice && (
        <p role="status" className="inline-success">
          {notice}
        </p>
      )}
      {!invalid &&
        (records.length ? (
          <div className="settlement-records">
            {records.map((payment) => {
              const group = store.groups.find((g) => g.id === payment.groupId);
              return (
                <article key={payment.id} className="settlement-history-record">
                  <span className="settlement-record-icon">
                    <Check size={18} />
                  </span>
                  <div className="settlement-record-main">
                    <h3>
                      {memberName(group, payment.from, store.profile)} →{" "}
                      {memberName(group, payment.to, store.profile)}
                    </h3>
                    <p>
                      {group?.name} · {payment.date} ·{" "}
                      {paymentMethodLabel(payment.method)}
                    </p>
                    {payment.reference && (
                      <span className="payment-reference">
                        Reference: {payment.reference}
                      </span>
                    )}
                    {payment.note && (
                      <p className="payment-note">{payment.note}</p>
                    )}
                    <details>
                      <summary>Record details</summary>
                      <dl>
                        <div>
                          <dt>Receipt ID</dt>
                          <dd>{payment.id}</dd>
                        </div>
                        <div>
                          <dt>Recorded</dt>
                          <dd>
                            {payment.recordedAt
                              ? new Date(payment.recordedAt).toLocaleString()
                              : "Not recorded in this older entry"}
                          </dd>
                        </div>
                        {payment.balanceAfter && (
                          <>
                            <div>
                              <dt>Payer owed after payment</dt>
                              <dd>
                                {money(-payment.balanceAfter.fromCents / 100)}
                              </dd>
                            </div>
                            <div>
                              <dt>Recipient owed after payment</dt>
                              <dd>
                                {money(payment.balanceAfter.toCents / 100)}
                              </dd>
                            </div>
                          </>
                        )}
                      </dl>
                    </details>
                  </div>
                  <div className="settlement-record-end">
                    <strong>{money(payment.amount)}</strong>
                    <button
                      className="button button-outline button-sm"
                      aria-label={`Download receipt ${payment.id}`}
                      onClick={() => {
                        setError("");
                        try {
                          downloadSettlementReceipt(payment, store);
                          setNotice(
                            "Settlement receipt download started. Open it in your browser to print or save as PDF.",
                          );
                        } catch (cause) {
                          setError((cause as Error).message);
                        }
                      }}
                    >
                      <Download size={14} />
                      Receipt
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <EmptyState
            icon={Receipt}
            title={
              store.settlements.some((s) => !groupId || s.groupId === groupId)
                ? "No payments match these filters"
                : "No payments recorded yet"
            }
            description="Record a payment after it happens outside SplitSmart. Its method, reference, and downloadable receipt will appear here."
          />
        ))}
    </section>
  );
}
