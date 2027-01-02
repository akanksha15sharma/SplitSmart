import { useEffect, useRef, useState } from "react";
import {
  RotateCw,
  ScanLine,
  Save,
  Plus,
  X,
  Crop,
  Download,
} from "lucide-react";
import type { StoredReceipt } from "../../types";
import {
  editReceiptImage,
  defaultEdits,
  type ImageEdits,
} from "../../lib/receipt-image";
import { recognizeReceipt, type OcrProgress } from "../../lib/receipt-ocr";
import {
  parseReceiptText,
  extractionTotals,
  validateExtraction,
} from "../../lib/receipt-parser";
import { downloadReceipt } from "../../lib/receipts";
import { downloadFile } from "../../lib/backup";
import { useStore } from "../../store/useStore";
import { Button } from "../../components/ui/button";
import { money } from "../../lib/utils";
export function ReceiptEditor({
  record,
  onSaved,
  onBusy,
}: {
  record: StoredReceipt;
  onSaved: (record: StoredReceipt) => void;
  onBusy: (busy: boolean) => void;
}) {
  const store = useStore(),
    [draft, setDraft] = useState<StoredReceipt>(() => structuredClone(record)),
    [edits, setEdits] = useState<ImageEdits>({ ...defaultEdits }),
    [imageDirty, setImageDirty] = useState(false),
    [busy, setBusy] = useState(false),
    [progress, setProgress] = useState<OcrProgress>(),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [order, setOrder] = useState<"mdy" | "dmy">("mdy"),
    [reviewed, setReviewed] = useState(false),
    [showOriginal, setShowOriginal] = useState(false),
    controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const isImage = draft.original.type.startsWith("image/");
  const working = draft.processed || draft.original;
  const activity = (value: boolean) => {
    setBusy(value);
    onBusy(value);
  };
  const setDetail = (
    field: "merchant" | "date" | "total" | "tax" | "discount" | "tip",
    value: string,
  ) => {
    setReviewed(false);
    setDraft((d) => ({ ...d, details: { ...d.details, [field]: value } }));
  };
  const apply = async () => {
    activity(true);
    setError("");
    try {
      const processed = await editReceiptImage(
        draft.original.dataUrl,
        edits,
        draft.original.name,
      );
      setDraft((d) => ({ ...d, processed }));
      setImageDirty(false);
      setReviewed(false);
      setShowOriginal(false);
      setNotice("Image edits applied. Scan this version to extract its text.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      activity(false);
    }
  };
  const scan = async () => {
    activity(true);
    setError("");
    setNotice("");
    setProgress({ status: "Preparing OCR", progress: 0 });
    const abort = new AbortController();
    controller.current = abort;
    try {
      const image = imageDirty
        ? await editReceiptImage(
            draft.original.dataUrl,
            edits,
            draft.original.name,
          )
        : draft.processed || draft.original;
      if (abort.signal.aborted) return;
      setDraft((d) => ({
        ...d,
        processed: image.dataUrl === d.original.dataUrl ? undefined : image,
      }));
      setImageDirty(false);
      setReviewed(false);
      const result = await recognizeReceipt(
        image.dataUrl,
        setProgress,
        abort.signal,
      );
      setDraft((d) => ({
        ...d,
        rawText: result.text,
        confidence: result.confidence,
        details: parseReceiptText(result.text, order),
      }));
      setReviewed(false);
      setNotice(
        "Text extracted. Verify every field against the receipt before saving.",
      );
    } catch (e) {
      if ((e as Error).name === "AbortError")
        setNotice(
          "Scan cancelled. Your original receipt and review details are unchanged.",
        );
      else setError((e as Error).message);
    } finally {
      controller.current = null;
      activity(false);
      setProgress(undefined);
    }
  };
  let totals: ReturnType<typeof extractionTotals> | undefined;
  try {
    totals = extractionTotals(draft.details);
  } catch {
    /* Incomplete review is allowed until conversion. */
  }
  return (
    <div className="receipt-editor">
      <div className="receipt-editor-image">
        <div className="receipt-preview-heading">
          <strong>{showOriginal ? "Original image" : "Prepared image"}</strong>
          {draft.processed && (
            <button
              className="text-link"
              disabled={busy}
              onClick={() => setShowOriginal((v) => !v)}
            >
              {showOriginal ? "Show prepared" : "Compare original"}
            </button>
          )}
        </div>
        {isImage ? (
          <div
            className="receipt-crop-scroll"
            tabIndex={0}
            aria-label="Scrollable receipt image"
          >
            <div className="receipt-crop-preview">
              <img
                src={
                  showOriginal || imageDirty
                    ? draft.original.dataUrl
                    : working.dataUrl
                }
                alt="Receipt for visual review"
              />
              {((!draft.processed && !showOriginal) || imageDirty) && (
                <div
                  className="receipt-crop-overlay"
                  style={{
                    left: `${edits.x}%`,
                    top: `${edits.y}%`,
                    width: `${edits.width}%`,
                    height: `${edits.height}%`,
                  }}
                />
              )}
            </div>
          </div>
        ) : (
          <div className="receipt-pdf-preview">
            <p>PDF receipt · preserved attachment</p>
            <p>
              Download to view it in your PDF reader. To scan, import an image
              of the receipt.
            </p>
          </div>
        )}
        <div className="receipt-preview-tools">
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              try {
                downloadReceipt(draft.original);
              } catch (e) {
                setError((e as Error).message);
              }
            }}
          >
            <Download size={14} />
            Original
          </Button>
          {draft.processed && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                try {
                  downloadReceipt(draft.processed!);
                } catch (e) {
                  setError((e as Error).message);
                }
              }}
            >
              Download prepared image
            </Button>
          )}
        </div>
        {isImage && (
          <fieldset disabled={busy} className="receipt-image-controls">
            <legend>
              <Crop size={15} />
              Prepare your scan
            </legend>
            <p>
              Crop percentages are measured on the original image before
              rotation. Edits preserve the original.
            </p>
            {(["x", "y", "width", "height"] as const).map((field) => (
              <label key={field}>
                {
                  {
                    x: "Left edge",
                    y: "Top edge",
                    width: "Crop width",
                    height: "Crop height",
                  }[field]
                }
                : {edits[field]}%
                <input
                  type="range"
                  min={field === "x" || field === "y" ? 0 : 1}
                  max={field === "x" ? 99 : field === "y" ? 99 : 100}
                  value={edits[field]}
                  onChange={(e) => {
                    setImageDirty(true);
                    setReviewed(false);
                    const value = Number(e.target.value);
                    setEdits((d) => {
                      const next = { ...d, [field]: value };
                      next.width = Math.min(next.width, 100 - next.x);
                      next.height = Math.min(next.height, 100 - next.y);
                      return next;
                    });
                  }}
                />
              </label>
            ))}
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setImageDirty(true);
                setReviewed(false);
                setEdits((d) => ({ ...d, rotation: (d.rotation + 90) % 360 }));
              }}
            >
              <RotateCw size={14} />
              Rotate clockwise · {edits.rotation}°
            </Button>
            <label>
              Image enhancement
              <select
                value={edits.mode}
                onChange={(e) => {
                  setImageDirty(true);
                  setReviewed(false);
                  setEdits((d) => ({
                    ...d,
                    mode: e.target.value as ImageEdits["mode"],
                  }));
                }}
              >
                <option value="original">Natural color</option>
                <option value="grayscale">Grayscale</option>
                <option value="contrast">High contrast</option>
                <option value="threshold">Black & white</option>
              </select>
            </label>
            <div className="receipt-preview-tools">
              <Button size="sm" variant="outline" onClick={() => void apply()}>
                Apply image edits
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setEdits({ ...defaultEdits });
                  setImageDirty(false);
                  setReviewed(false);
                  setDraft((d) => ({ ...d, processed: undefined }));
                  setShowOriginal(false);
                }}
              >
                Reset image edits
              </Button>
            </div>
          </fieldset>
        )}
      </div>
      <div className="receipt-review-fields">
        <div className="receipt-scan-actions">
          <div>
            <span className="eyebrow">ON-DEVICE EXTRACTION</span>
            <h3>Read, review, keep.</h3>
            <p>
              English OCR · USD amounts. Clear photos work best. OCR can make
              mistakes.
            </p>
          </div>
          <Button disabled={busy || !isImage} onClick={() => void scan()}>
            <ScanLine size={16} />
            {draft.rawText ? "Rescan image" : "Scan receipt"}
          </Button>
        </div>
        <p className="receipt-privacy-note">
          The Tesseract.js engine and language files download when needed.
          Images and extracted text are processed on this device and are never
          uploaded. First use needs a connection unless engine assets are
          self-hosted and available.
        </p>
        {busy && progress && (
          <div className="receipt-ocr-progress" role="status">
            <span>
              {progress.status} · {Math.round(progress.progress * 100)}% of this
              stage
            </span>
            <progress
              aria-label="OCR stage progress"
              value={progress.progress}
              max={1}
            />
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                controller.current?.abort();
                setNotice("Scan cancelled. Review details are unchanged.");
              }}
            >
              Cancel scan
            </Button>
          </div>
        )}
        {busy && !progress && <p role="status">Preparing receipt image…</p>}
        {error && (
          <p role="alert" className="form-error">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="inline-success">
            {notice}
          </p>
        )}
        {draft.confidence !== undefined && (
          <p className="receipt-confidence">
            OCR confidence: {draft.confidence.toFixed(0)}% · a text recognition
            estimate, not a guarantee of financial accuracy.
          </p>
        )}
        <form
          className="form-grid receipt-review-form"
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy) return;
            setError("");
            activity(true);
            try {
              validateExtraction(draft.details);
              const saved = { ...draft, updatedAt: new Date().toISOString() };
              await store.saveReceipt(saved);
              onSaved(saved);
            } catch (cause) {
              setError((cause as Error).message);
            } finally {
              activity(false);
            }
          }}
        >
          <fieldset className="full" disabled={busy}>
            <legend>Review receipt details</legend>
            <div className="form-grid">
              <label className="full">
                Merchant
                <input
                  value={draft.details.merchant}
                  maxLength={90}
                  onChange={(e) => setDetail("merchant", e.target.value)}
                  placeholder="Enter merchant name"
                />
              </label>
              <label>
                Receipt date
                <input
                  type="date"
                  min="0001-01-01"
                  max="9999-12-31"
                  value={draft.details.date}
                  onChange={(e) => setDetail("date", e.target.value)}
                />
              </label>
              <label>
                Total (USD)
                <input
                  type="number"
                  min="0.01"
                  max="1000000"
                  step="0.01"
                  value={draft.details.total}
                  onChange={(e) => setDetail("total", e.target.value)}
                />
              </label>
              {(["tax", "discount", "tip"] as const).map((field) => (
                <label key={field}>
                  {field === "tax"
                    ? "Tax (USD)"
                    : field === "discount"
                      ? "Discount (USD)"
                      : "Tip / service charge (USD)"}
                  <input
                    type="number"
                    min="0"
                    max="1000000"
                    step="0.01"
                    value={draft.details[field]}
                    onChange={(e) => setDetail(field, e.target.value)}
                  />
                </label>
              ))}
            </div>
          </fieldset>
          <section className="full receipt-item-review">
            <div className="section-title">
              <h3>
                Item lines{" "}
                <span className="count-badge">
                  {draft.details.items.length}
                </span>
              </h3>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={busy || draft.details.items.length >= 100}
                onClick={() => {
                  setReviewed(false);
                  setDraft((d) => ({
                    ...d,
                    details: {
                      ...d.details,
                      items: [
                        ...d.details.items,
                        {
                          id: crypto.randomUUID(),
                          name: "New item",
                          amount: "0.01",
                        },
                      ],
                    },
                  }));
                }}
              >
                <Plus size={13} />
                Add item
              </Button>
            </div>
            {draft.details.items.map((item, i) => (
              <div className="receipt-item-row" key={item.id}>
                <label>
                  Item {i + 1}
                  <input
                    maxLength={80}
                    required
                    value={item.name}
                    disabled={busy}
                    onChange={(e) => {
                      setReviewed(false);
                      setDraft((d) => ({
                        ...d,
                        details: {
                          ...d.details,
                          items: d.details.items.map((v) =>
                            v.id === item.id
                              ? { ...v, name: e.target.value }
                              : v,
                          ),
                        },
                      }));
                    }}
                  />
                </label>
                <label>
                  Item {i + 1} amount
                  <input
                    type="number"
                    min="0.01"
                    max="1000000"
                    step="0.01"
                    required
                    value={item.amount}
                    disabled={busy}
                    onChange={(e) => {
                      setReviewed(false);
                      setDraft((d) => ({
                        ...d,
                        details: {
                          ...d.details,
                          items: d.details.items.map((v) =>
                            v.id === item.id
                              ? { ...v, amount: e.target.value }
                              : v,
                          ),
                        },
                      }));
                    }}
                  />
                </label>
                <button
                  type="button"
                  disabled={busy}
                  aria-label={`Remove receipt item ${i + 1}`}
                  onClick={() => {
                    setReviewed(false);
                    setDraft((d) => ({
                      ...d,
                      details: {
                        ...d.details,
                        items: d.details.items.filter((v) => v.id !== item.id),
                      },
                    }));
                  }}
                >
                  <X size={16} />
                </button>
              </div>
            ))}
            {!draft.details.items.length && (
              <p className="form-hint">
                No items extracted yet. Add or correct lines manually to prepare
                an item-wise split.
              </p>
            )}
            {totals && draft.details.items.length > 0 && (
              <p
                className={
                  totals.calculated === totals.total
                    ? "receipt-math-match"
                    : "form-error"
                }
              >
                Items + tax + tip − discount: {money(totals.calculated / 100)} ·
                receipt total: {money(totals.total / 100)}.{" "}
                {totals.calculated === totals.total
                  ? "Totals match."
                  : "Correct the mismatch before item-wise conversion."}
              </p>
            )}
          </section>
          <details className="full receipt-raw-text">
            <summary>OCR text & parsing options</summary>
            <label>
              Numeric date order
              <select
                value={order}
                disabled={busy}
                onChange={(e) => setOrder(e.target.value as "mdy" | "dmy")}
              >
                <option value="mdy">Month / day / year</option>
                <option value="dmy">Day / month / year</option>
              </select>
            </label>
            <label>
              Recognized text
              <textarea
                rows={8}
                maxLength={100000}
                value={draft.rawText}
                disabled={busy}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, rawText: e.target.value }))
                }
              />
            </label>
            <p>
              Reparsing replaces the reviewed fields above. Save or copy
              corrections first.
            </p>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy || !draft.rawText.trim()}
              onClick={() => {
                setDraft((d) => ({
                  ...d,
                  details: parseReceiptText(d.rawText, order),
                }));
                setReviewed(false);
              }}
            >
              Replace fields from text
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={!draft.rawText}
              onClick={() => {
                try {
                  downloadFile(
                    draft.rawText,
                    "splitsmart-receipt-text.txt",
                    "text/plain;charset=utf-8",
                  );
                } catch (cause) {
                  setError((cause as Error).message);
                }
              }}
            >
              Download text
            </Button>
          </details>
          <ul className="full receipt-review-warnings">
            {draft.details.warnings.map((warning, i) => (
              <li key={i}>{warning}</li>
            ))}
          </ul>
          <label className="full checkbox-label">
            <input
              type="checkbox"
              checked={reviewed}
              disabled={busy}
              onChange={(e) => setReviewed(e.target.checked)}
            />
            I checked the image and reviewed the information being saved.
          </label>
          <div className="form-actions full">
            <Button type="submit" disabled={busy || !reviewed}>
              <Save size={15} />
              {busy ? "Working…" : "Save reviewed receipt"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
