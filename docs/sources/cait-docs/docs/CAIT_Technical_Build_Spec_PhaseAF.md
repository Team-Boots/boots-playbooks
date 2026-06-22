**BOOTS ON THE GROUND AI**

**CAIT**  
**TECHNICAL BUILD SPECIFICATION**  
**Phase A through Phase F — Claude Code Execution Guide**

| Field | Value |
| :---- | :---- |
| Document type | Technical Build Specification — Claude Code Executor |
| Baseline | github.com/BootsAgentAI/cait — current main branch |
| Stack | Next.js 16 · React 19 · Tailwind v4 · Supabase · Anthropic · OpenAI (embeddings) · Vercel |
| Executor | Damara Carlentine running Claude Code |
| Pilot target | July 14, 2026 — 60-Day Active Pilot at 1–3 partner locations |
| Build window | \~9–10 weeks from May 11, 2026 |
| Document status | Working draft · May 11, 2026 |

*CONFIDENTIAL — Boots On The Ground AI internal document. Not for external distribution.*

# **1\. Project Context for Claude**

This specification is written for Claude Code executing work on the CAIT codebase. Read this section before every session touching this codebase.

## **1.1 What CAIT Is**

CAIT is an AI shift manager for QSR restaurant operators — voice-first, bilingual (EN/ES), mobile-native. It runs the Shift Loop: Read-In (pre-shift briefing) → Guidance (real-time Q\&A grounded in operator policies) → Read-Out (structured handoff). It is being built as a product for Amp11 (Christina Coyle) with a paid pilot launching July 14, 2026\.

## **1.2 Repository Baseline**

The baseline is the current main branch at github.com/BootsAgentAI/cait. The following work is already merged and must NOT be re-implemented:

* Next.js 16 / React 19 / Tailwind v4 application shell with Supabase auth

* Full multi-tenant system: TenantConfig type, registry, resolver, context, CSS variable injection, TenantSwitcher — fully operational with McDonald's and Taco Deli fixtures

* pgvector RAG pipeline (feature/pgvector-rag, merged): upload endpoint, chunker, embedding via OpenAI text-embedding-3-small, documents \+ document\_chunks tables

* Chat API route (/api/chat) with Anthropic SDK, dynamic system prompt from tenant context, mock fallback

* Full admin shell: team CRUD, action items, settings, knowledge base upload UI

* Shift Hub, Pulse page, Team roster pages — all wired to useTenant()

## **1.3 Critical Rules — Non-Negotiable**

| ⚠ NEVER: Use any TypeScript. Always define proper types. No @ts-ignore or @ts-nocheck. |
| :---- |

| ⚠ NEVER: Install new npm packages without asking Damara first. When approved, use exact version pinning — no ^ or \~ in package.json. |
| :---- |

| ⚠ NEVER: Bypass Supabase RLS with service role key unless Damara explicitly approves for a specific operation. |
| :---- |

| ⚠ NEVER: Modify files outside the scope of the current task. One logical change per commit. Feature branch for every task. |
| :---- |

| ⚠ NEVER: Change database schema without showing the migration SQL to Damara first and verifying the existing table structure. |
| :---- |

| ALWAYS: Run npm run lint and npx tsc \--noEmit after code changes. Both must be clean before declaring work done. |
| :---- |

| ALWAYS: Work on a feature branch: git checkout \-b feature/\[task-name\]. Descriptive commit messages in imperative tense. |
| :---- |

## **1.4 Protected Files — Require Special Handling**

These files have high blast-radius. Prepare a diff as text and have Damara apply it rather than editing directly:

* middleware.ts — auth \+ tenant cookie writer; any change affects every request

* next.config.ts — build configuration

* package.json and package-lock.json — dependency manifest

* .env\* — environment variables

* vercel.json — deployment configuration

* supabase/migrations/\* — database migrations (show SQL first, always)

* .github/workflows/\* — CI/CD pipeline

| NOTE: src/lib/tenant/resolve.ts is server-only (imports next/headers). Never import it from a client component. The cookie.ts / context.tsx split is intentional and load-bearing. |
| :---- |

## **1.5 Environment Variables**

Required in all environments. Never hardcode. Never commit. Use Vercel environment variable management for preview/pilot/prod separation.

