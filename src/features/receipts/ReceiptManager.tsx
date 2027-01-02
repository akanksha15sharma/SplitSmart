import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  Camera,
  Upload,
  Search,
  Receipt,
  Download,
  ScanLine,
  Trash2,
  ArrowUpRight,
} from "lucide-react";
import { useStore } from "../../store/useStore";
import type { Expense, StoredReceipt } from "../../types";
import { receiptEntries } from "../../lib/receipt-library";
import { importReceiptImage } from "../../lib/receipt-image";
import { parseReceiptText } from "../../lib/receipt-parser";
import { downloadReceipt } from "../../lib/receipts";
import { money } from "../../lib/utils";
import { Button } from "../../components/ui/button";
import { Dialog } from "../../components/ui/dialog";
import { EmptyState } from "../../components/EmptyState";
import { ReceiptEditor } from "./ReceiptEditor";
import { ReceiptConversion } from "./ReceiptConversion";
export default function ReceiptManager({
  onViewExpense,
}: {
  onViewExpense: (expense: Expense) => void;
}) {
  const store = useStore(),
    entries = receiptEntries(store),
    [query, setQuery] = useState(""),
    [filter, setFilter] = useState("all"),
    [sort, setSort] = useState("newest"),
    [importing, setImporting] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [editing, setEditing] = useState<StoredReceipt>(),
    [convert, setConvert] = useState<StoredReceipt>(),
    [removing, setRemoving] = useState<StoredReceipt>(),
    [discard, setDiscard] = useState(false);
  const upload = useRef<HTMLInputElement>(null),
    camera = useRef<HTMLInputElement>(null);
  const read = async (file: File | undefined) => {
    if (!file || importing) return;
    setImporting(true);
    setError("");
    setNotice("");
    try {
      const original = await importReceiptImage(file);
      const duplicate = entries.find(
        (e) =>
          e.record.original.dataUrl.split(",")[1] ===
          original.dataUrl.split(",")[1],
      );
      if (duplicate) {
        setEditing(duplicate.record);
        setNotice(
          "This exact receipt is already in your library. Its saved record is open below.",
        );
        return;
      }
      const date = new Date().toISOString();
      setEditing({
        id: crypto.randomUUID(),
        original,
        rawText: "",
        details: parseReceiptText(""),
        createdAt: date,
        updatedAt: date,
      });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setImporting(false);
    }
  };
  const visible = entries
    .filter(
      (e) =>
        (filter === "all" ||
          (filter === "linked"
            ? e.expenseIds.length > 0
            : e.expenseIds.length === 0)) &&
        query
          .trim()
          .toLocaleLowerCase()
          .split(/\s+/)
          .every((term) =>
            [
              e.record.original.name,
              e.record.details.merchant,
              e.record.details.date,
              e.record.details.total,
              e.record.rawText,
              ...e.record.details.items.map((i) => i.name),
            ]
              .join(" ")
              .toLocaleLowerCase()
              .includes(term),
          ),
    )
    .sort((a, b) =>
      sort === "merchant"
        ? a.record.details.merchant.localeCompare(b.record.details.merchant)
        : sort === "amount"
          ? Number(b.record.details.total || 0) -
            Number(a.record.details.total || 0)
          : b.record.createdAt.localeCompare(a.record.createdAt),
    );
  return (
    <div className="receipt-manager">
      <section className="receipt-library-hero">
        <div>
          <span className="eyebrow">FROM PAPER TO A CLEARER PICTURE</span>
          <h2>Your receipts, thoughtfully organized.</h2>
          <p>
            Capture, prepare and scan on this device. Review the details before
            they become real expenses.
          </p>
          <div className="receipt-import-actions">
            <Button
              disabled={importing}
              onClick={() => camera.current?.click()}
            >
              <Camera size={16} />
              Take a photo
            </Button>
            <Button
              disabled={importing}
              variant="outline"
              onClick={() => upload.current?.click()}
            >
              <Upload size={16} />
              {importing ? "Reading image…" : "Upload receipt"}
            </Button>
          </div>
          <p className="receipt-import-hint">
            JPEG, PNG or WebP · up to 12 MB. Large photos are optimized to fit
            local expense attachments. Camera capture opens on supported mobile
            browsers; other browsers offer a file picker.
          </p>
        </div>
        <div className="receipt-hero-badge">
          <ScanLine size={35} />
          <strong>{entries.length}</strong>
          <span>saved {entries.length === 1 ? "receipt" : "receipts"}</span>
          <small>No paid API. No image uploads.</small>
        </div>
      </section>
      <input
        ref={upload}
        type="file"
        className="sr-only"
        aria-label="Upload receipt image"
        accept="image/jpeg,image/png,image/webp"
        disabled={importing}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          void read(file);
        }}
      />
      <input
        ref={camera}
        type="file"
        className="sr-only"
        aria-label="Capture receipt photo"
        accept="image/*"
        capture="environment"
        disabled={importing}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          void read(file);
        }}
      />
      {importing && (
        <p role="status" className="receipt-local-status">
          Reading and preparing your local image…
        </p>
      )}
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
      <section className="receipt-library-panel">
        <div className="section-title">
          <div>
            <h2>
              Receipt library{" "}
              <span className="count-badge">{visible.length}</span>
            </h2>
            <p>
              Existing expense attachments appear automatically. Originals and
              financial history stay intact.
            </p>
          </div>
        </div>
        <div className="receipt-library-filters">
          <label className="search-field">
            <Search size={16} />
            <input
              aria-label="Search receipts"
              placeholder="Merchant, date, item or recognized text…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <select
            aria-label="Receipt status"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            <option value="all">All receipts</option>
            <option value="unlinked">Ready to review / unlinked</option>
            <option value="linked">Attached to expenses</option>
          </select>
          <select
            aria-label="Sort receipts"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
          >
            <option value="newest">Newest first</option>
            <option value="merchant">Merchant A–Z</option>
            <option value="amount">Highest total</option>
          </select>
          <button
            className="text-link"
            onClick={() => {
              setQuery("");
              setFilter("all");
              setSort("newest");
            }}
          >
            Clear filters
          </button>
        </div>
        {visible.length ? (
          <div className="receipt-library-grid">
            {visible.map(({ record, legacy, expenseIds }) => (
              <article key={record.id} className="receipt-library-card">
                <button
                  className="receipt-card-preview"
                  aria-label={`Preview ${record.original.name}`}
                  onClick={() => setEditing(record)}
                >
                  {record.original.type.startsWith("image/") ? (
                    <img
                      loading="lazy"
                      src={(record.processed || record.original).dataUrl}
                      alt="Receipt image preview"
                    />
                  ) : (
                    <div className="receipt-pdf-card">
                      <Receipt size={32} />
                      <span>PDF attachment</span>
                    </div>
                  )}
                  <span>
                    {expenseIds.length
                      ? "Attached to expense"
                      : record.confidence !== undefined
                        ? "OCR text reviewed"
                        : "Ready for review"}
                  </span>
                </button>
                <div className="receipt-card-body">
                  <h3>{record.details.merchant || record.original.name}</h3>
                  <p>
                    {record.details.date || "Date not reviewed"} ·{" "}
                    {record.details.total
                      ? money(Number(record.details.total))
                      : "Total not reviewed"}
                  </p>
                  <small>
                    {record.original.name} ·{" "}
                    {(record.original.size / 1024).toFixed(0)} KB
                    {legacy ? " · existing attachment" : ""}
                  </small>
                  <div className="receipt-card-actions">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setEditing(record)}
                    >
                      Review receipt
                    </Button>
                    <button
                      aria-label={`Download ${record.original.name}`}
                      onClick={() => {
                        try {
                          downloadReceipt(record.original);
                          setNotice("Original receipt download started.");
                        } catch (e) {
                          setError((e as Error).message);
                        }
                      }}
                    >
                      <Download size={16} />
                    </button>
                    {!expenseIds.length && !legacy && (
                      <button
                        aria-label={`Delete receipt ${record.original.name}`}
                        onClick={() => setRemoving(record)}
                      >
                        <Trash2 size={16} />
                      </button>
                    )}
                  </div>
                  {expenseIds.length ? (
                    <div className="receipt-linked-expenses">
                      {expenseIds.map((id) => {
                        const expense = store.expenses.find(
                          (e) => e.id === id,
                        )!;
                        return (
                          <button
                            className="text-link"
                            key={id}
                            onClick={() => onViewExpense(expense)}
                          >
                            Open {expense.title}
                            <ArrowUpRight size={13} />
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <Button
                      size="sm"
                      disabled={legacy}
                      onClick={() => setConvert(record)}
                    >
                      Convert to expense
                    </Button>
                  )}
                </div>
              </article>
            ))}
          </div>
        ) : (
          <EmptyState
            icon={Receipt}
            title={
              entries.length
                ? "No receipts match your filters"
                : "A home for every receipt"
            }
            description={
              entries.length
                ? "Try a merchant, item, date or different status."
                : "Capture or upload a receipt to scan it locally. Existing attachments will appear here as you add them to expenses."
            }
            action={
              entries.length
                ? "Clear receipt filters"
                : "Upload your first receipt"
            }
            onAction={() => {
              if (entries.length) {
                setQuery("");
                setFilter("all");
              } else upload.current?.click();
            }}
          />
        )}
        <Link className="text-link receipt-library-footer" to="/expenses">
          Browse all expenses <ArrowUpRight size={14} />
        </Link>
      </section>
      <Dialog
        open={!!editing}
        wide
        busy={busy}
        onOpenChange={(open) => {
          if (!open && !busy) setDiscard(true);
        }}
        title="Review your receipt"
        description="Prepare the image, run local OCR, and correct extracted fields. Nothing enters your balances until you explicitly create an expense."
      >
        {editing && (
          <ReceiptEditor
            key={editing.id}
            record={editing}
            onBusy={setBusy}
            onSaved={() => {
              setEditing(undefined);
              setNotice(
                "Reviewed receipt saved locally. You can now convert it to an expense.",
              );
            }}
          />
        )}
      </Dialog>
      <Dialog
        open={discard}
        busy={busy}
        onOpenChange={setDiscard}
        title="Close receipt review?"
        description="Unsaved edits and extracted text in this review will be discarded. Previously saved receipts and expenses remain intact."
      >
        <div className="form-actions">
          <Button variant="outline" onClick={() => setDiscard(false)}>
            Keep reviewing
          </Button>
          <Button
            onClick={() => {
              setDiscard(false);
              setEditing(undefined);
            }}
          >
            Discard unsaved edits
          </Button>
        </div>
      </Dialog>
      <Dialog
        open={!!convert}
        busy={busy}
        onOpenChange={(v) => {
          if (!v && !busy) setConvert(undefined);
        }}
        title="Create an expense from this receipt"
        description="Choose participants, review allocations, and explicitly confirm before saving."
      >
        {convert && (
          <ReceiptConversion
            key={convert.id}
            record={convert}
            onBusy={setBusy}
            onDone={() => {
              setConvert(undefined);
              setNotice(
                "Expense created. The receipt is linked and its financial allocations are saved.",
              );
            }}
          />
        )}
      </Dialog>
      <Dialog
        open={!!removing}
        busy={busy}
        onOpenChange={(v) => {
          if (!v && !busy) setRemoving(undefined);
        }}
        title="Delete this receipt?"
        description="Remove this unlinked receipt and its scan details from local storage. Expense attachments and financial history are preserved."
      >
        <div className="form-actions">
          <Button
            disabled={busy}
            variant="outline"
            onClick={() => setRemoving(undefined)}
          >
            Keep receipt
          </Button>
          <Button
            disabled={busy}
            onClick={async () => {
              if (!removing) return;
              setBusy(true);
              try {
                await store.deleteReceipt(removing.id);
                setRemoving(undefined);
                setNotice(
                  "Unlinked receipt deleted. Expense history is unchanged.",
                );
              } catch (e) {
                setError((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? "Deleting…" : "Delete unlinked receipt"}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
