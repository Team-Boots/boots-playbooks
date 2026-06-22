  
**BOOTS DEV SHOP**

**CAIT**  
**BUILD PARTNERSHIP PROPOSAL**

*Prototype to Pilot — A Technical Partnership for July 14, 2026 Launch*

| Prepared by | Boots On The Ground AI \- BOOTS Dev Shop · Damara Carlentine |
| :---- | :---- |
| **Prepared for** | Amp11 · Christina Coyle |
| **Date** | May 11, 2026 |
| **Document type** | Technical Build Partnership Proposal — Confidential |
| **Pilot target** | July 14, 2026 — 60-Day Active Pilot |

*CONFIDENTIAL — For authorized use by Amp11 and Boots On The Ground AI only.*

# **1\. Executive Summary**

This document is the technical bridge between the Amp11 product vision and the build that makes it real. It is written by Damara Carlentine, founder of Boots On The Ground AI, who has spent the past several weeks building cait-demo from the ground up — including significant unbilled pre-contract technical work — and has internalized the Amp11 PRD, the 60-day pilot structure, and the Phase 1–3 roadmap.

The purpose of this document is to give you and Amp11 a clear, honest read on three things:

* What has been built and proven in the cait-demo prototype.

* What the gap is between the prototype and a production CAIT system ready for the July 14 pilot.

* What the build plan looks like, sequenced to the pilot timeline, and what decisions need to be made now.

| BOTTOM LINE: The prototype validates the manager experience. The PRD describes a tiered intelligence platform with live operator data flowing through it. The build to bridge that gap is real — and that gap is exactly the work this partnership would engage Boots On The Ground AI to execute. |
| :---- |

This is not a vendor pitch. This is a peer-to-peer working document from a builder who has already started the work.

# **2\. What Has Been Built**

The cait-demo prototype is a Next.js / React / Supabase web application that demonstrates the conversational UX and visual identity of CAIT. The work completed to date — including architecture decisions, multi-tenant scaffolding, and the knowledge base pipeline — represents substantial engineering effort done prior to any formal contract.

## **2.1 Core Application Shell**

* Next.js 16 / React 19 / Tailwind v4 application, deployed on Vercel

* Supabase email-password authentication with session management

* Responsive mobile-first layout with bottom navigation and PWA structure

* Full admin shell: team management UI, action items CRUD, settings page, knowledge base upload flow

* Chat interface with voice input (Web Speech API), streaming response, and suggested prompts

* Shift Hub (manager handoff channel) with conversational Read-Out capture flow

* Pulse page with radar chart visualization of shift vibes across AM/PM/Late shifts

* Team roster with per-member detail pages, tenure timelines, and action linkage

## **2.2 Multi-Tenant Architecture (Phase 1 Complete)**

This is the most architecturally significant work completed to date. The multi-tenant system — modeled after the McHire operator-provisioning pattern — enables CAIT to run fully branded, roster-populated, context-aware demos for any prospect without code changes.

* TenantConfig type system with brand colors, restaurant context, team roster, actions, pulse checks, and knowledge docs per tenant

* Server-side tenant resolution via cookie (middleware) with environment variable fallback

* CSS variable injection that re-themes the entire application from a single config field — per-tenant brand colors, logos, and product name, zero page rewrites

* TenantSwitcher component with logo-aware dropdown, enabling live prospect-switching in demos

* McDonald's (Austin, TX) and Taco Deli (Circle C) fixtures with full roster, action, pulse, and vibes data built to reflect brand-specific operational realities

* Chat API route dynamically builds system prompt from active tenant — roster, vibes, pulse checks, brand addendum

## **2.3 Knowledge Base Pipeline (pgvector RAG — Merged)**

The foundational RAG pipeline is complete and merged to main. This is the infrastructure that will power Tier 1 guidance in production.

* Document upload endpoint: PDF, DOCX, TXT — validated, size-checked, and text-extracted via mammoth / pdf-parse

* Text chunking with configurable overlap (500-word chunks, 50-word overlap)

* OpenAI text-embedding-3-small embeddings, batched in groups of 20

