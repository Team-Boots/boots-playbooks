# Feature Playbook — Superadmin Console Shell & Reusable Primitives
**Boots On The Ground AI · CAIT Pilot Operations Portal**  
**PR #48 · Portal PR-3 of the v1 sequence**  
**Merged:** 2026-06-05 · **Author:** BootsAgentAI

---

## What This Ships

Turns `/superadmin` from a single demo-tenant-list page into a proper **pilot-ops console shell** with three reusable primitives and two navigable pages (Overview, Tenants, Signups). Presentational and routing only — no migration, no new dependencies, no protected files touched.

| File | Change |
|------|--------|
| `_components/StatTile.tsx` | **New** — KPI tile; `state='awaiting'` renders `—` + "awaiting telemetry" (never a fake zero) |
| `_components/AdminTable.tsx` | **New** — styled table shell; consumer supplies `<tr>` rows |
| `_components/StatusBadge.tsx` | **New** — semantic pill; fixed Tailwind shades (not tenant CSS vars) |
| `tenants/page.tsx` | **New** — relocated demo-tenant list via AdminTable + StatusBadge; owns "+ New tenant" CTA |
| `signups/page.tsx` | **New** — placeholder shell with 4 awaiting StatTiles; live view is PR-7 |
| `page.tsx` | **Modified** — now the Overview/Command Center landing with 4 awaiting StatTiles |
| `layout.tsx` | **Modified** — nav → Overview · Tenants · Signups; added UserMenu; no TenantSwitcher; subtitle → "Pilot operations" |
| `new/CreateForm.tsx` | **Modified** — Cancel redirect `/superadmin` → `/superadmin/tenants` |
| `[slug]/edit/EditForm.tsx` | **Modified** — post-save + Cancel redirects → `/superadmin/tenants` |

---

## Console Shell — Routing & Component Map

```mermaid
flowchart TD
    AUTH{{"Server guard\nauth.getUser() → notFound if not admin"}}
    AUTH --> SHELL

    subgraph SHELL["layout.tsx — Superadmin Shell"]
        NAV["Overview · Tenants · Signups\nUserMenu · Back to app · no TenantSwitcher"]
    end

    SHELL --> OV["Overview\n/superadmin\nCommand Center placeholder\n4x StatTile state=awaiting"]
    SHELL --> TEN["Tenants\n/superadmin/tenants\nDemo tenant list\nAdminTable + StatusBadge"]
    SHELL --> SIG["Signups\n/superadmin/signups\nSignups placeholder\n4x StatTile state=awaiting"]

    TEN --> NEW["/superadmin/new\nCreateForm"]
    TEN --> EDIT["/superadmin/slug/edit\nEditForm"]
    NEW -->|"Cancel · Save"| TEN
    EDIT -->|"Cancel · Save"| TEN

    subgraph PRIM["_components/ — reusable primitives\nnot routable, fixed admin palette"]
        ST["StatTile\nlabel · value · hint\nstate: ready or awaiting"]
        AT["AdminTable\ncolumns · children tr rows"]
        SB["StatusBadge\ntone: success neutral warning info"]
    end

    OV --> ST
    SIG --> ST
    TEN --> AT
    TEN --> SB

    style AUTH fill:#2a2a2a,color:#f0f0f0,stroke:#C8A84B
    style OV fill:#1a3a1a,color:#e0ffe0
    style SIG fill:#2a2a3a,color:#e0e0ff
    style TEN fill:#C8A84B,color:#1a1a1a
    style NEW fill:#3a3020,color:#f5e8c0
    style EDIT fill:#3a3020,color:#f5e8c0
    style ST fill:#3a2510,color:#ffe0c0
    style AT fill:#3a2510,color:#ffe0c0
    style SB fill:#3a2510,color:#ffe0c0
```

