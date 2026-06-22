# Feature Playbook — Chat Telemetry Persistence
**Boots On The Ground AI · CAIT Pilot Operations Portal**  
**PR #45 · Portal PR-2 of the v1 sequence**  
**Merged:** 2026-06-05 · **Author:** BootsAgentAI

---

## What This Ships

`/api/chat/route.ts` now writes four telemetry columns on every chat turn so pilot-ops dashboards have real data from day one. Before this PR, all four were born blank — any Command Center quality card (latency, tier mix, grounding rate) would have displayed zero or misleading green.

| Column | Table(s) | Value |
|--------|----------|-------|
| `latency_ms` | `messages` | LLM-only wall time in milliseconds (timer wraps the Anthropic call) |
| `knowledge_tier` | `messages` | `'kb_grounded'` when KB chunks retrieved · `'llm_only'` otherwise |
| `kb_citation_ids` | `messages` | Deduped `documentId[]` from retrieval — `[]` when no KB hit |
| `location_id` | `messages` + `conversations` | Copied from active location; `null` for demo-only tenants |

No migration, no new dependencies. All four columns already existed (migration 015; `location_id` nullable in 016).

---

## Data Flow

```mermaid
flowchart TD
    A([POST /api/chat]) --> B[Auth + Tenant Resolution]
    B --> C[retrieveContext\nembeds query → match_documents RPC\nthreshold 0.75 · top 5]
    C --> D{KB chunks\nreturned?}
    D -->|Yes — docs matched| E["knowledge_tier: 'kb_grounded'\nkb_citation_ids: deduped doc UUIDs\n[KB]-prefixed context injected"]
    D -->|No — no match| F["knowledge_tier: 'llm_only'\nkb_citation_ids: []"]
    E --> G[Start LLM timer]
    F --> G
    G --> H[Anthropic call\nwith KB context in system prompt]
    H --> I[Stop timer → latency_ms]
    I --> J[/Stream response to client/]
    I --> K{{Best-effort persist block\nsilent-skip on any failure}}
    K --> L[(messages — user row\nknowledge_tier · latency_ms\nkb_citation_ids · location_id)]
    K --> M[(messages — assistant row\nknowledge_tier · latency_ms\nkb_citation_ids · location_id)]
    K --> N[(conversations\nlocation_id)]

    style A fill:#C8A84B,color:#000,font-weight:bold
    style J fill:#C8A84B,color:#000
    style E fill:#1a4a2e,color:#f0f0f0
    style F fill:#3a1a4a,color:#f0f0f0
    style K fill:#2a2a2a,color:#f0f0f0,stroke:#C8A84B
    style L fill:#1a3050,color:#e0e8ff
    style M fill:#1a3050,color:#e0e8ff
    style N fill:#1a3050,color:#e0e8ff
```

