# CAIT — What We've Built, and Why This Is the Easiest Yes

**From:** Damara Carlentine · Boots On The Ground AI
**To:** Christina Coyle · Amp11
**Date:** May 29, 2026

---

Christina —

I'm genuinely excited to make CAIT official. Before we close the paperwork, I want us looking at the same picture: what's already built and running, how it compares to the other options you weighed, and the two small things we always scoped together that aren't yet on the page.

None of this is a negotiation tactic. It's the same clean accounting you'd want if our roles were reversed. Everything in here is either verifiable in the code history or drawn from proposals already in your inbox.

---

## 1. Why this is already the best deal on the table

We've done this before. You've seen my work at McDonald's scale — McHire, operator provisioning, production systems that ran for real, not prototypes that demoed well and died in a deck. That history is the whole point: **you're not buying an unknown agency's promise. You're continuing a partnership that already shipped at enterprise scale.**

That shows up in three ways that make this an easy yes:

- **Zero ramp.** An outside shop bills two to four weeks of discovery before the first line of code. I started already knowing CAIT cold and already holding the architecture in my head. You paid for none of that ramp, because there wasn't any.
- **The pattern is already proven.** CAIT's multi-tenant core — Organizations → Brands → Locations with row-level security — is the same operator-provisioning pattern we proved together on McHire. It's not a first attempt. It's a known-good design, ported to your product.
- **I have skin in the game.** An agency invoices and walks. I'm taking equity and a fractional leadership seat. My incentive is CAIT winning, not closing a statement of work. That alignment is worth more than any line item.

> **The bottom line:** the enterprise build the market quoted you between \$52K and \$213K is largely done — delivered by the partner who already proved the hardest part of it with you at McDonald's. The only thing left is to make the paperwork reflect what we already scoped.

---

## 2. What's live today

Three of the six roadmap phases are **shipped and running in production** — verified on Vercel and demoed against the real database before merge. Not mocked. Not slideware.

<svg viewBox="0 0 640 150" xmlns="http://www.w3.org/2000/svg" width="100%" font-family="Helvetica, Arial, sans-serif" role="img" aria-label="Phase delivery tracker: phases A, B, C live; D, E, F upcoming">
  <text x="0" y="16" font-size="13" font-weight="bold" fill="#1a1a1a">Roadmap delivery — 3 of 6 phases live</text>
  <!-- Phase A -->
  <rect x="0" y="34" width="96" height="48" rx="6" fill="#2E7D5B"/>
  <text x="48" y="56" font-size="15" font-weight="bold" fill="#ffffff" text-anchor="middle">A</text>
  <text x="48" y="74" font-size="9" fill="#eafff4" text-anchor="middle">LIVE</text>
  <!-- Phase B -->
  <rect x="105" y="34" width="96" height="48" rx="6" fill="#2E7D5B"/>
  <text x="153" y="56" font-size="15" font-weight="bold" fill="#ffffff" text-anchor="middle">B</text>
  <text x="153" y="74" font-size="9" fill="#eafff4" text-anchor="middle">LIVE</text>
  <!-- Phase C -->
  <rect x="210" y="34" width="96" height="48" rx="6" fill="#2E7D5B"/>
  <text x="258" y="56" font-size="15" font-weight="bold" fill="#ffffff" text-anchor="middle">C</text>
  <text x="258" y="74" font-size="9" fill="#eafff4" text-anchor="middle">LIVE</text>
  <!-- Phase D -->
  <rect x="315" y="34" width="96" height="48" rx="6" fill="#ffffff" stroke="#C9CCD1" stroke-width="1.5"/>
  <text x="363" y="56" font-size="15" font-weight="bold" fill="#9aa0a6" text-anchor="middle">D</text>
  <text x="363" y="74" font-size="9" fill="#9aa0a6" text-anchor="middle">next</text>
  <!-- Phase E -->
  <rect x="420" y="34" width="96" height="48" rx="6" fill="#ffffff" stroke="#C9CCD1" stroke-width="1.5"/>
  <text x="468" y="56" font-size="15" font-weight="bold" fill="#9aa0a6" text-anchor="middle">E</text>
  <text x="468" y="74" font-size="9" fill="#9aa0a6" text-anchor="middle">queued</text>
  <!-- Phase F -->
  <rect x="525" y="34" width="96" height="48" rx="6" fill="#ffffff" stroke="#C9CCD1" stroke-width="1.5"/>
  <text x="573" y="56" font-size="15" font-weight="bold" fill="#9aa0a6" text-anchor="middle">F</text>
  <text x="573" y="74" font-size="9" fill="#9aa0a6" text-anchor="middle">queued</text>
  <!-- captions -->
  <text x="48" y="100" font-size="8.5" fill="#444" text-anchor="middle">Foundation</text>
  <text x="153" y="100" font-size="8.5" fill="#444" text-anchor="middle">Knowledge Base</text>
  <text x="258" y="100" font-size="8.5" fill="#444" text-anchor="middle">Shift Loop</text>
  <text x="363" y="100" font-size="8.5" fill="#9aa0a6" text-anchor="middle">Integrations</text>
  <text x="468" y="100" font-size="8.5" fill="#9aa0a6" text-anchor="middle">Channels</text>
  <text x="573" y="100" font-size="8.5" fill="#9aa0a6" text-anchor="middle">Launch</text>
