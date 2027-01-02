import { useId, useState } from "react";
import { GitBranch, CheckCircle2 } from "lucide-react";
import type { Group, Profile } from "../../types";
import type { DebtTransfer } from "../../lib/debt-algorithm";
import { memberName } from "../../lib/groups";
import { money } from "../../lib/utils";
import { initials } from "../../lib/workspace";
export function DebtGraph({
  edges,
  group,
  profile,
  net,
  mode,
  selectedMember,
  onMember,
}: {
  edges: DebtTransfer[];
  group: Group;
  profile?: Profile;
  net: Record<string, number>;
  mode: "before" | "after";
  selectedMember: string;
  onMember: (member: string) => void;
}) {
  const marker = useId().replace(/:/g, "");
  const [edgeIndex, setEdgeIndex] = useState<number | null>(null);
  const members = [...new Set(edges.flatMap((edge) => [edge.from, edge.to]))];
  const positions = new Map(
    members.map((id, i) => {
      const theta = -Math.PI / 2 + (i * 2 * Math.PI) / members.length;
      return [
        id,
        { x: 320 + 205 * Math.cos(theta), y: 225 + 155 * Math.sin(theta) },
      ];
    }),
  );
  const short = (value: string) =>
    Array.from(value).slice(0, 17).join("") +
    (Array.from(value).length > 17 ? "…" : "");
  return (
    <section className={`debt-graph-card graph-${mode}`}>
      <div className="graph-card-heading">
        <div>
          <span className="eyebrow">
            {mode === "before"
              ? "DIRECT PAIR BALANCES"
              : "SIMPLIFIED REPAYMENT PLAN"}
          </span>
          <h3>
            {edges.length}{" "}
            {mode === "before" ? "connections" : "suggested payments"}
          </h3>
        </div>
        {mode === "before" ? (
          <GitBranch size={20} />
        ) : (
          <CheckCircle2 size={20} />
        )}
      </div>
      {edges.length ? (
        <>
          <div className="debt-graph-scroll">
            <svg
              viewBox="0 0 640 450"
              role="img"
              aria-label={`${mode === "before" ? "Before" : "After"} debt graph for ${group.name}`}
            >
              <title>
                {mode === "before" ? "Direct balances" : "Simplified payments"}{" "}
                · {group.name}
              </title>
              <desc>
                Arrows point from the person who owes to the person who is owed.
                Select a member or connection to highlight it. An equivalent
                text list follows.
              </desc>
              <defs>
                <marker
                  id={`arrow-${marker}`}
                  markerWidth="8"
                  markerHeight="8"
                  refX="7"
                  refY="4"
                  orient="auto"
                >
                  <path d="M0,0 L8,4 L0,8 Z" fill="currentColor" />
                </marker>
              </defs>
              {edges.map((edge, i) => {
                const from = positions.get(edge.from)!,
                  to = positions.get(edge.to)!;
                const dx = to.x - from.x,
                  dy = to.y - from.y,
                  length = Math.hypot(dx, dy) || 1;
                const x1 = from.x + (dx / length) * 27,
                  y1 = from.y + (dy / length) * 27,
                  x2 = to.x - (dx / length) * 29,
                  y2 = to.y - (dy / length) * 29;
                const cx = (x1 + x2) / 2 - (dy / length) * 18,
                  cy = (y1 + y2) / 2 + (dx / length) * 18;
                const highlighted =
                  selectedMember === "all" ||
                  edge.from === selectedMember ||
                  edge.to === selectedMember;
                const active = edgeIndex === i;
                return (
                  <g
                    key={`${edge.from}-${edge.to}`}
                    className={`graph-edge ${highlighted ? "" : "graph-muted"} ${active ? "graph-edge-selected" : ""}`}
                    onMouseEnter={() => setEdgeIndex(i)}
                    onMouseLeave={() => setEdgeIndex(null)}
                  >
                    <path
                      d={`M${x1},${y1} Q${cx},${cy} ${x2},${y2}`}
                      fill="none"
                      markerEnd={`url(#arrow-${marker})`}
                    />
                    <title>
                      {memberName(group, edge.from, profile)} →{" "}
                      {memberName(group, edge.to, profile)}:{" "}
                      {money(edge.cents / 100)}
                    </title>
                    {(edges.length <= 9 || active) && (
                      <g className="graph-edge-label">
                        <rect
                          x={cx - 35}
                          y={cy - 10}
                          width="70"
                          height="20"
                          rx="5"
                        />
                        <text x={cx} y={cy + 4} textAnchor="middle">
                          {money(edge.cents / 100)}
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}
              {members.map((id) => {
                const pos = positions.get(id)!;
                const selected = selectedMember === id;
                const name = memberName(group, id, profile);
                return (
                  <g
                    key={id}
                    transform={`translate(${pos.x},${pos.y})`}
                    className={`graph-node ${selected ? "graph-node-selected" : ""}`}
                    role="button"
                    aria-pressed={selected}
                    tabIndex={0}
                    aria-label={`Highlight ${name}, ${net[id] > 0 ? "owed" : net[id] < 0 ? "owes" : "settled"} ${money(Math.abs(net[id] || 0) / 100)}`}
                    onClick={() => onMember(selected ? "all" : id)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        onMember(selected ? "all" : id);
                      }
                    }}
                  >
                    <title>
                      {name} · {money((net[id] || 0) / 100)} net balance
                    </title>
                    <circle r="25" />
                    <text className="graph-initials" textAnchor="middle" y="4">
                      {initials(name)}
                    </text>
                    <text
                      className="graph-member-name"
                      textAnchor="middle"
                      y="43"
                    >
                      {short(name)}
                    </text>
                    <text
                      className="graph-member-balance"
                      textAnchor="middle"
                      y="59"
                    >
                      {money((net[id] || 0) / 100)}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
          <p className="graph-help">
            Tap a person or inspect a connection. Positive balances are owed
            money.
          </p>
          <details className="graph-text-list">
            <summary>
              Explore {edges.length}{" "}
              {mode === "before" ? "direct balances" : "suggested payments"} as
              a list
            </summary>
            <div>
              {edges.map((edge, i) => (
                <button
                  key={`${edge.from}-${edge.to}`}
                  aria-pressed={edgeIndex === i}
                  onClick={() => {
                    setEdgeIndex(edgeIndex === i ? null : i);
                    onMember(edge.from);
                  }}
                >
                  <span>
                    {memberName(group, edge.from, profile)} →{" "}
                    {memberName(group, edge.to, profile)}
                  </span>
                  <strong>{money(edge.cents / 100)}</strong>
                </button>
              ))}
            </div>
          </details>
        </>
      ) : (
        <div className="graph-empty">
          <CheckCircle2 size={31} />
          <h4>
            {mode === "before" ? "No direct balances" : "No payments needed"}
          </h4>
          <p>
            {mode === "before"
              ? "There are no remaining pair connections in this group."
              : "Every individual net balance is zero. Saved history remains available."}
          </p>
        </div>
      )}
    </section>
  );
}
