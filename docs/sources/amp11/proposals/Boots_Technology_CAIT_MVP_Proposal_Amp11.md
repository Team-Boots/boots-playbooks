# CAIT MVP Proposal
## AI Companion for Frontline Retention & Manager Enablement

**Prepared for:** Amp11
**Prepared by:** Boots Technology
**Date:** February 2026

![Boots Technology](https://images.squarespace-cdn.com/content/v1/6883878c16a82a488e4bbeda/67a0c2ac-b383-4e49-9eee-dce9909fbbbf/bootsphoneadmin.jpeg?format=500w)

---

## Executive Summary

Boots Technology proposes to deliver the CAIT (Conversational AI Teammate) MVP—a mobile-first AI companion that helps restaurant managers reduce frontline turnover through timely nudges, team insights, and shift intelligence.

**What sets us apart:** We've already built a working prototype. The demo at [cait-demo.vercel.app](https://cait-demo.vercel.app) demonstrates our technical capability and understanding of your vision. This proposal outlines how we'll evolve that prototype into a production-ready MVP.

### Key Differentiators

| Advantage | Boots Technology |
|-----------|------------------|
| **Proof of Concept** | Working demo already deployed |
| **Technology Stack** | Modern, serverless, cost-efficient |
| **AI Integration** | Native Claude API with RAG-ready architecture |
| **Time to Value** | Faster delivery with foundation already built |
| **Cost Efficiency** | Serverless = pay only for what you use |

---

## 1. Understanding Your Requirements

### 1.1 North Star: Improved Frontline Retention

CAIT exists to help restaurant managers stay connected to their teams, catch early warning signs, and take action before employees walk out the door.

### 1.2 Core Functional Requirements

| Requirement | Description | How CAIT Delivers |
|-------------|-------------|-------------------|
| **Signal Synthesis** | Aggregate data from tenure, schedules, observations, pulse checks | Unified dashboard with team health indicators |
| **Vibe Normalization** | Translate complex signals into simple, actionable insights | Plain-language CAIT insights with confidence levels |
| **Timely Nudges** | Surface the right action at the right moment | Priority-ranked action items with due dates |
| **Guidance Connection** | Link nudges to coaching scripts and best practices | Talking points, suggested approaches, knowledge base |
| **Simplicity** | Mobile-first, glanceable, no jargon | Designed for managers on their feet, not at desks |

### 1.3 Phase 1 Non-Goals

To ensure a focused MVP delivery, the following are explicitly out of scope for Phase 1:

- Deep HRIS/POS system integrations (data via CSV upload or manual entry)
- Predictive modeling / ML training (rule-based + LLM approach first)
- Multi-brand white-labeling
- Native iOS/Android apps (responsive web PWA approach)
- Real-time scheduling optimization

---

## 2. Feature Breakdown

### 2.1 Manager Experience (Core Screens)

Our prototype already demonstrates the core UX. Production MVP will enhance these:

#### My Day Dashboard
- Restaurant context (location, current shift)
- Quick stats (onboarding count, pending actions, pulse responses)
- Priority action items with visual urgency indicators
- One-tap access to CAIT chat

#### Talk to CAIT
- Conversational AI interface with voice input
- Context-aware responses about specific team members
- "Take a note" feature for capturing observations
- Suggested questions for common scenarios

#### Team View
- Filterable roster (All, New Hires, At Risk, Rising Stars)
- Visual tenure indicators and status badges
- One-tap to team member detail with full history
- "Ask CAIT about [Name]" deep linking

#### Team Member Profile
- Tenure timeline with milestone tracking (Day 1 → Week 1 → Day 30 → Day 90)
- CAIT's personalized insight for each person
- Recent pulse responses with sentiment indicators
- Pending actions related to that individual

#### Shift Pulse
- Radar chart visualization of shift health metrics
- Cognitive load, tenure mix, staffing coverage, retention risk, vibes
- Shift-by-shift comparison (AM/PM/Late)
- Recent pulse responses with flags

#### Shift Hub (Manager Communication)
- Real-time manager-to-manager messaging (GM, AMs, Shift Leads)
- Visual shift status bar with handoff indicators
- End-of-shift report flow with CAIT summarization
- Downloadable handoff reports for incoming managers

### 2.2 Admin Portal

#### Team Management
- Add new team members with role, status, skills, notes
- Edit existing profiles as team members grow
- Remove departed team members
- Search and filter across roster

#### Action Management
- Create custom action items
- Assign to team members with priority and due dates
- Track completion status
- Action type categorization (check-in, recognition, training, follow-up, pulse)

#### Settings & Configuration
- Restaurant information (name, location, timezone)
- Notification preferences (milestone alerts, at-risk alerts, pulse reminders)
- Pulse check frequency and scheduling

#### Knowledge Base
- Document upload for policies, handbooks, training materials
- CAIT references uploaded content for context-aware responses
- Supports PDF, DOC, TXT formats
- Document management (view, delete)

### 2.3 AI/NLP Layer

#### Conversational AI Engine
- **Primary Model:** Claude 3.5 Sonnet for nuanced, empathetic responses
- **Fallback:** Claude Haiku for high-volume, simple queries
- **Context Window:** Full team context injected per conversation
- **Persona:** Warm, supportive, practical—like a trusted colleague

#### Prompt Architecture

```
1. System Context
   └── Restaurant info, team roster, recent pulse data, action history

2. Signal Detection
   └── Identify at-risk indicators, growth signals, milestone triggers

3. Response Generation
   └── Empathetic, actionable, manager-appropriate language

4. Explanation Layer
   └── "Here's why I'm suggesting this..." transparency
```

#### Knowledge Base Integration (RAG)
- Document chunking and embedding on upload
- Semantic search for relevant policy/procedure context
- Injected into prompts when relevant
- Source attribution in responses

### 2.4 Signal Generation

#### Risk Indicators

| Signal Type | Indicators | Detection Method |
|-------------|------------|------------------|
| **Early Tenure Risk** | < 30 days + missed shifts, negative pulse | Rule-based + LLM analysis |
| **Behavioral Change** | Shift in pulse sentiment, schedule changes | Trend comparison |
| **Workload/Burnout** | High cognitive load, role repetition complaints | Pulse keyword extraction |
| **Team Volatility** | Multiple at-risk signals on same shift | Aggregation rules |

#### Confidence Scoring
- Signals scored 0-100 based on indicator strength
- 60%+ confidence triggers nudge generation
- Below 60% flagged for manager observation only
- Manager feedback improves future scoring

### 2.5 Human-in-the-Loop Safeguards

| Safeguard | Implementation |
|-----------|----------------|
| **Confidence Gating** | Only surface high-confidence nudges as actions |
| **Manager Feedback** | Mark actions as helpful/not helpful to train system |
| **Audit Trail** | Full history of signals, nudges, and manager responses |
| **Escalation Paths** | High-severity signals alert GM, not just shift lead |
| **Override Capability** | Managers can dismiss or snooze any nudge |

---

## 3. Technical Architecture

### 3.1 Technology Stack

| Layer | Technology | Rationale |
|-------|------------|-----------|
| **Frontend** | Next.js 14 (App Router) | Server components, optimal performance, SEO |
| **Styling** | Tailwind CSS | Rapid UI development, consistent design system |
| **Animations** | Framer Motion | Smooth, mobile-native feel |
| **AI Integration** | Anthropic Claude API | Best-in-class reasoning, empathetic responses |
| **Hosting** | Vercel | Serverless, auto-scaling, zero DevOps |
| **Database** | Vercel Postgres / Supabase | Managed PostgreSQL with pgvector for RAG |
| **File Storage** | Vercel Blob / Supabase Storage | Document uploads for knowledge base |
| **Vector Store** | pgvector | Embedded search for RAG, no additional service |
| **Authentication** | NextAuth.js / Clerk | Multi-tenant, role-based access |
| **Monitoring** | Vercel Analytics + Sentry | Performance and error tracking |

### 3.2 Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────┐
│                         CAIT PLATFORM                          │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐             │
│  │   Manager   │  │    Admin    │  │  Shift Hub  │             │
│  │     App     │  │   Portal    │  │   (Comms)   │             │
│  └──────┬──────┘  └──────┬──────┘  └──────┬──────┘             │
│         │                │                │                     │
│         └────────────────┼────────────────┘                     │
│                          │                                      │
│                          ▼                                      │
│         ┌────────────────────────────────┐                     │
│         │        Next.js API Routes       │                     │
│         │   (Serverless Edge Functions)   │                     │
│         └────────────────┬───────────────┘                     │
│                          │                                      │
│         ┌────────────────┼────────────────┐                     │
│         │                │                │                     │
│         ▼                ▼                ▼                     │
│  ┌────────────┐  ┌────────────┐  ┌────────────┐                │
│  │  Postgres  │  │   Claude   │  │    Blob    │                │
│  │ + pgvector │  │    API     │  │  Storage   │                │
│  │  (Data +   │  │  (AI/NLP)  │  │ (Uploads)  │                │
│  │  Vectors)  │  │            │  │            │                │
│  └────────────┘  └────────────┘  └────────────┘                │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### 3.3 Data Model

#### Core Entities

| Entity | Key Fields | Purpose |
|--------|------------|---------|
| **Organization** | id, name, settings | Multi-tenant support |
| **Location** | id, org_id, name, address, timezone | Restaurant instances |
| **Manager** | id, location_id, name, role, email | User accounts |
| **TeamMember** | id, location_id, name, role, status, tenure, skills | Crew roster |
| **Signal** | id, team_member_id, type, confidence, detected_at | Risk/opportunity indicators |
| **Nudge** | id, signal_id, manager_id, title, status, due_date | Actionable items |
| **Observation** | id, manager_id, team_member_id, content, created_at | Manager notes |
| **PulseResponse** | id, team_member_id, sentiment, content, flags | Team check-ins |
| **ShiftHandoff** | id, location_id, shift, from_manager, summary | Shift reports |
| **ContentChunk** | id, org_id, content, embedding, source_doc | RAG knowledge base |

### 3.4 Security Implementation

| Category | Measure |
|----------|---------|
| **Authentication** | JWT tokens, secure HTTP-only cookies |
| **Authorization** | Role-based access (GM > AM > Shift Lead) |
| **Data Protection** | AES-256 encryption at rest, TLS 1.3 in transit |
| **Multi-Tenancy** | Row-level security, organization isolation |
| **PII Handling** | Minimal collection, masked in logs |
| **API Security** | Rate limiting, input validation, CORS policies |
| **LLM Security** | Prompt injection prevention, output filtering |

---

## 4. Execution Plan

### 4.1 Timeline Overview

**Total Duration:** 8 Weeks (vs. 10 weeks typical)
**Accelerated by:** Working prototype already complete

| Milestone | Date | Deliverable |
|-----------|------|-------------|
| **Kickoff** | Week 1 | Contract signed, environments provisioned |
| **Foundation** | Week 2 | Database, auth, core API routes |
| **Data Layer** | Week 3 | Team management, signal detection |
| **AI Integration** | Week 4 | Claude integration, RAG implementation |
| **Pilot Release** | Week 5 | Limited deployment for testing |
| **Manager UX** | Week 6 | Polish, notifications, handoffs |
| **Hardening** | Week 7 | Testing, performance, security audit |
| **MVP Launch** | Week 8 | Production deployment, documentation |

### 4.2 Week-by-Week Breakdown

#### Weeks 1-2: Foundation
- [ ] Production database setup (Vercel Postgres)
- [ ] Authentication system (multi-tenant, roles)
- [ ] Core API routes for CRUD operations
- [ ] CI/CD pipeline configuration
- [ ] Environment management (dev/staging/prod)

#### Weeks 3-4: Data & Intelligence
- [ ] Team member data model with full lifecycle
- [ ] Signal detection engine (rule-based)
- [ ] Pulse response capture and analysis
- [ ] Knowledge base upload and processing
- [ ] Vector embeddings for RAG

#### Weeks 5-6: AI Layer & Pilot
- [ ] Claude integration with context injection
- [ ] Nudge generation with confidence scoring
- [ ] Explainability system ("Here's why...")
- [ ] Pilot deployment to test location
- [ ] Feedback collection system

#### Weeks 7-8: Polish & Launch
- [ ] Notification system
- [ ] Shift Hub real-time messaging
- [ ] Performance optimization
- [ ] Security hardening
- [ ] Documentation and training
- [ ] Production launch

### 4.3 Pilot Readiness Criteria (Week 5)

Before pilot deployment, the following must be complete:

1. ✓ Signal detection for 3+ risk indicator types
2. ✓ Manager can view team, actions, and pulse data
3. ✓ CAIT responds with context about specific team members
4. ✓ Nudges generated with confidence > 60%
5. ✓ Manager can capture observations ("take a note")
6. ✓ At least 1 document uploaded to knowledge base
7. ✓ Authentication working for test accounts
8. ✓ Mobile-responsive on iOS and Android browsers
9. ✓ No critical or high-severity bugs
10. ✓ Data isolated between test organizations

---

## 5. Team & Working Model

### 5.1 Team Composition

| Role | Responsibility | Availability |
|------|----------------|--------------|
| **Damara Carlentine** | Project Lead, Full-Stack Development, AI Integration | Full-time |
| **Additional Resources** | Backend support, QA, Design (as needed) | Part-time |

### 5.2 Working Model

- **Daily standups** (async via Slack)
- **Weekly demos** (live walkthrough of progress)
- **Bi-weekly sprints** (2-week delivery cycles)
- **Direct access** to development team via Slack

### 5.3 Communication Tools

| Tool | Purpose |
|------|---------|
| **Slack** | Day-to-day communication |
| **GitHub** | Code repository, issues, PRs |
| **Vercel** | Deployment, preview URLs |
| **Notion** | Documentation, specs |
| **Zoom/Meet** | Weekly syncs and demos |

### 5.4 Documentation Standards

- Architecture Decision Records (ADRs)
- API documentation (auto-generated)
- Prompt engineering specs
- Deployment runbooks
- User guides

---

## 6. Cost Structure

### 6.1 MVP Investment

**Total: $15,000**

*Reduced from typical $20,000+ due to existing prototype accelerating delivery.*

### 6.2 Payment Schedule

| Milestone | Date | Amount | Percentage |
|-----------|------|--------|------------|
| **Contract Signing** | Week 1 | $4,000 | 27% |
| **Pilot-Ready** | Week 5 | $5,500 | 37% |
| **MVP Launch** | Week 8 | $5,500 | 36% |

### 6.3 What's Included

- ✓ All development work (frontend, backend, AI integration)
- ✓ Production infrastructure setup
- ✓ Database design and implementation
- ✓ RAG/knowledge base implementation
- ✓ Testing (unit, integration, E2E)
- ✓ 2-week post-launch support
- ✓ Documentation and knowledge transfer
- ✓ Weekly demos and progress updates

### 6.4 Ongoing Costs (Billed Directly to Amp11)

| Service | Estimated Monthly Cost |
|---------|------------------------|
| **Vercel Pro** | $20/mo |
| **Vercel Postgres** | $0-25/mo (usage-based) |
| **Vercel Blob** | $0-5/mo (usage-based) |
| **Anthropic Claude API** | $50-200/mo (usage-based) |
| **Total Infrastructure** | ~$70-250/mo |

*Costs scale with usage. A single restaurant location would be at the lower end.*

### 6.5 Post-MVP Engagement

For ongoing development, maintenance, and feature expansion:

- **Retainer Option:** $3,000-6,000/month
- **Includes:** Feature development, bug fixes, infrastructure management, AI tuning

---

## 7. IP, Transition & Partnership

### 7.1 Intellectual Property

**All IP exclusively owned by Amp11**, including:

- Source code and repositories
- Database schemas and data
- Prompt engineering and AI configurations
- Design assets and documentation
- Deployed infrastructure

Boots Technology retains no rights to CAIT-specific work.

### 7.2 Transition Plan

| Phase | Timeline | Deliverables |
|-------|----------|--------------|
| **Handoff** | Week 8-9 | Full codebase access, architecture docs, runbooks |
| **Training** | Week 9 | Technical walkthrough, operational training |
| **Support** | Week 9-10 | Bug fixes, questions, knowledge transfer |
| **Post-Handoff** | 30 days | Email support for critical issues |

### 7.3 Code Quality Standards

- 80%+ test coverage
- No critical or high-severity bugs
- TypeScript strict mode compliance
- Documented APIs and components
- Clean Git history with meaningful commits

---

## 8. Why Boots Technology

### 8.1 Proof Over Promises

We didn't just write a proposal—we built the product. The working demo at [cait-demo.vercel.app](https://cait-demo.vercel.app) demonstrates:

- Real Claude AI integration with restaurant context
- Mobile-first, production-quality UI
- Voice input and note-taking
- Team management and action workflows
- Shift communication and handoffs
- Admin portal with knowledge base

### 8.2 Technology Advantages

| Our Approach | Benefit |
|--------------|---------|
| **Serverless Architecture** | No servers to manage, auto-scaling, pay-per-use |
| **Next.js + Vercel** | Fastest time to deployment, optimal performance |
| **Native Claude Integration** | Built specifically for Anthropic's API |
| **Modern Stack** | Easier to maintain, hire for, and extend |

### 8.3 Cost Efficiency

- **Lower development cost** (prototype already built)
- **Lower infrastructure cost** (serverless vs. traditional servers)
- **Faster time to market** (8 weeks vs. 10+)
- **Reduced risk** (working demo proves capability)

---

## 9. Next Steps

1. **Review this proposal** and the working demo
2. **Schedule a call** to discuss questions and customizations
3. **Sign agreement** and begin Week 1 kickoff
4. **Provide access** to test location data for pilot

---

## Contact

**Boots Technology**
Damara Carlentine
[Email] | [Phone]

**Live Demo:** [https://cait-demo.vercel.app](https://cait-demo.vercel.app)

---

*This proposal is valid for 30 days from the date above.*
