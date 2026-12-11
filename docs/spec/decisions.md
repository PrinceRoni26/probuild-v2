# Decisions log

Record every decision here: what was decided, why, and what it replaces.
Newest at the bottom of each day. Never edit a past decision — add a new one
that supersedes it ("Supersedes D-00n").

Format:

```text
### D-NNN — Title
Date: YYYY-MM-DD · Decided by: <name>
Decision: …
Why: …
Affects: files/specs/tables
```

## 2026-11-23

### D-001 — Rebuild from scratch; old repo is read-only reference
Decision: V2 is a new codebase in `ProbuildV2`. `../prodisenyo-probuild` is read
only; its `.env.local` is never copied.
Why: The old code bypasses RLS and has workflow gaps (see open questions).
Affects: `CLAUDE.md`

### D-002 — Stack
Decision: Next.js 16 App Router, TypeScript, Tailwind, shadcn/ui, Supabase.
Affects: `CLAUDE.md`

### D-003 — Feature-first layout and size limits
Decision: `features/<name>/components|hooks|utils|types.ts`, writes in
`actions/*.ts`, thin `app/` routes. Components < 250 lines, hard limit 500.
Affects: `CLAUDE.md`

### D-004 — Writes via server action → RPC; reads via RLS
Decision: Every write is a server action that validates input, then calls a
Postgres RPC that re-checks the actor's role. Authenticated users have no
direct table writes. Reads go through RLS.
Affects: `CLAUDE.md`, all migrations

### D-005 — Money
Decision: PHP, `numeric(14,2)`, computed in integer cents.
Affects: `CLAUDE.md`, `lib/money.ts`

### D-006 — Timezone
Decision: Asia/Manila for business dates.
Affects: `CLAUDE.md`

### D-007 — Optimistic locking
Decision: Editable records carry a `version` column checked on every update.
Affects: `CLAUDE.md`, all editable tables

### D-008 — No deletes for financial records
Decision: Void or supersede instead of delete.
Affects: `CLAUDE.md`, `projects.md`

### D-009 — Central route-access config
Decision: Every role-specific route is registered in one route-access config
used by `proxy.ts`, navigation, and page guards.
Affects: `CLAUDE.md`, `roles.md`

### D-010 — Scope today
Decision: Construction projects lifecycle only. Payroll/attendance and GMEA are
later (`later.md`).

### D-011 — Purchase flow: engineer picks purchaser, CEO approves twice
Decided by: owner
Decision: Site engineer creates a purchase request and chooses the purchaser →
CEO approves the request (or returns it with a reason) → purchaser enters
supplier, quotation reference and unit price → CEO approves the price (or
returns it) → purchaser pays and uploads the receipt → purchaser marks it
delivered → site engineer confirms quantity received and condition. Every
purchase needs CEO approval before money is spent.
Supersedes: Q-13, Q-14, Q-15, Q-21.
Affects: `projects.md` §7–9, `purchase_requests` table.

### D-012 — Non-material expenses not in the first build
Decided by: owner
Decision: Only purchases count as project costs for now. When added, every
expense will need CEO approval. Closes Q-16 for now.

### D-013 — Documents: project engineers and CEO upload
Decided by: owner
Decision: The project's estimate engineer, site engineer, and the CEO can
upload documents. Removal is a soft remove (kept in history). Closes Q-18.

### D-014 — Activity log skipped for now
Decided by: owner. Closes Q-19 for now. RPCs still write `audit_logs`, so the
log can be built from it later.

### D-015 — Build-time technical choices (proposed by Claude, open to change)
- Next.js 16.4 with `cacheComponents` **off**: every page depends on the
  signed-in user, so pages render per request.
- One `purchase_requests` record carries the request from creation to delivery
  (no separate purchase-order table), so request and order statuses cannot
  drift apart.
- No budget-line tables: baseline = approved estimate lines; committed/actual
  are computed from purchase requests. Drops the old Budget Tracker (Q-10).
- RPCs identify the actor with `auth.uid()` and are called with the user's
  session client (Q-2). The service-role key is used only for storage file
  upload/download links and the demo seed.
- Estimate total always computed from lines (Q-3); return reason required (Q-5);
  approving a new estimate marks the old one `superseded` (Q-6).
- Project status: `planning → active` (activate), `active ⇄ on_hold`,
  `active/on_hold → completed` (blocked while purchases are open),
  `completed → archived`. All by CEO. (Interim answer to Q-1; no closure
  submission yet.)
- Progress % = latest progress update (Q-7). Updates are voided, not deleted.
- Draft estimates: estimate engineer only (Q-23). Quantities `numeric(14,2)`.
- Login by username: account emails are `<username>@probuild.local`.
- Landing pages: CEO `/dashboard`, engineer `/projects`, purchaser
  `/purchasing`, admin `/admin`, payroll manager `/payroll`, GMEA `/gmea`,
  employee `/home`. Out-of-scope roles see a "coming later" page.
- BOQ/BOM upload is **not** in the first build (needs Q-9 answered).

### D-016 — Estimates: Excel upload plus a detailed estimate entered in the system
Decided by: owner
Decision: Estimators keep working in Excel. The estimate has (1) an Excel upload
and (2) a detailed estimate entered manually in the system. Design proposal
pending owner approval (P-1).

### D-017 — No separate Quantity Surveyor role
Decided by: owner
Decision: The estimate engineer prepares the BOQ and detailed estimate. Roles stay as built.

### D-018 — VAT varies by project
Decided by: owner. Not a fixed 12% exclusive; configurable. Design in P-1.

### D-019 — No client in the system; CEO-only commercial view
Decided by: owner
Decision: No client accounts or client approval step. Only the CEO sees the
overall picture (cost, markup, selling price, profit) and shares it with the
client outside the system when asked.

### D-020 — Lump-sum ("1 LOT") lines are subcontractor quotes
Decided by: owner. A lot line is backed by a subcon quote, not a material breakdown.

### D-021 — Contract payment terms and progress billing: later
Decided by: owner. Out of scope for now.

### D-022 — Purchases stay linked at the request level; partial buys need rules
Decided by: owner
Decision: Purchases link to the request (as built). Real purchases can differ
from the request (e.g. 8 bought instead of 10, follow-up later), and changes
need CEO approval. Details pending (P-2).

### D-023 — Dates are stored as real dates
Decided by: owner. Display format to confirm (P-3).

### D-024 — Partial purchases: balance stays open on the request
Decided by: owner
Decision: If less than the approved quantity is bought, the rest stays open on
the same request until the site engineer closes it (option b).

### D-025 — When purchases change
Decided by: owner
Decision: Buying less than approved needs no approval. Buying more, or at a
higher price, goes back to the CEO.

### D-026 — Requests above the estimate are allowed with CEO approval
Decided by: owner. Replaces the current hard block on quantities above the estimate.

### D-027 — Split deliveries are supported
Decided by: owner. One purchase can arrive in several deliveries.

### D-028 — Dates display month first (MM/DD/YYYY)
Decided by: owner.

### D-029 — CEO commercial view (markup/contract price comparison) on hold
Decided by: owner. Revisit after the owner has seen the CEO view.

### D-030 — Build choices for the purchasing and estimate rework (Claude, owner said "go")
- Purchasing is three levels: request (CEO approves once) → orders (buying rounds)
  → deliveries. An order skips CEO approval only when its quantity fits the open
  balance and its unit price is at or below the last CEO-approved price on that
  request. The first order on a request always needs CEO price approval.
- A lower price on a later order gets no notification (default; owner did not answer).
- The purchaser's separate "mark delivered" step is removed: the site engineer
  records each delivery drop, and that is what marks the order delivered.
  "Rest won't arrive" closes a paid order short; the paid amount stays as actual cost.
- Labor and subcontract estimate lines cannot be purchased through purchasing.
- Cost tracking buckets: pending (not yet approved or ordered, estimated),
  committed (approved orders not yet delivered), actual (delivered).
- Estimate: BOQ items (Roman-numbered scope, qty, unit) with detailed lines.
  Subcontract lines are a lump sum with subcontractor + quote ref. An Excel .xlsx
  upload is **required** before submitting (from "there must be an upload").
  The system reads the workbook's grand total and warns on a difference over ₱1.
  Lines are not imported from Excel (sheets vary).
- VAT mode/rate stored per project (none/exclusive/inclusive, default 12%). No
  selling-price view yet (D-029).
- Supersedes D-011's purchase steps and D-015's "one record per purchase".

### D-031 — Visual direction from the company logo
Decided by: owner (choices), Claude (details)
- Brand teal `#1A747C` sampled from the logo; white mark extracted to
  `public/brand/mark-white.png`; app icon in `app/icon.png`.
- Deep-teal sidebar (`#0D3B40`) with the white logo. Light mode only.
- Amber (`#F59E0B`) is used only for "needs your action": sidebar counts,
  queue counts, the active-nav indicator, the "Waiting for you" card.
- Fonts: Montserrat for headings (echoes the wordmark), Inter for body/tables.
- All tokens live in `app/globals.css`. Components use tokens
  (`text-danger`, `bg-info-soft`, …), never raw palette classes.
- Every text/background pair meets WCAG AA 4.5:1; input borders meet 3:1.
  Status badges use a dot + label so status never depends on color alone.
- Buttons and inputs are 36px tall by default (40px on the login page).

## 2026-11-24

### D-032 — Engineers can withdraw or cancel what they sent to the CEO
Decided by: owner
Decision: While the CEO has not acted yet (status `submitted`):
- Estimate engineer: **Withdraw to edit** (estimate goes back to `draft`) or
  **Cancel estimate** (`voided`, kept in history).
- Site engineer: **Withdraw to edit** (request goes to `returned` with no CEO
  reason; shown as "Withdrawn — edit to resend", then the normal revise/resend
  or cancel paths apply). The existing **Cancel request** stays.
Nothing is hard-deleted. Each step writes an audit row
(`estimate_withdrawn`, `estimate_discarded`, `purchase_request_withdrawn`).
Why: Engineers send things by mistake or need to change them, and had no way back.
Affects: `supabase/migrations/20261124000001_withdraw_submissions.sql`,
`actions/estimates.ts`, `actions/purchasing.ts`, estimate and purchasing UI.

### D-033 — Loading feedback
Decided by: owner (approach), Claude (details)
Decision: Each main route has a `loading.tsx` skeleton shaped like the page
(`components/app/PageSkeletons.tsx`), using a soft pulse in the `muted` token
that stops for reduced-motion users. Buttons take `loading` (spinner, disabled,
`aria-busy`). Project tabs show a thin pending bar while switching.
Affects: `components/ui/skeleton.tsx`, `components/ui/button.tsx`, `app/(app)/**/loading.tsx`.

### D-034 — No-login material requests from the site
Decided by: owner (flow, fields, limits), Claude (details)
Decision:
- Public page `/request`, linked from the login page ("Request materials — no login").
  Registered in `OPEN_PATHS` (`lib/auth/routeAccess.ts`): open to everyone, signed in or not.
- Sender gives project (active projects with a site engineer; **names only** are public),
  name, phone, needed-by date, 1–20 free-text items (item, qty, unit), notes, up to 3
  photos (JPG/PNG/WebP, ≤ 5 MB; phones downscale to 1600px before upload).
  Name, phone and project are remembered on that phone.
