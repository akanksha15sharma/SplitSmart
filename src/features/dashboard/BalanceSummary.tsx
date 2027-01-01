import { ArrowDownLeft, ArrowUpRight, Wallet } from "lucide-react";
import { money } from "../../lib/utils";
export function BalanceSummary({
  owed,
  owing,
  total,
  groupCount,
}: {
  owed: number;
  owing: number;
  total: number;
  groupCount: number;
}) {
  return (
    <section className="stats-grid" aria-label="Balance summary">
      <div className="stat-card">
        <div className="stat-label">
          You are owed
          <span className="stat-icon green">
            <ArrowDownLeft size={19} />
          </span>
        </div>
        <div className="stat-number green-text">{money(owed)}</div>
        <div className="stat-caption">
          <span className="tiny-dot green-bg" />
          {owed > 0
            ? "Across your shared groups"
            : "Nothing owed to you right now"}
        </div>
      </div>
      <div className="stat-card">
        <div className="stat-label">
          You owe
          <span className="stat-icon orange">
            <ArrowUpRight size={19} />
          </span>
        </div>
        <div className="stat-number">{money(owing)}</div>
        <div className="stat-caption">
          <span className="tiny-dot orange-bg" />
          {owing > 0 ? "Payments left to record" : "Nothing for you to settle"}
        </div>
      </div>
      <div className="stat-card">
        <div className="stat-label">
          Total group spending
          <span className="stat-icon neutral">
            <Wallet size={18} />
          </span>
        </div>
        <div className="stat-number">{money(total)}</div>
        <div className="stat-caption">
          {groupCount
            ? `Across ${groupCount} ${groupCount === 1 ? "group" : "groups"} · all time`
            : "Add a group to get started"}
        </div>
      </div>
    </section>
  );
}