| Required .env.local |
| :---- |
| \# Supabase NEXT\_PUBLIC\_SUPABASE\_URL= NEXT\_PUBLIC\_SUPABASE\_ANON\_KEY= SUPABASE\_SERVICE\_ROLE\_KEY=     \# only for server-side admin ops — use sparingly   \# Anthropic ANTHROPIC\_API\_KEY=   \# OpenAI (embeddings only) OPENAI\_API\_KEY=   \# Tenant NEXT\_PUBLIC\_DEFAULT\_TENANT=mcdonalds-austin   \# Optional SENTRY\_DSN= TWILIO\_ACCOUNT\_SID=            \# Phase E only if SMS required TWILIO\_AUTH\_TOKEN=             \# Phase E only ELEVENLABS\_API\_KEY=            \# Phase E only if TTS required |

# **2\. Database Schema — Phase A Foundation**

This is the target Supabase schema for Phase A. Always verify existing table structure before running any migration. The pgvector pipeline (documents, document\_chunks) is already in place — do not recreate it.

## **2.1 Core Multi-Tenant Tables**

| supabase/migrations/001\_core\_tenancy.sql |
| :---- |
| \-- organizations: tenant root CREATE TABLE organizations (   id          UUID PRIMARY KEY DEFAULT gen\_random\_uuid(),   name        TEXT NOT NULL,   slug        TEXT UNIQUE NOT NULL,   status      TEXT NOT NULL DEFAULT 'trial' CHECK (status IN ('trial','active','suspended','churned')),   brand\_config JSONB,           \-- optional: overrides for TenantConfig shape   created\_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),   updated\_at  TIMESTAMPTZ NOT NULL DEFAULT NOW() );   \-- org\_members: user ↔ org membership with role CREATE TABLE org\_members (   id              UUID PRIMARY KEY DEFAULT gen\_random\_uuid(),   org\_id          UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,   user\_id         UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,   role            TEXT NOT NULL CHECK (role IN ('owner','admin','manager','viewer')),   created\_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),   UNIQUE(org\_id, user\_id) );   \-- locations: a single restaurant/unit within an org CREATE TABLE locations (   id              UUID PRIMARY KEY DEFAULT gen\_random\_uuid(),   org\_id          UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,   name            TEXT NOT NULL,   address         TEXT,   timezone        TEXT NOT NULL DEFAULT 'America/Chicago',   brand\_family    TEXT,   created\_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),   updated\_at      TIMESTAMPTZ NOT NULL DEFAULT NOW() ); |

## **2.2 Operational Tables**

| supabase/migrations/002\_operational\_tables.sql |
| :---- |
| \-- team\_members: employees at a location CREATE TABLE team\_members (   id              UUID PRIMARY KEY DEFAULT gen\_random\_uuid(),   location\_id     UUID NOT NULL REFERENCES locations(id) ON DELETE CASCADE,   name            TEXT NOT NULL,   role            TEXT NOT NULL CHECK (role IN ('crew','shift\_lead','assistant\_manager','general\_manager')),   status          TEXT NOT NULL CHECK (status IN ('new','active','star','at\_risk')),   start\_date      DATE NOT NULL,   tenure\_days     INTEGER GENERATED ALWAYS AS (CURRENT\_DATE \- start\_date) STORED,   skills          TEXT\[\],   notes           TEXT,   next\_check\_in   DATE,   created\_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),   updated\_at      TIMESTAMPTZ NOT NULL DEFAULT NOW() );   \-- action\_items CREATE TABLE action\_items (   id              UUID PRIMARY KEY DEFAULT gen\_random\_uuid(),   location\_id     UUID NOT NULL REFERENCES locations(id) ON DELETE CASCADE,   team\_member\_id  UUID REFERENCES team\_members(id) ON DELETE SET NULL,   type            TEXT NOT NULL CHECK (type IN ('check\_in','recognition','training','follow\_up','pulse')),   priority        TEXT NOT NULL CHECK (priority IN ('high','medium','low')),   title           TEXT NOT NULL,   description     TEXT,   due\_date        DATE,   completed       BOOLEAN NOT NULL DEFAULT FALSE,   completed\_at    TIMESTAMPTZ,   created\_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),   updated\_at      TIMESTAMPTZ NOT NULL DEFAULT NOW() );   \-- pulse\_checks CREATE TABLE pulse\_checks (   id              UUID PRIMARY KEY DEFAULT gen\_random\_uuid(),   location\_id     UUID NOT NULL REFERENCES locations(id) ON DELETE CASCADE,   team\_member\_id  UUID NOT NULL REFERENCES team\_members(id) ON DELETE CASCADE,   sentiment       TEXT NOT NULL CHECK (sentiment IN ('positive','neutral','negative')),   response        TEXT NOT NULL,   flags           TEXT\[\],   check\_date      DATE NOT NULL DEFAULT CURRENT\_DATE,   created\_at      TIMESTAMPTZ NOT NULL DEFAULT NOW() ); |

