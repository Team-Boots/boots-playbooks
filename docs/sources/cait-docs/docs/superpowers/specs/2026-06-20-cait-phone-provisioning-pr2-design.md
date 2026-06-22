0# CAIT Phone Provisioning (PR 2) — Admin-Side Worker Provisioning — Design

**Date:** 2026-06-20
**Author:** Boots (with Damara)
**Status:** Design — pending review
**Branch:** `feature/phone-provisioning`
**Depends on:** PR 1 (phone SMS-OTP login, merged in #126) — reuses `src/lib/auth/phone.ts`.

---

## 1. Summary

PR 1 added a phone (SMS-OTP) sign-in door to `/login`, **invite-only** (`shouldCreateUser: false`): a phone that isn't already attached to a confirmed account is rejected. PR 2 builds the **admin side** — the manager-facing flow that creates those accounts, so a real shift worker can then log in by phone.

A manager (owner/admin) provisions a worker from `/settings/team` by entering **full name + US mobile + permission role**. The system creates the auth account (phone, pre-confirmed), attaches an `org_members` row in the manager's org, mirrors the name/phone onto `profiles`, and pins the worker's active org so they land in the right store on first login.

This is the second of the two PRs described in the PR 1 design doc (`2026-06-20-cait-phone-otp-login-design.md` §4/§6).

## 2. Goals / Non-Goals

**Goals**
- An owner/admin can provision a worker (name + phone + role) so that worker can sign in via PR 1's phone flow.
- The provisioned worker lands in the **manager's org** (their store's themed tenant), not the demo org.
- All provisioning writes go through one `SECURITY DEFINER`, owner/admin-gated, audited RPC — no direct table writes from the route.
- Service-role usage is confined to the single `auth.admin.createUser` (+ rollback `deleteUser`) call and explicitly flagged.
- Errors degrade to friendly copy — never raw Supabase/Twilio strings.
- The `/demo` flow, the email/password flow, and PR 1's login flow are unchanged.

