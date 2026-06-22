# CAIT — Build PRD: Prototype → Pilot

**MAY 2026  ·  CONFIDENTIAL  ·  DRAFT v0.1**

Boots On The Ground AI · Build partner positioning document for Christina / Amp11.
Source materials: `Amp11_PRD_April2026.pdf`, `Amp11_Pilot_Program_April2026.docx`, `Amp11_Product_Roadmap_April2026.docx`.

---

## 1. Purpose of this document

Christina has shared the Amp11 product vision (PRD), the 60-day pilot structure (July 14, 2026 launch), and the Phase 1–3 roadmap. The cait-demo prototype I've built to date is a **demo-grade frontend shell** — it proves the look, feel, and conversational UX, but is not the product the PRD describes.

This document is the bridge:

1. An honest **gap analysis** between the prototype and the Amp11 PRD MVP.
2. A **build plan** sequenced against the pilot timeline (June onboarding, July 14 launch).
3. **Architecture decisions** that need to be made now to avoid rework later.
4. **Open questions** I need answered before scoping or pricing the build.

The intent is to position me as the technical partner who has internalized the vision and can take it from PDF to production — and to give Christina a clear, honest read on what is and isn't built today.

---

## 2. The Vision (per Amp11 PRD)

CAIT is **the AI shift manager** — a voice-first, EN/ES bilingual, mobile-native conversational agent that runs the **Shift Loop**: Read-In → Guidance → Read-Out. It is grounded in a **three-tier knowledge architecture**:

- **Tier 1 — Containerized Knowledge Base:** operator-specific SOPs, HR policies, compliance docs, onboarding materials. Primary response layer. Zero hallucination, near-zero marginal cost.
- **Tier 2 — Live Integrated Data:** real-time scheduling, HR/HRIS, ops platform connections (7shifts, HotSchedules, R365, Paylocity, ADP, Paychex, Workday, CrunchTime).
- **Tier 3 — LLM Reasoning:** selective routing for novel/cross-domain queries. Smallest volume layer by design.

Pilot KPIs: >80% daily manager usage · 10+ interactions/manager/week · 85%+ signal accuracy · >75% Read-Out completion · >50% Day 2/30/90 flag response.

---

## 3. What the Prototype Actually Is Today

The cait-demo prototype is a Next.js 16 / React 19 / Tailwind v4 web app with Supabase email-password auth. It demonstrates the conversational *UX* and the visual identity, with **all business data hardcoded** in `src/lib/demo-data.ts`. There is no real database schema for team/action/pulse data, no integrations, no knowledge base, and no multi-tenancy.

What's built and demoable:
- Manager "My Day" dashboard (static action items, team stats)
- Conversational chat (direct Anthropic SDK, single hardcoded system prompt — Tier 3 only)
- Static team roster, pulse responses, "shift vibes" gauges
- A "Shift Hub" that hints at handoff/Read-Out behavior but is not structured or persisted
- An admin shell for managing team members and actions
- "Take a note" UX flow (UI only — does not persist server-side)

What's *not* there: anything in Tiers 1 or 2, anything multi-tenant, anything bilingual, anything voice, anything mobile-native, anything that survives a page refresh.

---

## 4. Gap Analysis — PRD MVP vs. Prototype

