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
          Good things coming your way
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
          <span className="tiny-dot orange-bg" />A little settling up to do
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
          Across {groupCount} groups · all time
        </div>
      </div>
    </section>
  );
}
