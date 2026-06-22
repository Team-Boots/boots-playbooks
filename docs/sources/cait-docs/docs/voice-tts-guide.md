# CAIT Voice (Text-to-Speech) — Tuning & Provider Guide

_How to change CAIT's voice, tune her tone, or switch to a different provider (Google, ElevenLabs, …) — from "no code at all" to "edit one file."_

Last updated: 2026-06-11

---

## TL;DR

- CAIT's spoken voice comes from **one file**: `src/app/api/voice/tts/route.ts`.
- To change the **voice** or **tone**, you usually **don't touch code** — you set an environment variable and redeploy.
- To switch the **provider** (e.g. OpenAI → Google), you edit that one file.
- **After ANY change, test with `/api/voice/tts?test=1`.** If a provider call fails, CAIT silently falls back to the robotic built-in browser voice and shows no error. So: **robotic voice = the provider call is failing.**

---

## How CAIT's voice works (30-second model)

1. Anywhere CAIT speaks (the **Listen** briefing, chat replies, the **Read-Out**), the app asks one endpoint for audio: `POST /api/voice/tts` with `{ "text": "..." }`.
2. That endpoint calls the voice provider (currently **OpenAI**) and streams back an MP3.
3. The browser plays the MP3.
4. **If the provider call fails for any reason**, the app drops to the robotic browser voice so it never goes silent. That's by design — but it also means a failure *sounds like* a robot instead of throwing an error.

➡️ **The single most useful diagnostic:** open `https://mycait.com/api/voice/tts?test=1` while logged in.
- `{"test":{"ok":true,"status":200}}` → the provider is working. A robotic voice now is a playback issue, not a provider issue.
- `{"test":{"ok":false,"status":...,"detail":"..."}}` → the provider is rejecting the call. The `detail` tells you exactly why.

---

## Level 1 — Change voice & tone WITHOUT touching code  ⭐ start here

Three **optional** environment variables control the voice. None are required (sensible defaults are baked in). This is where you'll do 90% of your experimenting.

| Variable | What it controls | Default |
|---|---|---|
| `OPENAI_TTS_VOICE` | Which voice speaks | `nova` |
| `OPENAI_TTS_MODEL` | Quality / latency / cost tradeoff | `gpt-4o-mini-tts` |
| `OPENAI_TTS_INSTRUCTIONS` | **How** she speaks (tone, pace, mood) | a warm "GM briefing" tone |

### Voices to try

`alloy` · `ash` · `ballad` · `coral` · `echo` · `fable` · `nova` · `onyx` · `sage` · `shimmer` · `verse` · `marin` · `cedar`

- Warm / female-leaning: **`nova`**, `shimmer`, `coral`, `sage`
- Deeper / male-leaning: `onyx`, `echo`, `ash`
- Newest & most natural (gpt-4o-mini-tts only): **`marin`**, `cedar`

Pick by ear. Change `OPENAI_TTS_VOICE`, redeploy, tap **Listen**.

### Tone steering — the secret weapon

`gpt-4o-mini-tts` lets you describe **how** to speak in plain English via `OPENAI_TTS_INSTRUCTIONS`. This is the biggest quality lever you have. Examples:

- `Speak slowly and calmly, like a reassuring mentor.`
- `Upbeat and energetic, like a motivating shift kickoff.`
- `Warm, concise, and friendly — a quick check-in between coworkers, not a formal briefing.`

> 💡 This is the most likely fix for **the Read-Out sounding off** (see [Tuning per screen](#tuning-per-screen-read-in-vs-read-out-vs-chat)).

### Models

| Model | Use when |
|---|---|
| `gpt-4o-mini-tts` (default) | Most natural, **tone-steerable**, cheap (~$0.015/min). Best for CAIT. |
| `tts-1` | You want the lowest latency and don't need tone steering. |
| `tts-1-hd` | You want higher fidelity and can accept slightly more latency. |

> ⚠️ Tone steering (`instructions`) only works on `gpt-4o-*` models. The route automatically drops it for `tts-1`/`tts-1-hd`, so switching models won't break anything.

### How to change an env var (the redeploy is the gotcha)

**In Vercel (production):**
1. Vercel → **cait-demo** → Settings → Environment Variables.
2. Add or edit the variable for **Production** (and **Preview** if you test there).
3. **Redeploy.** ⚠️ Env-var changes only apply to a *new* deployment — Deployments → ⋯ → **Redeploy**. This is the step people forget.
4. Verify: open `/api/voice/tts?test=1` → expect `"ok":true`.

**Locally (faster experiment loop, no deploy):**
1. Add the variable to `.env.local`.
2. Restart `npm run dev`.
3. Tap **Listen**. Iterate as fast as you like.

---

## Level 2 — Switch to a different provider (edit the one file)

Everything lives in `src/app/api/voice/tts/route.ts`. The **contract never changes**: take `{ text }`, return an MP3. Only the upstream call changes. Whatever you do, **keep these three things** so the app stays safe:

1. the Supabase **auth gate** (synthesis costs money — never serve anonymous requests),
2. the **Zod** validation of the request body,
3. the **fail-silent 502 path** (`console.warn("tts: provider error", ...)` + `return 502`) so failures show in Vercel logs and the UI degrades gracefully.

### The only real difference between providers

- **Request:** send the text, ask for MP3, authenticate with that provider's key.
- **Response:**
  - If the provider returns **raw audio bytes** (OpenAI, ElevenLabs) → stream `upstream.body` straight through.
  - If the provider returns **base64 audio inside JSON** (Google) → decode it to a `Buffer` and return that.

### Example: switch to Google Cloud Text-to-Speech

> **Setup first:** create a Google Cloud project → enable the **Cloud Text-to-Speech API** → create credentials. A plain **API key** is simplest *if your project allows it*; Google often requires a **service account** for TTS (download a JSON key, mint an OAuth token) — more setup. Start with an API key and fall back to a service account if you get a 401/403.
>
> Also note: unlike OpenAI, Google does **not** auto-detect language — you pass `languageCode` + a voice name per request, so true EN/ES needs a small `language → voice` map.

Replace the OpenAI `fetch` in the `POST` handler with:

```ts
// env: GOOGLE_TTS_API_KEY
const upstream = await fetch(
  `https://texttospeech.googleapis.com/v1/text:synthesize?key=${process.env.GOOGLE_TTS_API_KEY}`,
  {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      input: { text: parsed.data.text },
      // Voice names use <locale>-<model>-<name>, e.g. en-US-Chirp3-HD-Kore
      voice: { languageCode: "en-US", name: "en-US-Chirp3-HD-Kore" },
      audioConfig: { audioEncoding: "MP3" },
    }),
  },
);

