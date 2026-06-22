# Product Requirements Document (PRD)
## CAIT - The Conversational AI Teammate for Restaurants

**Version:** 1.0 (MVP)
**Last Updated:** February 4, 2026
**Product Owner:** Amp11
**Document Author:** Engineering Team

---

## 1. Executive Summary

CAIT (Conversational AI Teammate) is an AI-powered assistant designed specifically for restaurant managers in Quick Service Restaurant (QSR) environments. The platform aims to reduce employee turnover by helping managers stay on top of their people leadership responsibilities through intelligent nudges, team insights, and conversational support.

### Vision Statement
> "The ultimate assistant (second brain) for restaurant managers that carries cognitive load and returns capacity."

### North Star Metric
**Improved frontline retention** measured by:
- Reduced voluntary turnover
- Increased early tenure stability (first 30/60/90 days)
- Improved manager effectiveness and follow-through
- Reduced volatility across shifts, schedules, and teams

---

## 2. Problem Statement

### The Industry Challenge
The restaurant industry faces chronic turnover that acts as a profit drain:

| Metric | Impact |
|--------|--------|
| Annual hourly turnover | 130-160% (entire workforce replaced yearly) |
| Crew exit in first 90 days | 50% |
| Manager turnover rate | 25-30% |
| Cost per hourly employee turnover | $2K-$5K |
| Cost per restaurant unit annually | ~$80,000 |

### Root Causes
1. **Cognitive Load Crisis** - Managers juggle scheduling, training, compliance, coaching, customer service, and staffing gaps
2. **Unpredictability** - No two shifts are alike; different team mixes, no-shows, varying competence levels
3. **24/7 Business Model** - Managers on duty round the clock with minimal async team interaction

### Current State
Today, what CAIT does rests on the shoulders of restaurant managers. It happens reactively, when urgent, and easily slips through the cracks. Communication across management teams happens in passing at shift changes, via notes, or through WhatsApp/text messages.

---

## 3. Solution Overview

CAIT is a mobile-first conversational AI platform that:
- Synthesizes fragmented signals (notes, pulses, schedules, observations)
- Normalizes qualitative "vibes" into explainable signals
- Surfaces timely nudges, reminders, and insights
- Connects signals to relevant people-leadership guidance
- Remains simple, intuitive, and usable without training

### What CAIT is NOT
- ❌ A recruiting platform
- ❌ An HRIS replacement
- ❌ An LMS (Learning Management System)
- ❌ A complex analytics dashboard

---

## 4. Target Users

### Primary Users (Restaurant End-Users)
| Role | Description |
|------|-------------|
| **General Managers (GMs)** | Restaurant unit leaders with multi-million dollar P&L responsibility |
| **Assistant Managers (AMs)** | Cover shifts when GM not onsite, serve as manager on duty |
| **Shift Leads** | Indirect supervision of crew, go-to when no AM/GM onsite |

### Target Buyers
- Executive Teams
- Franchise Owners
- Field Operations Leaders
- Field HR

---

## 5. Feature Requirements (MVP)

### 5.1 Dashboard ("My Day: Now + Next")

**Purpose:** Provide managers with an at-a-glance view of their priorities and team status.

**Requirements:**
| ID | Requirement | Priority |
|----|-------------|----------|
| D-01 | Display current restaurant context (name, location) | P0 |
| D-02 | Show quick stats: Currently Onboarding, Pending Actions, Pulse Responses | P0 |
| D-03 | List prioritized action items with type, priority level, and associated team member | P0 |
| D-04 | Prominent "Talk to CAIT" call-to-action | P0 |
| D-05 | Quick navigation to Team and Pulse views | P1 |

**Action Item Types:**
- Check-in (scheduled touchpoints)
- Recognition (acknowledge contributions)
- Training (development needs)
- Follow-up (address concerns)
- Pulse (team sentiment checks)

**Priority Levels:**
- High (red indicator) - Immediate attention needed
- Medium (gold indicator) - Address within 24-48 hours
- Low (blue indicator) - Can be scheduled

### 5.2 Conversational AI ("Talk to CAIT")

**Purpose:** Provide managers with an intelligent assistant that understands restaurant context and provides actionable guidance.

**Requirements:**
| ID | Requirement | Priority |
|----|-------------|----------|
| C-01 | Text-based chat interface | P0 |
| C-02 | Voice input support (speech-to-text) | P0 |
| C-03 | Context-aware responses about team members | P0 |
| C-04 | Suggested questions for new users | P1 |
| C-05 | Conversation history within session | P1 |
| C-06 | Real-time typing indicator | P2 |

**AI Capabilities:**
- Answer questions about specific team members
- Provide check-in prioritization
- Offer coaching conversation starters
- Analyze shift conditions
- Identify at-risk employees
- Recommend recognition opportunities
- Surface promotion-ready candidates

**AI Personality:**
- Warm, supportive, and practical
- Speaks like a trusted colleague
- Direct but empathetic
- Understands restaurant operations chaos
- Celebrates wins and provides actionable guidance

