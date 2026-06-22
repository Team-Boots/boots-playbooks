# Phone Worker Lifecycle — Design Spec (PR 3)

**Date:** 2026-06-20
**Branch:** `feature/phone-worker-lifecycle` (off `main`, after PR 2 `#127` merged)
**Predecessors:** PR 1 (`#126`, phone SMS OTP login) · PR 2 (`#127`, phone provisioning route + free-text form)
**Prep brief:** `docs/handoffs/phone-provisioning-pr3-prep.md`
**Status:** design locked via `/brainstorming` (2026-06-20). Awaiting spec review, then `writing-plans`.

---

## 1. Goal

Make the phone-worker lifecycle correct and operator-safe, with the **roster as the source of truth for who can log in**:

1. **Roster-gating** — a worker must exist in the team roster before they can be granted a phone login. Every app login maps to a known roster member.
2. **Re-attach on re-provision** — "remove then re-add the same person/phone" just works; never a 409.
3. **Deprovision (soft)** — "remove access" cleanly revokes the login while keeping the auth account and audit trail.
4. **Lifecycle coupling** — offboarding a worker revokes their login in the same action; reactivating re-grants it.

## 2. Decisions locked (Damara, 2026-06-20)

- **Link + soft-deactivate.** Add `team_members.user_id` linking a roster row to its auth account. "Remove access" revokes the `org_members` membership but keeps the auth account and the link. Re-grant is trivial; `read_ins`/`read_outs`/`conversations`/`pilot_baselines` audit history stays valid. No hard delete of auth accounts in PR 3.
- **Auto-revoke on offboard (one-directional).** Offboarding a linked roster member ("Left"/"Let go") also revokes their login. Reactivating re-grants. The reverse does **not** hold — removing a login does not offboard the roster member (losing app access ≠ leaving the job).
- **Grant lives on the roster row.** The whole access lifecycle — grant, auto-revoke, re-grant, "has access" badge — lives on the person you're looking at in the Roster. PR 2's free-text "Add a worker by phone" form is deleted. App Access becomes manage-existing-access (role changes, remove) + email invites.
- **Owner-or-admin can grant/revoke phone access.** In the franchisee model, owners are too busy to be a bottleneck for routine crew logins; GMs/admins run the floor. Owner-only is retained for promotion to admin/owner and for email invites.

## 3. Two role axes stay separate (context, not a change)

The system has two unrelated "people" tables with two different role meanings. PR 3 connects them via `user_id` but keeps both axes:

| | `team_members` (Roster) | `org_members` (App Access) |
|---|---|---|
| Scope | location | org |
| Role axis | **job title** — crew / shift_lead / assistant_manager / general_manager | **permission** — owner / admin / manager / viewer |
| Lifecycle | offboard / reactivate | grant / role-change / remove |
| Link to auth | **new:** `user_id` (nullable) | `user_id` (the auth account) |

A roster member is e.g. "Crew" (job) **and** "Viewer" (permission). Phone-worker grants default to `viewer`.

## 4. Access state is a derived tri-state (no new status column)

Computed from the new link plus existing `org_members`:

| `team_members.user_id` | active `org_members` row? | State | Badge | Action on roster row |
|---|---|---|---|---|
| null | — | **No access** | (none) | "Grant access" → type phone |
| set | yes | **Has access** | 🟢 Has access | "Remove" → revoke |
| set | no | **Access revoked** | ⚪ Access revoked | "Re-grant" → **one click, no phone re-entry** |

**Key invariant:** `user_id` is a permanent identity pointer. It is set on first grant and **never cleared in PR 3**. Revoking (offboard or App Access remove) drops only the `org_members` membership row. Re-granting a previously-linked worker reuses the stored `user_id` — no `createUser`, no phone lookup, and a 409 is structurally impossible on that path.

## 5. Migration `047_phone_worker_lifecycle.sql` (Tier-1)

Surfaced as SQL + applied to the dev DB (`jssvwzirnizdzgpkuqjt`) and confirmed **before** any dependent code, per the migration-first workflow. The migration is authored to be idempotent (`IF NOT EXISTS`, `CREATE OR REPLACE`). Before writing it, re-verify current `team_members` columns against the live DB (`information_schema.columns`).