- No code or PIN (owner's choice). Spam limits: hidden bot-trap field; 5 sends per phone
  number per hour; 60 sends per 10 minutes overall.
- Nothing reaches the CEO directly. Requests land in the site engineer's "Your move"
  list, sidebar count and Purchases tab ("From site"). Per item the site engineer either
  **sends it to the CEO** (becomes a normal purchase request; they match the estimate
  line and pick the purchaser — same RPC checks as one they type) or **dismisses it**
  with a reason. Nothing is deleted.
- After sending, the sender sees only a reference number and the engineer's name.
- Exception to "no anon": `public_request_projects` and `submit_site_request` are the
  only functions `anon` may execute. Tables stay read-only to signed-in users via RLS.
Why: Foremen and engineers on site want to request materials quickly without logging in.
Affects: `supabase/migrations/20261124000002_site_requests.sql`, `actions/siteRequests.ts`,
`features/site-requests/`, `app/request/`, login page, Purchases tab, engineer home, nav badges.

### D-035 — Foreman requests go straight to the CEO; public material plan and tracker
Decided by: owner (flow, access, layout), Claude (details). Supersedes D-034's site-engineer intake.
Decision:
- Login page has two buttons: **Request materials** and **Track status** → public `/request`
  (open to anyone with the link, no code; owner's choice).
- Pick the project (active projects) → tabs **Material plan** and **Status tracker**.
- Material plan: same lines as the engineer's plan, **quantities only** (planned, requested,
  received, left, stage). No prices, suppliers, quotes or receipts. Tap **Request** on a line,
  or "Something not on the plan". Sheet: quantity, needed by (quick dates), urgency, notes,
  up to 3 photos, name + phone (remembered on the phone). Over the plan needs a reason.
  If the line already has an open request, a warning names it; sending is still allowed.
- Each item becomes a normal purchase request (`source = 'site'`, requester name/phone,
  no `requested_by`), status `submitted` → CEO queue, badged "from site — no login".
  Purchaser = the company's active purchaser (oldest active if several).
- The site engineer sees it in "Waiting on others" (FYI) and can still revise/cancel.
- Status tracker: every request of the project (engineer and foremen) with who, when,
  a With CEO → Approved → Ordered → Paid → Delivered timeline, delivered so far, and CEO
  return/cancel reasons. Filters: All, Sent from this phone, Needs fixing, In progress, Done.
- Anyone on the page may **edit & resend** a returned site request or **cancel** a site request
  before CEO approval (owner's choice). Each change records the name/phone given, in the audit log.
- Spam limits: hidden bot trap; 15 sends per phone per hour; 60 site sends per 10 minutes overall.
- Anon may execute only: `public_request_projects`, `public_site_snapshot`,
  `submit_site_purchase_request`, `resubmit_site_purchase_request`, `cancel_site_purchase_request`.
Affects: `supabase/migrations/20261124000003_site_requests_direct.sql`, `actions/siteRequests.ts`,
`features/site-requests/`, `app/request/`, login page, CEO decision panel, request cards, purchaser board.

### D-036 — Foreman page simplified for phones
Decided by: owner (list of fixes), Claude (details). Refines D-035.
- Name + phone asked once in a welcome sheet, saved on the phone; "Hi, <name> · Change" at the top.
- Two tabs, **Materials** and **Status**, switch instantly (both lists load together); a skeleton
  shows while a site's data loads (first visit, project change, refresh).
- Materials: one search box. Results: plan items first, then other known materials
  (`public_material_suggestions`: active catalog materials + past unplanned request names,
  names/units only), then "Add “…” as a new item". Each row shows only name, how much is
  left, and one status tag.
- Five color-coded tags (dot + label, never color alone): Needs fix (red), Waiting for CEO
  (amber), Being bought (blue), Delivered (green), Cancelled (grey); plus "Not requested" on the plan.
  Status tab filters by these tags, with an "Only mine" toggle. Stage timeline removed.
- Request sheet: bottom sheet on phones, centered on desktop, sticky title and sticky send
  button. Fields: quantity, needed by (Today / Tomorrow / In 3 days / calendar icon), optional
  note. Photos and urgency removed (urgency is sent as Normal). No Back button; close with X.
- Every button that calls the server shows a spinner while it runs.
Affects: `supabase/migrations/20261124000004_public_material_suggestions.sql`,
`components/app/ResponsiveSheet.tsx`, `features/site-requests/`, `app/request/`.

### D-037 — Foreman page adjustments (refines D-036)
Decided by: owner
- "+ Something not on the plan" stays under the search box at all times.
- Plan tag "Being bought" is renamed **Requested** (tags: Not requested · Waiting for CEO ·
  Requested · Delivered · Needs fix).
- Request form shows the line's progress block (tag, bar, "received · requested · of planned ·
  left") instead of the "already requested" warning. List rows stay simple.
- Status tracker returns to its D-035 look (5-step timeline; filters All / Sent from this phone /
  Needs fixing / In progress / Done; Refresh), keeping the saved name/phone for cancelling,
  the phone-friendly cancel sheet (no Back) and spinners.

### D-038 — Live notifications (toast, chime, bell, phone push)
Decided by: owner (hybrid delivery, recipients, bell, sound, push, vibrate), Claude (details)
- Who: only what concerns each person (see the header of
  `supabase/migrations/20261124000005_notifications.sql`). Database triggers on purchase
  requests, orders, deliveries and estimates create the notifications, so every path notifies
  the same way. The person who acted is never notified.
- Delivery (hybrid): Supabase Realtime (WebSocket) for everyone; if a channel is refused
  (free plan: 200 open pages at once) or drops, that page checks every 20 s while visible,
  and every page catches up when it becomes visible again.
- Staff: bell in the sidebar/top bar with unread count, last 50 notifications, mark read,
  tap to open. Foremen: bell on `/request` for requests sent from that phone; any change on
  the site also refreshes the plan and tracker live.
- New item: toast with "Open", a soft code-generated chime (mute per device; browsers allow
  sound only after the first tap), and a short vibration on Android. The page data refreshes.
- Phone pop-ups when the app is closed: free Web Push (VAPID keys in `.env.local`, service
  worker `public/sw.js`). Opt-in per device from the bell. iPhone needs Add to Home Screen
  (`app/manifest.ts`). Sent after each successful write via `after()`; dead subscriptions removed.
- Public data: `public_site_events` holds only what the public tracker already shows (request
  number, item, quantity, stage) — no phone numbers or prices.
- PENDING OWNER APPROVAL: `lib/push/sendPush.ts` uses the service-role key to call only
  `claim_pending_pushes` and `delete_push_subscription`. CLAUDE.md currently allows the
  service role only for storage and scripts; update CLAUDE.md if you approve this exception.

### D-039 — Live updates hardened for iPhone (refines D-038)
Decided by: Claude, after owner report (CEO on iPhone Chrome, deployed site, not live)
- Realtime joins with the signed-in token set explicitly; the token is updated on refresh.
- A light check every 30 s even while live (iOS can drop the socket without telling the
  page), every 15 s when the socket is refused or dropped.
- Catch-up and rejoin on visibilitychange, pageshow, focus and online (how iOS resumes pages).
- "Since" follows the newest row from the server, not the device clock.
- The bell shows Live / Checking every 15 s / Offline so the state is visible on any device.

### D-040 — Foreman Materials list: delivered lines and past extras (refines D-037)
Decided by: owner
- Materials shows only plan (estimate) lines. Past outside-the-plan items are not listed there
  (they are in the Status tracker; their names still appear in search suggestions).
- A plan line whose received quantity reaches the planned quantity shows "Delivered" and
  "All N unit arrived", with no Request button — only a small "Need more? ›" link. That opens
  the form linked to the line; the request goes to the CEO as above the plan with a required reason.
- A line fully requested but not yet all delivered keeps its Request button; going above
  what is left still needs a reason (unchanged).
- Fixes the error "Enter the item name and unit" when tapping Request on a past extra item.

### D-041 — Foreman page and list order adjustments
Decided by: owner
- Foreman page reached only by its link (`/request`): login page no longer shows the foreman
  box; the foreman page has no "sign in" link and no "No login needed" text.
- Tab "Status tracker" → "Status". Filters: All · With CEO (incl. returned, shown with a red tag)
  · Approved · Ordered · Paid · Delivered. Cancelled/closed appear only under All.
  "Sent from this phone" removed. Refresh button removed: the page refreshes quietly every
  20 s while visible and when the phone returns to it, besides live events.
- Needed-by "Pick date" is a real date input under the button, so iPhone opens its picker.
- Newest first everywhere: CEO decision queue, purchaser board (within each tab), engineer
  "Your move" / "Waiting" lists, purchase request lists, foreman Status.
- Toasts are white with a colored icon (no orange backgrounds); bell count and phone menu dot
  are red. (Amber stays for sidebar counts on desktop.)

### D-042 — CEO mobile pass, settings, loading and toast clean-up
Decided by: owner (list), Claude (details)
- Project health moved off the dashboard into Projects → "Health" tab (CEO).
- Phone stat tiles are white cards like desktop (no dark-teal band).
- Dashboard: "From site — no login" badge and Priority removed; foreman requests read
  "<name> (foreman)". Foreman Status cards no longer show priority.
- Toasts: white card, dark text, colored left edge and icon (AA contrast); no colored fills.
- Project tabs: only the current tab is underlined; the pending bar and hover underline removed.
- All dialogs: bottom sheet on phones, scroll inside (max 92% height), sticky footer, 40px close.
  CEO project list shows cards on phones instead of a wide table.
- One skeleton per page: removed the app-wide loading screen; the project list's skeleton no
  longer wraps project pages (route group `projects/(list)`). The foreman page remembers the
  chosen site in a cookie so it opens on it directly.
- Settings: profile, notification settings (sound, phone alerts), foreman link with copy/share
  (CEO, engineers), password change (current password required), sign out.
- Sign out shows a spinner everywhere.

## 2026-11-25

### D-043 — GMEA workspace moved to V2 with its old look; data migrated from the old system
Decided by: owner (2026-11-25, asked by Claude).
Decision:
- **Scope:** GMEA only. The 21 `gmea_*` tables and the GMEA screens move from the old
  system; construction, payroll and user accounts are not part of this migration.
- **Look unchanged (owner instruction):** the GMEA account keeps the old ProBuild UI,
  including the old frame (sidebar "Overview Dashboard / Electronics & Solar / Rentals",
  mobile top bar, account card). The CEO reads GMEA pages inside V2's frame; the pages
  themselves keep the old look. Screens were compared pixel by pixel against the old app.
  Exceptions to D-031 and the UI rules in `CLAUDE.md` for `features/gmea-*`,
  `features/gmea-legacy/`, `app/(app)/gmea-*`: raw Tailwind palette colours, the old
  `brand-*`/`apple-*` colours, the old fonts, and `lucide-react-gmea` (lucide-react
  0.577, the old icon drawings). They live in a `.gmea-legacy` CSS scope in
  `app/globals.css` (Tailwind v3 palette, radii, line heights, `space-y`/`divide-y`).
  Do not use these outside GMEA.
- **Code copied (owner instruction), plumbing changed to V2 rules:** reads use the
  session client and RLS; every write is a server action calling a `gmea_*` RPC that
  identifies the actor with `auth.uid()`, re-checks the role, checks `version`, and
  writes `audit_logs`. The old `p_actor` RPCs stay as internal functions nobody can
  execute directly (`20261125000002_gmea_v2_access.sql`). No service-role key in GMEA.
- **Hard delete kept for GMEA (owner decision):** GMEA projects, rentals, equipment,
  operation expenses and customer income can still be permanently deleted, as before.
  This is an exception to "Never hard-delete financial records"; each delete writes
  an audit row with the deleted record.
- **Routes:** old names kept (`/gmea-dashboard`, `/gmea-projects/**`, `/gmea-rentals/**`,
  `/gmea-operation-expenses`, `/gmea-overview/**`); GMEA lands on `/gmea-dashboard`;
  `/gmea` redirects there. CEO: read-only, with the old CEO sidebar's three GMEA entries
  and the unread rental-expense badge.
- **Data:** loaded from CSV exports of the old database with `scripts/gmea-import.mjs`
  (runbook: `docs/spec/gmea-migration.md`). Every user reference (created/updated/
  recorded/voided/completed/imported by) points to the V2 GMEA account (owner decision);
  unread-expense notifications point to the V2 CEO. Ids, versions and timestamps are kept.
  Cutover: load now, top up later by re-running the import (upsert by id; `--prune`
  removes rows deleted in the old system).
- **Left out:** the old command-line workbook importers (`gmeaRentalWorkbookImport`,
  `gmeaRentalWeeklyImport`, `gmeaRentalIncomeImport`, `gmeaContractReconciliation`,
  weekly exclusions). No screen used them; their past results are in the migrated data.
Affects: `supabase/migrations/20261125000001_gmea_schema.sql`,
`supabase/migrations/20261125000002_gmea_v2_access.sql`, `features/gmea-*`,
`features/gmea-legacy/`, `actions/gmea*.ts`, `app/(app)/gmea-*`, `app/(app)/layout.tsx`,
`app/globals.css`, `lib/auth/routeAccess.ts`, `features/shell/server/getNavBadges.ts`,
`next.config.ts` (CSS modules), `scripts/gmea-import.mjs`, `package.json`.

## 2026-12-03

### D-044 — PO and receipt are separate; a PO counts as project expense when uploaded
Decided by: owner (2026-12-03, asked by Claude).
Decision:
- The purchaser's upload step asks what the file is: a **purchase order** (the agreement
  with the supplier, not a payment) or a **receipt/invoice** (a payment).
- Suppliers may deliver on credit before they are paid. The site engineer can record
  deliveries once a PO is uploaded (today: only after the order is paid).
- One order can be paid in **several payments**, each with its own amount, date,
  OR/invoice number and receipt file. A payment cannot exceed the order's unpaid balance.
- The PO is made outside ProBuild and uploaded as a file (ProBuild does not generate it).
- The **full PO amount counts as a project expense** in cost tracking as soon as the PO
  is uploaded, paid or not.
- The PO file and payment details are visible only to the purchaser, the CEO and a new
  **Accounting** role. Engineers and foremen see the expense in project tracking, not
  the PO file or payments.
- Paying in cash without a PO still works: the receipt is uploaded directly.
Still open (owner follow-up task):
- Accounting role: what it can do. → Decided in D-045.
- A view of POs and unpaid balances, grouped by project first (owner's choice). → Part of
  Accounting, see D-045.
- What engineers and foremen see of each PO expense: unchanged for now.
- How "PO uploaded = expense" maps onto D-030's pending / committed / actual buckets.
Supersedes: D-030's "pay (receipt required) → paid" step and the order status `paid`.
Affects (when built): `purchase_orders` statuses and the paid-has-receipt constraint, a
new payments table, `features/costs/utils/costSummary.ts`, `features/purchasing/`,
`lib/auth/routeAccess.ts` and `app_role` (Accounting).
Design: canvas "ProBuild — Purchaser tracker", section "PO vs receipt".

### D-045 — Accounting role: project expenses, company overhead, PO payments
Decided by: owner (2026-12-03, asked by Claude); defaults marked (Claude).
Decision:
- New role **accounting** (`app_role`), with its own landing page and routes registered
  in `lib/auth/routeAccess.ts`.
- **Project expenses.** Accounting adds expenses to a project in four categories:
  labor (workers' pay), subcontractor payments, equipment rental / fuel / hauling, and
  permits / fees / misc. site costs.
- **Labor** is entered as one total per payroll period per project (e.g. "Week of
  11/24–11/30: ₱84,500"), tied to the approved estimate's **labor line(s)**, not to
  work scopes. Other categories are tied to a BOQ scope/line of the approved estimate
  (subcontractor payments to the matching subcontract line), so the Costs tab compares
  planned vs actual for each.
- **Proof is required** on every expense (receipt, invoice or payroll summary file).
- **The CEO approves each expense before it counts** in cost tracking.
  (Claude) The CEO can approve or return it with a required reason; Accounting revises
  and resubmits. Approved expenses are never deleted: void with reason, actor, time.
- **Company overhead** (not tied to any project, e.g. office rent, admin salaries,
  utilities) is a separate list kept by Accounting. (Claude) Same proof and CEO-approval
  rules as project expenses.
- **PO payments:** both the purchaser and Accounting can record supplier payments and
  upload receipts on POs (see D-044). Accounting sees POs and unpaid balances.
- (owner, 2026-12-04) Labor entries also record the **number of workers**. Accounting
  lands on a **"Things to do"** page (returned expenses, PO payments due, missing labor
  entries). The **unpaid POs view, grouped by project**, is part of Accounting. Accounting
  works on **desktop** first.
- Mockup assumptions to confirm: weekly payroll periods; overhead types Rent, Salaries,
  Utilities, Supplies/other; Export to Excel on unpaid POs and expenses.
Still open:
- What engineers and foremen see of approved expenses (amounts by line, or totals only).
- Payroll module (`later.md`): when it is built, does it replace manual labor entries?
Affects (when built): `app_role` enum, a new project-expenses table and an overhead table
(with `version`, void fields, audit), their RPCs and RLS, `features/costs/`,
`lib/auth/routeAccess.ts`, `docs/spec/roles.md`. Replaces Q-16 (manual project expenses).

### D-046 — Follow-ups to D-044 / D-045, and how they were built
Decided by: owner (2026-12-03, asked by Claude); defaults marked (Claude) — owner said
"build it for now", to be adjusted after testing.
Decision:
- **Costs tab:** an uploaded PO counts as **actual** right away (full order amount, paid or
  not, delivered or not). "Committed" now holds only approved orders with no PO and no
  payment yet. Pending is unchanged.
- **Cash with no PO:** the first receipt makes the full order amount actual, same as a PO.
- **Closing short after a PO:** the full PO amount stays as the expense and stays owed
  until the CEO changes the order. (Changing an issued order's price/quantity is not built.)
- **PO amount:** always the CEO-approved order total (quantity × approved price). The PO
  stores no amount of its own; a different price goes back through CEO price approval
  before the PO is uploaded.
- **Labor:** each payroll-period total is split across the estimate's labor lines; the
  split must add up to the total.
- **Over plan:** Accounting can submit an expense above its line's plan; the CEO's
  approval card flags "Over plan by ₱X" (amber).
- **Voiding:** only the CEO voids a supplier payment or an approved expense (reason
  required). Accounting may cancel its own expense while it is not yet approved.
- **Old data:** demo data only — re-seed. The migration still moves each old single
  receipt into one payment so nothing is lost.
- (Claude) Only the purchaser uploads POs; Accounting records payments only.
- (Claude) A replaced PO stays in history (`replaced_at`, reason) — never overwritten.
- (Claude) Order statuses: `ready_to_pay` → `approved` ("Approved — upload PO"),
  `paid` → `issued` (PO uploaded or a payment exists), `received` → `settled` (all
  delivered or closed short **and** fully paid). Voiding a payment moves a settled order
  back to issued. Payment and delivery progress are computed, not stored.
- (Claude) Returned and voided expenses don't count anywhere; expenses waiting for the CEO
  show as pending on the Costs tab (they do not reduce what is left).
- (Claude) Overhead categories are a fixed list: office rent, admin salaries, utilities,
  office supplies, other (described).
- (Claude) Non-labor expenses tie to one estimate line; equipment and permits/misc may
  tie to a whole BOQ scope when no line fits (shown as "Other costs on this scope").
- (Claude) Accounting reaches PO payments through each project's Purchases tab (the
  grouped POs/unpaid view is still to be designed), and sees overview, purchases,
  expenses and cost tracking on a project — not the estimate, progress or documents tabs.
- (Claude) Foremen's public tracker shows "On the way" instead of "Paid" (no payments).
Built in: `supabase/migrations/20261203000001..3`, `features/purchasing/` (order view,
upload dialog), `features/accounting/`, `actions/accounting.ts`, `features/costs/`,
`features/dashboard/` (expenses in the approval inbox), `lib/auth/routeAccess.ts`.
Still open: the D-044/D-045 "still open" items, and a CEO tool to change an issued order.

### D-047 — Order quote refs are assigned automatically
Decided by: owner (2026-12-03).
Decision: the purchaser no longer types a quote reference. When an order is placed, the
server assigns `Q-YYYYMMDD-XXXX` (Manila date + 4 random characters, no 0/O/1/I). A
revision keeps the order's existing ref. Not guaranteed unique; it is a label, not a key.
Trade-off: the ref no longer matches the supplier's own quotation number; put that in
Notes if needed.
Built in: `actions/purchasing.ts` (`newQuoteRef`), `features/purchasing/components/OrderDialog.tsx`.

### D-048 — Accounting screens, labor workers and weekly reminder (from the mockups)
Decided by: owner (2026-12-04, asked by Claude); defaults marked (Claude).
Decision:
- Migrations `20261203000001–3` are already applied; changes go in a new migration
  (`20261204000001_expense_workers.sql`), not edits to those files.
- **Number of workers** is required on labor entries (`expenses.worker_count`, 1–999;
  existing demo rows exempt — the check is `not valid`). `save_expense` takes `p_worker_count`.
- **Payroll is weekly**, but the start day depends on Accounting: each project follows the
  cycle of its last labor entry. "Labor not entered yet" expects the 7 days after the last
  entry's end and shows once that week has ended; a project with none shows "Add first
  labor entry". (Claude) Labor periods of one project may not overlap (one entry per period).
- **Labor line:** the form picks one labor line (as in the mockup); "Split across lines"
  stays available for the rare case (D-046's split is kept).
- **Overhead types:** the 5 stored types stay; the page shows 4 tiles (Rent, Salaries,
  Utilities, "Supplies, other"). An overhead entry belongs to the month of its date.
- (Claude) Accounting's sidebar: Things to do, Unpaid POs, Project expenses, Company
  overhead, Settings. Projects is not in its sidebar but stays reachable from links.
- (Claude) Accounting sees work done % via `project_work_done()` (security definer; CEO,
  Accounting, the project's engineers), without the Progress tab.
- (Claude) Labor-vs-work-done warning: labor used % of plan (approved + this expense) more
  than **10 points** ahead of the latest work done %. Warning color, not amber.
- (Claude) Unpaid PO due date: the PO's balance due date; pay before delivery = PO date;
  cash on delivery = "On delivery"; no PO = "No due date". "Due soon" = within 7 days.
- (Claude) Export to Excel: one sheet, rows as filtered on screen, built in the browser.
Built in: `supabase/migrations/20261204000001_expense_workers.sql`, `features/accounting/`
(Things to do, Unpaid POs, Project expenses, Company overhead, expense form),
`features/dashboard/` (labor card), `lib/auth/routeAccess.ts`, `features/shell/`,
`scripts/seed-demo.mjs`.
Still open: what engineers and foremen see of approved expenses; payroll module vs manual labor.

### D-049 — One sidebar for every role, grouped into sections
Decided by: owner (2026-12-05, asked Claude for the same sidebar on every role, with separators).
Decision:
- **Same frame for every role, GMEA included.** The GMEA account now uses V2's deep-teal
  `AppSidebar` like every other role. This replaces the "old frame" part of D-043 (the old
  sidebar, mobile top bar and account card). The GMEA *pages* still keep the old look through
  the `.gmea-legacy` wrapper in their route layouts; the rest of D-043 is unchanged.
  `features/gmea-legacy/shell/` is no longer used.
- **Sections with separators.** Every sidebar entry in `lib/auth/routeAccess.ts` names a
  section (`nav.group`); `NAV_GROUPS` sets their order and labels: **Main**, **Costs**
  (Company overhead, Cost catalog), **GMEA**, and **Account** (Settings, pinned to the bottom
  on desktop, no label). Sections are divided by a thin line, and a section with no entries
  for a role is not shown.

### D-050 — One way to show form errors; tabs switch without a dead pause
Decided by: owner (2026-12-05, asked Claude for red-border + toast validation on every form,
and for tabs that respond at once with a loading skeleton).
Decision:
- **Form errors (all V2 forms; GMEA keeps its own, D-043).** A bad field gets a red border
  and a short message under it, the first one is focused, and one toast says how many fields
  to check. Typing a valid value clears it.
  - How: `components/app/FormValidation.tsx` (mounted once in `app/layout.tsx`) listens for the
    browser's `invalid` events, so a form only needs HTML constraints (`required`, `min`,
    `max`, `minLength`…). `FormField` renders the message slot (`#<id>-error`).
  - Amounts and quantities: `data-kind="peso"` / `data-kind="quantity"` check the same format
    the server accepts (`lib/money.ts`) and > 0 unless `data-allow-zero`.
  - Checks done in code use `flagField(id, message)`; editors without a `<form>` call
    `validateFields(container)` (estimate editor).
  - Server: `runAction` returns `fieldErrors` from Zod (keyed by input name and full path);
    `useRunAction` toasts the error and marks fields whose `name` or `data-field` matches.
    RPC errors stay toast-only (they are not tied to one field).
  - Submit buttons stay enabled so the user sees what is missing, except where a field
    already shows its own "too much" warning (delivery, payment).
- **Labels and messages.** Required fields show a red `*` after the label (automatic when the
  field has `required`); optional ones show a small gray "(optional)". Messages name the field:
  "Project name is required.", "Choose the estimate engineer.", "Date paid can't be in the
  future.", "Unit price must be more than zero." (`fieldLabel` / `fieldMessage` in
  `lib/fieldErrors.ts`).
- **Peso fields show thousands separators** as you type ("1500000" → "1,500,000"), also when a
  form opens with a value. Any field with `data-kind="peso"` gets it (`lib/pesoInput.ts`, run by
  `FormValidation`). Letters are dropped and at most 2 decimals are kept. `lib/money.ts` ignores
  commas, so what is saved does not change.
- **Dialogs.** The footer (Cancel / Save) sits flush at the bottom edge even when it is inside a
  `<form>`, and stays visible while the form scrolls (`components/ui/dialog.tsx`).
- **No double skeletons.** A `loading.tsx` also covers every route below it, so a parent route
  with its own children keeps its page and loading in a route group (`projects/(list)`,
  `accounting/(home)`, `gmea-projects/(list)`, `gmea-overview/(home)`, `gmea-rentals/(home)`).
  Otherwise opening a child showed the parent's skeleton, then the child's. Role-specific
  skeletons pick by role on the client (`RoleSkeleton`), so `loading.tsx` never waits on the server.
- **Tabs and pickers that change the URL** (project tabs, All projects / Health, Project
  expenses project picker, Company overhead month picker) use `components/app/PendingTabs.tsx`:
  the clicked tab is highlighted at once and the content area shows a skeleton until the
  server answers. Accounting pages and Settings got `loading.tsx` skeletons. Admin, Payroll
  and Home are static placeholders and need none.

### D-051 — Pages you already opened come back instantly
Decided by: owner (2026-12-05: "show the skeleton once, and again only when there is new data").
Decision:
- The browser keeps every page and tab the user opened for **3 minutes**
  (`experimental.staleTimes.dynamic = 180` in `next.config.ts`). Going back to it within that
  time shows it at once, with no skeleton and no server round trip.
- It is cleared, so fresh data loads, whenever: the user saves anything (server actions call
  `revalidatePath`), a notification arrives (`NotificationBell` refreshes), or the user signs
  in or out (session cookies change). After 3 minutes a page loads fresh again.
- Hovering or focusing a tab or sidebar link loads that page in the background
  (`prefetch` on intent), so a first click is usually instant too.
- The tab skeleton (`TabPanel`) appears only if loading takes longer than 250 ms, so a cached
  or quick tab never flashes one.
- Trade-off accepted: a change made by **someone else** can take up to 3 minutes to show on a
  page the user re-opens, unless a notification refreshes it first.

### D-052 — Fewer clicks for the busiest steps (no rule changes)
Decided by: owner (2026-12-07: "2, 4, 5, 6, 8, 9 and 10 are plain usability fixes … do this first").
Decision:
- **Approve and start (CEO).** Approving an estimate opens one dialog that also picks the site
  engineer. "Approve and activate" runs the two existing actions in sequence
  (`reviewEstimateAction`, then `activateProjectAction` with the returned project version); each
  is still its own RPC with its own checks. "Approve only" keeps the old behavior. If activation
  fails, the approval stays and the project can be activated later from the project page.
- **Purchaser "Your move".** An ordered PO whose payment is due stays in "Your move" as
  **Pay the supplier** (button "Record payment · ₱X") until it is paid. The summary boxes at the
  top are filters: clicking one shows only those orders, with "Show all" to clear.
- **PO and payment in one form.** When terms are "Pay before delivery", the PO form offers
  "Already paid — record the payment too". It uploads the PO, then records the payment with the
  new order version (two actions, two RPCs). If the payment step fails, the PO is kept and the
  form switches to the payment step so it can be retried.
- **Supplier terms default.** A new PO defaults its payment terms to the terms last used for the
  same supplier (from orders the user can already read), else "Downpayment / credit".
- **Estimate editor.** Picking a catalog item keeps a unit cost the engineer already typed. The
  add-line button stays in one place and focuses the new line. The workbook can be uploaded
  before the first save: uploading saves the draft first. BOQ scope numbering stays **Roman
  numerals** (I, II, III) as this spec already requires.
- **App dialogs.** Every browser "Are you sure?" popup is replaced by the app's confirm dialog
  (`components/app/useConfirm.tsx`); destructive actions use a red confirm button.
- **Payroll period.** A project's first labor expense defaults to last week (Monday–Sunday,
  Asia/Manila); later ones still follow on from the previous period.

### D-053 — Decisions stay visible, bounded reads, and UI fixes from the demo
Decided by: owner (2026-12-07, after the full demo run).
Decision:
- **Recently decided (CEO dashboard).** Below "Waiting for your decision", the CEO sees what
  they approved or returned in the last 30 days (newest first, 5 shown, "Show all"), with the
  amount, the decision and any return reason. Built from `audit_logs` (actor = the CEO).
  "Clear list" stores `profiles.decisions_cleared_at` through the `clear_recent_decisions` RPC
  (migration `20261207000001`); nothing is deleted. Only the CEO approves, so only the CEO has it;
  the purchaser already has a "Done" tab.
- **Bounded reads, so pages stay fast as data grows.**
  - CEO dashboard and engineer home read purchase requests of live projects only
    (planning / active / on hold), and approved expenses of live projects only.
  - Purchaser board: all open requests, finished ones (completed / closed / cancelled) from the
    last 90 days.
  - Accounting "Things to do": open expenses plus one year of history; unpaid POs are issued
    orders plus orders settled in the last 90 days.
  - Company overhead reads only the chosen month (the month picker reads dates only).
  - Project list reads progress for the listed projects only.
  - Long lists show 25 rows per page: projects table (`?page=`), expenses tables, purchaser board.
- **Notices.** The caution notice (`Notice tone="warning"`) uses the teal info colours with its
  triangle icon, like "Workbook total … matches". Amber stays for badges and counts that mean
  "needs someone's action" (D-031).
- **Back links** use the shared `BackLink` (arrow icon), not a "←" character.
- **Engineer.** A draft or not-started estimate shows in the estimate engineer's "Your move";
  the overview speaks to them directly. The CEO's "Activate project" button shows only after the
  estimate is approved (approving can activate in the same step, D-052).
- **Forms and dialogs.** A field that was flagged red clears itself once code fills it (e.g.
  picking a catalog item). Sheet footers stack full-width on phones; the sheet body can no
  longer be scrolled out from under its footer. The expense "kind" buttons size to the dialog's
  width. Stat cards never break an amount across lines.


### D-054 — Engineer split into Estimator and Site engineer
Decided by: owner (2026-12-07).
Decision:
- **Two roles instead of one.** `estimator` builds and submits estimates (BOQ, workbook) and
  maintains the cost catalog with the CEO. `site_engineer` requests items and records
  deliveries (and closes requests/orders short). Each has its own login.
- **Both** may post progress updates and upload project documents on projects they are
  assigned to. Progress is allowed for the project's site engineer or its estimate engineer.
- **Cost catalog** is for the CEO and estimators only (page, sidebar and RLS).
- **Assignment drives access, role limits who can be assigned.** `create_project` /
  `update_project` accept only an estimator as estimate engineer; `activate_project` accepts
  only a site engineer. The "Activate project" and approve-and-activate dialogs list site
  engineers; the project form lists estimators.
- **`engineer` stays in the enum as a legacy role** that may do both jobs. In the SQL role
  helpers (`has_role`, `require_role`, `is_active_role`) asking for `engineer` means "any
  engineer" (estimator, site engineer or legacy engineer), via `role_satisfies`; in TypeScript
  the same groups are `ENGINEER_ROLES`, `ESTIMATOR_ROLES`, `SITE_ENGINEER_ROLES`.
- **Accounts.** Estimators: `demo_engineer` (KC Lim) and `demo_engineer2` (Julito Ochia), set by
  migration `20261207000003`. Site engineers: `demo_site_engineer` (Junriel Rebalde) and
  `demo_site_engineer2` (Jonathan Ouano), created by the demo seed.

### D-055 — Cost catalog by work type, and quick material entry by location
Decided by: owner (2026-12-07), from the VACK Phase 2 quotation (BOQ + DE tabs).
Decision:
- **Catalog grouped by work type** (`cost_catalog_items.work_type`: Flooring works, Ceiling
  works, Finishing works, Waterproofing, Scaffolding, Canopy, Ventilation, Labor, Equipment,
  General; others can be typed). The catalog page has a search box and one folding group per work type (D-067).
- **Owner-supplied materials** (`owner_supplied`, shown as "OSM") are kept at ₱0.
- **Loaded from the VACK quotation's DE tab** (migration `20261207000005`): 35 items with unit
  and unit cost. Duplicates in the sheet became one item (e.g. "LABOR"/"LABORER" → Laborer).
  An item that already exists keeps its price.
- **Location on estimate lines** (`estimate_items.location`, e.g. "Comfort rooms"): lines are
  shown grouped by location inside each BOQ item, in the editor and the read-only view.
  Locations are picked from the ones already used plus Common/public areas, Comfort rooms,
  Utility area, or typed new.
- **Quick entry:** "Add material" or ⌘K / Ctrl+K opens a picker for the BOQ item last worked
  on: location → search (items of the BOQ scope's work type first) → quantity. Unit, unit cost
  and amount fill in from the catalog; the unit cost can be changed for this estimate only and
  never changes the catalog. The picker stays open for the next material. A new BOQ item starts
  with no lines; "Custom line" and "Subcontractor quote" stay available.
- **Not yet:** indirect costs (the sheet's two 10% lines) and crew size on labor. Crew size goes
  into the quantity (15 days × 3 workers = 45 man-days). Estimate totals are direct cost only.

### D-056 — No Excel estimate upload
Decided by: owner (2026-12-07).
Decision: estimators build the whole estimate in the app (D-055), so the Excel estimate upload
is removed and is no longer required to submit (replaces that part of D-016).
`submit_estimate` drops the workbook check (migration `20261207000006`); the upload action
accepts subcontractor quotes only. A workbook uploaded earlier stays viewable, read-only, with
its total check. Subcontractor quotes can still be attached (optional).

### D-057 — Simpler estimate screen: two buttons, two dialogs
Decided by: owner (2026-12-07).
Decision:
- The estimate editor has **one "Add BOQ item"** and **one "Add material" (⌘K)** button for the
  whole estimate. Per-item "Material / labor line", "Custom line" and "Subcontractor quote"
  buttons are removed.
- **Add BOQ item** opens a small dialog (item no., scope, quantity, unit); the pencil on a BOQ
  item opens the same dialog to edit it.
- **Add material** has two steps. First "Where?": the BOQ item (only when there is more than
  one) and the location as chips; picking a location moves on. Then only the materials: a
  search box, the results (name, unit cost / unit) and a bottom bar for the quantity (unit cost
  editable). A line at the top shows the BOQ item and location with "Change". Enter adds and
  goes back to search.
- **Not in the catalog:** the last search row is "Add “…” as a new item": name, type (material /
  labor / equipment), unit, unit cost, quantity, and "Also save it to the cost catalog" (on by
  default; saved under the BOQ scope's work type).
- BOQ items show as wide tables with lines grouped by location; only quantity and unit cost are
  edited in place.
- **No warning box before submitting.** "Submit to CEO" is disabled until the draft is saved
  and up to date; "Save draft" is the highlighted button until then.
- **Subcontractor quotes removed** from the editor. Files attached earlier stay visible,
  read-only, on submitted and approved estimates.

### D-058 — Estimates save themselves
Decided by: owner (2026-12-07).
Decision:
- No "Save draft" button. The estimate draft is saved about a second after the last change,
  when the estimator leaves the tab, and right before submitting. Closing the browser with
  unsaved changes asks first.
- A status next to the buttons shows "Saving…", "All changes saved", "Unsaved changes",
  "Fill in every quantity and unit cost to save" (nothing is sent until every line has a
  quantity and unit cost) or "Couldn't save · Retry".
- "Submit to CEO" saves first, then asks to confirm. A returned estimate becomes a draft again
  on its first save, as before.
- The editor keeps its own state across saves: `saveEstimateAction` returns the new version, and
  the editor no longer remounts after each save.

### D-059 — BOQ quotation PDF
Decided by: owner (2026-12-07), in the layout of the VACK Phase 2 quotation's BOQ tab.
Decision:
- "BOQ PDF" on the estimate (estimator and CEO, any time; "DRAFT" across the page until the CEO
  approves). Route `/projects/[projectId]/estimate-pdf?estimate=<id>`, built with pdf-lib, read
  through RLS.
- Same design as the Excel BOQ tab: logo and company block (name, address, phone, email) with the
  blue/green rule, Century Gothic look-alike font (TeX Gyre Adventor, embedded), bordered table,
  dotted total lines. Assets live in `features/estimates/server/quotationAssets.ts`.
- Layout: company name; Project, Location, Owner (client, bold), Date (MM/DD/YY: submitted date, or today);
  "QUOTATION" table Item # · Description · Qty · Unit · Unit cost · Total amount; Total project
  cost, Discount, Grand total; Exclusions; Terms and conditions; Prepared by (estimator's name and
  job title), Checked by Engr. Ruel T. Dumaguit, General Manager; Approved: blank line for the
  Owner/Authorized Representative.
- **Indirect costs:** each estimate has two % lines, default 10% + 10% like the Excel's DE tab
  (named CP and OCM, D-061). Each BOQ item's quotation amount =
  its direct cost × (1 + both %), rounded once; unit cost = amount ÷ quantity. Checked against
  the VACK workbook: total ₱4,263,764.16, grand total ₱4,245,360.00 after the ₱18,404.16 discount.
- `estimates.total` stays the direct cost (the budget baseline for cost tracking).
- Discount (optional peso amount), exclusions (typed, one per line) and terms (start from the
  Excel's five, editable) are saved with the estimate (migration `20261207000007`).
- VAT follows the project: exclusive → "GRAND TOTAL (VAT EXCLUSIVE)"; inclusive → "GRAND TOTAL
  (VAT INCLUSIVE)" plus the VAT part included; none → "GRAND TOTAL".
- Settings → Job title (estimators) sets the title under "Prepared by".
- "Checked by" is fixed text; change `CHECKED_BY` in `features/estimates/utils/quotation.ts` if
  the general manager changes.

### D-060 — Quotation details live in the "Generate PDF" dialog
Decided by: owner (2026-12-07).
Decision: the estimate page shows only BOQ items and materials. Indirect costs, discount,
exclusions and terms moved into the "Generate PDF" dialog: a normal-size dialog whose middle
scrolls, with Pricing (CP, OCM and the live totals), then Exclusions and Terms as sections that
fold open like an FAQ (showing how many items each has), then the Discount last. Changes there autosave with the estimate; "Generate PDF" saves and opens
the quotation in a new tab.

### D-061 — Indirect costs are CP and OCM
Decided by: owner (2026-12-07), from the VACK quotation's DE tab.
Decision: the two indirect cost lines default to **10% CP** (contractor's profit) and **10% OCM**
(overhead, contingencies and miscellaneous). Item total = direct cost (A+B+C) + CP + OCM, as in
"TOTAL COST ITEM (DIRECT + INDIRECT COST)". The DE tab's third line, 2% VAT, is multiplied by 0
there; VAT follows the project's setting instead. Migration `20261207000008` renames existing labels.
Each BOQ item on the estimate page is laid out like its DE sheet: A. Material cost, B. Labor,
C. Equipment with sub-totals, then Total direct cost (A+B+C), CP, OCM and "Total cost of item";
its header shows that total (no unit cost, no up/down buttons). The bottom bar shows the total
project cost with CP + OCM, and the direct cost below it.

### D-062 — BOQ items fold; cost sections come from the item type
Decided by: owner (2026-12-07).
Decision:
- Each BOQ item on the estimate page starts folded: number, scope, quantity and its total (with
  CP + OCM). Clicking it opens the DE-style breakdown. A new BOQ item, or one that just
  got a material, opens by itself. "Open all" / "Fold all" next to the buttons.
- A. Material cost / B. Labor / C. Equipment are not typed by the estimator: each line goes under
  the section of its type (the catalog item's category, or the type picked for a new item).
  Only sections with lines are shown, so empty "None yet" blocks no longer repeat.

### D-063 — Edit a material line
Decided by: owner (2026-12-07).
Decision: each line has "Edit" (next to "Delete") opening a dialog for its name, type (A/B/C
section), location, quantity, unit, unit cost and a note. Quantity and unit cost stay editable in
the row too. Changes apply to this estimate only, not the cost catalog.
In "Add material", chips **All · A. Material · B. Labor · C. Equipment** filter the search, each
result shows its type, and a new item starts with the chosen type. The type decides which section
of the BOQ item the line goes under; adding a BOQ item itself has no type.

### D-064 — Faster material entry
Decided by: owner (2026-12-07).
Decision:
- An open BOQ item has "+ Add material to <scope>" at its bottom (the top "Add material" / ⌘K stays).
- "Add material" remembers the last location used for each BOQ item (or its last line's location)
  and opens straight on the search; "Change" goes back to pick another BOQ item or location.
- Saving a new BOQ item opens "Add material" for it right away.

### D-065 — Undo a deleted line, flag empty BOQ items, copy a BOQ item
Decided by: owner (2026-12-07).
Decision:
- Deleting a material line happens at once and shows "Deleted <name> · Undo" for 6 seconds; Undo
  puts it back in the same place.
- A BOQ item with no lines shows a "No materials yet" tag on its row, so the estimator sees it
  before Submit refuses it.
- "Duplicate" on a BOQ item adds a copy with all its lines right below it (scope "… (copy)", next item
  number), opened, with a reminder to rename it and set its quantity with Edit.

### D-066 — Where "Add material" starts
Decided by: owner (2026-12-07).
Decision: each BOQ item row has its own "+ Add" (with Edit, Duplicate, Delete), visible even when
folded; it opens for that BOQ item and goes straight to the search with the location last used for
it (first time: asks the location). The top "Add material" button and ⌘K always start at "Where
will it be used?", so the estimator picks the BOQ item and location. Replaces the bottom
"+ Add material to …" button (D-064).

### D-067 — Cost catalog folds by work type
Decided by: owner (2026-12-07).
Decision: the catalog page shows one folding group per work type (name and item count), folded
at first, like the BOQ items; "Open all" / "Fold all". Typing in the search opens every group with
a match and hides the rest. Each group has "+ Add" for a new item of that work type. The work-type
chips are removed.

### D-068 — Third indirect line (2% VAT) and the Excel's indirect totals
Decided by: owner (2026-12-07), from the VACK DE tab.
Decision: a BOQ item's breakdown ends exactly like the DE sheet: Total direct cost (A+B+C);
10% CP; 10% OCM; 2% VAT; Total indirect cost (E+F+G); Total cost item (direct + indirect cost);
Total cost of item. The VAT line is stored (label, %, default 2%) but **off** by default, as the
Excel multiplies it by 0, so it shows "–". A checkbox in the Generate PDF dialog adds it to the
total. Migration `20261207000009`.

### D-069 — "Add material" is one size
Decided by: owner (2026-12-07).
Decision: the "Where will it be used?" step and the search step share one dialog of the same size
(medium width, fixed height), so the dialog looks the same whether it is opened from the top
"Add material" (starts at "Where?") or from a BOQ item's "+ Add" (starts at the search).

### D-070 — Quantity opens under the picked item
Decided by: owner (2026-12-07).
Decision: in "Add material", clicking an item opens its quantity, unit cost, amount and "Add to
estimate" right under that row (the row stays highlighted), instead of in a bar at the bottom of
the dialog. "Add … as a new item" opens its form under that row the same way.

### D-071 — Estimator home: "My estimates"
Decided by: owner (2026-12-07).
Decision: estimators land on "My estimates" instead of the site engineer's page:
- Four counts: Returned, To finish or start, With the CEO, Approved.
- "Your move" grouped by what to do, in this order: Returned by the CEO (shows the CEO's reason,
  "Revise estimate"), In progress (draft total, "Continue estimate"), Not started yet ("Start
  estimate").
- "Your estimates": one card per project they estimate, with status, Draft → With CEO → Approved
  steps, budget ceiling, estimate (direct cost), last saved or submitted date, a bar for the share
  of the budget ceiling (red above 100%), and one button.
Site engineers and legacy engineers keep the existing page.

### D-072 — Generate PDF is a plain link
Decided by: owner (2026-12-07), after a blank tab in Safari.
Decision: opening the Generate PDF dialog saves the estimate; once everything is saved the
"Generate PDF" button is a normal link that opens the PDF in a new tab. Until then it shows
"Saving…" (or what is missing). Opening an empty tab and sending it to the PDF after the save
left the tab blank in Safari.

### D-073 — Count tiles in one row; matching skeleton; green call to action
Decided by: owner (2026-12-07).
Decision: the four count tiles at the top of "My estimates" sit in one row of 4 from tablet width
up (2×2 on phones). Project cards stay 2–3 columns. The /projects loading skeleton has the same
shapes: 4 tiles in a row, the "Your move" box and the card grid.
"Continue estimate" and "Start estimate" buttons are light teal (brand-soft, teal text) as the page's main
calls to action; "Revise estimate" stays solid; "View estimate" stays outlined.

### D-074 — Pricing has its own dialog; Generate PDF shows the notes only
Decided by: owner (2026-12-07).
Decision: a "Pricing" button next to "Add material" opens a dialog with CP, OCM, VAT (with
"Include VAT in the total"), the discount and the totals they give. "Generate PDF" now shows only
Exclusions and Terms and conditions, both open (no folding), then the Generate PDF link. Both save
with the estimate as before. Replaces the pricing part of D-060.

### D-075 — No DRAFT watermark on the quotation PDF
Decided by: owner (2026-12-07).
Decision: the quotation PDF never carries a "DRAFT" mark, whatever the estimate's status
(replaces that part of D-059). The estimator can produce a clean quotation before the CEO
approves the estimate.

### D-076 — Confirm duplicate; a message for every change on the estimate page
Decided by: owner (2026-12-07).
Decision: "Duplicate" asks first ("Duplicate Flooring works? A copy with all 15 lines is added
right below it."). Short messages confirm each change: BOQ item added / saved / duplicated /
deleted (deleted has "Undo" for 6 seconds, like a deleted line), line saved, line deleted (Undo),
material added. Catalog and other dialogs already confirm their saves.

### D-077 — Download the quotation PDF
Decided by: owner (2026-12-07).
Decision: the Generate PDF dialog has "Download PDF" (saves the file, named "Quotation - <project>.pdf")
and "Open PDF" (opens it in a new tab). Submitted and approved estimates have "BOQ PDF" and
"Download" links. The route sends the file as an attachment when called with `download=1`.

### D-078 — Discount and grand total in the estimate's bottom bar
Decided by: owner (2026-12-07).
Decision: when the estimate has a discount, the bottom bar shows Total project cost (with CP + OCM),
Less discount, and the Grand total (with the project's VAT wording) as the big number, matching the
quotation PDF. Without a discount it shows the total project cost as before.

### D-079 — A clearer "Add material" list
Decided by: owner (2026-12-07).
Decision: the type chips show how many items each has (All 35 · A. Material 27 · B. Labor 7 ·
C. Equipment 1). Before searching, the list is in labelled groups: "Used in this estimate",
"Suggested for <BOQ item>", then one group per work type; while searching it is one list of
matches. Labor-type scopes (supervision, monitoring, mobilization) suggest Labor and Equipment.
Numbered steps sit on the parts themselves (D-080): "1 Choose a type" above the chips, "2 Search
or pick an item below" above the search, "3 Enter the quantity, then press Enter" on the box that
opens under the picked item.

### D-081 — Demo usernames without "demo_"
Decided by: owner (2026-12-08).
Decision: demo accounts sign in as `admin`, `ceo`, `engineer`, `engineer2`, `site_engineer`,
`site_engineer2`, `purchaser`, `payroll`, `gmea`, `employee`, `accounting` (email
`<username>@probuild.local`). Migration `20261208000001` renames existing accounts; the seed
scripts and README use the new names.

### D-082 — Contract price, cost budget and margin, named the same everywhere
Decided by: owner (2026-12-08).
Decision: the CEO sees three named numbers for an estimate (`estimateMoney` in
`features/estimates/utils/quotation.ts`):
- **Contract price**: the quotation's grand total (direct + CP + OCM (+ VAT if included) −
  discount), what the client pays. E.g. VACK ₱4,245,360.00.
- **Cost budget**: the direct cost (materials, labor, equipment), `estimates.total`. Cost tracking
  still compares spending with it. E.g. ₱3,553,136.80.
- **Margin**: contract price − cost budget, with its % of the contract price.
Where:
1. Approve dialog: "You are approving a contract price of …", with cost budget, CP + OCM,
   discount, contract price and margin; "Site spending is tracked against the cost budget."
2. CEO's (and estimator's) read-only estimate: four tiles (contract price, cost budget, CP + OCM,
   margin); BOQ rows show amounts and unit costs with CP + OCM like the Excel BOQ tab; the table
   ends with total direct cost, total indirect cost, total project cost, discount and grand total.
   "Approved estimate (baseline)" is now "Approved estimate".
3. CEO dashboard and "Recently decided": the estimate's amount is the contract price; the facts
   list contract price, cost budget, margin and budget ceiling.
4. **Budget ceiling = maximum contract price.** It is compared with the contract price in the
   editor, the approve dialog, the dashboard and the estimator's cards (which now show the
   contract price). The project form hints "Highest contract price allowed"; the header reads
   "Ceiling (max contract price)".
5. Cost tracking: "Where the cost budget stands", "Left in the cost budget", plus contract price,
   planned margin and **margin left** (planned margin minus spending above the cost budget).

### D-083 — Request priority on the CEO queue; snappier purchaser tabs

- The CEO's purchase-request card shows the requester's priority: **Urgent** (red badge) and **High priority** (amber badge) next to the estimate flag, in the card, the list and the detail panel. Low and medium show no badge. The details list always includes "Priority", and the "why" line adds "Marked urgent by the requester."
- The CEO queue sorts urgent items first, then high, then everything else newest first (D-041 still orders within each group).
- The budget bar on CEO decisions says "of cost budget ₱…" instead of "of approved estimate", matching D-082.
- Purchaser board tabs switch instantly: no colour fade on the tab buttons, only the layout that fits the screen is rendered (table and detail panel at xl and wider, cards below), and the detail column stays in place with a "Pick a request" placeholder when a tab is empty, so the layout no longer jumps.
- Purchaser board on desktop: the side detail panel has no inner scroll; it grows with its content and the page scrolls. A row click or the row's **View details** button shows the request there. Rows are clickable directly (no stretched overlay, which Safari could spread over the tabs). Step cards read "**1** order / ₱1,000.00"; the Received column reads "**0** / 2 unit" on one line.
- Order card (request detail): the order steps are a vertical checklist (check / half / empty circle, label, short detail such as "0 of 2 received", "₱0 of ₱1,000 paid") instead of five squeezed columns. The CEO reason reads as a sentence in a soft amber box: "Waiting for the CEO: this is the first price for this request." 

### D-084 — Decided items stay in the decision list, in their own tab

- There is no separate "Recently decided" section or sub-list. What the CEO approved or returned in the last 30 days (D-053) is listed in the same "Waiting for your decision" list, after the waiting items, with the same row (desktop) and card (phone) design. The only difference is the status badge: **Approved** (green) or **Returned** (red, with the reason). A decided request stays under Requests, an estimate under Estimates.
- Clicking a decided row opens the record (project page). Waiting rows still open the detail panel.
- No "nothing waiting" line inside the list: it is one overall list. Tab counts count everything listed in the tab (waiting plus approved or returned). The kind label (Price, Request, Estimate, Expense) uses one style for every kind. No clear button: decided items drop off after 30 days. Each decided row says when, e.g. "Approved 2 h ago", in its second line.
- The detail panel has no inner scroll (the page scrolls). When nothing is waiting in the tab, the list uses the full width.
- Rows are clicked directly (no stretched overlay), as on the purchaser board (D-083).

### D-085 — "Company overhead" is now "Operating expenses", in the main sidebar group

- The page at `/accounting/overhead` (D-045) is labelled **Operating expenses** everywhere users see it: sidebar, page title, "Add operating expense", the expense form ("Type of expense"), and the CEO's decision rows ("Operating expenses" in place of a project name).
- It moves from the **Costs** sidebar group to **Main** (after Project expenses for Accounting, after Projects for the CEO). Costs keeps the Cost catalog, which is an estimating tool, not spending.
- Only labels change: route, table, categories and rules stay the same. "OCM" in estimates is unrelated wording.

### D-086 — GMEA Overview works; GMEA pages match the app frame and their skeletons

- **GMEA Overview** (`/gmea-overview`) now shows the overview dashboard (both divisions: summary, division cards, finance charts, activity and alerts) instead of forwarding to Electronics & Solar. Its summary cards open `/gmea-overview/<metric>` detail pages. Old project-metric links there still forward to `/gmea-projects/summary/<metric>`.
- **Padding:** GMEA route layouts carry `gmea-page`. Its CSS drops the old GMEA page wrapper's own padding, min height, background and max width, so GMEA pages sit in the shared frame with the same padding and width as every other page.
- **Skeletons:** the CEO's Electronics & Solar and Rentals pages have a plain workspace header, so their loading skeleton shows a plain header (eyebrow, title, description, bottom border) instead of the teal hero block. The Overview page keeps its teal hero, and so does its skeleton. Overview has its own skeleton instead of the Projects one.

### D-087 — GMEA screens use the app's own design

Supersedes the "old look" part of D-043 for visual style (behaviour unchanged).
- No teal hero banners or building photo. Every GMEA page title is a plain page header like Dashboard and Projects (title, short description, actions on the right). Detail pages (one project, one rental) keep their facts in a white card. Loading skeletons match.
- Fonts are the app's (no SF Pro override). Cards and panels use the app card style (12px corners, app border, light shadow). Stat tiles look like the Dashboard's (small uppercase label, value, hint). Tab switches are the grey segmented control with a white selected tab. Buttons and inputs use the app colours and corners (primary teal from the theme, no hard-coded #076d69).
- Every tab row (status filters, Projects/Analytics, project and rental sections, Rentals/Dashboard/Reports) is the same grey segmented control as the CEO dashboard: white selected tab, count in a small pill. No underline tabs.
- No decorative icons: stat tiles, activity lists, division cards, card facts (client, location, dates) and "Open" links are text only. Icons stay only inside action buttons and menus.
- Page wrappers have no padding, background or max width of their own; spacing between sections is the app's (24px).
- The old Tailwind v3 colour scope (`.gmea-legacy`) stays for the colours inside tables and charts.

### D-088 — CEO decision list: 10 per page; detail panel scrolls on its own

- The "Waiting for your decision" list shows 10 items per page with page buttons and "Showing 1–10 of N". Waiting items come first (urgent, then newest), then approved or returned ones. Changing tab goes back to page 1. Phones get the same paging on the cards.
- On desktop the decision box fits the screen height. The list and the detail panel each scroll inside their own box (not sticky; like Facebook columns), so the page itself does not get long. Overrides the "no inner scroll" note in D-084 for this box. Phones keep normal page scroll.
- The detail panel opens the first waiting item on the current page unless the CEO picked another.

### D-089 — Every list scales: numbered pages, search, filters

Asked by the owner: all pages, all roles, must stay usable with a lot of data.
- Shared pieces: `components/app/ListControls.tsx` (`useListView`, `ListToolbar`, `SearchField`, `FilterSelect`,
  `ListPagination`, `NoMatches`), numbered `Pagination` / `PageBar`, and `PageLinks` for server-paged lists.
- Page sizes so a page fits on one screen: 10 rows (tables, lists), 6 (card grids), 5 (side lists, tall cards).
- Applied to:
  - CEO: decision list (search; 10 a page), Projects (search; status, estimator, site engineer), Project health
    (search; status, "needs attention / late / on track").
  - Estimator: Your move (search; 5 a page), Your estimates (search; stage; 6 a page).
  - Site engineer: Your move (search; kind), Waiting on others (search), Assigned projects (search; status, role).
  - Project page: material plan (search; scope; 10 a page), request history (search; status; 5 a page),
    expenses (search; status, kind), progress updates (search; 5 a page), documents (search; type),
    estimate lines (search; 5 BOQ items a page, totals stay whole), costs by scope (search when > 10).
  - Purchaser: board (already searchable and filtered; now 10 a page with numbers).
  - Accounting: Things to Do (each list 5 a page), Unpaid POs (search; project; 3 projects a page),
    Project Expenses (search; kind), Operating Expenses (search; type).
  - Cost catalog: search, cost type and status filters; 8 work types a page; 10 items a page in each.
  - Site request tracker (foreman, phone): search; 5 a page.
  - GMEA: its tables already had search, filters and numbered pages (5 rows); page buttons now use the app teal.
    Added: GMEA account's project portfolio (6 cards a page), a project's expenses (search; 10 a page),
    and a rental's payment history (10 a page).
  - Left unpaged on purpose (always short): one order's deliveries, payments and documents; a rental's crew and
    equipment items; a project's payment terms; fixed summary rows and charts; the notification bell (latest 50).

### D-090 — Calmer colours: teal and white, status colours kept

- No dark pills: step numbers, kind tags, receipt badges, table header rows and the avatar use light teal
  (`bg-brand-soft text-primary`) instead of the deep teal fill. Progress bars use the theme teal; stacked
  bars use three teal tones (`bg-primary`, `bg-chart-2`, `bg-primary/30`).
- No amber outlines or counters for "needs your action": the `attention` token is teal now, highlighted
  cards get a soft teal border, and the purchasing step cards lost the "Your move" pill.
- **Status badges keep their colours** (amber, green, red, info) because the colour carries meaning (owner).

### D-091 — User management (admin)

Asked by the owner. Resolves Q-22: admin only.
- `/admin` (Users): list with search, role and status filters; **Add account** (full name, username, role,
  starting password), **Edit** (name, role, active), **Reset password**. Nothing is deleted: a person who left is
  deactivated (cannot sign in; their records stay). An admin cannot change their own role or deactivate themselves.
- New accounts cannot get the legacy `engineer` role (estimator or site engineer instead, D-054).
- Sign-in accounts live in Supabase Auth, which only the service role can create or change. So
  `lib/supabase/authAdmin.ts` is a third allowed service-role use (with `storage.ts` and `scripts/`), only in
  `actions/users.ts`, only after the admin check: the RPC (`admin_record_user_created`,
  `admin_record_password_reset`, `admin_update_user`) re-checks the admin and writes the audit row. A created
  account whose RPC fails is deleted again. Deactivating also bans the Auth account; reactivating lifts it.
- `profiles` gets a `version` column (stale-save protection).

### D-092 — Overtime requests

Asked by the owner.
- **Who files:** every account except the CEO and the admin. **Who approves:** only the CEO (approve, or return
  with a reason). Returned requests are fixed and resent; waiting or returned ones can be cancelled.
- A request has: date, start and end time (hours worked out from them; past midnight allowed; at most 16 h),
  project/site (optional, "Office / no project"), reason. Dates from 60 days back to 31 days ahead.
- Approved overtime is **a record only** for now (owner): it does not change project costs. The payroll module
  (later.md) will use it.
- `/overtime` (sidebar "Overtime") for the CEO and every filer; it is the employee's landing page (the old `/home`
  placeholder redirects there). Filers see their own; the CEO, Accounting and the payroll manager also see
  everyone's (Mine / Everyone switch for those who also file). Search, status, person and project filters, 10 a page.
- Notifications: the CEO is told about new and resent requests; the requester is told when approved or returned.
- Table `overtime_requests` (RLS: own rows, or CEO / Accounting / payroll manager), RPCs `save_overtime_request`,
  `cancel_overtime_request`, `review_overtime_request`. Migration `20261208000002_admin_users_overtime.sql`.

### D-093 — Site engineer home matches the estimator's

- Same layout as the estimator home (D-071): four count cards (Deliveries to record, Returned to you, Waiting on
  others, My projects), then **Your move**, then **Waiting on others**, then the project cards, stacked in one column.
- Your move: no icon squares, no coloured border. Grouped headings (Returned to you, Deliveries to record, Progress
  updates to post, Estimates), one plain row each with one button (filled for "fix" and "record delivery",
  outline otherwise). Buttons are full width and 44px tall on phones.
- Project cards: plain title (not an underlined link) and a full-width **Open project** button at the bottom.

### D-094 — Site engineer home in tabs (supersedes the stacked layout of D-093)

- Owner, 2026-12-08: the stacked page made site engineers scroll past Your move and Waiting on others to reach
  their projects. The four count cards stay on top; below them three tabs: **My projects** (default),
  **Your move** (amber count when anything needs them) and **Waiting on others**. Only the chosen tab shows.
- The tab is kept in the address as `?section=move|waiting` (no server round trip), so Back and reload return to it.
- Row and card design from D-093 is unchanged.

### D-095 — Show password and a strength meter

- Owner, 2026-12-08: every password box on the sign-in page and in Settings → Change password has an eye button
  inside it (`components/app/PasswordInput.tsx`) that shows or hides what was typed. It is a labelled button
  ("Show password" / "Hide password"), so keyboards and screen readers can use it. It replaces the single
  "Show passwords" button the change-password form had.
- Change password shows a strength meter under the new password: four bars and a word (Too short, Weak, Fair,
  Good, Strong), plus a checklist (8+ characters, upper and lower case, a number, a symbol). Longer passwords
  score higher; common words, the user's own username or name, and runs like 1234 or aaaa cap it at Weak/Fair.
  Logic: `features/settings/utils/passwordStrength.ts`.
- The meter is a guide only. The rules that block saving are unchanged: at least 8 characters (checked in the
  action), the two new passwords match, and (new) the new password must differ from the current one.
- The confirm box says "Passwords match" or "Doesn't match the new password yet" as you type.
- The admin's Add account / Reset password boxes stay plain visible text (D-091), so they get neither.

### D-096 — Expense tables stay tables on every screen

- Owner, 2026-12-08: Project Expenses and Operating Expenses are always shown as a table, never as stacked cards.
  On screens too narrow for all columns the table scrolls sideways inside its card.
- Proof column: the file (paperclip + name on one line, cut with … and the full name on hover), with the row's
  buttons on one line under it: Fix and resubmit + Cancel (returned), Edit + Cancel (with CEO), Void (CEO, approved).

### D-097 — Accounting "Things to Do" in tabs

- Owner, 2026-12-08: same pattern as D-094. The four count cards stay on top; below them four tabs, one list each:
  **Returned by CEO**, **Supplier payments** (due or overdue in 7 days), **Labor to enter**, **Waiting for CEO**.
  The first three show an amber count when they have items. The page opens on the first of those three that has
  something; with nothing to do, on Returned by CEO. `?section=returned|payments|labor|waiting` keeps the tab.
- Shared tab bar: `components/app/SectionTabs.tsx` (also used by the site engineer home).

### D-098 — Unpaid POs: project cards first

- Owner, 2026-12-08: Unpaid POs opens on one card per project with something unpaid (6 a page): unpaid total,
  number of POs, overdue / due-in-7-days badges, and what is owed for goods already delivered. Clicking a card
  opens that project's PO list (10 a page) with "All projects" to go back; `?project=<id>` keeps it, and the
  browser's Back button returns to the cards.
- The count cards, Show filters (All / Overdue / Due soon / Delivered), search and Export stay above and apply
  to both views. The project dropdown is hidden while a project is open.

### D-099 — Expense tables: What and When in separate columns

- Owner, 2026-12-08: in Project Expenses and Operating Expenses, "What · when" / "What · period" is split in two.
  **What**: the description (labor: "Labor · 18 workers"), with payee and receipt no. under it (Operating expenses:
  receipt no. only, since Paid to has its own column). **When** (project) / **Period** (overhead): the period when
  there is one (labor week, monthly bill), else the expense date.

### D-100 — No sidebar count on Accounting's Things to Do

- Owner, 2026-12-08: the amber count next to "Things to Do" in Accounting's sidebar is removed (it replaces the
  badge from D-048). The counts stay on the Things to Do tabs (D-097) and count cards.

### D-101 — Purchasing list without "View details"

- Owner, 2026-12-08: the "View details" button column is removed from the purchaser's request table. Clicking
  anywhere on a row, or its item name (keyboard), still opens the request in the side panel (D-083).

### D-102 — Item and Project apart in Purchasing

- Owner, 2026-12-08: a collapsible sidebar was tried and then removed at the owner's request (too glitchy); the
  sidebar stays a fixed 15rem.
- The purchaser's request table splits "Item · project" into **Item** and
  **Project**.

### D-103 — Purchasing: no step numbers, no sidebar count

- Owner, 2026-12-08: the five step cards at the top of Purchasing drop their 1–5 number circles (order and
  labels stay). The amber count next to "Purchasing" in the purchaser's sidebar is removed (replaces that badge).

### D-104 — Purchasing with less text

- Purchasing shows less text:
  - No page description; the five step cards show title, count and one labelled amount ("Estimated ₱…",
    "₱… total", "₱… unpaid"), or "None right now" when the count is 0.
  - Request table and phone cards: no request number (#189), no "N orders" line, no "where it is" line under the
    status; Needed by shows a second line only when late. The bar-colour legend under the table is gone.
  - Side panel: project name (no request number), "Needed by" with the priority only when High or Urgent, no
    "Requested by" line, "Orders" heading without a count, order cards without the five-step checklist or the
    long "Price approved. Upload the PO…" paragraph, and no rule hint under the main button.
  - The request number stays searchable and still shows in other screens.

### D-105 — Estimator home in tabs

- Owner, 2026-12-08: same pattern as the site engineer home (D-094). The four count cards stay on top; below them
  two tabs: **Your estimates** (default, the estimate cards) and **Your move** (amber count; returned, drafts and
  not-started estimates). `?section=move` keeps the tab.

### D-106 — Shell layout in plain CSS

- 2026-12-08: the sidebar sometimes filled the whole screen in the owner's browser while the dev server was
  rebuilding styles. The layout-critical rules (sidebar beside the page, 15rem wide) are also plain CSS rendered in
  the page by the sidebar (`features/shell/components/shellLayout.ts`, a React `<style>` tag: `.app-shell`,
  `.app-sidebar`), so they never depend on the built style sheet. The page content's width is an inline style.

### D-107 — CEO dashboard: one page scrollbar

- Owner, 2026-12-08: the dashboard is no longer fixed to one screen height with scrolling boxes inside (replaces
  D-088's layout). The decision list (still paged) and the detail panel grow with their content and only the page
  scrolls. On wide screens the detail panel sticks near the top while you scroll the list.
- The amber count next to "Dashboard" in the CEO's sidebar is removed. (GMEA Rentals keeps its unread count.)
- CEO Projects tabs get their own loading skeletons (`TabPanel` `fallbacks` per tab): **Health** shows the health
  card (title, filters, 6-column rows with two bars), **All projects** shows the filters and table, without the
  count tiles neither tab has.

### D-108 — Responsive check of every role (2026-12-08)

- Every page of every role (CEO, estimator, site engineer, purchaser, accounting, GMEA, admin, payroll, employee,
  and the public /request and sign-in pages) was loaded at 390px and the main ones at 768px, measuring anything
  past the screen edge. Fixes:
  - Wide tables inside a sideways-scrolling box use `contain: inline-size` on that box, so the table scrolls inside
    it instead of stretching the whole page (Cost tracking stretched phones to 754px; same guard added to the BOQ,
    catalog, expense and GMEA tables).
  - Phone top bar: the page name sits between the logo and the bell and is cut with "…"; it no longer runs over
    "ProBuild" (e.g. "GMEA Electronics & Solar").
  - Tab bars (`SectionTabs`) take a short label on phones (Projects / Your move / Waiting; Returned / Payments /
    Labor / Waiting; Estimates / Your move) so every tab fits.
  - Estimate editor: the total bar is sticky from tablet up only; on phones it sits at the end instead of covering
    a quarter of the screen. BOQ group titles wrap with the quantity instead of squeezing.
  - CEO dashboard on phones and tablets: the three summary tiles wrap their text instead of spilling out
    ("Uy spending ahead"); the five filter tabs wrap onto two lines on phones instead of hiding past the edge;
    decision cards are one column from 768 to 1023px (sidebar visible) and two columns otherwise below 1280px;
    long titles wrap; the page and queue columns can't be stretched wider than the screen.

### D-109 — Phone menu slides in from the left

- Owner, 2026-12-08: on phones the menu button opens the sidebar as a drawer from the left (85% of the screen, up to
  18rem), sliding in over a dimmed backdrop (250 ms; none with reduced motion), instead of expanding under the top
  bar. It has its own close button; a tap on the backdrop, Escape or choosing a page closes it, and the page behind
  does not scroll while it is open. The rules live in the sidebar's own style tag (D-106).

### D-110 — Dialogs on phones

- 2026-12-08: all 39 dialogs checked in code (owner asked; no browser). The shared dialog is already a full-width
  bottom sheet on phones that scrolls inside. Fixes:
  - Every dialog's column is `minmax(0, 1fr)`, so wide content scrolls inside instead of widening the sheet.
  - Add material (estimate): 92% of the screen tall on phones; the entry fields go two per row (name full width),
    so the results keep room above the keyboard.
  - Workbook preview: the spreadsheet scrolls inside its box.
  - Edit material line: quantity / unit / unit cost two per row on phones.
  - Date and time fields drop the iPhone default look that refuses to shrink below a fixed width.
- Checked and already fine: purchase request (site engineer's "Request material"), delivery, order and upload
  dialogs, pricing and quotation, the CEO's approve/return sheet, overtime, users, catalog, projects, and the GMEA
  forms.

### D-111 — Faster page loads: fewer trips to Supabase

- 2026-12-09, owner reported 3–5 s page loads when deployed. Most of that time is spent waiting on Supabase one
  trip after another; each trip costs the distance between the server and the database.
- Signed-in user checked once per request: the proxy verifies the user (`auth.getClaims()`, local when the project
  uses asymmetric JWT signing keys) and reads the profile, then passes it to the page in the `x-probuild-session`
  request header (`lib/auth/sessionHeader.ts`). `getSession()` reads that header instead of repeating the Auth and
  profile lookups. The proxy deletes any copy the browser sends, on every route including open ones. Pages still
  guard with `requireRole`, and RLS and RPC checks are unchanged. Trade-off: with asymmetric keys, a session revoked
  elsewhere stays usable until its access token expires (default 1 hour); deactivating a profile still takes
  effect on the next request because the proxy reads `is_active` every time.
- Project list in one query (latest progress embedded), project workspace and site engineer home run their
  queries side by side instead of in sequence.
- Not code: the server (Vercel function region) should run in the same region as the Supabase project. A
  mismatch (Vercel's default is Washington, D.C., `iad1`) adds roughly 0.2–0.3 s to every trip.

### D-112 — Material plan scopes collapse; page bars respond at once

- Owner, 2026-12-09: in a project's **Material plan** (Purchases tab, where the site engineer requests materials)
  each scope (Concrete works, Masonry…) is a header that opens and closes, showing how many materials it has and an
  amber count of those that need the site engineer. All start closed, so a phone shows one short list of scopes; a
  search, the "Needs you"/"Left to request" filter or the scope picker opens every matching scope (any can still be
  closed by hand). 10 scopes a page, 10 materials a page inside an open scope.
- Page bars everywhere (the app's `PageBar` and GMEA's `TablePagination`, via `usePageChange`): the tapped page
  lights up at once, the new rows render in the background so the screen stays responsive, and when the list's top
  is above the screen (you tapped at the bottom) the page scrolls back to it.

### D-113 — No estimate attachments at all

- Owner, 2026-12-09: no Excel workbook or attached files on estimates, not even ones uploaded before D-056/D-057.
  The read-only "attached files" panel, the workbook preview and total check, and the upload, remove, download and
  preview actions are removed; estimates no longer load their file list. Rows already in `estimate_files` and their
  stored objects are kept (nothing financial is hard-deleted) but are not shown anywhere. Replaces the "stays
  viewable" parts of D-056 and D-057.

### D-114 — Shorter pages on phones

- Owner, 2026-12-09 (from the long-scroll review):
  - Project Expenses category cards and every GMEA summary card set (`WorkspaceSummaryCards`) show two per row on
    phones; GMEA cards drop their hint line on phones.
  - The CEO dashboard and Purchasing show 5 cards a page on phones (10 elsewhere), via `usePhonePageSize`.
  - Compact cards on phones. Dashboard: type, age, title, amount (and Urgent/High), one **Approve** button and
    "See details" (project line, flags, summary and **Return** with its reason are in the details sheet). Purchasing:
    project, item, status, the one next-step button and "See details"; the bar and quantities are in the details,
    and a late request still says so on the card.
  - Read-only estimates (CEO review, submitted/approved view) start with every BOQ item folded, with its line count;
    tap a row or "Open all"; a search opens the matching items. The editor already started folded.
  - Project page count cards become one compact strip on phones.

### D-115 — Accounting Things to Do on phones

- Owner, 2026-12-09: the four count cards become one compact strip on phones (two per row: returned, PO payments due,
  waiting for CEO, approved this month). Rows read like the purchaser's cards: title and note, then status and amount
  on one line, then one full-width 44px button (Fix and resubmit / Record payment / Add labor). Amounts in Waiting
  never wrap.
- Tab bars (`SectionTabs`, used by Things to Do and the engineer/estimator homes) fill the width on phones and wrap
  two per row when there are four, instead of hiding a tab past the edge.

### D-116 — 44px touch targets on phones

- 2026-12-09: below 640px every tappable control is at least 44px: the shared `Button` (all sizes, icon buttons
  also 44px wide), text inputs, selects (`NativeSelect`, `FilterSelect`), page-bar buttons, `SectionTabs`, and the
  segmented filter buttons (`min-h-9` controls get `max-sm:min-h-11`). Tablet and desktop keep their compact sizes.

### D-117 — Phone layouts for the remaining roles (laptop and desktop unchanged)

- Owner, 2026-12-09: "do what's best for mobile only in all roles; laptop to desktop stays the same." Below 640px:
  - Site engineer project cards: name, location, status, one line (progress %, deliveries to record) and
    **Open project**; the bars and three-figure row show from 640px.
  - Estimator estimate cards: name, status, contract price, a warning only when above the budget ceiling, and the
    one action button; steps, ceiling, date and bar show from 640px.
  - Project and Operating Expenses: one card per expense (kind and status, what, date and where, amount, the CEO's
    note when returned, one full-width main button, the proof link and Cancel). From 640px the table of D-096/D-099
    is unchanged.
  - GMEA wide tables (project expenses and collections, rental expenses, rentals, report details, income tables)
    stack each row as a card with column names on the left (`PhoneCards` + `.phone-cards` rules in the shell style
    tag); from 640px they are the same tables.

### D-118 — No sideways overflow on phones (pagination stays on screen)

- Owner, 2026-12-09: "unresponsive" when tapping a page number, especially for engineers on Projects. Cause: a
  grid with an implicit single column grew to its widest child (min-content), so the page scrolled sideways and
  the **Next** button sat off-screen.
- Below 640px, every `.grid` inside `main` without explicit columns gets `grid-template-columns: minmax(0, 1fr)`
  (shell style tag), and wide tables sit in `contain: inline-size` scroll wrappers. Page bars highlight the tapped
  page at once, load in a transition and scroll back to the top of the list.
- Checked at 390px for every role (CEO, estimator, site engineer, purchaser, accounting, GMEA, admin, payroll,
  employee): page width equals screen width and Next moves 1 → 2. Laptop and desktop unchanged.

### D-119 — Work done vs money spent chart redesign; progress demo seed

- Owner, 2026-12-09: did not like the chart (overlapping "10% done / 10.6% spent" labels, one lonely dot).
- One percent axis (no dual axis), top rounded up to a step of 25 (10 for small values); dates on real time
  ("Sep 16"), ticks kept ~70px apart. Work done = solid teal line with a soft area; Spent = dashed orange line.
  Colours are two new tokens, `--chart-done` #0b8f85 and `--chart-spent` #c2410c (validated: lightness, chroma,
  CVD ΔE 13.7, contrast ≥ 3:1 on white). The gap between the lines is shaded by whichever is ahead; the legend
  names it "Spent ahead of work".
- End labels right of the last point ("66% done", "68% spent"), pushed apart so they never overlap; rounded like
  the header figures. Hover/tap shows a crosshair and a tooltip (date, both values to one decimal, and
  "Spent N pts ahead" with a warning icon when spent leads by ≥ 5 points). A hidden table carries the numbers for
  screen readers. With one update the two dots and labels show, plus "The trend line appears after the next
  progress update". The SVG is drawn at its real width (ResizeObserver), so text stays 11–12px on phones.
- `npm run seed:progress` (`scripts/seed-progress-demo.mjs`) adds "Garcia Residence": 12 weeks of progress
  updates and 8 material orders with dated deliveries through the real RPCs, so the chart has a real curve.
  `-- --reset` rebuilds only that project.

### D-120 — "Spent" on the progress chart is all money spent; Request history as rows

- Owner, 2026-12-09 ("alright do it"): "Spent" counted only delivered materials, so it left out labor and
  other costs and did not match Cost tracking. Now it uses Cost tracking's "Actual" rule (D-046): an order
  counts in full from its PO date (or first payment, whichever is earlier; engineers, who can't see POs, get
  the first delivery or the recorded time instead), and an Accounting expense counts once the CEO approves it,
  on its period end (or expense date). Share of the cost budget. Engineers don't see expenses (D-045), so their
  chart counts orders only, and the subtitle and legend say so. Supersedes the "Spent" definition in D-119.
- A one-line status above the chart: "On track", "Spending is N points ahead of the work" (≥ 5, warning),
  or "Work is N points ahead of spending. Some costs may not be recorded yet" (≤ −10, info).
- The progress demo seed now orders materials in batches (a PO three days before each delivery) and enters
  weekly labor that the CEO approves, so spent runs ~10 points ahead early and is back in step now.
- Request history (Purchases tab): one compact row per request — number, item, needed-by and suppliers,
  status, received bar ("60 / 60 bag"), ordered value — with a column header on laptops and two-line rows on
  phones, 10 a page. Tapping a row opens its full card underneath (orders, deliveries, payments, documents,
  actions) without repeating the number, item and status (`RequestCard embedded`).

### D-121 — Request history is a real table on laptops

- Owner, 2026-12-09: "make the request history table design organized and clean." Refines D-120.
- From 640px: a table with a header row — #, Item (with Unplanned / Above estimate / High priority badges),
  Requested (who and when), Needed by, Supplier (and "N orders"), Received (bar + "150 / 150 sqm", green when
  complete), Ordered (value, right-aligned), Status, and a chevron. Requested, Needed by and Supplier columns show
  from 1280px; below that, needed-by and supplier sit under the item name. Clicking a row opens the full card in
  a row underneath. Below 640px: one short card per request (D-117). 10 a page, search and status filter (D-089).

### D-122 — Request history details without the clutter

- Owner, 2026-12-09 ("look at this mess"): the opened row repeated the needed-by date and quantities, then stacked
  an order card with a long warning, two big-number cards and a separate documents card.
- Opened row now: one meta line ("Requested by … · purchaser …"), "Still to order" only when something is left,
  then each order as one white card: "Order #157 · supplier · quote" on the left, "60 bag × ₱385.00 = ₱23,100.00"
  on the right; the progress chips; a one-line warning ("₱23,100.00 owed for goods already delivered."); and three
  plain columns — Delivery (date · qty · condition), Payment (paid of total, payments with Void, balance due or
  Fully paid) and Documents (PO / receipt links with date and terms). Stacks on phones. Actions are unchanged.
- `dense` prop on `OrderRow`, `OrderProgress`, `OrderDeliveryCard`, `OrderPaymentCard`, `OrderDocuments`; the
  project page's other uses and the purchaser's side panel keep the full cards.

### D-123 — Whole rows open their item; plainer progress wording; white estimate summary

- Owner, 2026-12-09: rows should open from anywhere, not only the name, "in other role pages too".
  A row or card that has a `data-row-link` link opens it from anywhere on it (the link stretches over the row;
  other buttons and links in the row stay clickable on top). Rules live in `SHELL_LAYOUT_CSS` so they never drop
  out while the dev server rebuilds styles. Applied to: Projects table and Project health (CEO, engineers), the
  estimator's and site engineer's project cards, Unpaid POs rows (Accounting), GMEA projects, rentals, overview
  and dashboard tables, and the CEO's GMEA projects list (table and cards).
- Progress: no "points". The status line now reads e.g. "Spending is ahead of the work: 52% of the budget is spent,
  but only 33% of the work is done"; the tooltip says "Spending ahead of the work"; updates show "+5% since last";
  the post panel says "this update adds 5%". A folded "How to read this chart" explains the dots, the two lines and
  the shading in plain words. Project health's watch text: "Spending ahead of work by N%"; health now also counts
  approved expenses as spent (same as Cost tracking, D-120).
- Estimate tab: the Contract price tile and the BOQ scope rows are white (bold scope rows) instead of light teal;
  same for the estimator's BOQ section header and total row.

### D-124 — Two charts on the CEO dashboard

- Owner, 2026-12-09: two important charts above "Waiting for your decision".
- **Budget used vs work done**: one row per active project with an approved estimate — an orange bar for the share
  of the cost budget spent, a teal tick for work done, "67% spent · 66% done", and a warning line when spending
  leads by 5% or more. Worst first, 6 shown, then "See all in Project health". Rows open the project's Progress tab.
- **Money spent per week**: last 12 weeks (Monday to Sunday, Manila dates), live projects, stacked columns for
  purchase orders (from PO or first payment date) and Accounting's approved expenses (period end). Total and this
  week in the subtitle; hover or tap a week for its numbers; hidden table for screen readers.
- Both use Cost tracking's "actual" rule. Tokens `--chart-materials` #0b8f85 and `--chart-labor` #6d5bd0 (validated
  pair). Side by side from 1024px, stacked on phones.

### D-125 — Clearer dashboard charts (refines D-124)

- Owner, 2026-12-09: the week chart turned black on hover, and the budget chart (bar + tick) was hard to read.
- **Work done vs budget spent**: one card per active project with the pesos ("₱815,400.00 spent of
  ₱1,219,500.00 cost budget"), a verdict badge (On track / Slightly ahead by N% / Spending ahead by N% / Costs may be
  missing / No progress yet), two bars on the same 0–100% scale — teal "work done" and orange "budget spent" — with
  the value beside each bar, white cuts at 25/50/75%, and one plain sentence of advice. The subtitle says how many
  projects need a look.
- **Money spent per week**: the hover highlight is a light grey band (it was drawn with a class the stale dev
  stylesheet did not have, so it showed black); each week's total sits on top of its column; a dashed line shows the
  12-week weekly average, also given in the subtitle.

### D-126 — Row clicks by one listener; budget chart as one grouped bar chart

- Owner, 2026-12-09: clicking/hovering CEO project rows (Projects and Health) misbehaved, and the per-project
  budget cards on the dashboard would not scale to many projects.
- Rows and cards with an `a[data-row-link]` (D-123) now open through one app-wide click listener
  (`features/shell/components/RowLinkClicks.tsx`) instead of stretching the link over the row with `::after`.
  Clicks on buttons, links and fields inside a row keep their own action; selecting text does not navigate;
  Ctrl/Cmd/Shift-click and middle-click open a new tab. CSS only adds the pointer cursor and the hover tint.
- **Work done vs budget spent** is one grouped horizontal bar chart: a row per active project (name, compact
  "₱47k of ₱243k", a teal work-done bar and an orange budget-spent bar on one 0–100% axis with values at the bar
  ends, and a short status badge). Worst first, one roomy line per project, 5 a page with a compact "1–5 of 16  ‹ 1 / 4 ›"
  pager, a small Show filter (Spending ahead / On track / No update or costs missing) and an "All in Health" link
  (the searchable full list is Projects → Health). The weekly chart beside it stretches to the same card height
  (never under 220px), and its average moved into the legend ("Weekly average (₱887k)"). No subtitle sentence (owner: removed). Rows have side padding and a rounded hover
  tint; hovering shows a compact two-line card beside the pointer, inside the hovered row (done %, spent %,
  "₱837k of ₱3.1M"; no advice text), so the rows around it stay readable;
  clicking a row opens the project's Progress tab.
- **Money spent per week** drops its subtitle (12-week total, average, this week) at the owner's request; the
  average stays on the dashed line's label and the totals in the hover tooltip.
- `npm run seed:portfolio` (scripts/seed-portfolio-demo.mjs) adds 14 small active projects in mixed states so the
  chart can be checked with many projects; `-- --reset` rebuilds them, `-- --clear` removes them (marked by the
  description "Portfolio demo project.").
- Project health's note now reads "Spent = orders and approved expenses as a share of the cost budget" (D-120).

### D-127 — One command for a fresh demo (`npm run seed:fresh`)

- Owner, 2026-12-09: wants one up-to-date demo seed that replaces all data except the accounts.
- `npm run seed:fresh` (scripts/seed-fresh.mjs) runs, stopping at the first error: clear-data (asks for the
  Supabase project ref unless `-- --yes`) → seed-demo → seed-progress-demo → seed-portfolio-demo → seed-vack →
  seed-overtime-demo (new; 9 overtime requests: approved, returned, waiting). The 24 bulk projects are left out.
- clear-data now also clears overtime requests, which it missed before. (Site requests were dropped in
  20261124000003; site requests now live in purchase_requests with photos in purchase_request_photos.)
  Kept as before: accounts and profiles, push subscriptions, the cost catalog and all GMEA data.
- `npm run clear:all` (clear-data.mjs --all) also deletes every GMEA record. It first deleted the cost catalog too;
  owner, 2026-12-10, was surprised the materials were gone, so the catalog is now always kept, like accounts.
  Kept: accounts, profiles, push subscriptions, the cost catalog, and the GMEA dropdown option lists.
- `npm run seed:catalog` puts back the catalog items the seeds use (35 VACK items from migration 20261207000005,
  12 demo items; data in scripts/demo-data/vack-catalog.json and demo-catalog.json). Items added by hand cannot be
  restored. seed:vack also re-adds missing VACK items before loading the estimate.
- Owner, 2026-12-10: add the LayDerm clinic quotation (DE tab, 2026-12-04) to seed:catalog. 70 items in
  scripts/demo-data/layderm-catalog.json, grouped by work type (ceiling, painting, electrical, electronics, plumbing,
  FDAS, wall finish, flooring, doors, mechanical), plus Painter, Electrician and the building/occupancy permit.
  Lighting fixtures priced 0 are marked owner-supplied. Not repeated: items the VACK list already has. Left out:
  project-only lines (J-01..J-14 joinery, LayDerm signage, lump-sum installer lots). Also fixed the VACK Truck unit
  ("eqp't day"), which had a doubled quote, so VACK's truck line now links to its catalog item.

### D-128 — The estimator creates the project; dates are optional

- Owner, 2026-12-10: the cost estimator creates the project, not the CEO, and becomes its estimator. The CEO no
  longer has "New project". Estimators get "New project" on "My estimates" and on "All my projects".
- Form: name, location, client (optional), start date and end date (both optional; end not before start),
  description. No budget ceiling (D-129), no VAT (D-130), no estimator picker.
- After creating, the project's estimator and the CEO can edit the details and the dates ("Edit" in the project
  header). Only the CEO can change the estimator, and only while the project is in planning.
- Dates show as "12 Jan 2027 – 3 Mar 2027", "Starts …", "Ends …" or "No dates yet".
- RPCs `create_project(name, location, client, description, start, end)` (estimator only) and
  `update_project(…, start, end, estimate_engineer_id)` (CEO or the project's estimator). Migration
  `20261210000001_owner_revisions.sql`; `projects.start_date` and `end_date` are now nullable.

### D-129 — No budget ceiling

- Owner, 2026-12-10: remove the budget ceiling everywhere: project form, project header, overview, project
  table, estimator cards, estimate editor, approve dialog, CEO decision list and cost tracking. No "above the
  ceiling" warnings. Replaces D-082 point 4 and Q-11.
- `projects.budget_ceiling` stays (old values kept, nothing financial is dropped) but is nullable and unused.
- Cost tracking and dashboard health compare spending with the approved estimate's cost budget only; before
  approval there is no budget to compare with. The CEO's estimate row now flags the margin % instead of the share
  of the ceiling.

### D-130 — VAT is chosen per estimate, in "Edit pricing"

- Owner, 2026-12-10: VAT leaves the project form. The estimator picks VAT exclusive / VAT inclusive / No VAT and
  the rate in the estimate's "Edit pricing" dialog. Default: exclusive, 12%. It saves with the estimate.
- `estimates.vat_mode` and `vat_rate` (new); existing estimates copied their project's setting. The quotation PDF,
  contract price, approve dialog, cost tracking and dashboards read the estimate's own VAT.
  `projects.vat_mode`/`vat_rate` stay but are no longer used. Replaces D-018 for construction projects.
- The 2% VAT indirect line of the DE tab (D-068) is unchanged.

### D-131 — The CEO can edit a submitted estimate

- Owner, 2026-12-10: on an estimate waiting for review, the CEO has "Edit estimate" next to Approve and Return.
  It opens the same editor the estimator uses (BOQ items, Add material, Edit line, quantities, unit costs,
  pricing and VAT); changes save as they go. The estimate stays submitted; "Done editing" goes back to the
  review with the new totals, then the CEO approves or returns it as before.
- The estimator still has to withdraw an estimate to change it while it is with the CEO.
- Site engineers cannot change an estimate (unchanged: only the project's estimator saves drafts, and only the CEO
  edits a submitted one). A legacy `engineer` account counts as an estimator; give site staff the
  `site_engineer` role.
- `save_estimate` accepts the CEO for a submitted estimate of a planning project, keeps it submitted and audits
  `estimate_edited_by_ceo` with the total before and after.

### D-132 — Only the site engineer posts progress

- Owner, 2026-12-10: progress updates are posted, edited and voided only by the project's site engineer, not by
  the estimator. Replaces the progress part of D-054. `require_site_engineer` checks the site engineer only.

### D-133 — Material formulas, per estimator

- Owner, 2026-12-10: each estimator keeps their own formula per catalog material, with inputs they name
  themselves (e.g. `area, waste` → `ceil(area / (0.6 * 0.6) * (1 + waste / 100))`). Only its owner sees it.
  The CEO can keep formulas too, for editing estimates.
- A formula runs only when asked: in "Add material" (after picking a catalog item) and in "Edit line", a link
  "Use formula" (or "Add a formula for this material") opens the inputs; "Use this quantity" fills the quantity,
  rounded to 0.01. Edit and delete from the same panel.
- Language: numbers, the inputs, + − * / ^, brackets, and ceil, floor, round(x[, digits]), min, max, abs, sqrt.
  Parsed in `lib/formula.ts` (no eval); checked again in the save action.
- Table `material_formulas` (owner, catalog item, inputs, expression, version; one per owner and item; RLS: owner
  only). RPCs `save_material_formula`, `delete_material_formula`. A formula is a working aid, not a financial
  record, so its owner may delete it.
- "Area" fields on catalog items were dropped in favour of formulas.

### D-134 — Detailed estimate PDF

- Owner, 2026-12-10: "Detailed PDF" next to "BOQ PDF" on an estimate, and in the "Generate PDF" dialog. Same
  letterhead as the quotation; for each BOQ item, the DE tab's layout: A. Material cost, B. Labor, C. Equipment
  (D. Other) lines with location, quantity, unit, unit cost and amount, the subtotals, total direct cost, each
  indirect line (CP, OCM, VAT when on, else "-"), total indirect cost and total cost of the item; then total direct
  cost, total indirect cost, total project cost, discount, VAT included (inclusive) and the grand total.
- Route `/projects/[projectId]/estimate-pdf?estimate=<id>&detailed=1` (CEO and estimators, through RLS).

### D-135 — Document uploads go straight to Storage

- Owner, 2026-12-10: uploads were slow and sometimes ended on "This page couldn't load · Reload": the whole file
  (up to 10 MB) went through a server action. Now: the action checks the type, size and access and returns a
  one-time signed upload link; the browser sends the file straight to Storage; a second action reads the size and
  type Storage recorded and calls `record_project_document` (removing the file if that fails). Failures show a
  message instead of the error page. Same limits: PDF, Word, Excel, PNG, JPEG, 10 MB.
- Not changed: "Add material" already adds an item that is not in the catalog ("Add … as a new item", D-057).

### D-136 — Formulas on the Cost Catalog page

- Owner, 2026-12-10: each catalog item has "Add formula" (or "Formula" when you have one) next to Edit. It opens
  the same panel as in an estimate (D-133): write, edit or delete your formula, and fill in the inputs to try it.
  Inputs are any names you choose (up to 12), not only area. Only you see your formulas.

### D-137 — Common formulas to start from

- Owner, 2026-12-10: when writing a formula, "Start from a common formula" lists 23 ready formulas (tiles by area
  and tile size, tile boxes, adhesive, grout, paint, skim coat, waterproofing, CHB from wall area, concrete volume,
  cement, sand and gravel, mortar, rebar pieces and bars, pieces by run (furring, studs, pipes), boards, roofing
  sheets, lumber board feet, man-days, man-days from output, equipment days, area, quantity × factor). Ones whose
  keywords match the item's name are listed first as "Suggested for this item".
- Picking one fills the inputs and the formula; the estimator can change anything before saving. Factors that
  vary by standard (bags per cu.m, coverage per bag or gallon) are inputs, not fixed numbers.
- List: `features/estimates/utils/formulaTemplates.ts`. Nothing is stored for the templates themselves.

### D-138 — Add material shortcut on Windows

- Owner, 2026-12-10: the "Add material" button shows "Ctrl+K" on Windows (and other non-Apple computers) and
  "⌘K" on a Mac; both keys open it. Ctrl/⌘+Shift+K and Ctrl+Alt+K (AltGr) do not. The hint is hidden on phones.

### D-139 — PDF buttons and files say BOQ or DE

- Owner, 2026-12-10: the estimate's PDF buttons should name which PDF they give, and the preview should have a
  specific name.
- Generate quotation dialog footer, two rows (DE, then BOQ): previews on the left as white outline buttons
  (**Preview DE PDF**, **Preview BOQ PDF**), downloads on the right in teal (**Download DE PDF**, **Download BOQ PDF**). No Close button (the X closes it); outline buttons use the light border token. Estimate tab heading (CEO and estimators), on one line: "BOQ PDF  Preview · Download   DE PDF  Preview · Download"
  (screen readers hear "Preview BOQ PDF" etc.). The dialog's outline buttons stay white with a teal
  hover, since the grey footer hid the default grey hover.
- Files are named "BOQ - <project>.pdf" and "DE - <project>.pdf", and each PDF's title is the same and set to
  show in the window title bar, so the browser tab of a preview reads "BOQ - <project>" instead of "estimate-pdf".

### D-140 — Removing a project document deletes its file (refines D-013)

- Owner, 2026-12-10: a removed document should also be deleted from Supabase Storage.
- `removeDocumentAction` reads the document's storage path (RLS read), calls `remove_project_document` (which still
  checks uploader-or-CEO and writes the audit row), then deletes the file from the `project-documents` bucket.
  The row stays, marked removed, as the history; only the file is gone. The confirm dialog says so.
  The list button and the dialog say **Delete** (red), not Remove.
- Files of documents removed before this change: `npm run documents:purge-removed` lists them, `-- --yes` deletes them.
- Project documents are not financial records, so this does not touch the never-hard-delete rule; PO files, receipts
  and expense proofs are unchanged.

### D-141 — Sidebar fits a laptop screen without scrolling

- Owner, 2026-12-10: the sidebar should not scroll, for the CEO or any role.
- Desktop sidebar made more compact: menu rows 40px → 36px tall, 8px instead of 12px around group dividers, and
  **Sign out** is a labelled menu row right under Settings (owner: no icon-only button). The account area at the
  bottom shows only initials, name and role. The logo area keeps 20px of padding plus 8px before MAIN, so the menu
  doesn't crowd the logo.
- The CEO has the longest menu (9 links + Settings); it now fits from 680px of window height (checked at 650, 680,
  700 and 768). On a shorter window the menu still scrolls as a fallback. The phone drawer is unchanged.

### D-139 — Estimator tutorial: a guided tour on a practice project

- Owner, 2026-12-10: estimators get "Tutorial" in the sidebar (`/tutorial`, registered in `routeAccess`). Other roles
  get theirs later. Nothing starts by itself; the tour runs only from that page. English.
- The page lists four lessons (1. Create a project, 2. Build the estimate, 3. Formulas and pricing, 4. PDFs and
  submitting), shows which ones this browser finished, the estimator's practice project with "Start over", and a
  table mapping the VACK Excel (DE and BOQ sheets) to the app.
- Each lesson is a guided tour over the real screens: the page dims around the button for the step, with a card
  saying what to do and, on every step, "In the Excel: …" (e.g. DE sheet rows E/F/G for Edit pricing). Steps inside
  dialogs show their card inside the dialog. Steps move on with Next, or by themselves when the button is clicked
  or the next dialog opens; Back, Skip and Exit are always there. "Take me there" when a step is on another page.
  Progress is kept in the browser (`probuild.tour`); steps are in `features/tutorial/utils/tourSteps.ts`.
- Lesson 1 creates a practice project, built step by step with VACK values (e.g. IV Flooring works, 834.2 sqm).
  `projects.is_practice`: only its estimator can read it (`can_read_project`), so it never reaches the CEO,
  Accounting, dashboards, decision lists, cost tracking or totals. It shows a "Practice" badge and is left out of
  "Your move" and the counts on My estimates.
- Submitting a practice estimate pretends: the CEO is not notified and cannot see it. "Pretend the CEO returned it"
  (`practice_return_estimate`) returns it with a sample reason and a notification, to practise fixing and
  resubmitting. A practice project cannot be activated or its estimate approved (triggers).
- "Start over" archives the estimator's practice projects (`restart_practice`; nothing is deleted) and lesson 1
  makes a new one. Migration `20261210000002_practice_projects.sql`.

### D-140 — The estimator can delete (erase) a project they created

- Owner, 2026-12-10: the estimator who created a project can delete it at any stage, including test or demo
  projects, running projects and practice projects. "Delete" in the project header.
- Deleting ERASES the project and everything in it: estimates (BOQ items, lines, files), purchase requests and
  photos, orders, POs, deliveries, supplier payments, Accounting's expenses (and their allocations), progress
  updates, documents, notifications and their stored files. Owner's decision: this replaces "never hard-delete
  financial records" for this one action. Accounting's totals change when payments or expenses are erased.
- Safeguards: the dialog lists what will be erased (with payment and expense totals) and the estimator types the
  exact project name. One `project_erased` audit row records who, when and what. Overtime requests are kept and
  only unlinked from the project (they belong to the workers). Older audit rows stay.
- RPCs `project_erase_summary`, `erase_project` (creator only); the action then removes the files. Migration
  `20261210000003_erase_projects_and_notes.sql`.

### D-141 — A notepad per material replaces formulas

- Owner, 2026-12-10: the cost estimator wants his own notepad to write his solving and save it. Formulas (D-133),
  the catalog Formula button (D-136) and the common formulas (D-137) are removed; existing formulas were copied into
  the notepads.
- One notepad per catalog material, per person; only its owner sees it. Opened from the Cost Catalog ("Notepad" on
  each item), from Add material after picking an item, and from Edit line ("Notepad for this material" / "Open your
  notepad").
- Free text, saved with "Save notepad" (or Ctrl+S / ⌘S). Each line that is a calculation shows its answer on the
  right: `floor area = 834.2` names a value, `tiles = floor_area / (0.6 x 0.6) * 105%` shows 2,433.08. Understands
  + − * / ^ ( ), ceil/floor/round/min/max/abs/sqrt, 60x60, 5% and 1,039.26; `//` starts a comment; other lines are
  plain notes. The answer is not copied into the quantity: the estimator types the quantity they settle on.
- Table `material_notes`, RPC `save_material_note`; calculator in `lib/notepad.ts`. Tutorial lesson 3 now teaches the
  notepad.

### D-142 — The notepad reads the estimator's own way of writing

- Owner, 2026-12-10: the estimator writes `Length*Width = area` and `area*12.5= number of chb quantities`. The
  notepad now names a value with the name on either side of `=`, accepts names with spaces and any letter case, and
  works out lines in any order. A calculation that still lacks a value shows what it needs in grey ("needs length,
  width") until a line like `Length = 6` gives it. A word on its own is a note, unless it is a name (then it shows the
  value).

### D-143 — Step recipes in the notepad ("by step")

- Owner, 2026-12-10: the estimator solves by steps. In his notepad he writes a recipe once per material:
  `Step 1: Length = ?`, `Step 2: Width = ?`, `Step 3: Length*Width = area`, `Step 4: area*12.5 = number of chb`…
  A `?` marks a value he types each time. Without "Step n:" labels, every `?` line and calculation counts as a step.
- "Run steps" (shown when the notepad has steps) puts every `?` value as a box on one screen; the steps below fill
  in as he types, each with its working (`6 × 3 = 18`, `18 × 12.5 = 225`), or what it still needs.
- In Add material and Edit line, "Use … as quantity" puts the last step's answer (rounded to 0.01) into the quantity;
  he can still change it. On the Cost Catalog page it only shows the answer. Replaces the "answer is not copied" part
  of D-141. The free notes that calculate stay; the recipe lives in the same notepad and saves with it.

### D-144 — A step builder, so nobody has to learn typing rules

- Owner, 2026-12-10: writing steps as text (D-143) is hard to use. The notepad now has three tabs:
  **Steps** (the builder, default when there are no steps yet), **Run steps** (default once there are) and
  **Free notes** (the text notepad that calculates, D-141/D-142).
- The builder: "+ Ask for a value" (what you measure, e.g. Length, and its unit, e.g. m) and "+ Calculate" (the name of
  the answer, e.g. area, and the calculation, built by clicking chips of the earlier steps' names and × ÷ + − ( ) %;
  numbers are typed). Steps move up and down or are deleted. Each step says in plain words whether it works ("Works out
  area") or what to fix ("“lenght” is not an earlier step. Click a name below instead of typing it.").
- The builder writes the steps into the notepad as "Step n:" lines (`Step 1: Length = ? // m`, `Step 3: Length × Width =
  area`), so Run steps and the free notes read the same thing; free notes stay where they are. Run steps shows the units.

### D-145 — Formulas drawn like on paper

- Owner, 2026-12-10: the notepad draws each "Calculate" step as written math: divisions as stacked fractions, × and −
  signs, powers as superscripts, percentages, the estimator's own names (Length, number of chb) and plain words for
  functions (round up, round down). In the Steps tab it shows under each working step; in Run steps each calculation
  shows three lines: the formula, the same with this job's numbers put in, and the answer
  (area = Length × Width / = 6 × 3 / = 18).
- `%` is now part of the calculator itself (5% = 0.05, waste% = waste ÷ 100). `FormulaView` draws from the parsed formula
  (`parseFormula` in `lib/formula.ts`).

### D-146 — Sketch by hand in the notepad

- Owner, 2026-12-10: the estimator wants to draw or sketch his solving, not only type it. Each material notepad has a
  fourth tab, **Sketch**: a page with light grid lines to draw on with a mouse, a finger or a pen (touch and stylus
  work). Pen in black, blue or red, thin or thick; eraser; undo, redo and clear. Saved with the notes by "Save notepad"
  (Ctrl+S / ⌘S); only its owner sees it.
- Stored as strokes (JSON) in `material_notes.sketch` (at most about 700 KB), so it redraws sharp at any screen size and
  needs no file storage. Migration `20261210000004_material_sketch.sql`; `save_material_note` takes the sketch.

### D-147 — Tutorial and notepad sketch removed

- Owner, 2026-12-10: remove the estimator tutorial (D-139: Tutorial page and sidebar entry, guided tour, practice
  projects, "Pretend the CEO returned it") and the notepad's Sketch tab (D-146). D-139 and D-146 no longer apply.
- Migration `20261210000005_remove_tutorial_and_sketch.sql` undoes `…0002_practice_projects` and `…0004_material_sketch`:
  practice projects (tutorial test data, never active) are erased with their estimates and notifications; `is_practice`,
  the practice functions and triggers, and `material_notes.sketch` are dropped; `can_read_project`, `create_project`,
  `on_estimate_change` and `save_material_note` are back to their earlier versions. The notepad keeps Steps, Run steps
  and Free notes.

### D-148 — Detailed PDF in the estimator's own plain DE layout

- Owner, 2026-12-10: the estimator wants the Detailed PDF to look like his VACK DE sheet printout, plain and clean.
  Replaces the D-134 layout: no logo or letterhead and no table borders; one page per BOQ item (a long item continues on
  the next page, marked "continued", with Prepared by / Approved on every page).
- Each page: PROJECT, LOCATION, OWNER (bold), DATE; "DETAILED COST ESTIMATES"; the item block (Item no., Description,
  Quantity, Unit, Unit Cost = total ÷ quantity, Total Cost); columns DESCRIPTION · UNIT · QUANTITY · UNIT COST · AMOUNT;
  A. MATERIAL COST, B. LABOR and C. EQUIPMENT always shown (D. OTHER COSTS when used), lines in capitals under bold
  location headings, "-" for zero amounts, "Sub-total ₱"; TOTAL DIRECT COST= (A+B+C), the indirect lines (10% CP,
  10% OCM, 2% VAT, "-" when off) in the unit cost column, TOTAL INDIRECT COST= (E+F+G), TOTAL COST ITEM (DIRECT +
  INDIRECT COST), the blue "TOTAL COST OF ITEM (n)" bar with the real item number, then Prepared by (name, job title,
  company) / Approved (Owner/Authorized Representative). No project summary page, as in the Excel.

### D-149 — Ready step recipes from the estimating reference

- Owner, 2026-12-10: the estimators (both accounts, and any added later) get ready recipes in the notepad's Steps tab,
  following the method of Fajardo's *Simplified Construction Estimate* (measure → area or volume → × factor → +
  allowance). "Start from a ready formula" (called "recipe" in the code) lists 25 formulas, those matching the material's name first; picking one fills
  the steps (asks before replacing existing steps), and every step can be changed.
- Recipes: concrete volume, cement / sand / gravel for concrete; CHB pieces (12.5 per sqm, less openings, + breakage),
  cement and sand for CHB mortar, cell filler; cement and sand for plastering; rebar for slabs or walls, main bars of
  members, stirrups or ties, tie wire; tiles (size in cm + breakage), tile paste or adhesive, grout, paint,
  waterproofing; plywood forms for beams, lumber board feet, roofing sheets, fill; man-days and man-days from output.
- Table factors (bags of cement per cu.m for a mix class, sand per sqm of wall, coverage, …) are "Ask for a value" steps:
  each estimator types the factor from his reference or company standard. The book's tables are not copied into the
  app. Checked against the book's worked examples (plaster 23.04 → 24 bags, 375 tiles, 750 CHB).
- Small numbers now show up to 4 decimals in the working (0.016 m), so the working matches the paper.
- List: `features/estimates/utils/stepRecipes.ts`.

### D-150 — Print the BOQ in a client's own Excel format (saved formats)

- Owner, 2026-12-11: clients send RFQs in their own BOQ layout (first case: Limketkai "Aklatan"). Estimators keep
  building the BOQ in Probuild; a client's file is only the **layout to print in**.
- **Generate PDF** opens on a format chooser (Back to formats at the top of every step):
  - **Prodisenyo format**: exclusions and terms, then BOQ / DE PDF (preview and download).
  - **Saved client formats** (e.g. "Limketkai"), each with a delete button (asks Delete / Keep). Picking one shows
    the "Label: value" lines above its table (Subject, Location, Area, Project Completion), filled from the project
    where the label says what it is (Location, Project, Owner/Client) and editable for this estimate, then
    Preview PDF, Download PDF, Download Excel.
  - **Upload new format**: the client's .xlsx (≤ 10 MB), a name, and a check of what Probuild found (columns can be
    changed). Saved formats are shared by all estimators and offered for every estimate.
- Exports keep the client's top rows (logo, title, notes), look and signature rows; their item list is replaced by our
  BOQ items (selling price = direct + CP + OCM, look of their priced rows) with each item's lines under it (I.a…,
  qty and unit only); their summary is replaced by our total, discount, VAT and grand total in their style; the name
  under "Prepared by" becomes the estimate's estimator and title. The PDF is drawn from that workbook with its fills,
  borders, fonts, number formats and logo. Drafts are marked in the file name only (D-075). Exclusions and terms
  are only printed on the Prodisenyo format.
- Migration `20261211000001_client_boq_import.sql`: table `client_formats`, RPCs `save_client_format`,
  `delete_client_format` (also removes what earlier versions of that file created).

### D-151 — "Add material" opens on category boxes

- Owner, 2026-12-11: after the type (All · A. Material · B. Labor · C. Equipment), the picker shows **category boxes**
  (icon, name, number of items): Used in this estimate, Suggested for the BOQ item, then the catalog's work types
  (Flooring works, Ceiling works, Finishing works…). Clicking a box lists its items, with "‹ All categories" to go
  back. Typing searches inside the open category, or everywhere when none is open. Each item shows a coloured icon
  for its type (material, labor, equipment).

## Pending proposals (Claude → owner)

- **P-1** Estimate structure, Excel upload, markup and VAT — see chat 2026-11-23.
- **P-2** Partial purchases and follow-ups.
- **P-3** Date display format; what "compare" covers in cost tracking.

## Open questions (waiting for a decision)

Each has a recommendation. When decided, move it into a D-entry above and
update the spec.

| # | Question | Old behavior | Recommendation |
| --- | --- | --- | --- |
| Q-1 | Project lifecycle after `active` | `on_hold`/`completed`/`archived` exist but no UI reaches them; the unwired action allows any jump (even back to `planning`). Closure-submission table unused. | Define: `active ⇄ on_hold` (CEO); `active → completed` via SE closure submission → CEO approve/return; `completed → archived` (CEO). No return to `planning`. |
| Q-2 | How RPCs identify the actor | RPCs take `p_actor` as a parameter; several are not revoked from `public`, so a logged-in user could call them with someone else's id. PO transition rules are only in TypeScript. | Call RPCs with the user's session client; RPC uses `auth.uid()`; all transition rules enforced inside the RPC. |
| Q-3 | Estimate total source | Draft save stores the client-sent total, not the sum of lines. | Always compute from stored line totals server-side. |
| Q-4 | Deleting estimates and other records | CEO can hard-delete any estimate, even the approved baseline. Progress updates, documents, budget items deleted; Reset Data wipes everything. | Drafts may be deleted; submitted/approved/rejected are voided. Decide whether progress updates and documents are "financial" (recommend void for both). Reset Data limited to non-production or removed. |
| Q-5 | Estimate rejection reason | Optional (required for material rejection and BOQ return). | Required. Consider renaming `rejected` to `returned` for consistency. |
| Q-6 | Replacing an approved estimate | Old one stays `approved`; two "approved" estimates can exist. | Add status `superseded`; only one `approved` per project (unique index). |
| Q-7 | Project progress % | Portfolio % comes from the retired weighted worksheet; progress updates are separate. | Use the latest progress update's `overall_percent`. Drop the worksheet. |
| Q-8 | Actual cost accounting | Received PO is counted twice in cost tracking (material row + auto expense). Receiving overwrites the budget line's `actual_spent` instead of adding, so several POs on one planned line lose cost. | One source of actuals: receipts (materials) + approved manual expenses. Budget line actual = sum of its receipts. |
| Q-9 | BOQ/BOM role in the lifecycle | Display only; not checked against estimate, not required for activation, allowed in any project status. | Decide: required before activation? compared to estimate total? Allowed statuses (recommend `planning`, `active`). |
| Q-10 | Standalone Budget Tracker | Old free-form budget projects; RLS lets payroll manager and engineers write. Route now redirects. | Drop it. Budget lines come only from the approved estimate and unplanned requests. |
| Q-11 | (Decided: D-129, no ceiling) Budget ceiling vs estimate | No check that the estimate fits the ceiling. Cost tracking compares to the ceiling, not the baseline. | Show both; warn (or block?) when estimate > ceiling. Cost tracking shows ceiling, baseline, committed, actual. |
| Q-12 | Who maintains the cost catalog | Any engineer creates/edits/archives prices; no review. | Decide: engineers propose, CEO (or purchaser) maintains prices? |
| Q-13 | Material request lifecycle gaps | Rejecting a `purchasing` request leaves its PO alive; cancelling a PO leaves the request `purchasing`; `approved`/`ordered`/`cancelled` never used; engineer cannot edit or cancel. | Sync statuses in the RPCs; let SE cancel while `submitted`; drop unused statuses or wire them (e.g. `ordered` when PO ordered). |
| Q-14 | CEO action on submitted PO | CEO can only approve, not reject/return. | Add `returned` (with reason) → back to purchaser as `draft`. |
| Q-15 | Delivery confirmation | Purchaser marks received alone; `delivery_verifications` unused; two conflicting delivery-status constraints. | SE verifies delivery (qty, condition) before `received`; partial/damaged deliveries handled. One delivery-status enum. |
| Q-16 | Manual project expenses | Table and statuses exist; no way to create or review them. | Decide if in scope: SE/purchaser submit expense with receipt → CEO approve/reject. |
| Q-17 | Project tasks | Table exists; pages use mock data. | Out of scope for now, or spec it. |
| Q-18 | Who may upload documents | Only SE; CEO cannot (e.g. contracts, permits). | Allow CEO and EE too. |
| Q-19 | Activity log source | Built in the browser from four tables; misses approvals, POs, BOQ, activation; actor always shown as SE. | Build from `audit_logs` written by every RPC. |
| Q-20 | Notifications | `workflow_notifications` has RLS on but no policies. | Recipient can read/mark own rows; written only by RPCs. |
| Q-21 | Purchaser assignment | Approved requests go to the oldest active purchaser automatically. | Keep auto-assign, or let CEO pick / purchasers claim from a queue? |
| Q-22 | User management and reset | README says CEO manages users and resets data; code allows admin only. | Admin only. |
| Q-23 | Draft estimate rights | Saving a draft allows EE or SE; submitting requires EE. | EE only. |
| Q-24 | Quantity precision | `numeric(14,2)` for construction; GMEA uses 4 decimals. | `numeric(14,4)` for quantities, money stays 2 decimals. |
| Q-25 | Route names | Old routes are mixed (`/overview` for engineer dashboard, `/purchasing-approvals` for purchaser work, dead redirects). | Keep old names for familiarity, or clean up now (e.g. `/dashboard` for every role with role-specific content)? |

### D-152 — Public plan takeoff demo at /demo/takeoff

- **Decision:** A public demo of plan takeoff (Bluebeam-style highlight and measure) lives at `/demo/takeoff`,
  open without sign-in (`OPEN_PATHS` includes `/demo`). The tool is a static page in `public/demo/takeoff/`
  shown full-screen by `app/demo/takeoff/page.tsx`.
- **Why:** to show clients and the team how estimators would measure on plans before building the real feature.
- **How it works:** everything runs in the visitor's browser. Highlights are saved in that browser's
  localStorage only. "Open your PDF" turns each page into an image in the browser with pdf.js
  (bundled in `public/demo/takeoff/pdfjs/`, v3.11.174, Apache-2.0); the PDF is never uploaded.
  No Supabase reads, writes or storage.
- **Sample plan:** 12 sheets of the LayDerm clinic set, rendered at 150 dpi (3.8 MB instead of the 46 MB PDF).
  Get the client's and architect's permission before the site is public, or replace `s/` with a sample set.
- **Real feature later:** the same approach (convert pages in the browser, store one image per sheet, load
  one sheet at a time) keeps plan storage small in Supabase.

### D-153 — ProPlan (beta) in the estimator sidebar

- **Name:** **ProPlan** (plan takeoff); the route stays `/takeoff`.
- **Decision:** The CEO, estimators, site engineers (and legacy engineers) get **ProPlan** in the sidebar's Main group,
  after Projects, with a "Beta" tag. `/takeoff` opens the D-152 tool full screen over the app (sidebar hidden).
  Esc first cancels a drawing or selection; the next Esc, or the tool's Exit button, goes back to the previous page
  (Projects if there is none). The browser's own full screen still needs F11 / Ctrl+Cmd+F: pages can't enter it on their own.
- **Beta tag:** route rules can set `nav.beta`; the sidebar shows a small tag next to the label.
- **Design:** the tool uses ProBuild's own look (Inter and Montserrat, teal primary, white cards on #f5f7f8,
  #dbe3e6 borders, segmented tool groups). Opened from the app (`?app=1`) it shows an Exit button.
- **Limits while in beta:** nothing is saved to the database. Highlights stay in the browser, and BOQ items
  and prices are samples, not the project's estimate. Linking takeoff totals to estimate lines is the next step.
- **Opening and leaving:** like a film cut. Opening fades to black (380 ms), holds on "ProPlan · Beta" while
  the tool loads, then fades up on it (700 ms). Leaving fades to black with "Back to ProBuild", goes back, then fades up on the page
  (`features/takeoff/utils/curtain.ts`, a body-level node so it survives the route change). Inside the tool,
  highlights draw on, counts pop, sheets cross-fade, Fit/zoom glide and totals count up. No motion with
  reduced-motion settings. A beta intro explains the limits (sample prices, browser-only saving, PDF not uploaded,
  Esc to leave) each time it opens, until the estimator ticks "Don't show this again" (saved in that browser).
- **Markup and review tools (Bluebeam-style):** Room (named room outlines with area and perimeter), revision Cloud,
  Callout (arrow + text), Stamps (Approved, Checked, For review, Revise, Void), and a Legend drawn on the sheet that
  lists this sheet's quantities (drag it with Select). Right panel: Properties for the selected markup (BOQ item,
  name/label/text, color, opacity, line width), Status (Open / Checked / Revise) and Comments per markup, a Markups
  list filtered by status, a Rooms schedule, a Summary by sheet, and a Tool chest of saved tools. All still saved
  in the browser only.
- **Guided tour:** the welcome card offers "Show me how": a 9-step spotlight tour (sheets, BOQ items, measuring
  tools, drawing on the plan, scale, markup tools, panels, totals, help). Arrow keys or Next/Back move through it,
  Esc skips it, and the ? button in the toolbar replays it.