* Supabase pgvector storage: documents and document\_chunks tables with location\_id scoping

* Document management API (GET / DELETE) with ownership verification via locations table

* Admin UI: upload area, document list with delete, knowledge base explainer panel

## **2.4 What the Prototype Is Not**

| HONEST ASSESSMENT: All business data is still demo-grade. There is no real multi-tenancy with per-user auth scoping, no real Tier 1 retrieval wired into chat, no real Tier 2 integrations, no persistence across sessions for actions or Read-Outs, and no voice beyond the browser Web Speech API. The prototype proves the manager experience — it does not yet run a shift. |
| :---- |

# **3\. Gap Analysis — PRD vs. Prototype**

The table below maps every Amp11 PRD requirement against its prototype state and the gap that must be closed before the July 14 pilot. This is a complete, honest assessment — not a sales document.

| Requirement | Prototype State | Gap Assessment |
| :---- | :---- | :---- |
| **F1 · Shift Read-In** | Dashboard with static data — no scheduling/HR feed, no prior Read-Out loop | Major — Needs Tier 2 \+ loop logic |
| **F2 · Real-Time Guidance** | Direct Anthropic SDK call, hardcoded prompt, no knowledge base or retrieval | Major — Core economic story; KB must exist or LLM costs become unbounded |
| **F3 · Shift Read-Out** | Shift Hub modal exists but is not structured, not persisted, not looped back | Major — Schema, capture flow, and loop closure needed |
| **F4 · New Hire Signals** | Static status enum on hardcoded data; no tenure logic, no HR feed | Major — Requires HRIS integration \+ scheduled signal jobs |
| **F5 · Pulse Check** | Three hardcoded sample responses \+ static vibes gauge | Moderate — Schema and aggregation logic; no external dependency |
| **F6 · Integrations** | None — 7shifts, HotSchedules, ADP, Paylocity, R365 all unbuilt | Major — Each integration is its own scoped effort |
| **Voice-first** | Text-only chat interface | Major — Browser STT/TTS or hosted Deepgram/ElevenLabs |
| **EN/ES Bilingual** | English only throughout | Moderate — i18n strings \+ bilingual prompt \+ locale-aware retrieval |
| **Mobile-native \+ SMS** | Responsive web, no PWA offline, no native, no SMS | Major — SMS (Twilio) is a separate channel architecture |
| **Multi-tenancy** | Single demo org; no tenant-scoped auth or per-tenant RLS | Major — Foundational before any real data lands |
| **99.5% SLA \+ Observability** | Vercel default; no uptime monitoring, no Sentry, no telemetry | Moderate — Sentry \+ structured logging \+ pilot KPI telemetry table |

# **4\. Build Plan — Sequenced to the Pilot Timeline**

Pilot launch: July 14, 2026\. Onboarding window: June 2026 (4 weeks pre-activation). Today: May 11, 2026\. Working time before activation: approximately 9–10 weeks.

This sequencing targets a working pilot at 1–3 partner locations by July 14\. Wave 1 expansion to 30 units fans out as integrations stabilize.

**Phase A — Foundation**  
*Weeks 1–3 · May 2026*

* Supabase schema: organizations, org\_members (owner/admin/manager), locations, team\_members, pulse\_checks, action\_items, read\_outs, read\_ins, kb\_documents, kb\_chunks — RLS on every table keyed to active\_org\_id() and has\_role()

* Replace demo-data.ts with Supabase queries via @supabase/ssr server clients. Keep one demo org seeded for sales demos.

* Sentry integration \+ structured logging. Vercel environment separation (preview / pilot / prod).

* Initial SOC 2 readiness checklist: encryption-at-rest confirmation, access logs, audit trail table.

**Phase B — Tier 1 Knowledge Base**  
*Weeks 2–5 · May–early June (parallel with A)*

* Wire existing pgvector pipeline into the live chat route: retrieve top-k chunks → Anthropic with grounded context \+ source attribution in response

* Per-operator KB versioning: documents are version-stamped, rollbacks are clean

* Admin UI for operator (or Amp11 ops) to upload, tag, and version documents

