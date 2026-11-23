# Roles and route access

> **V2 status:** the routes actually registered in V2 live in
> `lib/auth/routeAccess.ts` (landing pages listed in `decisions.md` D-015).
> The sections below document the **old system** for reference.

Source: old `lib/supabase/middleware.ts`, `proxy.ts`, `lib/auth.ts`,
`features/navigation/utils/dashboardNavigationItems.ts`, and page guards.
Route names below are the old ones. They carry over unless a decision renames them.

Postgres enum `app_role`: `admin`, `ceo`, `payroll_manager`, `engineer`,
`purchaser`, `gmea`, `employee`. A profile has exactly one role and an
`is_active` flag. An inactive or missing profile is signed out and returned to
`/auth/login` with an error.

Every role may also open `/settings` (profile, password, avatar).

## Summary

| Role | Landing page | In scope today |
| --- | --- | --- |
| admin | `/add-user` | User management (projects: none) |
| ceo | `/dashboard` | Yes — approver for the whole project lifecycle |
| payroll_manager | `/payroll-workspace` | No (payroll is in `later.md`) |
| engineer | `/overview` | Yes — estimates, BOQ/BOM, materials, progress, documents |
| purchaser | `/purchaser-dashboard` | Yes — purchase orders and delivery |
| gmea | `/gmea-dashboard` | No (GMEA is in `later.md`) |
| employee | `/home` | No (overtime requests only) |

Logged-in users who open `/auth/login` are sent to their landing page.
Opening a route the role may not use redirects to that role's landing page.

## admin

- Landing: `/add-user`
- Allowed: `/add-user`, `/reset-data`, `/settings`
- Does: create users, set role, activate/deactivate accounts, reset workspace data.
- Note: the old README says the CEO manages users and resets data. The code allows
  only admin. See decisions (open question).

## ceo

- Landing: `/dashboard`
- Allowed (project scope): `/dashboard`, `/projects`, `/projects/[projectId]`,
  `/purchase-log`, `/settings`
- Allowed (other modules): `/payroll-approvals`, `/payroll-reports`,
  `/payroll-analytics`, `/payroll-change`, `/overtime-approvals`,
  `/attendance-analytics`, all `/gmea-*` routes (read-only)
- Legacy redirects: `/estimate-reviews`, `/estimate-approvals`,
  `/material-approvals`, `/budget-tracker` → `/projects?section=…` (the
  `section` parameter is ignored, so they just open `/projects`).
- Does: create projects, assign the estimate engineer, review/edit/approve/reject
  estimates, activate projects and assign the site engineer, review BOQ/BOM,
  approve/reject material requests, approve purchase orders, view cost tracking.

## payroll_manager

- Landing: `/payroll-workspace`
- Allowed: `/payroll-workspace`, `/home`, `/upload-attendance`,
  `/review-attendance`, `/generate-payroll`, `/attendance-analytics`,
  `/request-overtime`, `/settings`
- Extra rule: `/review-attendance` and `/generate-payroll` require at least one
  attendance import by this user; otherwise redirect to
  `/upload-attendance?required=documents`.
- No project access.

## engineer

- Landing: `/overview`
- Allowed: `/overview`, `/projects`, `/projects/[projectId]`, `/cost-estimator`,
  `/request-material`, `/request-overtime`, `/settings`
- Sees only projects where they are the **estimate engineer** (while the project
  is `planning`) or the **site engineer** (after activation). A planning project
  opens `/cost-estimator?projectId=…` instead of the workspace.
- Two assignments per project:
  - **Estimate engineer** (`assigned_estimate_engineer_id`): builds and submits
    the cost estimate while the project is `planning`.
  - **Site engineer** (`assigned_engineer_id`): set by the CEO on activation;
    submits material requests, progress updates, documents.
  - Either may submit BOQ/BOM.

## purchaser

- Landing: `/purchaser-dashboard`
- Allowed: `/purchaser-dashboard`, `/purchasing-approvals`, `/purchase-log`, `/settings`
- Sees purchase orders assigned to them or unassigned.
- Does: add supplier, quotation reference and price; submit for CEO approval;
  mark ordered, delivery status, received (with receipt file); cancel.

## gmea

- Landing: `/gmea-dashboard`
- Allowed: `/gmea-dashboard`, `/gmea-projects/**`, `/gmea-rentals/**`,
  `/gmea-operation-expenses`, `/gmea-overview/**` (legacy redirect), `/settings`
- Separate company workspace; no access to construction projects.

## employee

- Landing: `/home`
- Allowed: `/home`, `/request-overtime`, `/settings`

## Old-system access problems (to fix in the new route config)

- `/material-approvals` is protected in middleware but missing from the `proxy.ts`
  matcher, so middleware never runs on it.
- `/payroll-dashboard` is protected but no role's allowlist includes it, so it
  is unreachable.
- `/home` page guard allows CEO and engineer, but their middleware allowlists
  exclude it.
- `/purchase-log` is allowed for CEO and purchaser but appears in neither sidebar.
- Route rules were spread across three places (matcher, prefix lists, page
  guards). In V2 they come from one config (see `CLAUDE.md`).
