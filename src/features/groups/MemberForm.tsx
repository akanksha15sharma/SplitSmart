import { useState } from "react";
import type { Group } from "../../types";
import { memberName, memberProfile } from "../../lib/groups";
import { useStore } from "../../store/useStore";
import { ImagePicker } from "../../components/ImagePicker";
import { Button } from "../../components/ui/button";
export function MemberForm({
  group,
  memberId,
  onDone,
}: {
  group: Group;
  memberId?: string;
  onDone: () => void;
}) {
  const { profile, saveMember } = useStore();
  const detail = memberId ? memberProfile(group, memberId) : undefined;
  const [avatar, setAvatar] = useState(detail?.avatar);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [imageBusy, setImageBusy] = useState(false);
  return (
    <form
      className="form-grid"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy || imageBusy) return;
        const data = new FormData(e.currentTarget);
        setBusy(true);
        setError("");
        try {
          await saveMember(group.id, memberId, {
            name: String(data.get("name")),
            email: String(data.get("email")).trim() || undefined,
            note: String(data.get("note")).trim() || undefined,
            avatar,
          });
          onDone();
        } catch (cause) {
          setError((cause as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <label className="full">
        Member name
        <input
          name="name"
          readOnly={memberId === "You"}
          required
          maxLength={60}
          defaultValue={memberId ? memberName(group, memberId, profile) : ""}
          placeholder="Their name"
          autoFocus
        />
      </label>
      {memberId === "You" && (
        <p className="form-hint full">
          Your name comes from workspace Settings. Your photo, email and notes
          here apply only to this group.
        </p>
      )}
      <label className="full">
        Email (optional)
        <input
          name="email"
          type="email"
          maxLength={254}
          defaultValue={detail?.email}
          placeholder="Kept as a local note only"
        />
      </label>
      <label className="full">
        Profile notes (optional)
        <textarea
          name="note"
          maxLength={500}
          rows={3}
          defaultValue={detail?.note}
          placeholder="Anything helpful to remember"
        />
      </label>
      <div className="full">
        <ImagePicker
          label="Member photo"
          kind="avatar"
          value={avatar}
          onChange={setAvatar}
          onBusyChange={setImageBusy}
        />
      </div>
      <p className="form-hint full">
        This is a local profile, not an account or invitation. Name changes
        update display labels; expense and payment references stay intact.
      </p>
      {error && (
        <p role="alert" className="form-error full">
          {error}
        </p>
      )}
      <div className="form-actions full">
        <Button type="submit" disabled={busy || imageBusy}>
          {busy ? "Saving…" : memberId ? "Save member profile" : "Add member"}
        </Button>
      </div>
    </form>
  );
}