* Eval set: 30–50 ground-truth Q\&A pairs per operator type to gate the 85%+ signal accuracy KPI

**Phase C — Shift Loop Persistence**  
*Weeks 4–7 · June 2026*

* Read-Out capture: conversational flow \+ structured schema (incidents, follow-ups, staffing notes, next-manager flags)

* Read-In generator: server-side function assembling last Read-Out \+ Tier 2 staffing \+ new-hire flags \+ open action items into a briefing payload

* New-hire signal job: pg\_cron Day 2/30/90 evaluation against HRIS tenure data → action items \+ manager notification

* Pulse-check aggregation job: rolling 7/30/90-day signal summaries

**Phase D — Tier 2 Integrations**  
*Weeks 5–9 · June–early July*

* Per pilot partner: identify their scheduling \+ HRIS stack, build only those connectors (likely 7shifts or HotSchedules \+ Paylocity or ADP — two integrations per partner for MVP)

* OAuth 2.0 \+ read-only credentials. Webhook receivers for new-hire and shift-change events.

* Per-partner data mapping layer: their employee record → CAIT's team\_members schema

* Fallback CSV upload for any partner not yet integrated by activation

**Phase E — Channels & Polish**  
*Weeks 7–10 · late June–mid July*

* Voice in/out via browser Web Speech API (STT) \+ Anthropic streaming \+ ElevenLabs or browser TTS — tested in actual restaurant noise conditions

* EN/ES: locale-aware prompts, translated UI strings, language auto-detect on input

* SMS fallback via Twilio — only if a pilot partner specifically requires it; otherwise defer to Phase 2

* Mobile UX hardening: install-as-PWA, offline KB cache via service worker

* Pilot Impact Dashboard: usage metrics, signal accuracy, routing breakdown — surfaced to Amp11 \+ operator partners

**Phase F — Pilot Launch & Iteration**  
*July 14 → September 12, 2026*

* Mid-pilot Day 30 review build: usage metrics, accuracy ratings, response-time distributions, Tier 1/2/3 routing breakdown

* Per-operator hot-fix lane (config, not code, where possible)

* Pilot Impact Summary generator: auto-draft from telemetry, manual polish for delivery

# **5\. Architecture Decisions to Land Now**

These decisions have knock-on effects on every phase above. They need a resolution before more than a week of build time is committed.

| Decision | Recommendation | Rationale |
| :---- | :---- | :---- |
| Knowledge base storage | Supabase \+ pgvector (already wired) | Keeps tenancy boundary unified with RLS; no extra vendor; cheaper at pilot scale. Re-evaluate at \>100 operators. |
| Multi-tenancy pattern | organizations → org\_members → locations with RLS via active\_org\_id() | Matches Boots Portal Core pattern already proven in production. No service-role bypass. |
| LLM provider | Anthropic — Sonnet for Tier 3, Haiku for Tier 1 (grounded) | Already integrated. Prompt caching on Tier 1 system prompt cuts cost significantly. |
| Voice stack | Browser Web Speech API for STT in v1; evaluate Deepgram if accuracy poor in kitchen noise | Free, on-device, zero latency. ElevenLabs for TTS only if voice persona is a meaningful differentiator. |
| Integration architecture | One adapter per source system, normalized to internal schema. Webhooks where supported, polling fallback. | Never store partner credentials in app DB — use Supabase Vault or dedicated secrets manager. |
| Hosting | Vercel for Next.js app. 99.5% SLA achievable on Pro. | Consider Fly.io if SOC 2 audit drives infrastructure-isolation requirements. |
| SOC 2 timing | OPEN — needs Christina's input | Affects whether SOC 2 is a serious workstream now or a Year-1 roadmap item. |

# **6\. Open Questions Before Scoping**

These are the questions that determine scope, pricing, and a committed delivery date. They are asked transparently because the answers materially change the build plan.

## **6.1 Scope & Ownership**

* Am I building all of CAIT, or am I the build partner under Amp11? Who owns the IP, the operator relationships, the commercial agreements?

