# Modular Architecture: Modules & Role Dependency Matrix

This document defines which CRM roles belong to each pluggable module and how roles behave when a module is disabled or removed (Odoo / Salesforce-style modular licensing).

---

## 1. Module → Role Mapping

| Module | Always On? | Exclusive Roles (Deactivate When Module Is Removed) | Shared Roles (Keep Active) |
|---|---|---|---|
| **Core CRM & Sales** (`leads`, `opportunities`, `quotes`, `accounts`, `contacts`, `pipeline`) | Yes | — | `admin`, `director`, `manager`, `senior_ae`, `sales_rep` |
| **Site Inspections** (`/site-inspections`, `/inspector/mobile`, lead gate) | No (pluggable) | **`site_manager`** (Field Inspector), **`hse_officer`** *(only if no other HSE/field module is active)* | `admin`, `director`, `ops_manager` *(if Field Service is still on)*, `manager`, `senior_ae`, `sales_rep` |
| **Field Service & Work Orders** (`/work-orders`, `/master-data/technicians`) | No (pluggable) | **`technician`** | `admin`, `director`, `ops_manager` *(if Site Inspections is still on)*, `manager` |
| **Operations / Shared Dispatch** | Derived | **`ops_manager`** *(deactivate only when BOTH **Site Inspections** AND **Field Service** are removed)* | `admin`, `director` |
| **Campaigns & Marketing** (`/campaigns`) | No (pluggable) | *(none exclusive yet — optional future `marketing_manager`)* | `admin`, `director`, `manager`, `senior_ae`, `sales_rep` |

---

## 2. Deactivation Rules When a Module Is Removed / Disabled

1. **Roles become inactive, never hard-deleted** — Existing users keep their historical audit logs (`reviewedById`, `assignedToId`, work order history), but their exclusive role:
   - Is hidden from **Create User / Change Role** dropdowns.
   - Cannot log in (or is blocked with *"This module is disabled for your organization"*), unless the user has another active role.
   - Is excluded from **assignment/routing engines** and **notification alerts**.
2. **Approval gates fail-open cleanly (no deadlocked deals)** —
   - Removing **Site Inspections** automatically disables the Lead Qualification Gate (`SITE_INSPECTION_GATE=off` behavior), hides Site Inspection tabs/nav/cards, and stops `SiteInspectionScanner`.
   - Removing **Field Service** hides `/work-orders` and `/master-data/technicians` and stops `WorkOrderNotificationScheduler`.
3. **Re-enabling restores everything** — Turning a module back on re-activates its roles and restores existing user links, historical records, and navigation without needing data migration.
4. **Shared-role reference counting** — `ops_manager` stays active as long as **at least one** of `{site_inspections, field_service}` is enabled. `admin`, `director`, `manager`, `senior_ae`, and `sales_rep` are Core roles and are never deactivated by removing optional modules.

---

## 3. Recommended Implementation Pattern (When Ready to Build)

1. Store enabled modules in a config/DB table (e.g. `SystemModules` / `OrganizationSettings.enabledModules`), seeded with defaults so existing setups don't break.
2. Add a single shared helper in `backend/src/constants/modules.ts` (and mirrored in `frontend/src/lib/modules.ts`):
   - `MODULE_ROLE_MAP` mapping each module key → `exclusiveRoles` + `sharedRoles`.
   - `getActiveRoles(enabledModules)` returning only currently active roles.
   - `requireModule(moduleKey)` Express middleware returning `403` / `404` when a module is disabled.
3. Plug `getActiveRoles()` into:
   - Auth login / token refresh check (reject exclusive roles of disabled modules).
   - `validateRoleAssignment()` in `backend/src/constants/roles.ts`.
   - User management role dropdown (`SalespersonTracker.tsx`).
   - `Sidebar.tsx` and `App.tsx` route guards.

---

## 4. Configurable Multi-Role & "Act As" Support

To support small teams, branch coverage, and temporary delegation without creating duplicate user accounts, roles should be configurable so **one role (or user) can also act as other roles**:

1. **Primary Role + Additional / "Act As" Roles**
   - Every user keeps a primary `role` (for reporting, default landing page, and backward compatibility).
   - Admin can configure **role-level inheritance / "can act as"** rules (e.g., `ops_manager` can also act as `hse_officer` in smaller depots) and/or **per-user extra roles** (`additionalRoles: string[]`, optional `expiresAt` for temporary coverage).
2. **Effective Roles Calculation**
   - `effectiveRoles = intersect([primaryRole, ...configuredActAsRoles, ...userAdditionalRoles], getActiveRoles(enabledModules))`
   - All backend guards (`requireInspectionApprover`, `requireWorkOrderManager`, etc.) and frontend nav/buttons check `effectiveRoles.some(...)` instead of a single `user.role`.
   - If a module is disabled, any exclusive "act as" role belonging to that module is automatically filtered out.
3. **Non-Negotiable Safety Guardrails**
   - **No self-approval**: Holding both `site_manager` and `ops_manager`/`hse_officer` still never lets a user approve an inspection they submitted.
   - **Rank ceiling**: Nobody can grant an "act as" role above their own rank (`admin` only for `admin`/Approval Policy).
   - **Full audit trail**: Every action logs both `actorUserId` and the `actingAsRole` used, so compliance audits stay clear.

