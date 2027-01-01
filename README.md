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
- Create groups, add/edit/delete equally split expenses, search and filter, export CSV, view debts, and record external payments.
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

All records live in the current browser on the current device. Clearing site storage or losing the device can remove access. Use **Settings → Download backup** for a complete copy and **Choose backup** to restore it. CSV contains expenses only; it is not a complete backup. Restore files are limited to 25 MB and validated before a merge is offered.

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
  lib/                 Finance, persistence, backup validation, formatting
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
