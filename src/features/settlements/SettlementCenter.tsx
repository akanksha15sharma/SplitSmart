import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ArrowDownLeft,
  ArrowUpRight,
  ArrowRight,
  ArrowLeftRight,
  CheckCircle2,
  Download,
  Users,
  GitBranch,
} from "lucide-react";
import { useStore } from "../../store/useStore";
import { debtNetwork } from "../../lib/debt-network";
import { debts } from "../../lib/finance";
import { settlementSummary } from "../../lib/settlements";
import { downloadSettlementReceipt } from "../../lib/settlement-receipt";
import { memberLabel, memberName } from "../../lib/groups";
import { money } from "../../lib/utils";
import { Button } from "../../components/ui/button";
import { Dialog } from "../../components/ui/dialog";
import { EmptyState } from "../../components/EmptyState";
import { DebtGraph } from "./DebtGraph";
import { SettlementForm } from "./SettlementForm";
import { SettlementHistory } from "./SettlementHistory";
import type { Settlement } from "../../types";
interface PaymentDraft {
  groupId: string;
  from?: string;
  to?: string;
  amount?: number;
}
export function SettlementCenter({
  onCreateGroup,
}: {
  onCreateGroup: () => void;
}) {
  const store = useStore();
  const [paymentBusy, setPaymentBusy] = useState(false);
  const [params, setParams] = useSearchParams();
  const requested = params.get("group");
  const group =
    store.groups.find((g) => g.id === requested) ||
    store.groups.find((g) =>
      debts(store, g.id).some((d) => d.from === "You" || d.to === "You"),
    ) ||
    store.groups[0];
  const summary = settlementSummary(store);
  const [selectedMember, setSelectedMember] = useState("all");
  const [onlyMine, setOnlyMine] = useState(true);
  const [payment, setPayment] = useState<PaymentDraft | null>(null);
  const [last, setLast] = useState<Settlement>();
  const [receiptError, setReceiptError] = useState("");
  const network = group ? debtNetwork(store, group.id) : undefined;
  const any = !!group && network!.after.length > 0;
  const startPayment = () => {
    if (!group) return;
    const all = debts(store, group.id);
    const first = all.find((d) => d.from === "You" || d.to === "You") || all[0];
    if (first) setPayment({ groupId: group.id, ...first });
  };
  const downloadLast = () => {
    if (!last) return;
    setReceiptError("");
    try {
      downloadSettlementReceipt(last, store);
    } catch (cause) {
      setReceiptError((cause as Error).message);
    }
  };
  return (
    <div className="settlement-center">
      <div className="settlement-summary" aria-label="Your settlement summary">
        <article>
          <span className="summary-icon green">
            <ArrowDownLeft size={19} />
          </span>
          <div>
            <span>You are owed</span>
            <strong>{money(summary.owedCents / 100)}</strong>
            <small>Across all saved groups</small>
          </div>
        </article>
        <article>
          <span className="summary-icon orange">
            <ArrowUpRight size={19} />
          </span>
          <div>
            <span>You owe</span>
            <strong>{money(summary.owingCents / 100)}</strong>
            <small>Kept separate from money owed to you</small>
          </div>
        </article>
        <article>
          <span className="summary-icon neutral">
            <ArrowLeftRight size={19} />
          </span>
          <div>
            <span>Your payments recorded</span>
            <strong>{summary.recordedCount}</strong>
            <small>
              {money(summary.paidCents / 100)} paid ·{" "}
              {money(summary.receivedCents / 100)} received
            </small>
          </div>
        </article>
      </div>
      {last && (
        <div className="settlement-success" role="status">
          <CheckCircle2 size={21} />
          <div>
            <strong>Payment recorded · {money(last.amount)}</strong>
            <p>
              Your ledger and balances have been updated. No money was processed
              by SplitSmart.
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={downloadLast}>
            <Download size={14} />
            Download receipt
          </Button>
        </div>
      )}
      {receiptError && (
        <p role="alert" className="form-error">
          {receiptError}
        </p>
      )}
      {!group ? (
        <EmptyState
          icon={Users}
          title="Balances start with your people"
          description="Create a group and add a shared expense. Your debt graph, payment plan, and settlement records will appear here."
          action="Create your first group"
          onAction={onCreateGroup}
        />
      ) : (
        <>
          <section className="settlement-scope">
            <div>
              <span className="eyebrow">YOUR GROUP’S PATH TO SETTLED</span>
              <h2>Fewer payments. The same fair balance.</h2>
              <p>
                Choose a group to compare direct pair balances with its
                simplified payment plan.
              </p>
            </div>
            <div className="settlement-scope-actions">
              <label>
                Group
                <select
                  aria-label="Settlement group"
                  value={group.id}
                  onChange={(event) => {
                    setParams({ group: event.target.value });
                    setSelectedMember("all");
                    setOnlyMine(true);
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
              <Button disabled={!any} onClick={startPayment}>
                <ArrowLeftRight size={16} />
                Settle up
              </Button>
            </div>
          </section>
          {group.archivedAt && (
            <div className="archive-notice">
              This archived group’s balances and history remain available. You
              can record real payments without restoring or changing expenses.
            </div>
          )}
          <section className="debt-optimization-summary">
            <div>
              <span className="optimization-icon">
                <GitBranch size={22} />
              </span>
              <div>
                <h3>
                  {network!.before.length} direct connections{" "}
                  <ArrowRight size={16} /> {network!.after.length} suggested
                  payments
                </h3>
                <p>
                  {network!.savedTransactions > 0
                    ? `${network!.savedTransactions} fewer transactions to organize.`
                    : "Your plan is already as simple as this greedy pass can make it."}{" "}
                  Every individual balance is preserved to the cent.
                </p>
              </div>
            </div>
            <span className="balance-preserved">
              <CheckCircle2 size={15} />
              Exact balances verified
            </span>
          </section>
          <div className="debt-graph-toolbar">
            <label>
              Highlight a member
              <select
                aria-label="Highlight graph member"
                value={selectedMember}
                onChange={(e) => setSelectedMember(e.target.value)}
              >
                <option value="all">Everyone</option>
                {group.members.map((id) => (
                  <option key={id} value={id}>
                    {memberLabel(group, id, store.profile)}
                  </option>
                ))}
              </select>
            </label>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setSelectedMember("all")}
            >
              Reset highlight
            </Button>
            <Link
              to={`/groups/${encodeURIComponent(group.id)}?tab=members`}
              className="text-link"
            >
              Member profiles & balances
              <ArrowRight size={14} />
            </Link>
          </div>
          <div className="debt-graphs">
            <DebtGraph
              key={group.id + "before"}
              edges={network!.before}
              group={group}
              profile={store.profile}
              net={network!.net}
              mode="before"
              selectedMember={selectedMember}
              onMember={setSelectedMember}
            />
            <DebtGraph
              key={group.id + "after"}
              edges={network!.after}
              group={group}
              profile={store.profile}
              net={network!.net}
              mode="after"
              selectedMember={selectedMember}
              onMember={setSelectedMember}
            />
          </div>
          <details className="optimization-explainer">
            <summary>How this plan preserves your balances</summary>
            <p>
              Direct pair balances offset each payer’s own expense share first,
              then match remaining shares to contributions in stored order.
              Recorded payments offset those pair balances. This graph can
              include chains and closed cycles.
            </p>
            <p>
              Simplification works within each connected debt network, matching
              the largest amount owed with the largest amount to receive. It
              never combines separate groups or independent networks. The
              algorithm verifies every member’s integer-cent balance and never
              increases the connection count. This greedy heuristic does not
              guarantee the absolute minimum number of payments.
            </p>
          </details>
          <section className="repayment-plan">
            <div className="section-title">
              <div>
                <h2>Your repayment plan</h2>
                <p>
                  Only record payments that have already happened using your
                  preferred method.
                </p>
              </div>
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={onlyMine}
                  onChange={(e) => setOnlyMine(e.target.checked)}
                />
                Only my payments
              </label>
            </div>
            {network!.after.filter(
              (edge) => !onlyMine || edge.from === "You" || edge.to === "You",
            ).length ? (
              <div className="repayment-rows">
                {network!.after
                  .filter(
                    (edge) =>
                      !onlyMine || edge.from === "You" || edge.to === "You",
                  )
                  .map((edge) => (
                    <article key={`${edge.from}-${edge.to}`}>
                      <span className="repayment-route">
                        <strong>
                          {memberName(group, edge.from, store.profile)}
                        </strong>
                        <ArrowRight size={17} />
                        <strong>
                          {memberName(group, edge.to, store.profile)}
                        </strong>
                      </span>
                      <span className="repayment-amount">
                        {money(edge.cents / 100)}
                      </span>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          setPayment({
                            groupId: group.id,
                            from: edge.from,
                            to: edge.to,
                            amount: edge.cents / 100,
                          })
                        }
                      >
                        Record payment
                      </Button>
                    </article>
                  ))}
              </div>
            ) : (
              <EmptyState
                icon={CheckCircle2}
                title={any ? "You’re settled in this group" : "All settled up"}
                description={
                  any
                    ? "Other members still have outstanding balances. You can show everyone’s plan to help keep the local ledger up to date."
                    : "Every individual net balance is zero. Expenses and payment history are still here for reference."
                }
                action={any ? "Show everyone’s payments" : undefined}
                onAction={() => setOnlyMine(false)}
              />
            )}
          </section>
          <SettlementHistory groupId={group.id} />
        </>
      )}
      {!group && <SettlementHistory />}
      <Dialog
        open={!!payment}
        busy={paymentBusy}
        onOpenChange={(open) => {
          if (!open && !paymentBusy) setPayment(null);
        }}
        title="Record an external payment"
        description="Keep a record of a payment you made outside SplitSmart. No transfer is initiated here."
      >
        {payment && (
          <SettlementForm
            key={payment.groupId + payment.from + payment.to}
            initialGroupId={payment.groupId}
            initialFrom={payment.from}
            initialTo={payment.to}
            initialAmount={payment.amount}
            onBusyChange={setPaymentBusy}
            onDone={(saved) => {
              setPayment(null);
              setLast(saved);
            }}
          />
        )}
      </Dialog>
    </div>
  );
}
