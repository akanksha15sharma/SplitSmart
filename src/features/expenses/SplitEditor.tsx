import { Plus, X } from "lucide-react";
import type { Group, Profile, SplitMethod } from "../../types";
import { memberLabel } from "../../lib/groups";
import { Button } from "../../components/ui/button";
export interface DraftItem {
  id: string;
  name: string;
  amount: string;
  participants: string[];
}
export function SplitEditor({
  group,
  profile,
  people,
  method,
  values,
  setValues,
  items,
  setItems,
  tax,
  setTax,
  tip,
  setTip,
  onEven,
  onUseTotal,
}: {
  group: Group;
  profile?: Profile;
  people: string[];
  method: SplitMethod;
  values: Record<string, string>;
  setValues: (value: Record<string, string>) => void;
  items: DraftItem[];
  setItems: (value: DraftItem[]) => void;
  tax: string;
  setTax: (value: string) => void;
  tip: string;
  setTip: (value: string) => void;
  onEven: () => void;
  onUseTotal: () => void;
}) {
  if (method === "equal")
    return (
      <p className="split-hint">
        Everyone selected shares equally. Leftover cents go in participant
        order, so the total always matches.
      </p>
    );
  if (method !== "items")
    return (
      <div className="split-value-editor">
        <div className="split-editor-heading">
          <p>
            {method === "unequal"
              ? "Enter each person’s exact amount."
              : method === "percentage"
                ? "Percentages must total 100%."
                : "Set relative shares. For example, 2 shares pays twice as much as 1."}
          </p>
          <Button variant="ghost" size="sm" type="button" onClick={onEven}>
            Distribute evenly
          </Button>
        </div>
        {people.map((id) => (
          <label className="split-value-row" key={id}>
            <span>{memberLabel(group, id, profile)}</span>
            <span className="split-unit-input">
              <input
                aria-label={`${method === "unequal" ? "Amount" : method === "percentage" ? "Percentage" : "Shares"} for ${memberLabel(group, id, profile)}`}
                inputMode="decimal"
                type="number"
                min="0"
                max={method === "percentage" ? 100 : 1000000}
                step={method === "shares" ? "0.0001" : "0.01"}
                required
                value={values[id] ?? ""}
                onChange={(e) => setValues({ ...values, [id]: e.target.value })}
              />
              <span>
                {method === "unequal"
                  ? "USD"
                  : method === "percentage"
                    ? "%"
                    : "shares"}
              </span>
            </span>
          </label>
        ))}
      </div>
    );
  const update = (id: string, patch: Partial<DraftItem>) =>
    setItems(
      items.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    );
  return (
    <div className="item-split-editor">
      <p className="split-hint">
        Assign each bill item to the people sharing it. Tax and tip are
        allocated in proportion to item shares, including rounding.
      </p>
      {items.map((item, index) => (
        <fieldset className="bill-item" key={item.id}>
          <legend>Item {index + 1}</legend>
          <div className="bill-item-fields">
            <label>
              Item name
              <input
                aria-label={`Item ${index + 1} name`}
                required
                maxLength={80}
                value={item.name}
                onChange={(e) => update(item.id, { name: e.target.value })}
                placeholder="What’s on the bill?"
              />
            </label>
            <label>
              Amount (USD)
              <input
                aria-label={`Item ${index + 1} amount`}
                type="number"
                inputMode="decimal"
                min="0.01"
                max="1000000"
                step="0.01"
                required
                value={item.amount}
                onChange={(e) => update(item.id, { amount: e.target.value })}
              />
            </label>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              aria-label={`Remove item ${index + 1}`}
              onClick={() =>
                setItems(items.filter((row) => row.id !== item.id))
              }
            >
              <X size={16} />
            </Button>
          </div>
          <div className="item-people">
            {people.map((id) => (
              <label key={id}>
                <input
                  type="checkbox"
                  aria-label={`Item ${index + 1} shared by ${memberLabel(group, id, profile)}`}
                  checked={item.participants.includes(id)}
                  onChange={(e) =>
                    update(item.id, {
                      participants: e.target.checked
                        ? [...item.participants, id]
                        : item.participants.filter((key) => key !== id),
                    })
                  }
                />
                {memberLabel(group, id, profile)}
              </label>
            ))}
          </div>
        </fieldset>
      ))}
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={items.length >= 100}
        onClick={() =>
          setItems([
            ...items,
            {
              id: crypto.randomUUID(),
              name: "",
              amount: "",
              participants: [...people],
            },
          ])
        }
      >
        <Plus size={14} />
        Add bill item
      </Button>
      <Button type="button" variant="ghost" size="sm" onClick={onUseTotal}>
        Use bill total
      </Button>
      <div className="bill-adjustments">
        <label>
          Tax (USD)
          <input
            type="number"
            step="0.01"
            min="0"
            max="1000000"
            inputMode="decimal"
            value={tax}
            onChange={(e) => setTax(e.target.value)}
          />
        </label>
        <label>
          Tip (USD)
          <input
            type="number"
            step="0.01"
            min="0"
            max="1000000"
            inputMode="decimal"
            value={tip}
            onChange={(e) => setTip(e.target.value)}
          />
        </label>
      </div>
    </div>
  );
}