## **2.3 Shift Loop Tables**

| supabase/migrations/003\_shift\_loop\_tables.sql |
| :---- |
| \-- read\_outs: structured end-of-shift handoff CREATE TABLE read\_outs (   id              UUID PRIMARY KEY DEFAULT gen\_random\_uuid(),   location\_id     UUID NOT NULL REFERENCES locations(id) ON DELETE CASCADE,   submitted\_by    UUID NOT NULL REFERENCES auth.users(id),   shift\_date      DATE NOT NULL,   shift\_type      TEXT NOT NULL CHECK (shift\_type IN ('am','pm','late')),   incidents       TEXT,   follow\_ups      TEXT,   staffing\_notes  TEXT,   next\_manager\_flags TEXT,   raw\_transcript  TEXT,          \-- full conversational capture   created\_at      TIMESTAMPTZ NOT NULL DEFAULT NOW() );   \-- read\_ins: pre-shift briefing payload (generated, not user-entered) CREATE TABLE read\_ins (   id              UUID PRIMARY KEY DEFAULT gen\_random\_uuid(),   location\_id     UUID NOT NULL REFERENCES locations(id) ON DELETE CASCADE,   generated\_for   UUID NOT NULL REFERENCES auth.users(id),   shift\_date      DATE NOT NULL,   shift\_type      TEXT NOT NULL CHECK (shift\_type IN ('am','pm','late')),   prior\_read\_out\_id UUID REFERENCES read\_outs(id),   briefing\_payload JSONB NOT NULL,  \-- assembled by read\_in generator function   generated\_at    TIMESTAMPTZ NOT NULL DEFAULT NOW() );   \-- audit\_events: lightweight audit trail (SOC 2 readiness) CREATE TABLE audit\_events (   id              UUID PRIMARY KEY DEFAULT gen\_random\_uuid(),   org\_id          UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,   user\_id         UUID REFERENCES auth.users(id),   event\_type      TEXT NOT NULL,   resource\_type   TEXT,   resource\_id     UUID,   metadata        JSONB,   created\_at      TIMESTAMPTZ NOT NULL DEFAULT NOW() ); |

## **2.4 Row-Level Security (RLS) — Required on Every Table**

| supabase/migrations/004\_rls\_policies.sql |
| :---- |
| \-- Pattern: every table uses active\_org\_id() via org membership \-- Apply this pattern to all tables above   ALTER TABLE locations ENABLE ROW LEVEL SECURITY;   \-- Helper function (create once) CREATE OR REPLACE FUNCTION active\_org\_id() RETURNS UUID LANGUAGE sql STABLE SECURITY DEFINER AS $$   SELECT org\_id FROM org\_members   WHERE user\_id \= auth.uid()   LIMIT 1; $$;   CREATE OR REPLACE FUNCTION has\_role(required\_role TEXT) RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER AS $$   SELECT EXISTS (     SELECT 1 FROM org\_members     WHERE user\_id \= auth.uid()     AND org\_id \= active\_org\_id()     AND role \= required\_role   ); $$;   \-- Example RLS policy (repeat for every table) CREATE POLICY "locations\_org\_isolation" ON locations USING (org\_id \= active\_org\_id());   CREATE POLICY "locations\_managers\_can\_read" ON locations FOR SELECT USING (org\_id \= active\_org\_id());   CREATE POLICY "locations\_admins\_can\_write" ON locations FOR INSERT WITH CHECK (   org\_id \= active\_org\_id() AND has\_role('admin') OR has\_role('owner') ); |

# **3\. Phase A — Foundation**

**Phase A — Foundation**  
*Weeks 1–3 · May 2026 · Goal: persistent, multi-tenant, production-observable*

## **A1. Replace demo-data.ts with Supabase Queries**

The multi-tenant TenantConfig shape (src/lib/tenant/types.ts) is preserved as the runtime type. The implementation switches from file-based fixtures to Supabase queries that populate the same shape.

**Implementation approach:**