if (!upstream.ok) {
  const detail = (await upstream.text().catch(() => "")).slice(0, 200);
  console.warn("tts: provider error", upstream.status, detail);
  return NextResponse.json({ error: "TTS provider error" }, { status: 502 });
}

// Google returns base64 audio inside JSON — decode it before sending.
const { audioContent } = (await upstream.json()) as { audioContent: string };
return new Response(Buffer.from(audioContent, "base64"), {
  headers: { "Content-Type": "audio/mpeg", "Cache-Control": "no-store" },
});
```

(Do the same swap in the `GET` `?test=1` block so the diagnostic tests Google too.)

### Example: go back to ElevenLabs

Restore the ElevenLabs version from git history (it's the commit just before this guide's PR), or point the `fetch` at `https://api.elevenlabs.io/v1/text-to-speech/{voiceId}/stream` with the `xi-api-key` header. ⚠️ Remember the trap that started all this: an ElevenLabs API **key** can have a hidden **per-key credit cap** — set it to unlimited, and make sure the key belongs to the funded workspace.

---

## Testing checklist (run after EVERY change)

1. **If you edited code:** `npm run lint && npx tsc --noEmit` — both must be clean.
2. **Local:** `npm run dev` → tap **Listen**. You should hear the new voice and it should play to the end.
3. **Deployed:** open `/api/voice/tts?test=1` → expect `{"test":{"ok":true,"status":200}}`.
4. **If it's robotic:** the provider call is failing. Read the `detail` in the `?test=1` JSON, or check Vercel logs and search for `tts: provider error`.

---

## Tuning per screen (Read-In vs Read-Out vs Chat)

Today, **all three flows use the same voice and the same tone instructions.**

- **Listen / Read-In** reads a long, smooth, composed script → sounds great.
- **Read-Out** is short and conversational (CAIT asks quick questions) → the same formal "briefing" tone can feel stiff or clipped on short lines.

Two ways to improve the Read-Out:

- **Quick (no code):** soften `OPENAI_TTS_INSTRUCTIONS` toward something conversational, e.g. _"Warm, brief, and friendly — a relaxed back-and-forth, not a formal briefing."_ Better for Read-Out, still fine for Listen.
- **Better (small code change):** give each flow its **own** tone — a warm narrator for Read-In, a casual interviewer for Read-Out. This is a ~15-minute change to the route + the callers; ask and I'll wire it up.

---

## Cost & safety notes

- OpenAI TTS is ~**$0.015/min** of audio and has **no per-key credit caps** — the failure mode that caused the original robotic-voice saga can't happen here.
- **Never hardcode a key** in the file — always read from `process.env`.
- Provider keys are secrets: set them in **Vercel** + `.env.local`, and **never commit** them.
- `OPENAI_API_KEY` is already provisioned in every environment (it also powers the knowledge-base embeddings), which is why the OpenAI voice needs **no new setup**.

---

## Quick reference

| I want to… | Do this | Code? |
|---|---|---|
| Try a different voice | set `OPENAI_TTS_VOICE`, redeploy | No |
| Make her warmer / slower / livelier | set `OPENAI_TTS_INSTRUCTIONS`, redeploy | No |
| Lower latency | set `OPENAI_TTS_MODEL=tts-1`, redeploy | No |
| Switch to Google / ElevenLabs | edit `src/app/api/voice/tts/route.ts` | Yes (1 file) |
| Find out why it's robotic | open `/api/voice/tts?test=1` | No |
| Give Read-Out its own tone | ask me — small route change | Yes (1 file) |
