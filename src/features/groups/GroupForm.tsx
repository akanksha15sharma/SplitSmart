import { useState } from "react";
import { useStore } from "../../store/useStore";
import { makeGroup } from "../../lib/workspace";
import { Button } from "../../components/ui/button";
export function GroupForm({ onDone }: { onDone: (id: string) => void }) {
  const { groups, profile, addGroup } = useStore();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <form
      className="form-grid"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        setError("");
        try {
          const group = makeGroup(
            String(form.get("name")),
            String(form.get("members")),
            String(form.get("emoji")),
            groups.length,
            profile?.name,
          );
          setBusy(true);
          await addGroup(group);
          onDone(group.id);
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
          autoComplete="off"
          autoFocus
        />
      </label>
      <label className="full">
        Group icon
        <select name="emoji">
          <option>🏡</option>
          <option>🌴</option>
          <option>🍸</option>
          <option>🏕️</option>
          <option>🍕</option>
          <option>✈️</option>
        </select>
      </label>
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
        You’re already included. Add at least one other person. These names stay
        on this device; no invitations are sent.
      </p>
      {error && (
        <p role="alert" className="form-error full">
          {error}
        </p>
      )}
      <div className="form-actions full">
        <Button disabled={busy} type="submit">
          {busy ? "Creating…" : "Create group"}
        </Button>
      </div>
    </form>
  );
}