* Create src/lib/tenant/db.ts — server-side function getTenantConfigFromDB(orgId: string): Promise\<TenantConfig\>

* Queries: organizations JOIN org\_members JOIN locations \+ team\_members \+ action\_items \+ pulse\_checks

* Update getActiveTenantServer() in resolve.ts to call getTenantConfigFromDB() when SUPABASE env vars are set; fall back to file-based registry for demo-only sessions

* Keep one seeded demo org (mcdonalds-austin) in the DB for sales demos — seed script in supabase/seed.sql

* Delete src/lib/tenant/fixtures/ only after seed is verified

| ⚠ VERIFY FIRST: Check existing table structure with SELECT \* FROM information\_schema.columns WHERE table\_name \= 'documents' before creating any migration. The pgvector pipeline may have already created documents and document\_chunks. |
| :---- |

## **A2. Sentry Integration**

Install Sentry for error monitoring. Requires Damara approval before npm install.

| Sentry setup |
| :---- |
| \# Ask Damara for approval before running: \# npm install @sentry/nextjs@8.x.x  (check latest stable, exact pin)   \# sentry.client.config.ts import \* as Sentry from "@sentry/nextjs"; Sentry.init({   dsn: process.env.SENTRY\_DSN,   tracesSampleRate: 0.1,   environment: process.env.VERCEL\_ENV ?? "development", });   \# sentry.server.config.ts — same pattern \# sentry.edge.config.ts — same pattern |

## **A3. Vercel Environment Separation**

* Create three Vercel environments: Development, Preview (pilot-staging), Production

* Environment variables scoped per environment — pilot operators get production env only

* Preview URLs use preview DB (separate Supabase project or separate schema)

## **A4. SOC 2 Readiness Checklist**

Minimum viable SOC 2 posture for pilot. Full audit is a Year-1 workstream — flag as open with Christina.

| Control | Implementation | Status |
| :---- | :---- | :---- |
| Encryption at rest | Supabase default (AES-256) | Verify in Supabase dashboard |
| Encryption in transit | TLS 1.2+ enforced by Vercel \+ Supabase | Verify in Vercel SSL settings |
| Access logs | audit\_events table (see schema) | Build in Phase A |
| Principle of least privilege | RLS on every table; no service role in app code | Enforce in Phase A |
| Secret management | Vercel env vars; Supabase Vault for partner credentials | Phase D |
| Data retention policy | Document retention windows for read\_outs, audit\_events | Define with Christina |

# **4\. Phase B — Tier 1 Knowledge Base**

**Phase B — Tier 1 Knowledge Base**  
*Weeks 2–5 · May–early June · Parallel with Phase A*

The pgvector pipeline (upload → chunk → embed → store) is already merged. Phase B wires it into the live chat route and makes it operator-scoped.

## **B1. Wire RAG into Chat Route**

Current state: /api/chat calls Anthropic directly with a hardcoded system prompt. Target: retrieve top-k relevant chunks from document\_chunks, inject as context, then call Anthropic.

| src/app/api/chat/route.ts — retrieveContext |
| :---- |
| // src/app/api/chat/route.ts — add before Anthropic call   import { createClient } from "@/lib/supabase/server";   async function retrieveContext(   query: string,   locationId: string,   topK: number \= 5 ): Promise\<string\> {   const supabase \= await createClient();     // Embed the query using OpenAI   const embeddingResponse \= await openai.embeddings.create({     model: "text-embedding-3-small",     input: query,   });   const queryEmbedding \= embeddingResponse.data\[0\].embedding;     // pgvector similarity search — scoped to location   const { data: chunks, error } \= await supabase.rpc("match\_documents", {     query\_embedding: queryEmbedding,     match\_threshold: 0.75,     match\_count: topK,     p\_location\_id: locationId,   });     if (error || \!chunks?.length) return "";     return chunks     .map((c: { content: string; document\_id: string }) \=\>       \`\[Source: doc-${c.document\_id.slice(0, 8)}\] ${c.content}\`     )     .join("   \---   "); } |

