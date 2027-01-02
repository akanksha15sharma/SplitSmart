# SplitSmart

A private, frontend-only expense workspace for shared homes, trips, and everyday spending. Built with React, TypeScript, Vite, Tailwind CSS, Radix/shadcn-style accessible UI, Zustand, and IndexedDB. There are no accounts, server APIs, payment transfers, or cloud sync.

## Development

Requires Node.js 22.18 or newer.

```sh
npm ci
npm run dev
```

```sh
npm test
npm run lint
npm run format:check
npm run build
npm run preview
```

Dependencies are pinned to exact npm release tarballs with lockfile integrity hashes. GitHub Actions runs formatting, lint, tests, and the production build.

## Product flows

- A public landing page with feature explanations, working navigation, FAQs, theme switching, and onboarding entry points.
- Two-step onboarding saves a personal name and an optional first group. New workspaces have **no sample records or fabricated statistics**.
- A personalized dashboard calculates outstanding group balances, all-time group spending, the user’s monthly share, and monthly spending by category from saved records.
- Create groups, add/edit/delete expenses with five split methods and multiple payers, attach receipts, review recurring entries, search and filter, export CSV, view debts, and record external payments.
- Settings supports profile editing, theme switching, complete JSON backups, and validated restores. Restores merge new IDs and keep existing records and the current profile. Invalid or incompatible backups leave data unchanged.
- Purposeful empty states, storage recovery and retry, validation messages, disabled unavailable actions, save progress, and success notifications.
- Responsive expense cards on smaller screens, keyboard navigation, focus-trapped mobile menus and Radix dialogs, skip links, semantic labels, and reduced-motion support.

## Routes and hosting

`/` shows the landing page for new users and redirects returning users to `/dashboard`. `/welcome` always opens the public landing page. `/onboarding` personalizes the workspace. `/dashboard`, `/groups`, `/groups/:groupId`, `/expenses`, `/balances`, and `/settings` require a saved local profile. Group filters are represented in the expense URL (`/expenses?group=...`) so navigation and browser history retain context. Unknown URLs have a working recovery link.

Configure a static host to serve `index.html` for application routes. No environment variables or backend are required. USD is the only supported currency.

## Data preservation

The existing `splitsmart` IndexedDB database and `data/workspace` record are retained. Workspaces saved before profiles were introduced are loaded intact and guided through personalization. Groups, expenses, and settlements are **never automatically deleted or replaced**, including any sample-origin entries that were already saved in the previous version: those cannot safely be distinguished from edited user records. No new sample data is inserted.

Mutations update the latest saved workspace inside an IndexedDB read/write transaction. Queued writes and atomic transactions protect overlapping actions and updates from separate tabs. A tab sees another tab’s changes after refresh or its next saved action. Failed saves do not advance in-memory data; failed reads block editing and offer retry instead of overwriting an unreadable workspace.

Group balances use integer cents with deterministic leftover-cent allocation in participant order. Settlement calculations stay within groups. The internal `You` participant remains stable when a profile name changes, preserving all historical references.

All records live in the current browser on the current device. Clearing site storage or losing the device can remove access. Use **Settings → Download backup** for a complete copy and **Choose backup** to restore it. CSV contains expenses only; it is not a complete backup. Restore files are limited to 100 MB and validated before a merge is offered.

## Organization and tests

```
src/
  app/                 Routes, workspace shell, and integration tests
  components/          Brand, empty states, recovery boundary, shared UI
  features/
    marketing/         Public product landing page
    onboarding/        First-run profile and optional group
    dashboard/         Calculated metrics and meaningful guidance
    groups/            Group workspaces, metadata, members, budgets and analytics
    expenses/          Search, filters, entry/edit form, responsive list
    settings/          Profile, theme, exports, backup and restore
  hooks/               Accessible mobile navigation behavior
  lib/                 Exact-cent splitting, recurrence, search, exports, persistence and validation
  store/               Zustand store factory and transactional mutations
  types/               Domain types
  test/                Setup and legacy compatibility fixture (tests only)
```

Vitest, Testing Library, and fake-indexeddb cover new and returning user flows, empty states, real balances, expense editing/deletion, settlement recording, profile updates, navigation, mobile keyboard focus, storage errors and retries, concurrent writes, backup validation, and non-destructive restore.

## Group and member management