**Non-Goals (this PR)**
- **Login-account-only** provisioning. PR 2 does NOT create or link a `team_members` (HR roster) row — the roster stays a separate manager-maintained list. (Decision D1.)
- **No new permission role.** Workers reuse the existing `owner/admin/manager/viewer` enum, default `viewer`. (Decision D2.)
- **New workers only.** Attaching a phone to an *existing* email account (e.g. an internal admin's own login) is done manually via the Supabase dashboard for now — the route does not branch on existing users. (Decision D3.)
- International (non-US) phone support — inherits PR 1's US-only `normalizeUsPhone` boundary.
- Schedule/HRIS integration, SMS notifications, bulk phone import.

## 3. Decisions (locked during brainstorming)

| # | Decision | Choice | Consequence |
|---|---|---|---|
| **D1** | What provisioning creates | **Login account only** | Migration is small: `profiles` columns + one RPC. `team_members` roster untouched. |
| **D2** | Worker permission role | **`viewer`, reuse existing roles** | No `org_members` CHECK-constraint migration; `has_role()`/RLS unchanged. |
| **D3** | Existing-user support | **New workers only** | Route calls `auth.admin.createUser`; no `updateUserById` branch. |
| **D4** | Demo-enroll trigger handling | **RPC neutralizes it** | The RPC sets `user_active_org` + deletes the auto-added demo membership. `handle_new_demo_user()` and `/demo` stay untouched. |

## 4. Verified data-model context (as of 2026-06-20, project `jssvwzirnizdzgpkuqjt`)

These were confirmed live against the DB; the plan author should not need to re-discover them.

- **`org_members`** = the login/permission layer. Columns: `id`, `org_id` (FK→organizations), `user_id` (FK→auth.users), `role` (text), `created_at`. `UNIQUE(org_id, user_id)`. `role` CHECK: `role IN ('owner','admin','manager','viewer')`.
- **`team_members`** = the HR roster (separate concept). `location_id`-scoped, columns include `name`, `avatar_url`, job-role CHECK `('crew','shift_lead','assistant_manager','general_manager')`, status `('new','active','star','at_risk')`. **Has no `user_id`** — not linked to auth. PR 2 does not touch it.
- **`profiles`** = per-user data, keyed by `user_id`. Today only: `user_id`, `preferred_language` (default `'en'`), `created_at`, `updated_at`. **No `full_name`, no `phone`** — PR 2 adds them.
- **`active_org_id()`** resolution order: (0) platform impersonation, (1) `user_active_org` pointer *if a matching membership exists*, (2) JWT `app_metadata.active_org_id` *if matching membership exists*, (3) **fallback: oldest `org_members` row** (`ORDER BY created_at ASC LIMIT 1`).
- **⚠️ `handle_new_demo_user()`** — `AFTER INSERT ON auth.users`, **ungated**, inserts `org_members(org_id='00000000-0000-4000-8000-000000000001' /* Boots Demo Holdings */, user_id=NEW.id, role='viewer') ON CONFLICT DO NOTHING`. This fires for **every** new auth user, including one created via `auth.admin.createUser`.

### Why D4 matters (the landmine)
Because the demo-enroll trigger runs at `createUser` time — *before* our RPC adds the real-org membership — the demo membership is the **oldest** `org_members` row. So `active_org_id()`'s step-3 fallback would resolve to **Boots Demo Holdings**, and the worker would land in the demo org, not their store. They would also pollute the demo org's member list/KPIs.

**Fix (D4):** the provisioning RPC (a) sets `user_active_org` for the new worker → the real org (so `active_org_id()` step-1 wins over step-3), and (b) deletes the auto-added Boots Demo Holdings membership for that user. The trigger and the `/demo` flow are left untouched.

## 5. Architecture

```
Manager (owner/admin) on /settings/team
  │ form: full name + US phone + role (default viewer)
  ▼
POST /api/org/members/provision            (Zod-validated; standard CAIT route shape)
  1. supabase.auth.getUser()  → 401 if not authed
  2. normalizeUsPhone(raw)    → 400 "Enter a valid US mobile number" (reuses PR 1 helper)
  3. service-role admin client:
        admin.auth.admin.createUser({ phone: e164, phone_confirm: true })
        → 409 if the phone already has an account
        (demo-enroll trigger auto-adds a Boots Demo Holdings viewer row here)
  4. manager's authed client:
        supabase.rpc('org_provision_member',
                     { p_user_id, p_full_name, p_phone: e164, p_role })
        → owner/admin gating enforced INSIDE the RPC via has_role()
  5. if the RPC errors → admin.auth.admin.deleteUser(p_user_id)   (rollback; no orphan)
  ▼
201 { user_id }  → worker signs in via PR 1's /login phone flow → lands in the manager's org
```

**Why two clients in one route:** `createUser` requires the service role (admin API). The RPC must run as the **manager** (not the service role) so its `has_role()` gate and `active_org_id()` resolve against the manager's session. So the route uses the service-role admin client for `createUser`/`deleteUser` only, and the normal cookie-based `createClient()` for the RPC.

## 6. Migration (one file, Tier 1 — surfaced as SQL, Damara applies to `jssvwzirnizdzgpkuqjt` before dependent code)

```sql
-- 1. profiles mirror columns (nullable; phone mirrors auth.users.phone for roster/search)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS full_name text,
  ADD COLUMN IF NOT EXISTS phone text;

-- 2. provisioning RPC — owner/admin-gated, audited, SECURITY DEFINER.
--    Mirrors the org_set_member_role / org_create_invitation pattern.
CREATE OR REPLACE FUNCTION public.org_provision_member(
  p_user_id   uuid,
  p_full_name text,
  p_phone     text,
  p_role      text
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_org uuid := public.active_org_id();
BEGIN
  -- Gate: caller must be owner/admin of their active org.
  IF v_org IS NULL OR NOT (public.has_role('owner') OR public.has_role('admin')) THEN
    RAISE EXCEPTION 'org_provision_member: only an owner or admin can provision workers'
      USING ERRCODE = '42501';
  END IF;

  IF p_role NOT IN ('owner','admin','manager','viewer') THEN
    RAISE EXCEPTION 'org_provision_member: invalid role %', p_role USING ERRCODE = '22023';
  END IF;

  -- Only an owner may grant owner/admin (mirrors org_set_member_role being owner-only).
  IF p_role IN ('owner','admin') AND NOT public.has_role('owner') THEN
    RAISE EXCEPTION 'org_provision_member: only an owner can grant owner or admin'
      USING ERRCODE = '42501';
  END IF;

  -- Real-org membership.
  INSERT INTO public.org_members (org_id, user_id, role)
  VALUES (v_org, p_user_id, p_role)
  ON CONFLICT (org_id, user_id) DO UPDATE SET role = EXCLUDED.role;

  -- Identity mirror (no row exists yet — no general handle_new_user trigger).
  INSERT INTO public.profiles (user_id, full_name, phone)
  VALUES (p_user_id, p_full_name, p_phone)
  ON CONFLICT (user_id) DO UPDATE
    SET full_name = EXCLUDED.full_name, phone = EXCLUDED.phone, updated_at = now();

  -- D4: neutralize the demo-enroll trigger's side effect.
  DELETE FROM public.org_members
   WHERE user_id = p_user_id
     AND org_id = '00000000-0000-4000-8000-000000000001';  -- Boots Demo Holdings

  -- D4: pin active org so they land in the right tenant on first login.
  INSERT INTO public.user_active_org (user_id, org_id)
  VALUES (p_user_id, v_org)
  ON CONFLICT (user_id) DO UPDATE SET org_id = EXCLUDED.org_id;

  -- Audit. Columns verified against live audit_events + org_set_member_role convention:
  -- (org_id, user_id=actor, event_type, resource_type, resource_id uuid, metadata).
  INSERT INTO public.audit_events (org_id, user_id, event_type, resource_type, resource_id, metadata)
  VALUES (v_org, auth.uid(), 'org.member.provision_phone', 'org_member', p_user_id,
          jsonb_build_object('role', p_role));
END;
$$;

REVOKE ALL ON FUNCTION public.org_provision_member(uuid, text, text, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.org_provision_member(uuid, text, text, text) TO authenticated;
```

> **Schema verification — DONE (2026-06-20, live DB).** Confirmed: `profiles` PK on `user_id` ✓; `user_active_org` PK on `user_id` ✓ (`ON CONFLICT (user_id)` valid); `org_members` `UNIQUE(org_id,user_id)` ✓. **Caught a bug:** the first cut of this RPC wrote `audit_events (org_id, actor_id, action, target, metadata)` — but the real columns are `(org_id, user_id, event_type, resource_type, resource_id, metadata)`. Because plpgsql does not plan inner SQL at `CREATE FUNCTION` time, the bad INSERT compiled clean and would only fail at first call (`42703`). The SQL above is the **corrected** form, matching the `org_set_member_role` audit convention (`event_type` dotted, `resource_type='org_member'`, `resource_id` uuid). The owner-only guard on granting `owner`/`admin` also mirrors `org_set_member_role` (role changes are owner-only).

## 7. Route — `POST /api/org/members/provision`

- Standard CAIT route shape: `try/catch`, `getUser()` auth check, Zod schema, friendly errors via the existing `rpcErrorResponse` helper (see `src/app/api/org/members/route.ts`).
- **Zod input:** `{ full_name: string (1..120, trimmed), phone: string, role: enum(owner/admin/manager/viewer).default('viewer') }`.
- **Phone:** `normalizeUsPhone(phone)` from `src/lib/auth/phone.ts`; on `{ ok: false }` → 400 "Enter a valid US mobile number." (no admin call).
- **Service-role admin client:** mirror `src/app/api/cron/nudges/route.ts` construction. **This is the second service-role usage in the codebase** — flag it in a comment, scope it to the `createUser`/`deleteUser` pair only.
  - `createUser({ phone: e164, phone_confirm: true })`.
  - Duplicate phone (createUser error) → 409 "That number already has a CAIT account."
- **RPC:** call `org_provision_member` via the **manager's** authed `createClient()`. On error → call `admin.auth.admin.deleteUser(newUserId)` to roll back the orphaned auth user, then return the friendly mapped error.
- **Success:** `201 { user_id }`.

## 8. UI — `/settings/team`, **App Access** section

`/settings/team` already has two distinct sections (verified in the live UI 2026-06-20):
- **Roster** — the `team_members` HR list (First/Last name, job role Crew/Shift Lead/…, status, start date, "Let go" offboarding). **No phone field, and PR 2 does not add one** (D1).
- **App Access** — the `org_members` login layer: lists members with their permission role (Owner/Manager/…) and an **email INVITE** form whose helper text reads *"Invitations are recorded now; the email + accept flow is coming soon."*

The phone-provisioning form belongs in **App Access**, as the **phone counterpart to the stubbed email invite** — and it is the first fully-working path to grant a brand-new person access (the email invite has no accept flow yet).

- Form fields: **First name + Last name** (combined into `profiles.full_name`, matching the Roster form's name convention), a `tel` **phone** input, and a **role `<select>` defaulting to `viewer`** (the existing invite uses a role select too).
- On submit → `POST /api/org/members/provision`; on success refresh the App Access member list; on error show the friendly message inline.
- Client/server split per repo rules — the form is a small client component; the page stays as it is. Follows the existing App Access invite/member component patterns.
- **Not in scope:** no location picker (org-level membership is sufficient for login + RLS; the worker resolves their tenant via active org). The Roster section is untouched.

## 9. Error handling (friendly, never raw)

| Condition | Signal | User-facing copy |
|---|---|---|
| Malformed phone | `normalizeUsPhone` `{ok:false}` | "Enter a valid US mobile number." |
| Phone already used | `createUser` error (duplicate) | "That number already has a CAIT account." |
| Not owner/admin | RPC `42501` | "Only an owner or admin can add workers." |
| Invalid role | RPC `22023` | "That role isn't allowed." |
| Anything else | any | "Couldn't add that worker. Try again." |

Raw errors are `console.error`'d for dev only.

## 10. Security & RLS

- Invite-only stays structurally enforced: account creation is only reachable through this owner/admin-gated route + RPC.
- Service-role usage confined to `createUser` + rollback `deleteUser`; flagged per repo DB rules.
- Provisioning writes go through the `SECURITY DEFINER` RPC (gated by `has_role` + scoped to `active_org_id()` — a manager can only add workers to **their own** org), never direct table writes from the route.
- **Role-grant authority** mirrors CAIT convention: `org_set_member_role` makes role changes **owner-only**, so the RPC requires `has_role('owner')` to grant `owner`/`admin` (an admin can provision only `manager`/`viewer`). Prevents privilege escalation. The common case — provisioning a `viewer` shift worker — is unaffected.
- New `profiles` columns are covered by the table's existing RLS; no new public-facing surface (RPC `EXECUTE` revoked from `anon`).
- No Twilio/partner credentials in app tables.

## 11. Testing & QA

- **Migration applied to dev first** (Damara runs the SQL), then dependent code — per repo migration discipline.
- **Route unit tests** (vitest, mirroring `src/app/api/org/members/route.test.ts`):
  - valid input → `createUser` then `org_provision_member` called with normalized e164; 201.
  - malformed phone → 400, no `createUser`.
  - duplicate phone → 409.
  - RPC error → `deleteUser(newId)` invoked (rollback) and friendly error returned.
- **Manual QA:** provision a worker → confirm (a) real SMS path via PR 1 works, (b) the worker lands in the **manager's org/tenant**, not Boots Demo Holdings, and (c) they do NOT appear as a Boots Demo Holdings member.
- `npm run lint && npx tsc --noEmit && npm run test && npm run build` clean.

## 12. File scope

| File | Action |
|---|---|
| `supabase/migrations/<ts>_phone_provisioning.sql` | Create (Tier 1 — Damara applies) |
| `src/app/api/org/members/provision/route.ts` | Create |
| `src/app/api/org/members/provision/route.test.ts` | Create |
| `src/app/settings/team/*` (provisioning form) | Create/modify (follow existing page pattern) |
| `src/lib/supabase/*` admin client | Reuse `api/cron/nudges` pattern; extract a shared helper only if one doesn't already exist |

Out of scope (untouched): `handle_new_demo_user()`, `/demo`, `team_members`, `middleware.ts`, PR 1's `/login` + `phone.ts` (consumed, not modified).

## 13. Open questions

- None blocking. The single environment dependency (Twilio live on `jssvwzirnizdzgpkuqjt`) was satisfied in PR 1.
- Schema shapes for `audit_events` / `user_active_org` / `profiles` were verified live (§6) — they surfaced and fixed the `audit_events` column bug. Migration `046_phone_provisioning.sql` is the **corrected** version and is the source of truth.