| supabase/migrations/005\_match\_documents.sql |
| :---- |
| \-- Supabase function for vector similarity search \-- Add to supabase/migrations/005\_match\_documents.sql   CREATE OR REPLACE FUNCTION match\_documents(   query\_embedding VECTOR(1536),   match\_threshold FLOAT,   match\_count INT,   p\_location\_id UUID ) RETURNS TABLE (   id UUID,   document\_id UUID,   content TEXT,   similarity FLOAT ) LANGUAGE plpgsql SECURITY DEFINER AS $$ BEGIN   RETURN QUERY   SELECT     dc.id,     dc.document\_id,     dc.content,     1 \- (dc.embedding \<=\> query\_embedding) AS similarity   FROM document\_chunks dc   WHERE dc.location\_id \= p\_location\_id     AND 1 \- (dc.embedding \<=\> query\_embedding) \> match\_threshold   ORDER BY dc.embedding \<=\> query\_embedding   LIMIT match\_count; END; $$; |

## **B2. Update System Prompt to Include Retrieved Context**

| src/app/api/chat/route.ts — prompt update |
| :---- |
| // In buildSystemPrompt() — add after existing prompt content   function buildSystemPrompt(tenant: TenantConfig, retrievedContext: string): string {   const basePrompt \= \`...\`; // existing prompt     const contextSection \= retrievedContext     ? \`   \#\# Retrieved Knowledge Base Context The following content was retrieved from this operator's knowledge base. Use it as your primary source when answering. Always attribute with \[KB\] when using it.   ${retrievedContext}\`     : "";     return basePrompt \+ contextSection; } |

## **B3. Eval Set — Gate for 85%+ Signal Accuracy**

Before pilot activation, build a ground-truth Q\&A set per operator type. This is the only way to verify the 85%+ signal accuracy KPI.

* Create supabase/eval/mcdonalds-qa.json — 30–50 question/expected-answer pairs using McDonald's fixture policies

* Create scripts/eval-kb.ts — script that runs each question through the RAG pipeline and scores against expected answers

* Gate: pilot activation blocked if eval score \< 85%

* Score each answer as: exact match / semantically equivalent / partial / miss

# **5\. Phase C — Shift Loop Persistence**

**Phase C — Shift Loop Persistence**  
*Weeks 4–7 · June 2026*

## **C1. Read-Out Capture API**

The Shift Hub page already has a conversational capture flow (handoffQuestions array \+ handleHandoffSubmit). Phase C persists it to the database.

| src/app/api/read-out/route.ts |
| :---- |
| // src/app/api/read-out/route.ts import { z } from "zod"; import { createClient } from "@/lib/supabase/server";   const ReadOutSchema \= z.object({   locationId: z.string().uuid(),   shiftType: z.enum(\["am", "pm", "late"\]),   shiftDate: z.string().regex(/^d{4}-d{2}-d{2}$/),   incidents: z.string().optional(),   followUps: z.string().optional(),   staffingNotes: z.string().optional(),   nextManagerFlags: z.string().optional(),   rawTranscript: z.string().optional(), });   export async function POST(req: NextRequest) {   try {     const supabase \= await createClient();     const { data: { user }, error: authError } \= await supabase.auth.getUser();     if (authError || \!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });       const body \= await req.json();     const parsed \= ReadOutSchema.safeParse(body);     if (\!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });       const { data, error } \= await supabase       .from("read\_outs")       .insert({ ...parsed.data, submitted\_by: user.id })       .select("id")       .single();       if (error) return NextResponse.json({ error: "Failed to save Read-Out" }, { status: 500 });     return NextResponse.json({ id: data.id });   } catch (err) {     console.error("Read-Out POST error:", err);     return NextResponse.json({ error: "Internal server error" }, { status: 500 });   } } |

## **C2. Read-In Generator**

Server-side function that assembles the pre-shift briefing payload. Called when a manager initiates 'Start my shift' or via scheduled push.