**(a) Link column**
```sql
ALTER TABLE public.team_members
  ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL;
-- one auth account ↔ at most one roster row per location
CREATE UNIQUE INDEX IF NOT EXISTS team_members_location_user_uniq
  ON public.team_members (location_id, user_id) WHERE user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS team_members_user_id_idx
  ON public.team_members (user_id) WHERE user_id IS NOT NULL;
```

**(b) Redefine `org_provision_member` to also set the link (atomic grant+link)**

`CREATE OR REPLACE` with a new trailing nullable param `p_team_member_id uuid DEFAULT NULL`. Keeps the existing owner/admin gate, role checks, membership/profile/active-org/audit upserts (migration 046). When `p_team_member_id` is provided, additionally:
```sql
UPDATE public.team_members
   SET user_id = p_user_id
 WHERE id = p_team_member_id
   AND location_id IN (SELECT id FROM public.locations WHERE org_id = v_org);
```
Runs inside the same `SECURITY DEFINER` transaction so grant and link commit together. **The 4-arg version is `DROP`ped first** — a 5-arg overload with a default would make a 4-arg call ambiguous ("function is not unique"); the provision route is updated to pass 5 args in the same PR, and no other caller exists.

**(c) `org_deprovision_member(p_user_id uuid)` — NEW (soft-deactivate)**

Owner-or-admin gated `SECURITY DEFINER`. In the caller's active org:
- delete the `org_members` row for `(active_org_id(), p_user_id)`,
- clear the `user_active_org` pin if it points at this org,
- audit `org.member.deprovision_phone`.
- Does **not** touch `auth.users` and does **not** clear `team_members.user_id`.

**(d) `org_phone_user_id_by_phone(p_phone text)` — NEW (lookup-first)**

Owner-or-admin gated `SECURITY DEFINER`, returns `auth.users.id` for the phone (or null). Called *before* `createUser` on every grant (see §6.1) so re-grant / re-attach / PR 2-era orphans all reuse the existing account. **Strips non-digits before matching** because `auth.users.phone` has no leading `+`.

> **Why SQL lookup, not `auth.admin`:** supabase-js has no `getUserByPhone`. Querying `auth.users` via a gated `SECURITY DEFINER` function is the reliable path and keeps the lookup inside RLS-checked authority rather than on the broad service-role surface.

Grants: `REVOKE ALL ... FROM public, anon; GRANT EXECUTE ... TO authenticated;` for (b), (c), (d) — authority is enforced inside each function via `has_role()`.

## 6. Application flows

### 6.1 Grant flow (lookup-first — unifies first-grant / re-grant / re-attach)
`RosterSection` "Grant access" on an active row → `POST /api/org/members/provision` with `{ team_member_id, phone?, role? }` (role defaults `viewer`; **name comes from the roster row, not free text**). The route:
1. Reads the roster row (RLS-scoped) for `name` + `user_id`; not found → 404.
2. Resolves the phone — from the form on a first grant; from the linked `profiles.phone` on a one-click re-grant (no phone re-entry). Missing → 400.
3. **Lookup-first:** calls `org_phone_user_id_by_phone(e164)` *before* `createUser`. If an account already exists (re-grant / re-attach / PR 2 orphan) it is reused; otherwise `admin.createUser({ phone, phone_confirm, user_metadata.full_name })` mints a new one.
4. `org_provision_member(user_id, name, e164, role, team_member_id)` — membership + profile + active-org pin + roster link + audit, atomically.
5. Rolls back the auth account **only if this request created it** and the RPC then fails. Genuine `createUser` failures map to 500 (no silent masking, per `feedback_no_silent_fallbacks`).

### 6.2 Why lookup-first (replaces the PR 2 409)
Asking the DB for an existing account by phone *before* creating one removes the PR 2 **409** entirely (re-adding the same person/phone just works) and avoids depending on brittle GoTrue duplicate-error strings. **`auth.users.phone` is stored without the leading `+`** (verified live: format `1XXXXXXXXXX`), so the lookup RPC strips non-digits on both sides before comparing.