</svg>

| Phase | What it is | Evidence |
|-------|-----------|----------|
| **A — Foundation** | Multi-tenant schema (Organizations → Brands → Locations), 36 row-level-security policies, audit trail, DB-backed tenant resolver | PR #5 — +3,736 lines, 9 migrations |
| **B — Knowledge Base** | Document ingestion → embeddings → location-scoped retrieval, wired into chat with `[KB]` source attribution; live KB management UI | PR #7 — tested with 25 real docs / 54 chunks |
| **C — Shift Loop** | Read-Out persistence, Read-In generator, new-hire Day 2/30/90 `pg_cron` job — the daily loop that *is* the product | PR #11 — +1,128 lines |

In concrete terms: **18 pull requests** merged, **14 database migrations**, **36 RLS policies**, **~12,600 lines** of code, **9 API routes**, **19 pages**. The multi-tenant foundation, the grounded AI knowledge base, and the daily shift loop — the three hardest, highest-risk pieces — are done.

---

## 3. How this compares to what you evaluated

You did real diligence and collected real bids to build CAIT. Here's where the delivered work lands against them — these are the actual numbers from the proposals in hand, not market guesses:

<svg viewBox="0 0 640 230" xmlns="http://www.w3.org/2000/svg" width="100%" font-family="Helvetica, Arial, sans-serif" role="img" aria-label="Cost comparison of CAIT build bids">
  <text x="0" y="16" font-size="13" font-weight="bold" fill="#1a1a1a">What CAIT was quoted to build (USD)</text>
  <!-- bars start at x=150; scale 1.97 px per $1k, max $213k -->
  <!-- Techtimize 12k -->
  <text x="142" y="48" font-size="11" fill="#1a1a1a" text-anchor="end">Techtimize</text>
  <rect x="150" y="38" width="24" height="16" fill="#9aa0a6"/>
  <text x="180" y="50" font-size="10" fill="#444">$12K — narrow scope</text>
  <!-- Quixas 20k -->
  <text x="142" y="80" font-size="11" fill="#1a1a1a" text-anchor="end">Quixas</text>
  <rect x="150" y="70" width="39" height="16" fill="#9aa0a6"/>
  <text x="195" y="82" font-size="10" fill="#444">$20K + retainer</text>
  <!-- Atem 52k -->
  <text x="142" y="112" font-size="11" fill="#1a1a1a" text-anchor="end">Atem (rec.)</text>
  <rect x="150" y="102" width="102" height="16" fill="#7a8290"/>
  <text x="258" y="114" font-size="10" fill="#444">$52K</text>
  <!-- Boots quote 75k -->
  <text x="142" y="144" font-size="11" font-weight="bold" fill="#8a6d1f" text-anchor="end">Boots quote</text>
  <rect x="150" y="134" width="148" height="16" fill="#C8A04A"/>
  <text x="304" y="147" font-size="10" font-weight="bold" fill="#8a6d1f">$75K — and largely delivered</text>
  <!-- Rootstrap 213k -->
  <text x="142" y="176" font-size="11" fill="#1a1a1a" text-anchor="end">Rootstrap</text>
  <rect x="150" y="166" width="420" height="16" fill="#5a6270"/>
  <text x="150" y="200" font-size="10" fill="#ffffff" x="360">&#160;</text>
  <text x="575" y="178" font-size="10" fill="#444">$213K</text>
  <!-- baseline note -->
  <text x="150" y="214" font-size="9" fill="#777">Serious, scope-comparable bids: $52K – $213K</text>
</svg>

| Who | Quoted | Model | Notes |
|-----|--------|-------|-------|
| **Rootstrap** | \$157,600 – \$213,000 | Time & materials | Full agency pod (AI eng, tech lead, backend, frontend, QA, PM) |
| **Atem** | \$31K / \$52K / \$65K (rec: \$52K) | Fixed + ~\$5K/mo | Tiered MVP → pilot |
| **Quixas** | \$20,000 + \$4–8K/mo | Fixed bid | 10-week MVP, narrower than delivered |
| **Techtimize** | \$12,000 | Fixed bid | Lowest bid (~\$25/hr), team-level signals only |
| **Boots (my build proposal)** | **\$75,000** | Fixed, 4-phase | IP to Amp11 on final payment, costs at zero markup |