| src/lib/read-in/generate.ts |
| :---- |
| // src/lib/read-in/generate.ts   import type { SupabaseClient } from "@supabase/supabase-js";   interface ReadInPayload {   priorReadOut: {     incidents: string | null;     followUps: string | null;     nextManagerFlags: string | null;   } | null;   newHireFlags: Array\<{     teamMemberId: string;     name: string;     tenureDays: number;     milestone: "day\_2" | "day\_30" | "day\_90";   }\>;   openActions: Array\<{     id: string;     title: string;     priority: string;     teamMemberName: string | null;   }\>;   staffingSummary: string;  // Phase D: populated from scheduling integration }   export async function generateReadIn(   supabase: SupabaseClient,   locationId: string,   shiftDate: string,   shiftType: "am" | "pm" | "late" ): Promise\<ReadInPayload\> {   // 1\. Get prior Read-Out (most recent for this location)   const { data: priorReadOut } \= await supabase     .from("read\_outs")     .select("incidents, follow\_ups, next\_manager\_flags")     .eq("location\_id", locationId)     .order("created\_at", { ascending: false })     .limit(1)     .maybeSingle();     // 2\. Get new hire flags (Day 2/30/90 windows)   const { data: newHires } \= await supabase     .from("team\_members")     .select("id, name, tenure\_days")     .eq("location\_id", locationId)     .eq("status", "new")     .in("tenure\_days", \[2, 30, 90\]);     // 3\. Get open action items   const { data: openActions } \= await supabase     .from("action\_items")     .select("id, title, priority, team\_members(name)")     .eq("location\_id", locationId)     .eq("completed", false)     .order("priority");     return {     priorReadOut: priorReadOut ? {       incidents: priorReadOut.incidents,       followUps: priorReadOut.follow\_ups,       nextManagerFlags: priorReadOut.next\_manager\_flags,     } : null,     newHireFlags: (newHires ?? \[\]).map(m \=\> ({       teamMemberId: m.id,       name: m.name,       tenureDays: m.tenure\_days,       milestone: m.tenure\_days \=== 2 ? "day\_2" : m.tenure\_days \=== 30 ? "day\_30" : "day\_90",     })),     openActions: (openActions ?? \[\]).map(a \=\> ({       id: a.id,       title: a.title,       priority: a.priority,       teamMemberName: (a.team\_members as { name: string } | null)?.name ?? null,     })),     staffingSummary: "Scheduling integration pending (Phase D)",   }; } |

## **C3. New Hire Signal Job (pg\_cron)**

| supabase/migrations/006\_new\_hire\_signals.sql |
| :---- |
| \-- Enable pg\_cron extension (Supabase: enable in dashboard) \-- supabase/migrations/006\_new\_hire\_signals.sql   \-- Function: scan for Day 2/30/90 team members and create action items CREATE OR REPLACE FUNCTION generate\_new\_hire\_action\_items() RETURNS void LANGUAGE plpgsql SECURITY DEFINER AS $$ DECLARE   milestone\_days INT\[\] := ARRAY\[2, 30, 90\];   d INT;   rec RECORD; BEGIN   FOREACH d IN ARRAY milestone\_days LOOP     FOR rec IN       SELECT tm.id, tm.name, tm.location\_id       FROM team\_members tm       WHERE tm.status \= 'new'         AND tm.tenure\_days \= d         AND NOT EXISTS (           SELECT 1 FROM action\_items ai           WHERE ai.team\_member\_id \= tm.id             AND ai.title LIKE 'Day ' || d || '%'         )     LOOP       INSERT INTO action\_items (location\_id, team\_member\_id, type, priority, title, description)       VALUES (         rec.location\_id,         rec.id,         'check\_in',         CASE WHEN d \= 2 THEN 'high' WHEN d \= 30 THEN 'high' ELSE 'medium' END,         'Day ' || d || ' Check-In — ' || rec.name,         'Automatic milestone flag. Day ' || d || ' is a critical churn window. Connect with ' || rec.name || ' today.'       );     END LOOP;   END LOOP; END; $$;   \-- Schedule daily at 6 AM local (adjust timezone per location in Phase D) SELECT cron.schedule('new-hire-signals', '0 6 \* \* \*', 'SELECT generate\_new\_hire\_action\_items()'); |

# **6\. Phase D — Tier 2 Integrations**

**Phase D — Tier 2 Integrations**  
*Weeks 5–9 · June–early July 2026*

| ⚠ OPEN DECISION: Phase D scope is entirely determined by which pilot operators are confirmed and what scheduling/HRIS systems they use. Do not build any integration until a specific operator's stack is confirmed. This section documents the architecture pattern — not pre-approved packages. |
| :---- |

## **D1. Integration Architecture Pattern**

| src/lib/integrations/types.ts |
| :---- |
| // src/lib/integrations/types.ts   export interface SchedulingAdapter {   getShiftCoverage(locationId: string, date: string): Promise\<ShiftCoverage\>;   getStaffingLevel(locationId: string, date: string): Promise\<StaffingLevel\>;   onShiftChange(webhook: unknown): Promise\<void\>; }   export interface HRISAdapter {   getNewHires(locationId: string, sinceDays: number): Promise\<NewHireRecord\[\]\>;   getEmployeeTenure(employeeId: string): Promise\<TenureRecord\>;   getSeparationEvents(locationId: string, sinceDays: number): Promise\<SeparationEvent\[\]\>; }   export interface ShiftCoverage {   date: string;   scheduledCount: number;   confirmedCount: number;   calloutCount: number;   coveragePercent: number; }   export interface NewHireRecord {   externalId: string;   name: string;   startDate: string;   tenureDays: number; } |

