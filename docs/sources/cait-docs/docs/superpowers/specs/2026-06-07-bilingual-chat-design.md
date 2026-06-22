# Bilingual CAIT Chat — Design Spec

**Date:** 2026-06-07
**Author:** Damara Carlentine · Boots On The Ground AI
**Status:** Approved (design) — pending implementation plan
**Branch:** `feature/bilingual-chat`
**Pilot relevance:** EN/ES bilingual is a named gap for the July 14 pilot (CLAUDE.md "What's Not Built Yet" #5). QSR crews are frequently Spanish-speaking; a bilingual conversational teammate is table stakes for the pilot operators.

---

## 1. Goal & Non-Goals

### Goal
Make the CAIT **conversation chat** fully bilingual (EN/ES): CAIT understands and replies in the manager's language, the chat screen chrome localizes, and voice input transcribes Spanish. The manager controls their language with an in-chat toggle whose default persists per user, server-side.

### Non-Goals (explicitly out of scope)
- **`getMockResponse` stays English.** It only fires when `ANTHROPIC_API_KEY` is absent (CI / key-free environments) and never runs in the pilot or production. Translating ~160 lines for a path no manager sees is wasted effort.
- **TTS / voice output** — out. Voice persona/TTS is a flagged open decision in CLAUDE.md; not part of this work.
- **Per-message language audit column** — future. The `profiles.preferred_language` field gives user-level awareness now; per-turn language capture is a later enhancement.
- **App-wide i18n** beyond the chat screen — future. This spec is scoped to the chat conversation surface only.
- **Translating KB documents** — out. Operator SOPs stay in their source language; the model translates the relevant facts at answer time while preserving accuracy and `[KB]` attribution.
- **Auto-creating a `profiles` row on signup** — out. Reads default to `'en'` when no row exists; the toggle upserts. Avoids touching the `handle_new_demo_user` signup trigger (smaller blast radius).

---

## 2. Behavior Model — Hybrid (setting + mirror)

A **per-user preferred language** (`en` | `es`) is the durable default. It drives:
- the chat UI chrome language,
- the voice STT recognition language (`es-US` vs `en-US`),
- CAIT's opening/welcome reply and the default reply language before the manager has written anything.

**Claude mirrors mid-conversation.** A system-prompt directive instructs the model to reply in the language of the manager's *latest* message. So a manager defaulted to ES who types one English message gets an English reply for that turn, and vice-versa. This handles Spanglish / code-switching naturally and costs nothing beyond a prompt instruction.

The persistent **source of truth** is the `profiles` row. The in-chat toggle edits it; a localStorage cache exists only to avoid a first-paint flash and is always reconciled against the server.

---

## 3. Storage — new `public.profiles` table

A dedicated user-level table is the enterprise-grade choice for **scalability** (follows the user across devices, survives cache clears, scales to the 30-unit expansion) and **awareness** (server-readable and RLS-scoped, so the platform owner can audit it and the server can render correct chrome / STT / first reply on first paint — no client-side flicker).

Rejected alternatives:
- **localStorage** — device-bound, invisible to the server, unauditable, forces an EN→ES flash. Fails both scalability and awareness criteria. (Retained only as an optimistic *cache*, never the source of truth.)
- **`user_active_org`** — semantically "which org is active," and grants no client writes by design (writes go through SECURITY DEFINER functions). Adding language pollutes its meaning and would force loosening its lockdown.
- **`org_members`** — language is a personal attribute of the human, not of an org membership. A bilingual manager doesn't speak English at one org and Spanish at another.

### Migration `031_profiles.sql` (Tier-1 — Damara applies manually)

```sql
CREATE TABLE public.profiles (
  user_id            uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  preferred_language text NOT NULL DEFAULT 'en'
                       CHECK (preferred_language IN ('en','es')),
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- Self read
CREATE POLICY profiles_select_self ON public.profiles
  FOR SELECT USING (user_id = (SELECT auth.uid()));

-- Self insert (first write / upsert)
CREATE POLICY profiles_insert_self ON public.profiles
  FOR INSERT WITH CHECK (user_id = (SELECT auth.uid()));

-- Self update
CREATE POLICY profiles_update_self ON public.profiles
  FOR UPDATE USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

CREATE TRIGGER profiles_set_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
```

- Scope the migration to **just** `preferred_language` now — create the table, don't pre-load speculative columns (timezone, notification language, etc. come when they're actually needed).
- `set_updated_at()` already exists (used by `brands`, `locations`).
- After apply: regenerate `database.types.ts` so `profiles` is tracked (per the rule that every new column must be in the types file or `db.ts` typechecks fail).

---

## 4. New API route — `/api/profile`

Standard CAIT route shape (try/catch, `getUser()` auth, Zod validation, user-friendly errors).

- **`GET /api/profile`** → `{ preferred_language }`. Auth required (401 otherwise). Returns `'en'` if no row exists.
- **`PATCH /api/profile`** → body `{ preferred_language: 'en' | 'es' }`, Zod-validated (400 on invalid). Upserts the caller's `profiles` row (`onConflict: 'user_id'`). Returns the persisted value. 500 on failure.

---

## 5. i18n strings — hand-authored, no new dependency

New module `src/lib/i18n/chat.ts`:

```ts
export type Language = 'en' | 'es';

export const chatStrings = {
  en: { /* ... */ },
  es: { /* ... */ },
} satisfies Record<Language, ChatStrings>;
```

Covers **every** chat-chrome string:
- welcome message (function — interpolates `productName`),
- the 4 suggested-question chips (functions — interpolate team-member first names),
- input placeholder (function — `productName`),
- "thinking…" label (function — `productName`),
- connection/error strings,
- the "From:" KB source label.