The serious, scope-comparable bids cluster between **\$52K and \$213K**. My own build proposal sat at **\$75K** — and three of its six phases are already the work that's live in production.

---

## 4. The build, and how it's papered

In every version of our earlier conversations, CAIT had two distinct pieces. The signed agreement on the table covers one of them.

<svg viewBox="0 0 640 150" xmlns="http://www.w3.org/2000/svg" width="100%" font-family="Helvetica, Arial, sans-serif" role="img" aria-label="The two pieces: the build and the fractional retainer">
  <!-- Piece 1: The Build -->
  <rect x="0" y="20" width="300" height="104" rx="8" fill="#fbf6e9" stroke="#C8A04A" stroke-width="1.5"/>
  <text x="150" y="46" font-size="13" font-weight="bold" fill="#8a6d1f" text-anchor="middle">1 · The Build</text>
  <text x="150" y="68" font-size="11" fill="#1a1a1a" text-anchor="middle">Boots as dev shop — scoped at $75K</text>
  <text x="150" y="88" font-size="11" font-weight="bold" fill="#2E7D5B" text-anchor="middle">Phases A, B, C already live</text>
  <text x="150" y="110" font-size="10.5" fill="#b23b3b" text-anchor="middle">Not referenced in the signed agreement</text>
  <!-- Piece 2: Fractional -->
  <rect x="340" y="20" width="300" height="104" rx="8" fill="#eef3f7" stroke="#5a6270" stroke-width="1.5"/>
  <text x="490" y="46" font-size="13" font-weight="bold" fill="#3a4250" text-anchor="middle">2 · Fractional Leadership</text>
  <text x="490" y="68" font-size="11" fill="#1a1a1a" text-anchor="middle">Me, personally — ongoing</text>
  <text x="490" y="88" font-size="11" fill="#1a1a1a" text-anchor="middle">$10K/mo + equity</text>
  <text x="490" y="110" font-size="10.5" font-weight="bold" fill="#2E7D5B" text-anchor="middle">This is what the contract covers</text>
</svg>

The consulting agreement covers piece #2 — the personal fractional retainer. It doesn't reference piece #1 at all. Since Phases A, B, and C are already shipped, I want to make sure that build is **accounted for cleanly** — whether it lives as a separate instrument or is reflected here. I'm not reopening the partnership. I just don't want the build I've already delivered to quietly disappear between the proposal and the signed paper.

**One related note:** the vesting commencement date is blank in the draft. Given how much is already shipped, I'd like it dated to when I actually started building — so the work already in production counts toward it.

---

## 5. The operating accounts (the part costing money right now)

We always planned for Amp11 to own the infrastructure. My February cost note to you said it plainly: *"All API keys, hosting, and database accounts are provisioned under Amp11. You own all accounts… No markup."* Every competing proposal said the same — Atem, Quixas, and mine all put operating costs on Amp11, at cost.

Here's the live situation to clean up:

- Now that **Phase B (the RAG chat) is live**, every manager interaction and every demo fires OpenAI and Claude tokens — and those are running on **my personal accounts**, billed to me.
- At pilot scale (~30 locations / ~125 users) that's roughly **\$150–\$350/month**, scaling with usage I don't control — so every demo you run for the raise is currently spending my money on Amp11's product.
- As drafted, Exhibit A is silent on this, so the agreement's default puts those costs on me with no right to reimbursement.

This is the easiest fix in the whole document, because it just matches what we already agreed: **get the accounts provisioned under Amp11 and the keys moved off my personal accounts**, with anything I've already fronted reimbursed at cost. No markup — exactly as the cost note says.

---

## 6. Where this leaves us

CAIT's enterprise foundation, its grounded AI knowledge base, and its daily shift loop are **live in production today** — the core of a build the market priced at \$52K–\$213K and that I quoted at \$75K, delivered ahead of a signed build agreement by the partner who already proved the hardest part of it with you at McDonald's.

I'm in, and I want to sign. Two things to square first, both already reflecting what we previously scoped:

1. **Account for the build** — the \$75K dev-shop piece, three phases of which are already live.
2. **Move the operating accounts to Amp11** — so the keys come off my personal accounts and the costs sit where we always said they would.

Square those and let's go build the rest of it.

— Damara

---

*Section 2 figures are verifiable against the github.com/BootsAgentAI/cait commit history. Section 3 figures are quoted from the proposals Amp11 received (Rootstrap, Atem, Quixas, Techtimize) and Boots' Platform Development & Launch proposal. This is a founder-to-founder working document, not legal advice; the agreement itself is with counsel on both sides.*