## **D2. Credential Storage — Never in App DB**

| supabase/migrations/007\_partner\_integrations.sql |
| :---- |
| \-- Partner credentials stored in Supabase Vault, not in application tables \-- supabase/migrations/007\_partner\_integrations.sql   CREATE TABLE tenant\_integrations (   id                UUID PRIMARY KEY DEFAULT gen\_random\_uuid(),   org\_id            UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,   integration\_type  TEXT NOT NULL CHECK (integration\_type IN ('7shifts','hotschedules','paylocity','adp','paychex')),   vault\_secret\_id   TEXT NOT NULL,   \-- reference to Supabase Vault secret, NOT the credential itself   config            JSONB,           \-- non-sensitive config: account\_id, location\_mapping, etc.   status            TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','disabled','error')),   last\_sync\_at      TIMESTAMPTZ,   created\_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),   UNIQUE(org\_id, integration\_type) );   ALTER TABLE tenant\_integrations ENABLE ROW LEVEL SECURITY; CREATE POLICY "integrations\_owner\_only" ON tenant\_integrations USING (org\_id \= active\_org\_id() AND has\_role('owner') OR has\_role('admin')); |

## **D3. Fallback — CSV Upload for Unintegrated Partners**

If a pilot partner's system cannot be integrated before July 14, a CSV upload flow provides manual HRIS data ingestion. This must be scoped as a real feature, not a hack.

* Admin UI: CSV upload for team\_members bulk import

* CSV schema: name, role, start\_date, external\_id (optional)

* Validation via Zod before any DB writes

* Deduplication: match on external\_id or (name \+ start\_date)

# **7\. Phase E — Channels & Polish**

**Phase E — Channels & Polish**  
*Weeks 7–10 · Late June–Mid July 2026*

## **E1. Voice — Browser Web Speech API (MVP)**

Already partially implemented in src/app/chat/page.tsx. Phase E makes it production-reliable with noise handling and fallback UX.

* Test in real kitchen-floor noise conditions before pilot activation — not just desktop

* Add fallback: if browser does not support Web Speech, show text-only mode with clear messaging (no silent failures)

* If accuracy is unacceptable in kitchen noise: evaluate Deepgram nova-2 — requires Damara approval before any package install or API key provisioning

| ⚠ OPEN DECISION: ElevenLabs TTS for voice responses — only add if voice persona is a meaningful differentiator for the pilot. Default: browser TTS. Confirm with Christina before provisioning ElevenLabs. |
| :---- |

## **E2. EN/ES Bilingual**

Full English/Spanish parity required. Implementation approach:

* Create src/lib/i18n/strings.ts — typed string map with en and es variants

* Update buildSystemPrompt() to detect language from last user message and respond in kind

* Update all hardcoded UI strings to pull from i18n map — check every .tsx file in src/app/

* Test: run a full conversation in Spanish end-to-end before marking complete

| src/lib/i18n/strings.ts |
| :---- |
| // src/lib/i18n/strings.ts — example shape export type Locale \= "en" | "es";   export const strings \= {   welcomeMessage: {     en: "Hey there\! I'm CAIT, your AI teammate.",     es: "¡Hola\! Soy CAIT, tu compañero de trabajo con IA.",   },   startShift: {     en: "Start my shift",     es: "Comenzar mi turno",   },   // ... all UI strings } satisfies Record\<string, Record\<Locale, string\>\>; |

## **E3. SMS Fallback (Twilio) — Only if Required**

| ⚠ CONDITIONAL: Build SMS only if a specific pilot partner explicitly requires it for low-connectivity environments. Do not build speculatively. If required: Twilio Programmable Messaging, inbound webhook handler, session state via read\_ins/read\_outs tables. |
| :---- |

## **E4. Mobile PWA \+ Offline KB Cache**

* Add next-pwa or equivalent — requires Damara approval before install

* Service worker caches: last 20 KB chunks for active location, last 5 action items, current team roster

* Offline UI: show cached data with 'offline mode' banner; disable any write operations

* Test: airplane mode on actual mobile device, not just browser DevTools

## **E5. Pilot Impact Dashboard**

Internal-facing metrics surface for Amp11 and operator partners. Required for the Pilot Impact Summary deliverable.

| supabase/migrations/008\_pilot\_telemetry.sql |
| :---- |
| \-- supabase/migrations/008\_pilot\_telemetry.sql CREATE TABLE pilot\_events (   id              UUID PRIMARY KEY DEFAULT gen\_random\_uuid(),   org\_id          UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,   location\_id     UUID REFERENCES locations(id),   user\_id         UUID REFERENCES auth.users(id),   event\_type      TEXT NOT NULL,  \-- 'read\_in\_viewed', 'chat\_message', 'read\_out\_submitted', 'action\_completed', 'new\_hire\_flag\_actioned'   tier\_used       TEXT CHECK (tier\_used IN ('1','2','3')),  \-- for chat: which KB tier resolved the query   metadata        JSONB,   created\_at      TIMESTAMPTZ NOT NULL DEFAULT NOW() );   ALTER TABLE pilot\_events ENABLE ROW LEVEL SECURITY; CREATE POLICY "pilot\_events\_org\_isolation" ON pilot\_events USING (org\_id \= active\_org\_id()); |

# **8\. Open Architecture Decisions**

These decisions are not made. Do not implement without Damara's explicit resolution.

| Decision | Options | What's Needed to Decide |
| :---- | :---- | :---- |
| SOC 2 timing | Now (active workstream) vs. Year-1 roadmap item | Christina's answer — affects whether audit trail \+ pen test are in scope for pilot |
| Voice provider | Browser Web Speech (free) vs. Deepgram nova-2 ($) | Kitchen noise testing results — do not assume until tested in environment |
| TTS provider | Browser TTS (free) vs. ElevenLabs ($) | Christina's direction on whether voice persona is a pilot differentiator |
| SMS fallback | Build now vs. defer to Phase 2 | Pilot partner confirmation — only build if a specific operator requires it |
| Multi-brand schema | Single organizations table vs. portfolio hierarchy | Christina's Phase 2 timeline — if Phase 2 is \<12 months out, design for it now |
| Pilot partner integrations | 7shifts, HotSchedules, ADP, Paylocity — which combination? | Operator confirmation of scheduling \+ HRIS stack within 14 days of agreement |

# **9\. File Protection Recommendations for CLAUDE.md**

The following files should be added to the CLAUDE.md protected file list. These are files where a bad AI edit has high blast radius — data loss, auth bypass, or broken deploys.

## **9.1 Recommend Protecting (High Risk)**

* middleware.ts — auth \+ tenant resolution on every request; any regression breaks all protected routes

* supabase/migrations/\* — irreversible schema changes; always show SQL first, never auto-apply

* src/lib/supabase/server.ts and client.ts — auth client construction; a broken import here affects every route

* src/lib/tenant/resolve.ts — server-only guard is load-bearing; client import breaks the build

* .env\* — never auto-generate or overwrite

* next.config.ts — build configuration; broken builds are silent until deploy

## **9.2 Consider Protecting (Medium Risk)**

* src/lib/tenant/types.ts — TenantConfig is a contract; shape changes break every consumer

* src/lib/tenant/registry.ts — adding a tenant is safe; removing or renaming one breaks demos mid-session

* src/app/api/chat/route.ts — changes affect every chat interaction; test in preview before merge

* src/app/api/documents/upload/route.ts — handles file ingestion; a regression could corrupt the KB

## **9.3 Do Not Over-Protect**

Do not add fixture files, page components, or UI components to the protected list. These are low-risk and heavy-handed protection slows development. The goal is to protect infrastructure and data paths, not every file.

# **10\. Git & Commit Conventions**

| Convention | Rule |
| :---- | :---- |
| Branch naming | feature/\[task-name\] — e.g. feature/phase-a-supabase-schema |
| Commit format | type: description — e.g. feat: add read\_outs table migration |
| Commit types | feat · fix · chore · refactor · docs · test |
| PR size | One logical change per PR. If it touches more than 5 files, break it up. |
| Never push to main | All changes via PR. No force pushes. Ever. |
| Protected files | Diff as text → Damara reviews → Damara applies |

Confidential — Boots On The Ground AI internal document, May 2026\. Not for external distribution.