Dynamic strings are **functions**, not raw templates, so name interpolation works in both languages. A **key-parity unit test** asserts every `en` key has an `es` counterpart, so ES can never silently fall back to EN.

`Language` is the shared type; export it from here (or re-export from `src/lib/types.ts` if a shared home is cleaner during implementation).

---

## 6. `chat/page.tsx` (client)

- New `language` state. Hydrate **instantly** from a localStorage cache (avoids EN→ES flash on load), then reconcile against `GET /api/profile` and update if they differ.
- **In-chat `EN | ES` toggle in the header.** On switch:
  1. `setLanguage(next)` → chrome re-renders via `chatStrings[next]`,
  2. write localStorage cache,
  3. `PATCH /api/profile`.
  - **Optimistic UI**: keep the visual switch even if PATCH fails; `console.warn` only (language is non-critical — never block a manager mid-shift). The `profiles` row remains source of truth on next load.
- `handleVoiceInput`: set `recognition.lang = language === 'es' ? 'es-US' : 'en-US'` before `start()`.
- `handleSend`: include `language` in the POST body.
- Welcome message and suggested questions rendered from `chatStrings[language]`.

---

## 7. `chat/route.ts` (server)

- Add a minimal **Zod schema** for the request body: `messages` (array of `{ role, content }`), `conversation_id` (nullable), `language` (`'en'|'es'`, optional → defaults `'en'`). This route predates the project's Zod-on-every-route rule; adding the field is the moment to close that gap. On parse failure, default safely rather than 500 the conversation.
- `buildSystemPrompt(tenant, kbChunks, language)` gains a **Language Directive** section:
  - "Default reply language: {Spanish|English}."
  - "Always reply in the language of the manager's most recent message — mirror their language even if it differs from the default."
  - "Knowledge Base excerpts may be written in English. When answering in Spanish, translate the relevant facts accurately and still prefix cited content with `[KB]`."
  - The locked RAG grounding + `[KB]` attribution rules are **unchanged** — same grounding behavior, now language-aware.
- **Model EOL swap (folded into this branch):** `claude-sonnet-4-20250514` (chat/route.ts:317) reaches end-of-life **June 15, 2026**. Replace with **Sonnet 4.6 (`claude-sonnet-4-6`)** — same tier, one-line change in the same file this work already edits. **The exact API model ID is verified against Anthropic's current model list immediately before it goes into a commit (Verify-Then-Recommend); it is not pinned from memory.**

---

## 8. Data Flow

```
open chat
  → localStorage(lang) paints chrome instantly
  → GET /api/profile reconciles (chrome + STT lang + state settle)

tap ES
  → chrome flips + STT = es-US
  → PATCH /api/profile upserts profiles.preferred_language = 'es'

type / speak  (STT lang = es-US)
  → POST /api/chat { messages, language: 'es' }
  → buildSystemPrompt(tenant, kbChunks, 'es')
  → Anthropic (Sonnet 4.6) replies in Spanish (or mirrors the latest message)
  → persisted to messages (existing path, unchanged)

platform owner
  → SELECT preferred_language FROM profiles   (awareness / audit)
```

---

## 9. Error Handling

- `/api/profile` GET/PATCH: try/catch, 401 unauth, 400 invalid (Zod), 500 on failure. PATCH failure leaves the optimistic UI switch in place and logs `console.warn` — the preference simply won't persist that turn.
- `chat/route.ts`: existing try/catch retained. Missing/invalid `language` → default `'en'`, never throw.
- STT unsupported → existing `alert` path unchanged.
- Consistent with the app's degrade-gracefully ethos: language is a non-critical surface; failures never break the conversation.

---

## 10. Testing

**Migration / DB**
- Apply `031` to dev; verify table + RLS: self read/write succeeds, cross-user read/write denied.

**Unit**
- `chatStrings` EN/ES key parity.
- `buildSystemPrompt(..., 'es')` contains the Language Directive.
- `/api/profile`: GET returns `'en'` default with no row; PATCH validates and upserts.

**Manual QA**
- Toggle flips all chrome EN↔ES.
- ES voice input transcribes Spanish (STT `es-US`).
- CAIT replies in Spanish when manager writes Spanish.
- **Mirror**: ES setting + an English message → English reply for that turn.
- KB grounding intact in ES (facts quoted with `[KB]`, "From:" badge shows).
- Preference persists across page reload (and, ideally, a second device).
- Model-swap smoke: chat still answers post-swap.

---

## 11. Build Sequence (for the implementation plan)

1. **Migration `031_profiles.sql`** — Damara applies it in the Supabase SQL editor; agent regenerates `database.types.ts`. **Hard stop** per the migration-before-QA rule: no code that reads `profiles` proceeds until the SQL is confirmed applied.
2. `src/lib/i18n/chat.ts` — `Language` type + `chatStrings` (EN/ES) + key-parity test.
3. `/api/profile` route (GET + PATCH, Zod).
4. `chat/route.ts` — Zod body schema, `buildSystemPrompt` language param + directive, **model EOL swap (verified ID)**.
5. `chat/page.tsx` — `language` state + hydrate/reconcile, in-chat `EN|ES` toggle, STT lang, POST `language`, localized chrome.
6. Tests + manual QA.

Gate cadence: run `npm run lint && npx tsc --noEmit` after every 1–3 files (Three-File Batch Ceiling). One branch, one feature, the model-swap one-liner rides along. Handoff doc (if any) bundles into the implementation commit.
