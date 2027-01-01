# SplitSmart

A frontend-only group expense workspace built with React 19, TypeScript, Vite, Tailwind CSS, shadcn/ui-style Radix components, Zustand and IndexedDB.

## Run locally

```sh
npm ci
npm run dev
```

Open the URL printed by Vite. Sample groups and expenses are created on first launch. All amounts are USD. Names represent local participants; the app does not invite users, sync devices or transfer money.

```sh
npm run lint
npm test
npm run build
npm run format:check
npm run preview
```

## Features

- Responsive overview with live balances, group cards and recent spending.
- Create groups with named members; add, edit and delete equal-split expenses.
- Search expenses, filter by group and export CSV.
- Group-scoped, cent-exact balances, simplified debts and recorded settlements.
- IndexedDB persistence with visible save errors. Saved changes survive refreshes.
- Light/dark theme, accessible Radix dialogs, keyboard focus states and reduced motion support.
- Vitest, Testing Library and fake-indexeddb tests covering accounting, persistence and expense entry.

## Structure

```
src/
  app/                 Application shell and route views
  components/ui/       Reusable shadcn/ui-style Button and Radix Dialog
  features/            Dashboard, groups and expense UI with interaction tests
  lib/                 Persistence, finance, formatting and sample data
  store/               Zustand application state
  types/               Domain types
  test/                Shared test setup
```

Routing uses React Router with `/`, `/groups`, `/expenses`, `/balances` and `/settings`. Configure static hosts to serve `index.html` for unknown routes. No environment variables, API keys or backend are required. Clearing site data removes the local workspace. CSV exports contain expenses, not a full database backup.

Financial calculations use integer cents and deterministically assign leftover cents in participant order. Settlements are scoped to groups so separate group obligations do not cancel each other. IndexedDB writes must succeed before state updates appear.

Node.js 22.18 or newer is recommended. Dependencies are pinned to exact npm release tarballs, with integrity hashes in the lockfile, for reproducible installs.