| PRD Requirement | Prototype State | Gap |
|---|---|---|
| **F1 · Shift Read-In** — pre-shift briefing synthesizing scheduling, HR new-hire flags, prior Read-Out, alerts | "My Day" dashboard with static action items. No scheduling/HR data. No prior Read-Out feed-in. | **Major.** Needs Tier 2 integrations + Read-Out persistence + briefing generation logic. |
| **F2 · Real-Time Guidance** — Tier 1/2/3 routed Q&A grounded in operator's actual policies | Anthropic SDK direct call with hardcoded demo system prompt. No knowledge base. No retrieval. | **Major.** This is the core economic story — Tier 1 KB must exist or LLM costs become unbounded. |
| **F3 · Shift Read-Out** — structured handoff captured conversationally, fed into next Read-In | Shift Hub modal exists but is not structured, not persisted, not surfaced anywhere downstream. | **Major.** Needs schema, conversational capture flow, and the loop-closing surface. |
| **F4 · New Hire Retention Signals** — Day 2/30/90 churn-window flags from HR data | Static `status: "new" \| "at_risk"` enum on hardcoded team members. No tenure logic, no HR feed. | **Major.** Requires HRIS integration + scheduled signal generation. |
| **F5 · Pulse Check** — continuous morale/engagement signals + weekly summaries + anomaly alerts | Three hardcoded sample pulse responses + a static 0–10 "vibes" gauge. | **Moderate.** Schema and aggregation logic, but no external data dependency. |
| **F6 · System Integrations** — 7shifts, HotSchedules, R365, Paylocity, ADP, Paychex, Workday, CrunchTime | None. | **Major.** Each integration is its own scoped effort; OAuth, webhooks, sync. |
| **Voice-first interaction** | Text-only chat. | **Major.** Speech-to-text + text-to-speech in browser is a different product surface. |
| **EN/ES bilingual parity** | English only. | **Moderate.** Multilingual prompt + i18n strings + locale-aware retrieval. |
| **Mobile-native + SMS fallback** | Responsive web with bottom nav. No native, no SMS. | **Major.** SMS in particular (Twilio?) is a separate channel architecture. |
| **Offline mode (cached SOP/HR)** | None. | **Moderate.** Service worker + cached KB responses. |
| **Multi-tenant (operator-scoped data, RLS)** | Single demo org. Auth wired but no `organizations` / `org_members` schema yet. | **Major.** Foundational — must be in place before any real data lands. |
| **GM / district-leader portfolio view** | Not built. | **Phase 2 per roadmap.** Out of MVP scope, but schema must support it. |
| **99.5% uptime · <5s/<15s response · SOC 2 roadmap** | Vercel default hosting; no monitoring, no SLA instrumentation. | **Moderate.** Sentry + uptime monitoring + a SOC 2 readiness plan. |
| **Source attribution on guidance responses** | None. | **Moderate.** Falls out of Tier 1 retrieval if built correctly. |

**Bottom line:** the prototype validates the *manager's experience* of CAIT in a single shift. The PRD describes a tiered intelligence platform with live operator data flowing through it. The build to bridge that gap is real — and that gap is exactly the work Christina would be hiring me to do.

---

## 5. Build Plan — Sequenced to the Pilot Timeline

**Pilot launch:** July 14, 2026. **Onboarding window:** June 2026 (4 weeks pre-activation). **Today:** May 5, 2026. **Working time before activation:** ~10 weeks.

This sequencing assumes the goal is **a working pilot at 1–3 partner locations by July 14**, not all 30 Wave-1 units on day one. Wave 1 fans out as integrations stabilize.

### Phase A — Foundation (Weeks 1–3 · May)
*Make the platform multi-tenant and persistent before any feature work.*

- **A1.** Supabase schema: `organizations`, `org_members` (owner/admin/manager/viewer), `locations`, `team_members`, `pulse_checks`, `action_items`, `read_outs`, `read_ins`, `kb_documents`, `kb_chunks`. RLS on every table keyed to `active_org_id()` + role.
- **A2.** Replace `src/lib/demo-data.ts` with Supabase queries via `@supabase/ssr` server clients. Keep one demo org seeded for sales demos.
- **A3.** Sentry + structured logging. Vercel env separation (preview / pilot / prod).
- **A4.** Initial SOC 2 readiness checklist (encryption-at-rest confirmed, access logs, audit trail table).

### Phase B — Tier 1 Knowledge Base (Weeks 2–5 · May–early June, parallel to A)
*This is the most important and most under-built piece.*

- **B1.** Document ingestion pipeline: PDF / DOCX / Markdown upload → Supabase Storage → chunked → embedded → `kb_chunks` (pgvector).
- **B2.** Per-operator KB versioning (each operator gets a container; documents are version-stamped so rollbacks/re-indexing are clean).
- **B3.** Retrieval-augmented Guidance: chat route swaps from raw LLM → retrieve top-k chunks → Anthropic with grounded context + source attribution in the response.
- **B4.** Admin UI for the operator (or Amp11 ops) to upload, tag, and version documents.
- **B5.** Eval set: 30–50 ground-truth Q&A per operator type to measure 85%+ signal accuracy KPI.

