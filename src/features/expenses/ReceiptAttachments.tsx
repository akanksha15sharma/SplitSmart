import { useId, useState } from "react";
import { FileText, Download, Paperclip, X } from "lucide-react";
import type { ReceiptAttachment } from "../../types";
import { readReceipt, downloadReceipt } from "../../lib/receipts";
export function ReceiptAttachments({
  value,
  onChange,
  onBusy,
  readOnly = false,
}: {
  value: ReceiptAttachment[];
  onChange?: (receipts: ReceiptAttachment[]) => void;
  onBusy?: (busy: boolean) => void;
  readOnly?: boolean;
}) {
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <section className="receipt-attachments">
      <div className="section-title">
        <h3>
          <Paperclip size={15} />
          Receipts <span className="count-badge">{value.length}/3</span>
        </h3>
        {!readOnly && (
          <>
            <label
              className="button button-outline button-sm"
              htmlFor={id}
              aria-disabled={busy || value.length >= 3}
            >
              {busy ? "Reading receipt…" : "Attach receipt"}
            </label>
            <input
              id={id}
              className="sr-only"
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp,application/pdf"
              disabled={busy || value.length >= 3}
              onChange={async (e) => {
                const files = Array.from(e.target.files || []);
                e.target.value = "";
                if (!files.length) return;
                setError("");
                if (files.length + value.length > 3) {
                  setError("Attach at most 3 receipts per expense.");
                  return;
                }
                setBusy(true);
                onBusy?.(true);
                try {
                  const additions = await Promise.all(files.map(readReceipt));
                  onChange?.([...value, ...additions]);
                } catch (cause) {
                  setError((cause as Error).message);
                } finally {
                  setBusy(false);
                  onBusy?.(false);
                }
              }}
            />
          </>
        )}
      </div>
      {value.length ? (
        <div className="receipt-list">
          {value.map((receipt) => (
            <div key={receipt.id}>
              {receipt.type.startsWith("image/") ? (
                <img src={receipt.dataUrl} alt="Receipt thumbnail" />
              ) : (
                <span className="receipt-file-icon">
                  <FileText size={21} />
                </span>
              )}
              <span>
                <strong>{receipt.name}</strong>
                <small>
                  {(receipt.size / 1024).toFixed(1)} KB · stored on this device
                </small>
              </span>
              <button
                type="button"
                aria-label={`Download ${receipt.name}`}
                onClick={() => {
                  try {
                    downloadReceipt(receipt);
                  } catch {
                    setError("This receipt could not be downloaded.");
                  }
                }}
              >
                <Download size={16} />
              </button>
              {!readOnly && (
                <button
                  type="button"
                  disabled={busy}
                  aria-label={`Remove ${receipt.name}`}
                  onClick={() =>
                    onChange?.(value.filter((item) => item.id !== receipt.id))
                  }
                >
                  <X size={16} />
                </button>
              )}
            </div>
          ))}
        </div>
      ) : (
        <p className="form-hint">
          {readOnly
            ? "No receipt attached."
            : "Images or PDFs, up to 2 MB each. Saved locally; no uploads. Use the receipt library to scan and review images."}
        </p>
      )}
      {!readOnly && (
        <a
          className="text-link"
          href="/receipts"
          target="_blank"
          rel="noopener noreferrer"
        >
          Open receipt scanner & library in a new tab →
        </a>
      )}
      {busy && (
        <p className="form-hint" role="status">
          Reading your receipts…
        </p>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
