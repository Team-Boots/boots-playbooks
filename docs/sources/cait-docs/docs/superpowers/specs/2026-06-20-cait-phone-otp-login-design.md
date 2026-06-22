# CAIT Phone (SMS OTP) Login + Invite-Only Provisioning — Design

**Date:** 2026-06-20
**Author:** Boots (with Damara)
**Status:** Design — pending review
**Branch:** `feature/phone-otp-login`

---

## 1. Summary

Restaurant shift workers don't have work email. Today CAIT has three auth doors:

- `/login` — email + password (`signInWithPassword`) for internal team / admins / managers
- `/demo` — email magic link (`signInWithOtp({ email })`) for demo prospects, with tenant pinning + guest lock
- `/auth/confirm` — verifies email OTP token hashes

We are adding a **fourth credential — phone (SMS OTP)** — so any real (non-demo) user whose account carries a confirmed phone can sign in with a 6-digit code. The provider is **standard Twilio Programmable Messaging** (not Twilio Verify), configured at the Supabase Auth layer.

This is **invite-only**: a phone number that is not already attached to an account is **rejected** (`shouldCreateUser: false`). Shift workers are provisioned by a manager/admin; they never self-enroll. Demo prospects are unaffected — they keep using the separate `/demo` magic-link page.

## 2. Goals / Non-Goals

**Goals**
- Phone SMS-OTP sign-in available on `/login` alongside email/password.
- Invite-only: only pre-provisioned phones can sign in.
- A manager/admin can provision a shift worker (name + phone + role) so that worker can log in by phone.
- Demo flow, email/password flow, and middleware auth gating are unchanged.
- Errors degrade to friendly copy — never raw Supabase/Twilio error strings.