### Phase C — Shift Loop Persistence (Weeks 4–7 · June)

- **C1.** Read-Out capture: conversational flow + structured schema (incidents, follow-ups, staffing notes, next-manager flags).
- **C2.** Read-In generator: server-side function that assembles last Read-Out + Tier 2 staffing + new-hire flags + open action items into a briefing payload.
- **C3.** New-hire signal job: scheduled (Supabase pg_cron) Day 2/30/90 evaluation against HRIS tenure data → action items + manager notification.
- **C4.** Pulse-check aggregation job: rolling 7/30/90-day signal summaries.

### Phase D — Tier 2 Integrations (Weeks 5–9 · June–early July)
*Scope to pilot partner systems first. Don't build all eight integrations on spec.*

- **D1.** Per pilot partner: identify *their* scheduling + HRIS stack and build only those connectors. Likely: 7shifts OR HotSchedules + Paylocity OR ADP. Two integrations per partner is plenty for MVP.
- **D2.** OAuth 2.0 + read-only credentials. Webhook receivers for new-hire and shift-change events.
- **D3.** Per-partner data mapping layer: their employee record → CAIT's `team_members` schema.
- **D4.** Fallback CSV upload for any partner not yet integrated by activation.

### Phase E — Channels & Polish (Weeks 7–10 · late June–mid July)

- **E1.** Voice in/out via browser Web Speech API (STT) + Anthropic streaming + ElevenLabs or browser TTS. Phone/headset usability tested in actual restaurant noise conditions.
- **E2.** EN/ES: locale-aware prompts, translated UI strings, language auto-detect on input.
- **E3.** SMS fallback via Twilio for low-connectivity environments — *only if a pilot partner specifically needs it.* Otherwise defer to Phase 2 of Amp11's roadmap.
- **E4.** Mobile UX hardening: install as PWA; offline KB cache via service worker.
- **E5.** Pilot Impact Dashboard (internal): the metrics from §6 of the PRD, surfaced to Amp11 + operator partners.

### Phase F — Pilot Launch & Iteration (July 14 → Sept 12)
- **F1.** Mid-pilot Day-30 review build: usage metrics, accuracy ratings, response-time distributions, Tier 1/2/3 routing breakdown.
- **F2.** Per-operator hot-fix lane (config, not code, where possible).
- **F3.** Pilot Impact Summary generator (auto-draft from telemetry, manual polish).

---

## 6. Architecture Decisions That Need to Land Now

These are decisions I'd want signed off before spending more than a week on any of the above. Each has knock-on effects.

1. **Knowledge base storage shape.** Recommend Supabase + pgvector (already in stack) over a third-party vector DB (Pinecone, Weaviate). Reasoning: keeps tenancy boundary unified with RLS, no extra vendor, cheaper at pilot scale. Re-evaluate at >100 operators.
2. **Multi-tenancy boundary.** Recommend the Boots Portal Core pattern Damara already uses: `organizations` as tenant root, `org_members` for membership, RLS via `active_org_id()` and `has_role()`. No service-role bypass.
3. **LLM provider.** Stay on Anthropic (already wired). Use Claude Sonnet for Tier 3, Haiku for Tier 1 retrieval-grounded responses (lower cost, faster, sufficient when context is grounded). Prompt caching on the Tier 1 system prompt.
4. **Voice stack.** Browser Web Speech for STT in v1 (free, on-device); evaluate Deepgram or Whisper hosted if accuracy is poor in noisy environments. ElevenLabs for TTS only if voice persona is a meaningful differentiator — otherwise browser TTS.
5. **Integration architecture.** One adapter per source system, normalized to internal schema. Webhooks where supported, polling fallback. Never store partner credentials in app DB — use Supabase Vault or a dedicated secrets manager.
6. **Observability.** Sentry for errors, Supabase logs for DB, custom telemetry table for the pilot KPI metrics so they're queryable for the Impact Summary.
7. **Hosting.** Stay on Vercel for the Next.js app. Pilot SLA (99.5%) achievable on Pro. Consider Fly.io if SOC 2 audit drives infrastructure-isolation requirements.

---

## 7. Open Questions for Christina

These are the answers I need to scope, price, and commit to a delivery date with confidence.

