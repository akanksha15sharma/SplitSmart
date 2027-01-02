export interface DebtTransfer {
  from: string;
  to: string;
  cents: number;
}
const safe = (value: number) => {
  if (!Number.isSafeInteger(value))
    throw new Error("Debt values exceed supported integer precision.");
  return value;
};
export function transferBalances(
  edges: DebtTransfer[],
  members: string[] = [],
): Record<string, number> {
  const result: Record<string, number> = Object.create(null);
  for (const member of members) result[member] = 0;
  for (const edge of edges) {
    if (
      !edge.from ||
      !edge.to ||
      edge.from === edge.to ||
      !Number.isSafeInteger(edge.cents) ||
      edge.cents <= 0
    )
      throw new Error(
        "Debt edges must have distinct members and positive integer cents.",
      );
    result[edge.from] = safe((result[edge.from] || 0) - edge.cents);
    result[edge.to] = safe((result[edge.to] || 0) + edge.cents);
  }
  return Object.fromEntries(Object.entries(result));
}
/** Largest debtor to largest creditor; stable ties follow the supplied member order. */
export function greedyTransfers(
  net: Record<string, number>,
  order = Object.keys(net),
): DebtTransfer[] {
  const entries = Object.entries(net);
  if (entries.some(([, value]) => !Number.isSafeInteger(value)))
    throw new Error("Balances must be integer cents.");
  if (entries.reduce((sum, [, value]) => sum + BigInt(value), 0n) !== 0n)
    throw new Error("Individual balances must sum to zero.");
  const rank = new Map(order.map((id, i) => [id, i]));
  const compare = (
    a: { id: string; remaining: number },
    b: { id: string; remaining: number },
  ) =>
    b.remaining - a.remaining ||
    (rank.get(a.id) ?? Infinity) - (rank.get(b.id) ?? Infinity) ||
    (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  const owe = entries
      .filter(([, n]) => n < 0)
      .map(([id, n]) => ({ id, remaining: -n })),
    owed = entries
      .filter(([, n]) => n > 0)
      .map(([id, n]) => ({ id, remaining: n }));
  const result: DebtTransfer[] = [];
  while (owe.length && owed.length) {
    owe.sort(compare);
    owed.sort(compare);
    const from = owe[0],
      to = owed[0],
      amount = Math.min(from.remaining, to.remaining);
    result.push({ from: from.id, to: to.id, cents: amount });
    from.remaining -= amount;
    to.remaining -= amount;
    if (!from.remaining) owe.shift();
    if (!to.remaining) owed.shift();
  }
  if (owe.length || owed.length)
    throw new Error("Debt simplification did not balance.");
  return result;
}
/** Connected components prevent a greedy pass from increasing an already sparse plan. */
export function simplifyTransfers(
  before: DebtTransfer[],
  members: string[] = [],
): DebtTransfer[] {
  const net = transferBalances(before, members);
  const adjacency = new Map<string, Set<string>>();
  for (const { from, to } of before) {
    if (!adjacency.has(from)) adjacency.set(from, new Set());
    if (!adjacency.has(to)) adjacency.set(to, new Set());
    adjacency.get(from)!.add(to);
    adjacency.get(to)!.add(from);
  }
  const visited = new Set<string>(),
    result: DebtTransfer[] = [];
  const order = [...new Set([...members, ...Object.keys(net)])];
  for (const id of order) {
    if (visited.has(id) || !adjacency.has(id)) continue;
    const component: string[] = [],
      stack = [id];
    visited.add(id);
    while (stack.length) {
      const current = stack.pop()!;
      component.push(current);
      for (const next of adjacency.get(current) || []) {
        if (!visited.has(next)) {
          visited.add(next);
          stack.push(next);
        }
      }
    }
    const componentOrder = order.filter((key) => component.includes(key));
    result.push(
      ...greedyTransfers(
        Object.fromEntries(componentOrder.map((key) => [key, net[key] || 0])),
        componentOrder,
      ),
    );
  }
  const after = transferBalances(result, order);
  if (
    order.some((id) => (net[id] || 0) !== (after[id] || 0)) ||
    result.length > before.length
  )
    throw new Error("The optimized plan did not preserve the ledger.");
  return result;
}