[View / edit diagram in Mermaid Live →](https://mermaid.ai/live/edit?utm_source=claude_widget&utm_medium=embed&utm_campaign=claude#pako:eNqtk0tvEzEQx7_KKD20FQ1Z-hBVDqA8-kxaqj4OaBNFrnc2MfHai-1tGqWVOHFFQnwRTtz5KP0kjHc3bQot4sD6ZPs3M_-Zv3dW4TrCSr0SSz3hI2YcnLd7CuhrrIQn787OocZSUaMr11-FavUNNMNG5kbwAs5RMeXgFK2WmRNa9YvAZo61QoPOCLzCllYOr12vpzC5xMjCxwzNFO4-f4WEOT4aRJpnCSpn4fSkRZgbGbQjLSMIXr7egp8_wOkUtsr0rTx9e9ZpAh9lamwpgkplRmH09rZg2p65eY8W7j59A8pvi1IY3cBO2KuMlZ5IjIY4cAJNHZbHl4Oh0ZmKMFqmfLTlwjHf1EBEtg50nqUY-VRwcXHQ9kXDTrNfTQ3G4ppueNElCPUBucOoV-kvajnWuRSlCyE3sPuUDCmTgVZy-qSGsH-fcyefwV549-U7nDnvWrd7BE4kaEpityCKzV6-2Q8bfrQ6FRw4k5JqcMmyCCGhNyDJUTu1DhNIjU5S79dEkNF-zmVvljp78Hk_z3pQiiCH8vq5r5I5VHw6SGzJHuTsYVg7cwZZAmRwqpVFcha4FGR-7RHZmc2aaF0V41hTdykaK6yDS6n5mIRZISmkasciBa2AqSnETMjM4G35Ajp5mm64kqC1bFi-hMySQKMnfryPZk8HD5r_HL6_1ny-Xe0v1jj6rQazXqr_M_5zoeNwhYy4olHk90-wBW3dVCI0IBZS1pda243tzeYa11Kb-lIQBGsxuVmdoBiOXP2S_rLFqMPnohahnRJ6xTbZOs6hOPBrkdstuQ3myee5TsmtM78ec2vWGT3GuaLFsO69jI1gK5iHYYDbcbzIHf0jd_wXrnL7CyuuwJY=)

---

## Constraint Verified — The Trap Avoided

`messages.knowledge_tier` has a CHECK constraint (migration 015, line 25):

```sql
CHECK (knowledge_tier IN ('kb_grounded', 'llm_only'))
```

The umbrella portal plan §5 listed `tier1_kb` / `tier3_llm` as the literals. **Those are wrong** — they would violate the CHECK and cause the entire 2-row batch insert to fail. The silent-skip policy swallows that failure, resulting in zero persistence with no visible error. This PR uses the verified literals.

---

## Silent-Skip Policy (Locked)

All telemetry writes stay inside the existing best-effort persist block. Chat **never throws** on a telemetry failure. This is the locked RAG silent-skip policy.

```
Telemetry failure path:
  persist block catches error → console.warn → chat reply already streaming → user unaffected
```

---

## Verification Queries

Run against project `jssvwzirnizdzgpkuqjt` (read-only replica preferred):

```sql
-- Latest 4 messages — confirm telemetry columns populated
SELECT role, location_id, knowledge_tier, kb_citation_ids, latency_ms,
       input_tokens, output_tokens, created_at
FROM public.messages
ORDER BY created_at DESC
LIMIT 4;

-- Latest 2 conversations — confirm location_id on conversation rows
SELECT id, location_id, last_message_at
FROM public.conversations
ORDER BY created_at DESC
LIMIT 2;
```

**Expected results on a real-location tenant:**
- KB-answerable question → `knowledge_tier = 'kb_grounded'`, non-empty `kb_citation_ids`
- Generic question → `knowledge_tier = 'llm_only'`, `kb_citation_ids = {}`
- Demo-tenant chats → `location_id = null` (correct by construction)

---

## What to Test Manually

Sign in as a real-location tenant (provisioned org, not a demo-only slug):

1. Ask a KB-answerable question (one covered by an uploaded SOP or policy doc)  
   → Expect `[KB]`-prefixed content in the reply, `knowledge_tier = 'kb_grounded'`
2. Ask a generic staffing or people question  
   → Expect `knowledge_tier = 'llm_only'`, empty `kb_citation_ids`
3. Force an error path (kill OpenAI key temporarily)  
   → Expect chat still returns a reply (graceful degrade); nothing persists but no 500

---

## Deferred — Not in This PR

| Item | Why Deferred | Phase |
|------|-------------|-------|
| `detected_language` | Needs a language detector; part of EN/ES i18n phase | Phase E |
| `rating` | Needs thumbs control in chat UI + scoped PATCH route | Separate feature |

---

## Files Changed

```
src/app/api/chat/route.ts    ← sole change; no new deps, no migration
```

---

## Links

- **PR:** [#45 on GitHub](https://github.com/Team-Boots/cait/pull/45)
- **Plan:** `docs/project-status/2026-06-05-pilot-ops-portal-plan.md`
- **Handoff (PR-3):** `docs/handoffs/` — next in the portal sequence
- **Mermaid diagram (live edit):** link above

---

*Boots On The Ground AI · CAIT Pilot Operations Portal · 2026-06-05*
