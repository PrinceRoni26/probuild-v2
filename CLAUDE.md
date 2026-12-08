# ProBuild V2 — project rules

Prodisenyo ProBuild ERP, rebuilt from scratch. Specs live in `docs/spec/`.
Read `docs/spec/decisions.md` before changing anything that a decision covers.

## Old system (reference only)

- `../prodisenyo-probuild` is **read-only**. Never modify, move, or run write scripts there.
- Never copy, read into output, or reuse its `.env.local` or any key from it.
- Use it to understand behavior. Do not copy code wholesale: the old code reads
  with the service role, writes tables directly, and has known gaps listed in
  `docs/spec/decisions.md`.

## Stack

- Next.js 16 App Router, TypeScript (strict), Tailwind CSS, shadcn/ui.
- Supabase: Auth, Postgres, Storage, Row Level Security.
- Route protection runs in `proxy.ts` (Next 16 name for middleware).

## Windows

- This is a Windows machine. If `npm`/`npx` are blocked by the PowerShell
  execution policy, use `npm.cmd` / `npx.cmd`.

## Layout (feature-first)

```text
app/                      Thin routes: read params, check access, render one feature entry
features/<name>/
  components/             Feature UI (PascalCase.tsx)
  hooks/                  Client state/orchestration (use*.ts). No privileged writes.
  utils/                  Pure helpers: selectors, mappers, formatters, validation. No JSX/hooks.
  server/                 Server-only reads for the feature
  types.ts                Feature-local types
actions/<domain>.ts       Server actions — every write goes here (exports end in `Action`)
components/ui/            shadcn primitives and truly shared UI
lib/                      Cross-feature infrastructure (supabase clients, auth, money, dates)
supabase/migrations/      Ordered SQL migrations (schema, RLS, RPCs)
docs/spec/                Specs and decisions
```

- Feature folders kebab-case; component files PascalCase; other files camelCase.
- Import within the feature first; no circular imports between features.
- Move a helper to `lib/` only once it is clearly used by more than one feature.

## Size limits

- Components and hooks: target **< 250 lines**. **Hard limit 500** — split before
  exceeding it (page client = thin assembler + hooks + section components + utils).

## Writes: server action → RPC

Every write follows this path, with no exceptions:

1. A server action in `actions/*.ts` authenticates the user, validates and
   normalizes the input (schema validation, trimming, bounds, money to cents).
2. It calls **one Postgres RPC** that performs the whole change in one
   transaction.
3. The RPC **re-checks the actor's role, active status, and project assignment**
   itself, locks the rows it changes (`for update`), checks the current status
   and `version`, writes an audit row, and raises a clear error on failure.
4. The action revalidates affected paths and returns a typed result.

Rules:

- Authenticated users have **no direct INSERT/UPDATE/DELETE** grants on tables.
  RPCs are `security definer`, `set search_path = public`, with `execute`
  revoked from `public`/`anon` and granted only to the role that should call it.
- Never trust an actor id sent from the client. See decisions for how the RPC
  identifies the actor.
- Storage uploads: validate type/size in the action, upload, then call the RPC
  to record the file; remove the uploaded object if the RPC fails.

## Reads: RLS

- Reads use the user's session client (`lib/supabase/server.ts`), filtered by RLS.
- The service-role key is never used for table reads or writes on behalf of a
  user. It is used only in `lib/supabase/storage.ts` (file upload/remove and
  signed download links, after an RLS read or RPC has confirmed access) and in
  `scripts/` admin tooling (demo seed, account creation), and in `lib/supabase/authAdmin.ts` for the admin's
  user management (create sign-in accounts, set passwords; D-091), only after the admin RPC check.
- Next.js 16 here runs with `cacheComponents` off (see D-015). Read
  `node_modules/next/dist/docs/` before using a Next API you are unsure of —
  this version differs from older Next.js (see `AGENTS.md`).
- Every table has RLS enabled **and** explicit select policies. A table with RLS
  on and no policies is a bug.

## Money, numbers, time

- Currency PHP. Store money as `numeric(14,2)`.
- Compute in **integer cents** in TypeScript (`lib/money.ts`): parse input to
  cents, add/multiply in cents, round once (half-up) per line, format at the edge.
  Never sum JS floats of pesos.
- Line total = round(quantity × unit cost) per line; document total = sum of
  stored line totals. Totals are computed server-side, never accepted from the client.
- Timezone **Asia/Manila**. Store `timestamptz` in UTC; derive business dates
  (`date` columns, "today", period cut-offs) in Asia/Manila on the server.

## Editable records

- Every editable record has `version integer not null default 1`. The client sends
  the version it loaded; the RPC updates `where id = $1 and version = $2`, bumps
  the version, and raises a "changed by someone else — reload" error on mismatch.
  The UI keeps the user's unsaved input when that happens.

## Financial records

- Never hard-delete financial records (estimates, budget lines, material requests,
  purchase orders, receipts, expenses, payments, BOQ submissions, payroll).
- Use **void** (with reason, actor, timestamp) or **supersede** (link to the
  replacing record). Voided/superseded rows stay visible in history and are
  excluded from totals.

## Route access

- One central config (`lib/auth/routeAccess.ts`) lists every protected route,
  the roles allowed, and each role's landing page. `proxy.ts`, the sidebar, and
  page-level guards all read from it.
- **Every new role-specific route must be registered there in the same change.**
- Pages that show privileged data also call `requireRole(...)` (defense in depth).
- Roles and routes: `docs/spec/roles.md`.

## UI and brand

- Colors, fonts and radii come from the tokens in `app/globals.css` (see D-031).
  Use token classes (`bg-primary`, `text-danger`, `bg-warning-soft`, `bg-attention`);
  never raw Tailwind palette colors like `text-red-600`.
- Amber `attention` is reserved for "needs someone's action". Status uses
  `StatusBadge` (dot + label), never color alone.
- Shared UI pieces: `components/app/` (`PageHeader`, `SectionTitle`, `Stat`,
  `Notice`, `EmptyState`, `StatusBadge`, `AttentionCount`, `FormField`, `ReasonDialog`).
- **Every list must scale (D-089):** numbered pagination, a search box, and filters. Use
  `useListView` + `ListToolbar` + `ListPagination` from `components/app/ListControls.tsx`
  (or `usePagination` + `Pagination` for custom lists). Page sizes keep one page on one screen:
  10 rows for tables and lists, 6 for card grids, 5 for side lists and tall cards. Never render
  an unbounded list. Follow `docs/spec/design.md`.
- Keep text contrast ≥ 4.5:1, visible focus rings, and labelled icon buttons.
  Check new screens at 390px and 1366px wide.

## Workflow

- Specs first: if behavior is not in `docs/spec/`, ask or record a decision in
  `docs/spec/decisions.md` before building it.
- Status changes follow the transition tables in `docs/spec/projects.md` and are
  enforced in the RPC, not only in the UI.
- User-facing messages: plain and action-oriented.
- Do not commit `.env*` files or keys.