### 7.1 Scope & ownership
1. **Am I building all of CAIT, or am I the build partner under Amp11?** Specifically — does Amp11 own the IP, the operator relationships, the commercial agreements? Or is this work-for-hire on a defined scope?
2. **Who owns the knowledge base content per operator?** Amp11, the operator, or jointly? This affects both legal terms and architecture (who can re-export, who can delete).
3. **Is the existing prototype the foundation we're extending, or do we treat May 5 as a clean restart?** I have an opinion (extend; the auth and shell are usable) but want her call.
4. **Is the brand identity (CAIT visual language, gold palette) finalized, or is rebrand on the table?** Affects whether I lock the design system now.

### 7.2 Pilot specifics
5. **Which operators are confirmed for Wave 1, and what is each one's scheduling + HRIS stack?** This drives D1 directly. Three operators = three integration plans.
6. **What does "1–2 manager users per location" really mean operationally?** Single shared device per location, or each manager has CAIT on their personal phone? Big difference for auth/SMS/push design.
7. **Voice-first — how strict?** PRD says voice-first. Does she expect first-pilot day-one voice interaction, or is text-with-voice-coming-soon acceptable for the 60-day pilot?
8. **Bilingual EN/ES — required at activation, or a Day-30 deliverable?**
9. **What's the SLA for Pilot Impact Summary generation?** Is this a manually-assembled deliverable for the first cohort, or does she expect the auto-generator working at activation?

### 7.3 Commercial & timeline
10. **What's the commercial model between Amp11 and Boots?** Fixed-fee build, retainer, equity, rev-share post-pilot? This needs to be on paper before deep work starts.
11. **What's the buffer if July 14 slips?** Pilots have hard date dependencies (operator readiness windows, Independence Day cutoff). What does she want to cut first if we're tight?
12. **Who handles operator onboarding calls and KB ingestion sessions in June?** That's a real-time commitment of 4–8 hours per operator. Amp11's lift, my lift, or shared?

### 7.4 Technical & data
13. **Is there an existing Amp11 backend I should know about?** I've been treating this as greenfield; if there's an existing data model or service I'm meant to integrate with, that changes everything.
14. **SOC 2 timing — required by pilot end, or a Year-1 commitment?** Affects whether SOC 2 roadmap is a serious workstream now or a checkbox on the website.
15. **Does she have evaluation criteria / a test set for "85%+ signal accuracy"?** Without ground truth, the KPI is unprovable.
16. **What HR data is the operator willing to expose for Day 2/30/90 flags?** Hire date is easy. Engagement signals, attendance, separation reasons — much harder.

### 7.5 Phase 2 / 3 implications
17. **Should I be designing now for the GM / district view (Phase 2) and predictive analytics?** Schema decisions made today either accommodate that or force a migration later. I'd recommend designing the schema with portfolio-tenant hierarchy in mind from day one — but only if that's the long-term partnership.

---

## 8. Risks & Dependencies

- **Operator integration readiness.** PRD says partners confirm system compatibility within 14 days of agreement. If credentials aren't in hand by mid-June, Tier 2 doesn't work for that partner — hard blocker for the headline KPIs.
- **Knowledge base content ingestion latency.** Operators rarely have SOPs / HR policies in clean digital form. Cleaning, structuring, and re-uploading for each operator is a real labor cost we need to scope.
- **Voice in restaurant noise.** Web Speech API accuracy degrades sharply in kitchen-floor noise. May force Deepgram/hosted Whisper, which is a cost line we haven't priced.
- **LLM cost variance under real load.** Tier 1 KB must take >70% of query volume or unit economics break. The eval set in B5 is the gating measurement.
- **Solo build capacity.** 10 weeks to a working pilot at 1–3 locations is achievable solo but tight. Wave 1 expansion to 30 units inside the 60-day pilot window will require either a second engineer or aggressive scope-cutting.

---

## 9. Recommended next step

A 60-minute working session with Christina against this document. Goal: get §7 questions answered, agree on commercial framing, and walk away with a signed scope for Phase A + B (foundation + KB) as the first paid block of work.

Everything past Phase B is sequenced and estimable but not commit-able until the pilot operators and their stacks are known.

---

*Confidential — Boots On The Ground AI working draft, May 2026. Not for external distribution without Damara's review.*