### 6.3 Link-collision guard
Assigning a phone already linked to a **different** roster row in the same location raises `23505` → clean **409** "already assigned" (raised in `org_provision_member`, backed by a partial unique index on `(location_id, user_id)`), so re-attach can't silently hijack another worker's account.

### 6.4 Revoke via offboard (auto-revoke)
- `PATCH /api/team/[id]/offboard` (existing) → after recording the departure, if the roster row has `user_id` and an active membership, call `org_deprovision_member(user_id)`. Login revoked, account + link kept.
- **Reactivate** (existing reverse PATCH) → if `user_id` is set, re-run `org_provision_member` with the stored id → access restored.

### 6.5 Revoke via App Access remove
- For a **phone worker** (no email) the App Access "remove" calls a new `POST /api/org/members/deprovision` → `org_deprovision_member` (soft). This is a **pure access revoke** — it does **not** offboard the roster member (one-directional rule: losing a login ≠ leaving the job). Email/admin members keep the existing owner-only hard `DELETE /api/org/members` → `org_remove_member` (last-owner guard intact).
- Detection: phone workers have no email on their `org_members_list` row (phone-only auth account). The UI branches the remove call on `email` being empty.

## 7. Gating model

| Action | Surface | Authority |
|---|---|---|
| Grant / re-grant phone access | Roster row | owner **or** admin (`org_provision_member`) |
| Revoke phone access (offboard or App Access remove of a phone worker) | Roster / App Access | owner **or** admin (`org_deprovision_member`) |
| Change permission role, remove email/admin member, email invite | App Access | owner only (`org_set_member_role` / `org_remove_member`) |
| Grant **owner/admin** role | App Access | owner only (existing RPC check) |

This standardizes a PR 2 inconsistency: PR 2's UI gated the phone-add form to owner-only, but `org_provision_member` already allowed owner-or-admin. We adopt the RPC's intent (admins manage the floor).

## 8. Files touched (one cohesive PR; lint+typecheck every ≤3 code files)

| File | Change | Tier |
|---|---|---|
| `supabase/migrations/047_phone_worker_lifecycle.sql` | new migration (§5) | **Tier-1** (surface + apply to dev first) |
| `src/app/api/org/members/provision/route.ts` | accept `team_member_id`; re-grant via stored id; re-attach on `phone_exists`; name from roster row | — |
| `src/app/api/team/[id]/offboard/route.ts` | offboard also calls `org_deprovision_member` when linked; reactivate re-grants | — |
| `src/app/api/org/members/deprovision/route.ts` | **new** `POST` — phone-worker soft revoke (pure, no offboard) | — |
| `src/app/settings/team/_components/RosterSection.tsx` | "Grant access" input, tri-state badges, "Re-grant" | — |
| `src/app/settings/team/_components/AppAccessSection.tsx` | delete free-text phone form; route phone-worker remove → deprovision | — |
| `src/app/settings/team/page.tsx` | compute access state (join `org_members` on `team_members.user_id` within active org) | — |

## 9. Out of scope (unchanged in PR 3)

- `/login` (PR 1), `/demo` + `handle_new_demo_user`, `middleware.ts`.
- Hard delete of any `auth.users` account (and the 4-FK cleanup it would require).
- `team_members.phone` column — not needed; phone lives on `auth.users` + `profiles` mirror, reachable via the `user_id` link.
- Email invite accept flow (still "recorded now, email coming soon").

## 10. Testing (TDD)

Route + RPC behavior, written before implementation:
- **provision:** first-grant (creates + links); re-grant reuses stored `user_id` (no createUser); re-attach on `phone_exists` (no 409); roster row not in caller's org → 403; genuine createUser failure → 500.
- **offboard:** linked member → membership revoked, account + link kept; unlinked member → no-op on access.
- **reactivate:** linked member → access restored.
- **App Access remove:** phone worker → soft deprovision; email/admin member → unchanged hard path + last-owner guard.
- **RPCs:** verified against the dev DB after migration 047 is applied (gate checks: owner-or-admin allowed, viewer denied; deprovision keeps `user_id`; lookup returns the right id).

## 11. Process

`/brainstorming` (done) → this spec → `writing-plans` → TDD implementation. Migration 047 surfaced + applied to dev **before** dependent code. One push per branch; handoff doc bundled into the implementation commit.