**Non-Goals (this feature)**
- International phone support beyond US (+1). E.164 normalization is US-default; non-US deferred.
- Self-service phone enrollment by end users.
- SMS for anything other than auth (no notifications/marketing — that's Twilio campaign territory, out of scope here).
- Replacing email/password for internal staff. Phone is an *additional* door.
- Voice/TTS, Twilio Verify, or Twilio SMS notifications.

## 3. Critical environment precondition (RESOLVED)

The Twilio Phone provider must be configured on the **Cait** Supabase project (`jssvwzirnizdzgpkuqjt`) — the project the app's `.env.local` points at — **not** Boots-Proposals (`gqqzaphchpedaczatonq`). This was initially configured on the wrong project; it has since been moved to the Cait project. No SMS will send until the provider lives on `jssvwzirnizdzgpkuqjt`.

Required Supabase Auth → Providers → Phone config on `jssvwzirnizdzgpkuqjt`:
- Enable Phone provider: **On**
- SMS provider: **Twilio** (standard, not Verify)
- Account SID: `ACe3136d3b724fd951bc8d2d16c3153d16`
- Auth Token: (same as Boots-Proposals)
- Messaging Service SID: `MGa8b74feb702f5b9271…` (Low Volume Mixed campaign; `+16304071776` in sender pool)
- Message template: `Your CAIT verification code is {{ .Code }}. Do not share this code.`

## 4. Architecture — Approach A, two PRs

Because reject-unknown (`shouldCreateUser: false`) means Supabase only sends an SMS when an `auth.users` row with that phone **already exists**, the account must be pre-created by an admin. We ship this in two independently shippable PRs.

```
Manager (admin/owner)                    Shift worker
      │                                        │
      │ PR 2: provision (name+phone+role)      │
      ▼                                        │
  /settings/team ──► /api/.../provision ──► auth.admin.createUser({phone})
      │                  (service role)        + RPC: profiles + org_members + audit
      │                                        │
      │                                        ▼  PR 1
      │                                   /login (phone toggle)
      │                                   signInWithOtp({phone})  → SMS via Twilio
      │                                   verifyOtp({phone,token}) → authenticated session
      │                                   lands in their org's tenant
```

### PR 1 — Phone sign-in on `/login` (testable on its own)
Pure app code. **No migration.** Adds a phone credential path to the existing login card.

### PR 2 — Admin provisioning in `/settings/team` (design-level here; detailed in its own spec when we start it)
Adds the manager-facing flow that creates phone accounts. Needs one migration.

---

## 5. PR 1 — detailed design

### 5.1 File scope
- **Edit:** `src/app/login/page.tsx` (already a client component; adds a credential-mode toggle and the phone flow).
- Possibly extract the phone flow into a small sibling client component (`src/app/login/PhoneLoginForm.tsx`) to keep `page.tsx` focused — decide during implementation if the file grows past ~comfortable size.
- **No** changes to `middleware.ts`, `/demo`, `/auth/confirm`, or the Supabase client helpers.

### 5.2 UX
The login card gains a small mode switch:

- **Default mode: email + password** (unchanged — preserves existing internal-team muscle memory).
- **Toggle: "Use my phone number instead"** → reveals the phone flow. A "Use email & password instead" link returns.

Phone flow is two steps (mirrors `/demo`'s send→confirm shape and resend cooldown):

1. **Enter phone** — single tel input, US default. Helper text: "Enter the mobile number your manager set up." Submit → `signInWithOtp`.
2. **Enter code** — 6-digit input, "We texted a code to ●●●●●●1234." Submit → `verifyOtp`. Includes **Resend code** (60s cooldown, same constant as `/demo`'s `RESEND_COOLDOWN_SECONDS`) and a "Change number" link back to step 1.

On success: `router.push('/')` + `router.refresh()` (same as the password path).

### 5.3 Auth calls
```ts
// Step 1 — send code (reject unknown numbers)
const { error } = await supabase.auth.signInWithOtp({
  phone: e164,                       // e.g. "+15125551234"
  options: { shouldCreateUser: false },
})

// Step 2 — verify code
const { error } = await supabase.auth.verifyOtp({
  phone: e164,
  token: code,                       // 6-digit
  type: 'sms',
})
```
No `/auth/confirm` round-trip — the SMS code is entered in-page and verified client-side, establishing the session via the browser Supabase client (same client the password path uses).

### 5.4 E.164 normalization
- Strip all non-digits from input.
- 10 digits → prefix `+1`. 11 digits starting with `1` → prefix `+`. Already-`+`-prefixed → pass through.
- Anything else → friendly "Enter a valid US mobile number" without calling Supabase.
- **No new dependency** (no `libphonenumber`). US-only normalization is a documented non-goal boundary; revisit if a pilot store needs non-US.

### 5.5 Error handling (RAG-policy-style: friendly, never raw)
| Condition | Supabase signal | User-facing copy |
|---|---|---|
| Unknown phone (reject-unknown) | `signInWithOtp` error (signups disabled / user not found) | "That number isn't set up for CAIT yet. Ask your manager to add you." |
| Bad/expired code | `verifyOtp` error | "That code didn't match or expired. Resend and try again." |
| Rate limited | Supabase 429 | "Too many attempts. Wait a minute and try again." |
| Transport/unknown | any other error | "Something went wrong sending your code. Try again." |
All raw errors are swallowed; `console.error` for dev only. No stack traces or provider strings in the UI.

### 5.6 What PR 1 deliberately does NOT do
- Does not create accounts (reject-unknown). Provisioning is PR 2.
- Does not change tenant landing logic. A provisioned phone user with an `org_members` row resolves their org via existing `getActiveMembership` / `active_org_id()`; brand/tenant landing polish (auto-pinning a single-store worker to their tenant) is handled in **PR 2** alongside provisioning, where active-org is set.
- Does not touch middleware: `/login` is already a public auth route; an authenticated phone user is redirected to `/` exactly like a password user.

### 5.7 Testing PR 1 (confirm Twilio works)
Prerequisite (reject-unknown): attach a real phone to a real Cait account first.
- **Option a (you):** Dashboard → Authentication → Users → your user → add + confirm phone.
- **Option b (Boots):** a one-off service-role snippet using `auth.admin.updateUserById(id, { phone, phone_confirm: true })` against `jssvwzirnizdzgpkuqjt`.

Then: `npm run dev` → `/login` → "Use my phone" → enter that phone → receive real SMS → enter code → land authenticated on `/`. Confirms the end-to-end Twilio → Supabase → CAIT path.

Negative test: enter a phone not on any account → expect the friendly "not set up yet" message, no SMS.

---

## 6. PR 2 — admin provisioning (design-level)

> Full detail gets its own spec + plan when we start PR 2. Captured here so PR 1 doesn't paint us into a corner.

### 6.1 Schema (one migration — surfaced as SQL, Damara applies it)
- `profiles.phone text` — a **mirror** of `auth.users.phone` for roster display/search (auth schema isn't directly RLS-queryable by the app). Nullable, format-validated app-side.
- Provisioning RPC (`SECURITY DEFINER`, owner/admin-gated, audited) to write `org_members` + `profiles` rows for the new user, mirroring the migration-045 RPC pattern (`org_create_invitation`, `org_set_member_role`).
- Migration discipline: per repo rules, SQL is surfaced in chat and **Damara applies it to `jssvwzirnizdzgpkuqjt`** before dependent code runs.

### 6.2 Provisioning route
- New owner/admin-gated route (e.g. `POST /api/org/members/provision-phone`).
- Uses the **service-role admin client** to `auth.admin.createUser({ phone, phone_confirm: true })` — this is the second service-role usage in the codebase (currently only `api/cron/nudges`), so it's explicitly flagged and scoped to this one elevated operation.
- Then calls the provisioning RPC to attach `profiles` (full_name, phone mirror) + `org_members` (org, role) + set the worker's active org.
- Zod-validated input; full try/catch; friendly errors.

### 6.3 Roster integration
- The new worker appears in the existing `/settings/team` roster with their phone shown.
- Role defaults to `viewer` (shift worker) but is selectable (`owner`/`admin`/`manager`/`viewer`).

### 6.4 Tenant landing
- Provisioning sets the worker's active org (and, for single-store workers, enough to resolve their tenant brand on first login), so they land on their store's themed app, not the default tenant.

---

## 7. Security & RLS

- Invite-only is enforced structurally: reject-unknown means no account ⇒ no SMS ⇒ no login. Account creation is gated behind the owner/admin-only provisioning route (PR 2).
- Service-role usage is confined to `auth.admin.createUser` in the provisioning route (PR 2), flagged per repo DB rules.
- All new tables/columns get RLS; provisioning writes go through a `SECURITY DEFINER` RPC, not direct table writes.
- No partner/Twilio credentials stored in app tables — they live in Supabase Auth provider config / env.

## 8. Testing & QA

- **PR 1:** manual `npm run dev` E2E with a real phone attached to a Cait account (§5.7), plus the negative reject-unknown test. `npm run lint && npx tsc --noEmit` clean.
- **PR 2:** migration applied to dev first; provision a worker end-to-end; confirm they can then log in via PR 1's flow and land in the right org.
- Optional later: Supabase test-OTP numbers for automated E2E (these skip Twilio, so only for regression, not for proving the Twilio path).

## 9. Open questions

1. **Twilio account tier** — confirmed upgraded (can SMS any US number) vs trial (verified numbers only)? Validate with the first real send during PR 1 QA.
2. **Role for shift workers** — default `viewer`, or is a dedicated `staff`/`shift` role wanted later? (Schema enum change — out of scope now; flag for PR 2.)
3. **Login UX placement** — credential toggle on the same card (this design) vs. a "Sign in another way" secondary screen. Defaulting to inline toggle; revisit if the card gets crowded.
