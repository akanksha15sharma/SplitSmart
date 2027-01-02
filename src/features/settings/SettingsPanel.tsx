import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  Sun,
  Moon,
  Download,
  Upload,
  ShieldCheck,
  ArrowUpRight,
  Check,
} from "lucide-react";
import { useStore } from "../../store/useStore";
import { Button } from "../../components/ui/button";
import { Dialog } from "../../components/ui/dialog";
import { downloadFile, serializeBackup, parseBackup } from "../../lib/backup";
import type { AppData } from "../../types";
export function SettingsPanel({
  dark,
  onTheme,
  exportCSV,
  onNotice,
}: {
  dark: boolean;
  onTheme: () => void;
  exportCSV: () => void;
  onNotice: (text: string) => void;
}) {
  const store = useStore();
  const [name, setName] = useState(store.profile?.name || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [preview, setPreview] = useState<AppData>();
  const fileInput = useRef<HTMLInputElement>(null);
  return (
    <div className="settings-stack">
      <section className="settings-card">
        <div className="settings-section-title">
          <span className="settings-icon">
            <ShieldCheck size={21} />
          </span>
          <div>
            <h2>Your personal workspace</h2>
            <p>Make it feel like you. Your profile stays on this device.</p>
          </div>
        </div>
        <form
          className="profile-form"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError("");
            setSuccess("");
            try {
              await store.saveProfile(name);
              setSuccess("Your profile has been updated.");
            } catch (cause) {
              setError((cause as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <label>
            Your name
            <input
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setSuccess("");
              }}
              maxLength={60}
              required
              autoComplete="name"
            />
          </label>
          <Button type="submit" disabled={busy}>
            {busy ? "Saving…" : "Save profile"}
          </Button>
        </form>
        {success && (
          <p className="inline-success" role="status">
            <Check size={15} />
            {success}
          </p>
        )}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="setting-row">
          <div>
            <strong>Appearance</strong>
            <p>A comfortable view, day or night.</p>
          </div>
          <Button variant="outline" onClick={onTheme}>
            {dark ? <Sun size={16} /> : <Moon size={16} />}Use{" "}
            {dark ? "light" : "dark"} theme
          </Button>
        </div>
        <div className="setting-row">
          <div>
            <strong>Currency</strong>
            <p>
              Expenses and settlements use US dollars. No currency conversion.
            </p>
          </div>
          <span className="currency-badge">USD $</span>
        </div>
      </section>
      <section className="settings-card">
        <h2>Your data, in your hands</h2>
        <p>
          Everything is stored in this browser’s IndexedDB. Clearing site data
          or losing this device can remove your workspace. A JSON backup
          includes your profile, groups, expenses, settlements and receipt
          library.
        </p>
        <div className="setting-row">
          <div>
            <strong>Workspace backup</strong>
            <p>Keep a complete copy to restore on this or another device.</p>
          </div>
          <Button
            variant="outline"
            onClick={() => {
              try {
                downloadFile(
                  serializeBackup({
                    profile: store.profile,
                    groups: store.groups,
                    expenses: store.expenses,
                    settlements: store.settlements,
                    ...(store.receiptLibrary !== undefined
                      ? { receiptLibrary: store.receiptLibrary }
                      : {}),
                  }),
                  "splitsmart-workspace.json",
                  "application/json",
                );
                onNotice(
                  "Workspace backup download started. Keep it somewhere safe.",
                );
              } catch {
                setError(
                  "Your browser could not download the backup. Please try again.",
                );
              }
            }}
          >
            <Download size={16} />
            Download backup
          </Button>
        </div>
        <div className="setting-row">
          <div>
            <strong>Restore a backup</strong>
            <p>
              Add records from a SplitSmart JSON backup. Existing records and
              your profile are kept.
            </p>
          </div>
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => fileInput.current?.click()}
          >
            <Upload size={16} />
            Choose backup
          </Button>
          <input
            ref={fileInput}
            type="file"
            accept=".json,application/json"
            aria-label="Workspace backup file"
            className="sr-only"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              setError("");
              try {
                if (file.size > 100 * 1024 * 1024)
                  throw new Error("Choose a backup smaller than 100 MB.");
                setPreview(parseBackup(await file.text()));
              } catch (cause) {
                setError((cause as Error).message);
              }
            }}
          />
        </div>
        <div className="setting-row">
          <div>
            <strong>Export expenses as CSV</strong>
            <p>
              A spreadsheet-friendly copy of your expenses. This is not a full
              workspace backup.
            </p>
          </div>
          <Button
            variant="outline"
            onClick={exportCSV}
            disabled={!store.expenses.length}
          >
            <Download size={16} />
            Export CSV
          </Button>
        </div>
        <div className="local-explainer">
          <ShieldCheck size={18} />
          <p>
            No accounts, cloud sync, invitations, or payment transfers. Group
            members are local labels. Pay each other your usual way, then record
            the settlement.
          </p>
        </div>
        <Link to="/welcome" className="text-link">
          About SplitSmart
          <ArrowUpRight size={15} />
        </Link>
      </section>
      <Dialog
        open={!!preview}
        onOpenChange={(value) => {
          if (!value && !busy) setPreview(undefined);
        }}
        title="Restore your workspace backup"
        description="Existing records win when IDs match. New records are added; nothing is deleted."
      >
        <div className="backup-preview">
          <p>
            This backup contains{" "}
            <strong>{preview?.groups.length} groups</strong>,{" "}
            <strong>{preview?.expenses.length} expenses</strong>, and{" "}
            <strong>{preview?.settlements.length} settlements</strong>
            {preview?.receiptLibrary?.length
              ? `, plus ${preview.receiptLibrary.length} library receipts`
              : ""}
            .
          </p>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <Button
            disabled={busy}
            onClick={async () => {
              if (!preview) return;
              setBusy(true);
              setError("");
              try {
                await store.importBackup(preview);
                setPreview(undefined);
                onNotice("Backup restored. Your existing records were kept.");
              } catch (cause) {
                setError((cause as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? "Restoring…" : "Restore backup"}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
