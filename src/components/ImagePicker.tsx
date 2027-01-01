import { useId, useState } from "react";
import { Upload, X } from "lucide-react";
import { prepareImage } from "../lib/images";
import { Button } from "./ui/button";
export function ImagePicker({
  value,
  onChange,
  kind,
  label,
  onBusyChange,
}: {
  value?: string;
  onChange: (value: string | undefined) => void;
  kind: "cover" | "avatar";
  label: string;
  onBusyChange?: (busy: boolean) => void;
}) {
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <div className={`image-picker image-picker-${kind}`}>
      <span className="field-label">{label}</span>
      {value && (
        <img src={value} alt={`${label} preview`} className="image-preview" />
      )}
      <div className="image-picker-actions">
        <label
          htmlFor={id}
          className="button button-outline"
          aria-disabled={busy}
        >
          <Upload size={15} />
          {busy ? "Preparing image…" : value ? "Change image" : "Upload image"}
        </label>
        <input
          id={id}
          className="sr-only"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          disabled={busy}
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            setBusy(true);
            onBusyChange?.(true);
            setError("");
            try {
              onChange(await prepareImage(file, kind));
            } catch (cause) {
              setError((cause as Error).message);
            } finally {
              setBusy(false);
              onBusyChange?.(false);
            }
          }}
        />
        {value && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onChange(undefined)}
            disabled={busy}
          >
            <X size={14} />
            Remove image
          </Button>
        )}
      </div>
      <p className="form-hint">
        JPEG, PNG or WebP, up to 5 MB. Stored only on this device.
      </p>
      {busy && (
        <p role="status" className="form-hint">
          Preparing your image…
        </p>
      )}
      {error && (
        <p role="alert" className="form-error">
          {error}
        </p>
      )}
    </div>
  );
}
