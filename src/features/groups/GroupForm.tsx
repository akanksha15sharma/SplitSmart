import { useState } from "react";
import { useStore } from "../../store/useStore";
import { makeGroup } from "../../lib/workspace";
import { groupCategories } from "../../lib/groups";
import { Button } from "../../components/ui/button";
import { ImagePicker } from "../../components/ImagePicker";
import type { Group, GroupCategory } from "../../types";
export function GroupForm({
  onDone,
  group,
}: {
  onDone: (id: string) => void;
  group?: Group;
}) {
  const { groups, profile, addGroup, updateGroup } = useStore();
  const [busy, setBusy] = useState(false);
  const [imageBusy, setImageBusy] = useState(false);
  const [error, setError] = useState("");
  const [category, setCategory] = useState<GroupCategory>(
    group?.category || "custom",
  );
  const [cover, setCover] = useState(group?.coverImage);
  const [budget, setBudget] = useState(!!group?.budget);
  return (
    <form
      className="form-grid group-form"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy || imageBusy) return;
        const form = new FormData(e.currentTarget);
        setError("");
        try {
          const details = {
            name: String(form.get("name")).trim(),
            description: String(form.get("description")).trim(),
            emoji: String(form.get("emoji")),
            category,
            customCategory:
              category === "custom"
                ? String(form.get("customCategory") || "").trim()
                : undefined,
            coverImage: cover,
            budget: budget
              ? {
                  ...group?.budget,
                  amount: Number(form.get("budgetAmount")),
                  period: form.get("budgetPeriod") as "monthly" | "total",
                }
              : undefined,
          };
          setBusy(true);
          if (group) {
            await updateGroup(group.id, details);
            onDone(group.id);
          } else {
            const created = {
              ...makeGroup(
                details.name,
                String(form.get("members")),
                details.emoji,
                groups.length,
                profile?.name,
              ),
              ...details,
            };
            await addGroup(created);
            onDone(created.id);
          }
        } catch (cause) {
          setError(
            cause instanceof Error
              ? cause.message
              : "Could not save your group. Please try again.",
          );
        } finally {
          setBusy(false);
        }
      }}
    >
      <label className="full">
        Group name
        <input
          name="name"
          required
          maxLength={50}
          placeholder="e.g. Our apartment"
          defaultValue={group?.name}
          autoComplete="off"
          autoFocus
        />
      </label>
      <label>
        Group category
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value as GroupCategory)}
        >
          {groupCategories.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
      </label>
      <label>
        Group icon
        <select name="emoji" defaultValue={group?.emoji || "🏡"}>
          {Array.from(
            new Set(
              [
                group?.emoji,
                "🏡",
                "🌴",
                "💛",
                "🌿",
                "✨",
                "🍸",
                "🏕️",
                "🍕",
                "✈️",
              ].filter(Boolean) as string[],
            ),
          ).map((icon) => (
            <option key={icon}>{icon}</option>
          ))}
        </select>
      </label>
      {category === "custom" && (
        <label className="full">
          Custom category label (optional)
          <input
            name="customCategory"
            maxLength={32}
            defaultValue={group?.customCategory}
            placeholder="e.g. Dinner club"
          />
        </label>
      )}
      <label className="full">
        Description (optional)
        <textarea
          name="description"
          maxLength={500}
          rows={3}
          defaultValue={group?.description}
          placeholder="What brings this group together?"
        />
      </label>
      <div className="full">
        <ImagePicker
          label="Group cover"
          kind="cover"
          value={cover}
          onChange={setCover}
          onBusyChange={setImageBusy}
        />
      </div>
      {!group && (
        <>
          <label className="full">
            Friends’ names, separated by commas
            <input
              name="members"
              required
              maxLength={1200}
              placeholder="e.g. Sam, Morgan"
              aria-describedby="group-members-hint"
            />
          </label>
          <p className="form-hint full" id="group-members-hint">
            You’re already included. Add at least one other person. Profiles
            stay on this device; no invitations are sent.
          </p>
        </>
      )}
      <label className="full checkbox-label">
        <input
          type="checkbox"
          checked={budget}
          onChange={(e) => setBudget(e.target.checked)}
        />
        Set a group budget
      </label>
      {budget && (
        <>
          <label>
            Budget amount (USD)
            <input
              name="budgetAmount"
              type="number"
              min="0.01"
              max="1000000"
              step="0.01"
              required
              defaultValue={group?.budget?.amount}
              placeholder="0.00"
            />
          </label>
          <label>
            Budget period
            <select
              name="budgetPeriod"
              defaultValue={group?.budget?.period || "total"}
            >
              <option value="total">Entire group · all time</option>
              <option value="monthly">Monthly · calendar month</option>
            </select>
          </label>
          <p className="form-hint full">
            Budgets track group spending, not payments. Monthly budgets use the
            current calendar month; historical expenses stay unchanged.
          </p>
        </>
      )}
      {error && (
        <p role="alert" className="form-error full">
          {error}
        </p>
      )}
      <div className="form-actions full">
        <Button disabled={busy || imageBusy} type="submit">
          {busy ? "Saving…" : group ? "Save group details" : "Create group"}
        </Button>
      </div>
    </form>
  );
}