### 5.3 Team Management

**Purpose:** Provide visibility into team composition, tenure, and status.

**Requirements:**
| ID | Requirement | Priority |
|----|-------------|----------|
| T-01 | List all team members with avatar, name, role | P0 |
| T-02 | Display tenure (days/months/years) | P0 |
| T-03 | Show status indicator (Active, At Risk, New Hire, Rising Star) | P0 |
| T-04 | Display skills/certifications | P1 |
| T-05 | Show notes/observations | P1 |
| T-06 | Filter by status | P1 |
| T-07 | Search by name | P1 |

**Team Member Statuses:**
| Status | Color | Description |
|--------|-------|-------------|
| Active | Green | Performing normally |
| At Risk | Amber | Showing warning signs (missed shifts, frustration) |
| New Hire | Blue | Within first 90 days |
| Rising Star | Gold | High performer, promotion potential |

**Roles:**
- Crew Member
- Shift Lead
- Assistant Manager
- General Manager

### 5.4 Pulse / Shift Vibes

**Purpose:** Visualize team health and shift conditions through leading indicators.

**Requirements:**
| ID | Requirement | Priority |
|----|-------------|----------|
| P-01 | Radar chart visualization of 5 key metrics | P0 |
| P-02 | Toggle between shifts (AM, PM, Late) | P0 |
| P-03 | Display CAIT's analysis/recommendations | P0 |
| P-04 | Show recent pulse check responses | P1 |
| P-05 | Sentiment indicators on responses | P1 |
| P-06 | Flag high-priority signals | P1 |

**Shift Vibes Metrics (0-10 scale):**
1. **Cognitive Load** - How stretched are managers?
2. **Team Tenure** - Experience level of scheduled crew
3. **Staffing Coverage** - Adequate headcount?
4. **Retention** - Risk of turnover
5. **Shift Vibes** - Overall team morale/energy

**Pulse Response Sentiments:**
- Positive (green) - Employee expressing satisfaction
- Neutral (gray) - Standard response, no flags
- Negative (red) - Concerns or frustration expressed

---

## 6. Technical Architecture

### 6.1 Technology Stack
| Layer | Technology |
|-------|------------|
| Frontend | Next.js 14 (App Router), React, TypeScript |
| Styling | Tailwind CSS, Framer Motion |
| AI/NLP | Anthropic Claude API |
| Hosting | Vercel |
| Icons | Lucide React |

### 6.2 Design Principles
- **Mobile-first** - Designed for on-the-floor use
- **Extensibility** - Architecture supports future integrations
- **Explainability** - AI reasoning is transparent
- **Human-in-the-loop** - AI assists, humans decide

### 6.3 Brand Guidelines
| Element | Value |
|---------|-------|
| Primary Color | Gold #B8963E |
| Background | Dark #0f0f0f |
| Card Background | #1a1a1a |
| Text | Cream #F5F2EB |
| Typography | Geist Sans |

---

## 7. Success Metrics

### MVP Success Criteria
| Metric | Target |
|--------|--------|
| Manager understands insights without training | Qualitative validation |
| Signals feel intuitive and trustworthy | Qualitative validation |
| Pilot customers articulate value within 2 weeks | Yes/No |
| Platform is extensible, not over-engineered | Architecture review |

### Long-term KPIs
| Area | Metric |
|------|--------|
| Operational Excellence | Reduction in missed critical tasks |
| Retention Intelligence | Early alerts reduce turnover |
| Internal Mobility | Increase in internal promotions |
| Human-AI Synergy | Adoption rate in pilot locations |

---

## 8. Future Roadmap (Post-MVP)

### Phase 2 Features
- Deep HRIS integration (schedule sync)
- Push notifications for urgent actions
- Team member detail pages with full history
- Voice note transcription and summarization
- Multi-location support for franchise owners

### Phase 3 Features
- Predictive turnover modeling
- Automated pulse check scheduling
- Integration with POS systems
- Manager coaching modules
- Benchmarking across locations

---

## 9. Constraints & Assumptions

### Constraints
- MVP timeline: 8-10 weeks
- No deep HRIS/POS integrations in Phase 1
- Manual data input acceptable for MVP
- No autonomous decision-making without human review

### Assumptions
- Managers have smartphone access during shifts
- Basic familiarity with chat interfaces
- Content (SOPs, policies) provided by Amp11
- Pilot restaurants willing to provide feedback

---

## 10. Appendix

### A. Competitive Landscape
CAIT differentiates from existing solutions (Workvivo, Workstream, Beekeeper, etc.) by:
- Built for manager cognitive load + in-shift enablement
- Internal mobility as a product engine
- Designed for frontline field realities
- True conversational AI, not just chatbots

### B. References
- CAIT Pitch Deck (January 2026)
- CAIT RFP Packet
- CAIT Technical Brief

---

*Document Classification: Internal / Confidential*