[View / edit diagram in Mermaid Live →](https://mermaid.ai/live/edit?utm_source=claude_widget&utm_medium=embed&utm_campaign=claude#pako:eNqVVNtO20AQ/ZWVeWlVIAkBCUVqpSQEiMSlqg19qKtqsMfxivWutbtOQIDUp35A1X/pez-FL-msndgORYjaD9kdnzPnzOxs7rxIxegNvESoRZSCtiw4CCWjZ3gRHN_dhZ6Peo6azQrQcRhKKGy6PUN7YVC_ecsef_xkUtlDVciY8cStGcQZl6H38NAkYltbH5h_PDk5CWUVNcXVTEOeVtEvoSfgVhV225ob9vj9F_OLHHWZifkpChF6Xyuie86Gl8Q4J19zjgv25zcLUIK0xi19PpNFbsir83iKsnDREUTXzCoGee62Ui0p_oLbKEVd50cZrzyW1krr5209ytwxtT3ajVWWAdU_RmmpVbmACFMlYsoayt0b5luwARfIDC3wPSyAWy5ntWSjE0zOSGhZzLpOx9bRA8wUq7ZMcGMpNHSQAK5I5F2pV5gRxDN8RsOfHpFG06W2hqmjy-__V0wlRUWUQmeTzyTUTi_L5o01EvNQ6ax2t6JMDqbBE44RxayDMXdVTuhnjUcSjncfemOQEYry_GFOZd-7nBXIJX0Z9WQkP36anpKLb5HKciXpUE2nnEmNhSlbnGueUdVzdJ1yI69pdN2XTZbwG4yrK8ByEGgtro2u7-pb9ZDYAq4qQ3MQBbpFyqWrtWzvgDQhvmVKs3-mprxbLltz9kSLlCgyWV6EKOUi1iiZ1WRwYdZ9jJY-VoMSSku1DqgLUYTGMImF1SDYArQkWcZlop67JOeX1VQFyzmbHq3tVyc7fLL3R3Xb7S21tPyXSLgQg40dcO8mVaL0YCPpunfTWK2ucbAx3h_u747aTDJQ8XrQh17Nw26SYLcNdNYahX4L6bBtpDNZISu5FbIH7m0j3QBWyD70uzvd2vUe7kdr6uUUvg7qN8CdvV4DpHrWgcPXAv3RC0Dv4S-qa_5C)

---

## Primitive API Reference

### StatTile

```tsx
<StatTile
  label="Active orgs"   // required — card heading
  value={42}            // optional — rendered when state='ready'
  hint="across 3 brands"// optional — secondary line when ready
  state="awaiting"      // 'ready' (default) | 'awaiting'
/>
```

`state='awaiting'` renders `—` in muted text and the hint line reads "awaiting telemetry". This is the correct shell state — it signals clearly to ops users that data hasn't wired in yet, rather than showing a zero or a blank that could read as healthy.

### AdminTable

```tsx
<AdminTable columns={[{ label: "Slug" }, { label: "Created", align: "right" }]}>
  <tr>...</tr>   {/* consumer supplies all body rows */}
</AdminTable>
```

Thin structural wrapper: it owns the container, border, `<thead>`, and column headings. Deliberately not a data-driven render-cell engine — consoles have heterogeneous cells (links, badges, mono slugs) that resist a generic column spec at this scale.

### StatusBadge

```tsx
<StatusBadge tone="success">Active</StatusBadge>
<StatusBadge tone="neutral">Inactive</StatusBadge>
<StatusBadge tone="warning">Expiring</StatusBadge>
<StatusBadge tone="info">Trial</StatusBadge>
```

Fixed semantic Tailwind shades — **never** driven by the active tenant's CSS variables. This keeps the admin console color-stable regardless of which tenant cookie is set.

---

## StatTile Lifecycle — Placeholder → Live

```mermaid
flowchart LR
    AW["StatTile\nstate='awaiting'\nships PR-3"]
    RD["StatTile\nstate='ready'\nships PR-5 and PR-7"]

    AW -->|"Overview: PR-5 platform_dashboard_overview RPC"| RD
    AW -->|"Signups: PR-7 platform_signups RPCs"| RD

    AW -->|renders| AMOCK["—\nawaiting telemetry\nnever a fake zero"]
    RD -->|renders| ALIVE["actual value\noptional hint text"]

    style AW fill:#2a2a2a,color:#f0f0f0,stroke:#C8A84B,stroke-dasharray:4 2
    style RD fill:#1a4a2e,color:#f0f0f0,stroke:#C8A84B
    style AMOCK fill:#3a2510,color:#ffe0c0
    style ALIVE fill:#1a3050,color:#e0e8ff
```

[View / edit diagram in Mermaid Live →](https://mermaid.ai/live/edit?utm_source=claude_widget&utm_medium=embed&utm_campaign=claude#pako:eNp9kNFOwjAUhl-lGRfcsGQMCGSJJoheGDGQafTCGXLcTllDaZe2gCgmPoRP6JPYMkBGjO1Ne3L-7_znf_dSmaEXeZTLVZqDMmQYJ4LY0398Srw7A-aecUwSoe0Tz-qwAmaYmNZdKWeFJuPYbyXec6mKL_9UKYRsXZF0CIjMPbpb7X4m8f3zTeKNlqiWDFdR2VpwMFSq-SQDnb9IUNlE7jpIPB4k3sYOPkHcsalYFHpL6P4SdFl2Mr3XVZQKRYZKb0j_djS4sdt8f35Z4_u9iUGOczRqbYsCrQsChMIMyRsqeZTDCWx4_XBlYZCaBXCyBL5w8cjCMClsIWfCWPSrOUpDmzVHZ4syzqNaCO42Usmlimo0cLehjZIzjGqDXr_Xvth9fRcTKAXrqE3CY5i1VcKa0IYQ_4VVTLgsdtIWhJ1mcJBSDNKg0utWPYxpBZ1DLwbYo9T7-AEKk86R)

---

## Redirect Fixes

The old `page.tsx` was the tenant list, so both forms pointed Cancel/Save to `/superadmin`. After the list moved to `/superadmin/tenants`, two forms had stale redirects:

| Form | Old target | New target |
|------|-----------|-----------|
| `new/CreateForm.tsx` — Cancel | `/superadmin` | `/superadmin/tenants` |
| `[slug]/edit/EditForm.tsx` — Cancel | `/superadmin` | `/superadmin/tenants` |
| `[slug]/edit/EditForm.tsx` — Save | `/superadmin` | `/superadmin/tenants` |

Both forms now return the user to the tenant list after Cancel or Save, which is the expected UX.

---

## Why No TenantSwitcher in the Console Header

The `TenantSwitcher` component writes `cait_tenant_id` and forces a `router.refresh()` — correct behavior on the operator-facing app, but actively harmful in a cross-org console. A platform admin viewing tenant data shouldn't have the active tenant silently change their data context. The console header renders `UserMenu` (sign-out only) and deliberately omits `TenantSwitcher`. The fixed admin palette (`bg-[var(--cait-cream)]` etc.) keeps the console chrome color-stable regardless of which tenant cookie exists.

---

## What to Test Manually (Dogfood Checklist)

Sign in as a platform admin (email in `demo_tenants` fixture or direct Supabase seed):

- [ ] `/superadmin` shows "Command Center" heading with 4 muted `—` StatTiles and "awaiting telemetry" hints
- [ ] Nav links — Overview, Tenants, Signups — all route correctly; active page accessible by direct URL
- [ ] `/superadmin/tenants` shows the demo-tenant list (same rows as before the PR); Edit and "Open →" links work
- [ ] "+ New tenant" button on `/superadmin/tenants` opens the create form; Cancel returns to `/superadmin/tenants`
- [ ] Edit a tenant → Save redirects to `/superadmin/tenants`; Cancel redirects to `/superadmin/tenants`
- [ ] `/superadmin/signups` shows 4 muted `—` StatTiles (Real signups, Demo-only, Never signed in, Invites sent)
- [ ] Header shows `UserMenu` with sign-out; **no** TenantSwitcher anywhere in the console chrome
- [ ] Switch active tenant in the main app (via TenantSwitcher), then return to `/superadmin` — console chrome colors remain stable (no tenant-color bleed)
- [ ] `_components/` routes (`/superadmin/_components/StatTile` etc.) return 404 (Next private folder, not routable)
- [ ] Non-admin user hitting any `/superadmin/*` route gets 404 (layout guard: `notFound()`)

---

## Deferred — Not in This PR

| Item | Target PR | Why Deferred |
|------|----------|-------------|
| Command Center live KPIs (active orgs, signups, avg latency, grounding rate) | PR-5 | Blocked on `platform_dashboard_overview()` RPC migration (PR-4, Tier-1 manual apply) |
| Signups live view (real vs demo, never-signed-in, invite funnel) | PR-7 | Blocked on `platform_signups` RPCs; also the gated replacement for the locked-down auth login report |

---

## Files Changed

```
src/app/superadmin/_components/StatTile.tsx     ← new primitive
src/app/superadmin/_components/AdminTable.tsx   ← new primitive
src/app/superadmin/_components/StatusBadge.tsx  ← new primitive
src/app/superadmin/tenants/page.tsx             ← new page (relocated list)
src/app/superadmin/signups/page.tsx             ← new page (placeholder)
src/app/superadmin/page.tsx                     ← modified (overview shell)
src/app/superadmin/layout.tsx                   ← modified (nav + UserMenu)
src/app/superadmin/new/CreateForm.tsx           ← modified (redirect fix)
src/app/superadmin/[slug]/edit/EditForm.tsx     ← modified (redirect fixes)
docs/handoffs/2026-06-05-pr-3-superadmin-shell-RESUME.md  ← bundled handoff
```

No migration. No new dependencies. No protected files.

---

## Links

- **PR:** [#48 on GitHub](https://github.com/Team-Boots/cait/pull/48)
- **Plan:** `docs/project-status/2026-06-05-pilot-ops-portal-plan.md`
- **Handoff:** `docs/handoffs/2026-06-05-pr-3-superadmin-shell-RESUME.md`
- **Previous playbook (PR-2):** `docs/playbooks/pr-45-chat-telemetry-persistence.md`
- **Next:** PR-4 `platform_dashboard_overview()` migration (Tier-1 manual apply by Damara) → then PR-5 live Command Center

---

*Boots On The Ground AI · CAIT Pilot Operations Portal · 2026-06-05*