- Categorize groups as roommates, trips, couples, families, or custom. Edit names, descriptions, icons, custom category labels, cover images, and budgets.
- Open a group for its overview, member profiles and individual balances, searchable expense history, recorded payments, and analytics. History supports category, member, and date filters, plus a group-only CSV export. Group sections and filters use real routes and URL state.
- Upload local JPEG, PNG, or WebP covers and profile photos (up to 5 MB input). Images are cropped and resized in the browser, stripped of original metadata by canvas encoding, and stored in IndexedDB. Remote image URLs are not supported. Backups include these images and all new group fields.
- Budgets can cover all group expenses or the current calendar month. Spending, over-budget amounts, category breakdowns, the last six calendar months, and paid-versus-shared member contributions are calculated from real expenses. Settlements do not count as spending.
- Archive and restore groups with confirmation. Archived groups are hidden from active group lists and new expense selection, while all balances remain included in workspace totals. Their history can be viewed and outstanding payments can be recorded. Restore a group to edit expenses, budgets, or member profiles.
- Add and edit local member profiles with names, optional emails, notes and photos. These are local records, not accounts or invitations. Your own workspace name remains managed in Settings; your other profile details may differ per group.
- Financial references are stable: old member strings stay as keys, new members get opaque IDs, and editable names live in optional metadata. Renaming a member never rewrites an expense or settlement. Existing groups with no category or new metadata remain valid and appear as custom groups.
- A member with a nonzero group balance cannot be removed. Removal keeps their identity and every financial record, excludes them from new expenses, and permits restoration without duplication. You cannot remove yourself. Changes to historical expenses that would recreate a balance for a removed member are blocked until that member is restored.
- Safety rules execute inside the same IndexedDB transaction as the mutation, so stale forms and separate tabs cannot bypass removal or archive restrictions. Metadata and member state are included in validated, non-destructive backup restores.

## Expense and bill-splitting engine

Expenses remain USD-only, with positive totals up to $1,000,000 and at most two decimal places. Notes, categories, dates, payer contributions, split configuration, receipt attachments, and recurrence are saved with each expense. Existing records without these optional fields retain their original single-payer, equal-split interpretation and participant-order rounding; no migration rewrites their financial history.

### Split rules

- **Equal:** split integer cents equally. Any remainder goes in participant order, preserving previous behavior.
- **Exact amounts:** each selected person may have a nonnegative amount, including zero. Their amounts must equal the total exactly.
- **Percentages:** nonnegative percentages, at most two decimal places, must total exactly 100%. Allocation uses integer weights and largest remainders, breaking ties in participant order.
- **Shares:** nonnegative relative weights, at most four decimal places, with at least one positive weight. Weighted products and remainders use BigInt, avoiding binary floating-point errors.
- **Item-wise:** assign each named bill item to one or more selected participants. Each item splits equally among its assignees. Tax and tip are allocated proportionally to the resulting item-share cents. The sum of items, tax and tip must equal the expense total. **Use bill total** fills the total from entered items and adjustments; no receipt scanning or invented item data is used.

Payers and participants are independent subsets of group members. Multiple payer contributions must be positive, unique by member, and sum exactly to the total. The legacy `paidBy` field remains the first payer for compatibility; balances and member analytics credit actual contributions instead of attributing the entire total to that person.

Financial input is parsed as decimal text into integer units. Invalid precision, negative amounts, nonfinite values, duplicate people, inconsistent totals, invalid dates, unsupported split types, and invalid member references are rejected before persistence. Saved splits and payer totals are checked in the IndexedDB transaction, alongside existing removed-member and archived-group safety rules. Integer balance accumulation rejects values outside supported precision. Settlement totals can exceed a single expense’s limit when paying a legitimate aggregate balance.

### Expense creation and review

The wide responsive editor includes custom participant selection, payer allocation, split controls, item assignments, real-time paid/share/net previews, and the user’s projected group balance after saving. Equal-distribution shortcuts are explicit actions, not assumptions about actual payments. Dates support real calendar dates from year 0001 through 9999.

The ledger’s duplicate action opens an independent draft for review. The original expense is untouched. Copies receive a new ID and today’s date, retain editable bill details and attachments, and do not copy recurrence or occurrence identity. Inactive members are excluded from new copies and the user is prompted to review the resulting split.

Attach up to three local JPEG, PNG, WebP or PDF receipts per expense, each up to 2 MB. They can be downloaded and removed while editing; archived entries retain read-only access and receipt downloads. Files stay in IndexedDB and are included in JSON backups. There are no receipt uploads, OCR services, or cloud processing. Storage failures leave the saved ledger unchanged.

### Recurring expenses

Enable **Repeat this expense** in the editor, then review schedules under **Expenses → Recurring** (also available in a group’s expense history). Daily, weekly, monthly and yearly intervals of 1–12 units are supported, with an optional end date. Monthly/yearly schedules retain their original day intent, clamping shorter months and restoring the anchor day when possible; leap-day schedules are tested.

