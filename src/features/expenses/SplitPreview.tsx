import { CheckCircle2 } from "lucide-react";
import type { Expense, Group, Profile } from "../../types";
import { expenseAllocations, payerAllocations } from "../../lib/expense-engine";
import { memberLabel } from "../../lib/groups";
import { money } from "../../lib/utils";
export function SplitPreview({
  expense,
  group,
  profile,
  error,
  afterBalance,
}: {
  expense?: Expense;
  group?: Group;
  profile?: Profile;
  error?: string;
  afterBalance?: number;
}) {
  if (!expense || !group)
    return (
      <section className="split-preview">
        <div className="split-preview-heading">
          <h3>Live split preview</h3>
          <span>USD · exact cents</span>
        </div>
        <p className="preview-message" role="status">
          {error ||
            "Enter an amount and choose participants to see everyone’s share."}
        </p>
      </section>
    );
  const shares = expenseAllocations(expense),
    paid = payerAllocations(expense);
  const people = group.members.filter(
    (id) => Object.hasOwn(shares, id) || Object.hasOwn(paid, id),
  );
  return (
    <section className="split-preview" aria-label="Live split preview">
      <div className="split-preview-heading">
        <h3>Live split preview</h3>
        <span className="preview-balanced">
          <CheckCircle2 size={14} />
          Every cent assigned
        </span>
      </div>
      <div className="split-preview-grid preview-grid-head">
        <span>Person</span>
        <span>Paid</span>
        <span>Share</span>
        <span>Net</span>
      </div>
      {people.map((id) => (
        <div className="split-preview-grid" key={id}>
          <span>{memberLabel(group, id, profile)}</span>
          <span>{money((paid[id] || 0) / 100)}</span>
          <span>{money((shares[id] || 0) / 100)}</span>
          <strong
            className={
              (paid[id] || 0) - (shares[id] || 0) >= 0
                ? "balance-positive"
                : "balance-negative"
            }
          >
            {money(((paid[id] || 0) - (shares[id] || 0)) / 100)}
          </strong>
        </div>
      ))}
      <p className="preview-footnote">
        Positive net means they get money back. Negative net means they owe.
      </p>
      {afterBalance !== undefined && (
        <div className="preview-your-balance">
          <span>Your group balance after saving</span>
          <strong>
            {money(Math.abs(afterBalance))}{" "}
            {afterBalance > 0
              ? "owed to you"
              : afterBalance < 0
                ? "you owe"
                : "· settled"}
          </strong>
        </div>
      )}
    </section>
  );
}