* Who owns the knowledge base content per operator — Amp11, the operator, or jointly? This affects both legal terms and architecture.

* Is the existing prototype the foundation we are extending, or do we treat today as a clean restart? (My position: extend — the auth shell, tenant system, and KB pipeline are production-grade starting points.)

* Is the CAIT brand identity and visual language finalized, or is rebrand on the table?

## **6.2 Pilot Specifics**

* Which operators are confirmed for Wave 1, and what is each one's scheduling \+ HRIS stack? This drives Phase D integration planning directly.

* What does '1–2 manager users per location' mean operationally — shared device per location, or each manager's personal phone?

* Voice-first: is day-one voice interaction required at pilot activation, or is text-with-voice-coming-soon acceptable for the 60-day pilot?

* EN/ES bilingual: required at activation, or a Day-30 deliverable?

* Pilot Impact Summary: manually assembled for first cohort, or does the auto-generator need to be working at activation?

## **6.3 Commercial & Timeline**

* What is the commercial model between Amp11 and Boots? Fixed-fee build, retainer, equity, rev-share post-pilot? This needs to be on paper before deep work starts.

* What is the buffer if July 14 slips? What scope gets cut first if we are tight?

* Who handles operator onboarding calls and KB ingestion sessions in June? That is a real-time commitment of 4–8 hours per operator.

## **6.4 Technical & Data**

* Is there an existing Amp11 backend to know about? This has been treated as greenfield — if an existing data model or service exists, the plan changes.

* SOC 2 timing — required by pilot end, or a Year-1 commitment?

* Does Amp11 have an evaluation criteria set for the 85%+ signal accuracy KPI? Without ground truth, the KPI is unprovable at pilot end.

* What HR data is each operator willing to expose for Day 2/30/90 flags? Hire date is easy. Engagement signals and attendance are much harder.

## **6.5 Phase 2 Schema Implications**

* Should the schema be designed now for GM/district view (Phase 2\) and predictive analytics? Decisions made today either accommodate that or force a migration. Recommendation: design the organizations table with portfolio-tenant hierarchy from day one — but only if this is a long-term partnership.

# **7\. Risks & Dependencies**

| Risk | Severity | Mitigation |
| :---- | :---- | :---- |
| Operator integration readiness | High | If credentials are not in hand by mid-June, Tier 2 does not work for that partner. Hard blocker for headline KPIs. |
| KB content ingestion latency | High | Operators rarely have SOPs in clean digital form. Cleaning and re-uploading is a real labor cost requiring scoping. |
| Voice in restaurant noise | Medium | Web Speech API accuracy degrades in kitchen-floor noise. May force Deepgram/hosted Whisper — a cost line not yet priced. |
| LLM cost variance under load | High | Tier 1 KB must resolve \>70% of query volume or unit economics break. Eval set in Phase B is the gate. |
| Solo build capacity | High | 9–10 weeks to a working pilot at 1–3 locations is achievable but tight. Wave 1 to 30 units inside the 60-day pilot will require either a second engineer or aggressive scope-cutting. |
| IP and commercial terms | High | Significant pre-contract work has already been completed. Commercial terms must be finalized before Phase A work begins. |

# **8\. Recommended Next Step**

A 60-minute working session against this document. Goal: answer the §6 questions, agree on commercial framing, and walk away with a signed scope for Phase A \+ B (foundation \+ knowledge base) as the first paid block of work.

Everything past Phase B is sequenced and estimable, but not commit-able until the pilot operators and their stacks are known. Phase A \+ B can start immediately once commercial terms are agreed — and both need to be underway by no later than May 19 to hit the July 14 date.

| BOOTS ON THE GROUND AI POSITION: Substantial pre-contract technical work has been completed in good faith. Boots brings production-grade engineering discipline, deep enterprise AI experience, and direct familiarity with the Amp11 vision. The expectation is that the commercial structure reflects the level of investment and expertise being brought to this partnership — not a freelancer-for-hire arrangement. |
| :---- |

*Confidential — Boots On The Ground AI working document, May 2026\. Not for external distribution without Damara's review.*