This is a local-first review workflow, not a background scheduler. Opening the app never creates financial entries. Each due occurrence requires confirmation, and recording it atomically creates one entry and advances the next date. Repeated/stale confirmations and reused occurrence identities are rejected. Future, paused, completed, archived-group, or removed-member-incompatible occurrences cannot be posted. Skip moves the schedule forward without adding an expense; pause/resume retains the cursor and all recorded history.

Future entries copy the source expense’s split, payers and notes, **not the original bill’s receipt attachments**. Editing a source expense changes that record and future drafts; it never rewrites already-generated entries. Generated history keeps its source/date identity even if its displayed expense date is corrected or its source is later deleted.

### Search, exports and verification

Search matches all entered terms across descriptions, notes, group names, every payer and participant’s display name, dates, categories, split labels and receipt names. Combine group/member, category, date, amount range, split-method, receipt and recurrence filters. Sort by date, amount or description. Invalid ranges show a validation error, and the dashboard’s recent activity remains chronological regardless of ledger filters.

Workspace and group CSV exports include split methods, exact payer contributions, exact participant shares, notes, receipt filenames and recurrence descriptions. JSON backups retain the full expense model and file content, with validation of split consistency and unique occurrence identities before a non-destructive restore.

The test suite covers calculation examples and a deterministic allocation sweep, invalid inputs and edge cases, old-record compatibility, multiple payers, item tax/tip allocation, calendar boundaries, transaction failures and concurrent confirmations, large aggregate settlements, attachment handling, search/export behavior, and end-to-end component interactions. Vitest uses two workers to keep the JSDOM suite reliable in constrained environments.

## Debt optimization and settlement center

`/balances` uses actual saved expense shares, payer contributions, and external-payment history. Before graphs aggregate direct pair obligations, offsetting each payer’s own share before matching remaining shares to payer funding in stored order. Opposing pair obligations cancel. This deterministic convention also supports multiple payers and previously optimized payments.

The greedy simplifier matches the largest debtor to the largest creditor inside each connected network. It preserves every member’s exact integer-cent balance, keeps groups and independent networks separate, eliminates circular obligations, and verifies that the suggested transaction count never increases. It is a heuristic, not a guarantee of the absolute minimum. Both graphs support keyboard and pointer highlighting and have equivalent expandable text lists.

Personal summaries show amounts owed and owing separately across all saved groups, including archived groups. Record full or partial external payments with a date, payment method, optional reference and note. The two-step review reloads saved data, shows projected balances, and checks the same actor balances again inside the atomic IndexedDB write. Payments must reduce an outstanding debtor and creditor balance without reversing either one. Duplicate record IDs, confirmation IDs, and case-insensitive references within a group and method are rejected. Distinct real payments may share the same amount and date; references help distinguish them.

History supports text, method, personal direction and date filters. Receipts download as self-contained printable HTML with escaped saved details and optional recorded balance snapshots. Open the receipt in a browser to print or save as PDF. Older records remain intact, and missing historical methods or recording timestamps are explicitly shown as not recorded. New optional metadata remains compatible with the existing backup format. SplitSmart records payments made elsewhere; it never initiates, verifies or processes transfers. These receipts are personal ledger records, not bank confirmations.

Algorithm tests include deterministic generated networks, cycles, chains, independent components, cent rounding, unsafe inputs, multiple payers and legacy payments. Integration tests cover partial/full confirmation, stale concurrent payments, duplicate guards, storage failures, history filters, receipts, graph interaction and empty states.

## Spending analytics and category budgets

Open **Analytics & budgets** (`/analytics`), or follow a group's analytics link to scope the dashboard to that group. Monthly and yearly calendar periods, all-time history, custom inclusive date ranges, group selection and personal-share views use actual saved expense allocations. Archived groups remain included. Your allocated shares represent costs you bear; payer contributions represent bills you funded. Settlements are excluded from spending. Member identities remain separate across groups, including identically named and past members.

Interactive timeline bars, category breakdowns and member rows drill into matching expense records. Charts offer keyboard-operable controls, focus/hover tooltips and text amounts; expense lists provide the underlying data. Monthly and yearly comparisons use complete previous calendar periods, and custom ranges compare against the immediately preceding range of the same length. A zero prior period shows new spending instead of an invented percentage. All-time history has no prior comparison. Missing months are zero; longer ranges use annual buckets. Average amounts round to the nearest cent for display.

Existing overall budgets remain compatible. Add optional category limits in the budget editor; limits must be positive precise USD amounts and their sum must fit within the overall target. An unassigned category has no separate limit. Budgets track group spending through today independently of chart filters, expose remaining or overspent amounts, and highlight 80% usage, reached limits and overspending. Archived budgets are read only. Removing a budget requires confirmation and preserves every expense and settlement.

