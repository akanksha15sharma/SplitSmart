import { describe, expect, it } from "vitest";
import {
  greedyTransfers,
  simplifyTransfers,
  transferBalances,
  type DebtTransfer,
} from "./debt-algorithm";
import { debtNetwork } from "./debt-network";
import { legacyFixture } from "../test/legacyFixture";

describe("exact greedy debt simplification", () => {
  it("matches largest debtor and creditor with stable ties", () => {
    expect(greedyTransfers({ A: -8000, B: -2000, C: 6000, D: 4000 })).toEqual([
      { from: "A", to: "C", cents: 6000 },
      { from: "A", to: "D", cents: 2000 },
      { from: "B", to: "D", cents: 2000 },
    ]);
    expect(
      greedyTransfers({ A: -1, B: -1, C: 2 }, ["B", "A", "C"])[0].from,
    ).toBe("B");
  });
  it("eliminates cycles and collapses chains without changing anyone's balance", () => {
    const cycle = [
      { from: "A", to: "B", cents: 101 },
      { from: "B", to: "C", cents: 101 },
      { from: "C", to: "A", cents: 101 },
    ];
    expect(simplifyTransfers(cycle)).toEqual([]);
    expect(simplifyTransfers(cycle.slice(0, 2))).toEqual([
      { from: "A", to: "C", cents: 101 },
    ]);
  });
  it("keeps independent networks separate and includes settled members", () => {
    const edges = [
      { from: "A", to: "B", cents: 300 },
      { from: "C", to: "D", cents: 500 },
    ];
    expect(simplifyTransfers(edges, ["A", "B", "C", "D", "E"])).toEqual(edges);
    expect(transferBalances([], ["E"])).toEqual({ E: 0 });
    expect(greedyTransfers({})).toEqual([]);
  });
  it.each([NaN, Infinity, 0.1, Number.MAX_SAFE_INTEGER + 1])(
    "rejects unsafe cent balance %s",
    (value) => {
      expect(() => greedyTransfers({ A: value, B: -value })).toThrow();
    },
  );
  it("rejects unbalanced, self, negative and overflowing transfers", () => {
    expect(() => greedyTransfers({ A: -1, B: 2 })).toThrow("sum to zero");
    for (const edge of [
      { from: "A", to: "A", cents: 1 },
      { from: "A", to: "B", cents: -1 },
      { from: "", to: "B", cents: 1 },
    ])
      expect(() => simplifyTransfers([edge])).toThrow();
    expect(() =>
      transferBalances([
        { from: "A", to: "B", cents: Number.MAX_SAFE_INTEGER },
        { from: "A", to: "B", cents: 1 },
      ]),
    ).toThrow();
    expect(
      greedyTransfers({
        A: -Number.MAX_SAFE_INTEGER,
        B: Number.MAX_SAFE_INTEGER,
      }),
    ).toHaveLength(1);
  });
  it("preserves exact cents and never increases transfers across 500 deterministic networks", () => {
    let seed = 42;
    const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0);
    for (let trial = 0; trial < 500; trial++) {
      const members = Array.from(
        { length: 2 + (rand() % 15) },
        (_, i) => `member-${i}`,
      );
      const edges: DebtTransfer[] = [];
      for (let i = 0; i < 1 + (rand() % 60); i++) {
        const from = members[rand() % members.length],
          to = members[rand() % members.length];
        if (from !== to)
          edges.push({ from, to, cents: 1 + (rand() % 10000000) });
      }
      const snapshot = JSON.stringify(edges),
        net = transferBalances(edges, members),
        after = simplifyTransfers(edges, members);
      expect(transferBalances(after, members)).toEqual(net);
      expect(after.length).toBeLessThanOrEqual(edges.length);
      expect(after.every((e) => net[e.from] < 0 && net[e.to] > 0)).toBe(true);
      expect(JSON.stringify(edges)).toBe(snapshot);
    }
  });
});

describe("graphs derived from the saved ledger", () => {
  it("reconciles legacy history without changing it", () => {
    const snapshot = JSON.stringify(legacyFixture),
      graph = debtNetwork(legacyFixture, "saved-group");
    expect(graph.net).toEqual({ You: 1200, Alex: 0, Sarah: -600, Mike: -600 });
    expect(transferBalances(graph.before, graph.members)).toEqual(graph.net);
    expect(transferBalances(graph.after, graph.members)).toEqual(graph.net);
    expect(JSON.stringify(legacyFixture)).toBe(snapshot);
  });
  it("reconciles multiple payers, unequal shares and an optimized payment without a direct edge", () => {
    const data = structuredClone(legacyFixture);
    data.settlements = [];
    data.expenses = [
      {
        ...data.expenses[0],
        amount: 10.01,
        participants: ["You", "Alex", "Sarah"],
        payers: [
          { memberId: "You", amount: 6 },
          { memberId: "Mike", amount: 4.01 },
        ],
        split: { method: "unequal", values: { You: 1.01, Alex: 3, Sarah: 6 } },
      },
    ];
    data.settlements = [
      {
        id: "optimized",
        groupId: "saved-group",
        from: "Sarah",
        to: "Mike",
        amount: 2,
        date: "2026-12-03",
      },
    ];
    const graph = debtNetwork(data, "saved-group");
    expect(graph.net).toEqual({ You: 499, Alex: -300, Sarah: -400, Mike: 201 });
    expect(transferBalances(graph.before, graph.members)).toEqual(graph.net);
    expect(transferBalances(graph.after, graph.members)).toEqual(graph.net);
  });
  it("does not combine group balances", () => {
    const data = structuredClone(legacyFixture);
    data.groups.push({ ...data.groups[0], id: "other" });
    data.expenses.push({
      ...data.expenses[0],
      id: "other-expense",
      groupId: "other",
      paidBy: "Sarah",
    });
    expect(debtNetwork(data, "saved-group").net.You).toBe(1200);
    expect(debtNetwork(data, "other").net.You).toBe(-600);
  });
});