Monthly pace estimates use spending through today divided by elapsed calendar days and multiplied by days in that month. They are simple run-rate estimates, not predictions or guarantees. Future-dated expenses and settlements are excluded, empty histories show no estimate, and all-time budgets have no fabricated end date. Saved future-dated expenses can still appear in explicitly selected chart/report periods. Budget summaries in the report are separately dated through today.

Download CSV reports containing the filtered totals, categories, timeline, member contributions and shares, matching expense details, and current budget snapshots. Drill-downs narrow the on-screen expense list; exports include the full filtered period. Reports escape spreadsheet formulas and quote user-supplied labels. All calculations, filters, budgets and downloads remain on the device, with no analytics service or cloud API.

## Client-side receipt scanner and digital library

Open **Receipt library** (`/receipts`). Camera capture uses a native rear-camera file input on supported mobile browsers, with a file picker fallback. Upload JPEG, PNG or WebP images up to 12 MB. Images above the existing 2 MB attachment limit are optimized locally to a JPEG before storage; smaller originals are retained byte-for-byte. Cropping, quarter-turn rotation, grayscale, contrast and black-and-white preprocessing use browser canvas. Crop coordinates refer to the original before rotation. Prepared images are stored separately, and the original stays available to compare and download. Existing PDF attachments remain visible and downloadable; OCR requires an image, not a PDF.

OCR calls the genuine **Tesseract.js 6.0.1** browser API in a Web Worker with the 6.0.0 WASM core and English language data. It does not call a receipt recognition service or upload receipt data. The engine and language assets download from pinned jsDelivr URLs when first needed; a connection is required while those assets are unavailable locally. Language data uses Tesseract's IndexedDB cache; browser HTTP caching of engine files is browser-controlled, so CDN mode does not guarantee a completely offline cold start. Real worker stage progress is displayed; cancellation, initialization errors, blank results and timeouts never generate substitute OCR output. See [the Tesseract API](https://github.com/naptha/tesseract.js/blob/v6.0.1/docs/api.md).

For deployments with no CDN access, set `VITE_OCR_ASSET_BASE=/ocr` before building and host this exact structure on the same origin:

- `public/ocr/tesseract.min.js` and `worker.min.js` from the official Tesseract.js 6.0.1 distribution.
- `public/ocr/core/` containing all JavaScript wrappers and WASM variants from the official tesseract.js-core 6.0.0 package. Preserve file names and serve WASM correctly.
- `public/ocr/lang/eng.traineddata.gz` from `@tesseract.js-data/eng@1.0.0/4.0.0_best_int`.

The scanner has no runtime npm installation requirement. The pinned browser loader is used because registry DNS access was unavailable in the development environment. Self-hosted assets are deployment inputs; they are not silently replaced with simulated functionality. The adapter and UI are tested with controlled engine contracts, and pixel processing and parser calculations have separate tests. A live OCR smoke test requires the real assets and a browser with Web Worker/WASM support; it was not possible in the restricted development environment. Verify real receipts on target mobile browsers before deployment.

The parser proposes merchant, ISO/numeric dates, printed totals, item lines, tax, discounts and tips/service charges. It supports English labels and dot-decimal prices with optional thousands separators; it does not invent missing totals or dates. Numeric date order is configurable. Foreign currency, incomplete data and OCR ambiguity require review. The workspace remains USD-only; no automatic exchange conversion occurs. OCR confidence describes text recognition, not financial correctness. At most 100 item lines are editable. Raw text remains available for correction, explicit reparsing and text download.

Review the image and correct fields before explicitly saving a library record. An incomplete receipt can be kept for later review but cannot become an expense until its merchant, valid date and positive total are supplied. Conversion requires an active group, payer, participants and a final confirmation. Equal splits use the reviewed total. Item-wise splits require items + tax + tip − discount to match exactly; discounts are allocated proportionally across item costs using deterministic integer cents. Tax/tip follow the existing item cost allocation. Zero-value discounted lines must be combined before conversion. The original is attached to the resulting expense and the reviewed extraction retains the pre-discount item values.

The searchable library includes existing expense attachments without rewriting them or claiming they were scanned. Search names, merchants, dates, amounts, item descriptions and OCR text; filter linked/unlinked records and sort by newest, merchant or amount. Exact original file bytes are checked on import and again atomically on save. This is exact-file detection, not visual similarity detection. Receipts already linked to expenses cannot be converted again or deleted from the library. Concurrent conversion and stale receipt review checks run inside the IndexedDB transaction. Intentional expense duplication remains a separate existing workflow.

Receipt originals, prepared images and reviewed metadata are included in JSON workspace backups and non-destructive merges. Optional fields keep older workspaces compatible. Saving unrelated settings, groups or expenses preserves the library. Clearing browser storage still removes local data, so export backups as needed. Unlinked receipt deletion and abandoning unsaved review require confirmation; neither changes existing expense or settlement history.
