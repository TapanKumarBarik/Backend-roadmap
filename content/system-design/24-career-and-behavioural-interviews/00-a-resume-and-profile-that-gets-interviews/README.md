# A Resume and Profile That Gets Interviews

<!-- hero: hld -->
**Track 24: Career & Behavioural Interviews · Lesson 1 of 7** · Prerequisites: Familiarity with backend engineering projects and production ownership

> [!sixty]
> 1. **Your resume is an API contract for a 30-second scan, not an autobiography.** Recruiters and hiring managers spend 15–45 seconds on the first pass; put your highest-signal scope, scale, and outcomes in the top third of page one.
> 2. **Replace duties with causal impact (`Action + Scope + Measured Result`).** "Worked on microservices" tells a reader nothing; "Split a 40k-RPS billing monolith into 3 Go services, cutting p99 checkout latency from 420 ms to 95 ms" proves senior engineering judgment.
> 3. **Every number must survive a live interrogation.** Never invent percentages or round up team-wide metrics as solo wins; be ready to explain how each metric was measured, what baseline it moved, and what your exact role was.
> 4. **Tailor vocabulary to the target level and domain without keyword stuffing.** Mirror the role's architectural nouns (e.g., idempotency, partitioning, SLOs, zero-downtime migrations) only where you have real stories to back them up.
> 5. **Align your resume, LinkedIn, and GitHub as one consistent source of truth.** Contradictory dates, inflated titles, or dead portfolio links trigger immediate skepticism before you ever reach a technical screen.

## Roadmap

Most qualified engineers fail the resume screen not because they lack experience, but because their resume hides engineering judgment behind generic job descriptions.

After this lecture you will be able to:
- Structure a single-page (or focused two-page) engineering resume for the 30-second recruiter and hiring-manager scan.
- Rewrite duty-based bullets into defensible, impact-driven bullets using the **Problem → Action → Scale → Result** formula.
- Calibrate your resume's vocabulary and scope to match Mid, Senior, or Staff engineering expectations.
- Audit your resume, LinkedIn, and GitHub profile for consistency, signal density, and interview defensibility.

> [!key]
> A high-converting engineering resume acts like a well-indexed summary: it surfaces **what you owned**, **the technical constraints you navigated**, and **the measurable outcome you delivered** in under 30 seconds—with zero claims you cannot defend in a 15-minute deep dive.

---

## 1. What a Reader Looks for in the First Minute

Different readers scan your resume for different signals at each stage of the hiring funnel. Optimizing for only an ATS parser produces unreadable keyword soup; optimizing only for a peer engineer can miss the recruiter's baseline checklist.

```mermaid
flowchart TD
    R["Resume Submitted"] --> ATS["ATS & Recruiter (15-30s)<br/>Role match, stack, dates"]
    ATS -->|Pass| HM["Hiring Manager (45-90s)<br/>Scope, scale, impact"]
    HM -->|Pass| Loop["Interview Loop<br/>Deep-dive on bullets"]
    ATS -->|Fail| Rej1["Filtered: vague duties"]
    HM -->|Fail| Rej2["Filtered: no metrics"]
```

> [!model]
> Think of your resume like a **distributed tracing summary**: the hiring manager wants to see the **critical path** (highest-impact systems you shaped) and **latency/error improvements** (measured outcomes) at a glance—not every debug log line from the last five years.

> [!pitfall]
> **The "Everything I Ever Touched" Skills Matrix.** Listing 35 languages and frameworks (`React, Angular, Vue, Go, Rust, Python, Java, C++, Kafka, RabbitMQ, K8s, Terraform...`) dilutes your core expertise. Interviewers will pick any item from that list and probe it at senior depth; if you used Rust for one weekend tutorial, remove it or label it honestly.

### Signal Priority by Reader

| Reader | Time Budget | Primary Questions | What Kills Signal |
| :--- | :--- | :--- | :--- |
| **Recruiter / Sourcer** | 15–30 sec | Does title, tenure, and core stack match the req? | Dense paragraphs, hidden dates, missing domain terms |
| **Hiring Manager** | 45–90 sec | Did this engineer own hard problems at our target scale? | Duty lists ("responsible for"), no metrics, unclear seniority |
| **Staff / Peer Interviewer** | 2–5 min (pre-interview) | Which 2–3 bullets should I probe for technical depth? | Buzzword stuffing without architecture or trade-off context |

---

## 2. Describing Impact, Not Duties (Before & After)

A duty describes what the job description said you were supposed to do. An impact bullet describes what changed in production, for users, or for the engineering organization because you were there.

### The Formula: `Verb + Technical Action + Scale/Constraint + Measured Outcome`

Every strong senior bullet answers four questions:
1. **What did you build, fix, or redesign?** (Concrete verb: *Architected, Migrated, Eliminated, Partitioned, Automated*)
2. **Under what technical constraint or scale?** (*12k RPS, 4 TB table, zero-downtime, multi-region*)
3. **How did you do it?** (*Outbox pattern, keyset pagination, read replicas, circuit breakers*)
4. **What changed as a result?** (*p99 latency, error rate, cloud cost, deploy frequency, on-call pages*)

### Concrete Before / After Bullet Rewrites

| Area | Before (Duty-Based / Weak) | After (Impact-Based / Defensible) |
| :--- | :--- | :--- |
| **API Performance** | "Worked on optimizing slow backend APIs using caching." | "Replaced offset pagination with keyset cursors and added Redis read-through caching on `/orders`, cutting p99 latency from 680 ms to 45 ms at 8,500 RPS." |
| **Reliability** | "Helped improve system reliability and handled on-call incidents." | "Introduced idempotency keys and exponential-backoff retries with jitter to the Stripe webhook consumer, reducing duplicate charge incidents from ~4/week to 0 over 9 months." |
| **Data Migrations** | "Responsible for PostgreSQL database upgrades and schema changes." | "Executed an online expand-contract migration on a 1.8 TB `ledger_entries` table with zero customer downtime, eliminating a 45-minute maintenance window." |
| **Leadership / Scope** | "Mentored junior engineers and participated in code reviews." | "Authored the team's RFC template and led design reviews for 4 engineers across 2 squads, cutting production rollback rate from 12% to 2% per quarter." |
| **Cost / Efficiency** | "Managed AWS infrastructure and Kubernetes deployments." | "Right-sized Kafka consumer pools and enabled Zstd compression on high-volume telemetry topics, saving \$14,000/month in AWS MSK and cross-AZ transfer costs." |

> [!TIP]
> **What if you lack hard business metrics?** Use **engineering proxy metrics** you actually observed: CI build time (`18 min → 4 min`), p95 query time (`900 ms → 60 ms`), on-call pages per week (`15 → 2`), test flakiness, or deployment lead time. Never fabricate revenue numbers you cannot verify.

---

## 3. Calibrating Scope to Your Target Level

Hiring committees map your resume bullets directly to their leveling rubric before deciding whether to interview you at L4 (Mid), L5 (Senior), or L6 (Staff).

| Level | Primary Signal on Resume | Example Framing |
| :--- | :--- | :--- |
| **Mid-Level (L4)** | Owns well-scoped features end-to-end; writes tested, maintainable code; fixes bugs independently | "Implemented rate-limiting middleware in Go using Redis token buckets, protecting `/auth/login` during credential-stuffing spikes." |
| **Senior (L5)** | Owns ambiguous multi-month projects; makes cross-service architectural trade-offs; raises team reliability | "Led migration from synchronous REST invoicing to an event-driven Kafka + transactional outbox pipeline, sustaining 99.99% delivery during 5x Black Friday peaks." |
| **Staff (L6+)** | Sets technical direction across multiple teams; resolves org-wide bottlenecks; aligns architecture with business risk | "Designed multi-region active-active failover architecture across 6 core payment services, cutting regional RTO from 45 min to < 90 sec and unblocking EU enterprise deals." |

---

## 4. Keeping It Honest, Short, and Consistent

### Length & Formatting Rules
- **1 page** for 0–7 years of experience; **2 pages max** for 8+ years or Staff/Principal roles with deep system leadership. Never spill 4 lines onto a third page.
- **Single-column layout** with clean typography, standard section headings (`Experience`, `Skills`, `Projects`, `Education`), and PDF export. Multi-column progress bars ("Python: 85%") waste space and break ATS parsers.
- **3–5 bullets per recent role**, 1–2 lines each. Older roles (>5 years ago) need only 1–2 summary bullets.

### Aligning Resume, LinkedIn, and GitHub
1. **Dates & Titles:** Ensure month/year ranges and titles match across resume and LinkedIn; discrepancies trigger background-check delays.
2. **GitHub / Portfolio Hygiene:** Only link GitHub if you have 2–3 pinned repositories with clean `README.md` files (architecture diagram, how to run, trade-offs). An empty profile or forked homework repo hurts more than omitting the link.
3. **Confidentiality:** Never paste proprietary internal codenames, customer names under NDA, or exact internal revenue figures. Generalize safely ("a Tier-1 European bank", "a 50M-MAU consumer app").

---

## 5. Common Resume Mistakes to Avoid

1. **Burying your best work at the bottom** under an outdated internship or generic "Objective" paragraph.
2. **Using "We" or "Helped" in every bullet**, making it impossible for the reader to tell what *you* actually designed or coded.
3. **Listing technologies without context**—stating "Used Kafka" doesn't show whether you configured partition keys and DLQs or just read one message in staging.
4. **Hiding gaps or inflating titles**—calling a 3-person startup role "VP of Engineering" without context looks misaligned when interviewing for a Senior IC role.
5. **Unexplained acronyms**—internal project names like `Migrated Phoenix to Hydra v2` mean nothing outside your current company.

---

## Interview questions

> [!interview]
> **How do you make a resume stand out for a Senior Backend Engineer role without exaggerating your contributions?**  
> Focus on **architectural causality and constraints**. Instead of listing technologies or team-wide revenue, describe the specific bottleneck you diagnosed, the design trade-off you chose (e.g., eventual consistency via outbox vs distributed locks), the scale of the system (RPS, data volume), and the measured before/after engineering outcome (p99 latency, error rate, cost, or incident reduction).

> [!interview]
> **What should you do when you worked on a large team project and cannot claim sole ownership of the final metric?**  
> Attribute the team outcome accurately while isolating your specific slice: *"As part of a 4-engineer squad migrating checkout to Go, owned the idempotent payment state machine and load-test harness, contributing to a 60% reduction in p99 latency."* Interviewers respect precision and immediately spot inflated solo claims during follow-up probing.

> [!interview]
> **Why do hiring managers prefer single-column resumes with 3–5 bullets per role over dense multi-column designs?**  
> Single-column layouts parse reliably in ATS systems and match the natural top-to-bottom F-pattern eye scan. Limiting each role to 3–5 high-signal bullets forces prioritization so the reader sees your strongest architectural work in the first 30 seconds instead of wading through low-signal maintenance tasks.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Resume and Profile Quiz](/practice/quizzes/career-resume-and-profile/).

<details>
<summary><strong>1. Why should you avoid "Responsible for maintaining microservices" on a senior resume?</strong></summary>

It states a generic job duty rather than technical scope, constraints, or measurable impact, giving a hiring manager zero evidence of seniority or engineering judgment.
</details>

<details>
<summary><strong>2. What four elements belong in a high-signal engineering resume bullet?</strong></summary>

**Technical Action** (what you built/changed), **Mechanism/Tool** (how you solved it), **Scale/Constraint** (RPS, TB, zero-downtime), and **Measured Outcome** (latency, cost, reliability, or velocity delta).
</details>

<details>
<summary><strong>3. What is the main risk of listing 30+ technologies you have only lightly touched?</strong></summary>

Every skill on your resume is fair game for deep technical probing; failing to answer basic operational questions about a listed tool erodes credibility across the rest of your resume.
</details>

<details>
<summary><strong>4. What should you use on your resume if your company does not share revenue metrics with engineers?</strong></summary>

Use verifiable engineering metrics you directly observed: p95/p99 latency, error rate, throughput, CI/deploy duration, cloud spend reduction, or on-call page volume.
</details>

<details>
<summary><strong>5. How should you handle internal company project names like "Project Phoenix" on a resume?</strong></summary>

Replace internal codenames with plain-English domain descriptions (e.g., *"the real-time fraud-scoring pipeline"*) so external readers immediately understand the system.
</details>

<details>
<summary><strong>6. When is linking your GitHub profile on a resume counterproductive?</strong></summary>

When the profile contains only empty forks, tutorial clones, or undocumented scripts—curate 2–3 well-documented repositories with architecture notes or omit the link.
</details>

---

## One-Page Master Cheat Sheet

> [!cheatsheet] Resume and Profile — Master Cheat Sheet
> ### 1. The 30-Second Scan Rule
> - Put your strongest role, core stack, and highest-impact bullets in the top third of page 1.
> - Use a clean single-column PDF; avoid skill progress bars, photos, and dense walls of text.
>
> ### 2. The Impact Bullet Formula
> - **Structure:** `Strong Verb + What You Built/Fixed + Scale/Constraint + Measured Result`.
> - **Proxy metrics:** p99 latency, 5xx rate, throughput, infra cost, CI time, or on-call pages.
> - **Attribution:** Use "I" / specific owned components on team projects; never claim sole credit for a 10-person launch.
>
> ### 3. Pre-Submission Audit Checklist
> - [ ] Every bullet shows *impact* rather than a job *duty*
> - [ ] Every metric has a real measurement source you can explain live
> - [ ] Internal codenames replaced with clear architectural descriptions
> - [ ] Resume dates, titles, and stack align 100% with LinkedIn and pinned GitHub repos
> - [ ] Removed buzzwords and weekend-tutorial languages you cannot defend in depth

---

Previous: [Track Overview](../README.md) · Next: [What a Behavioural Interview Tests](../01-what-a-behavioural-interview-tests/README.md) · Track overview: [Track: Career and Behavioural Interviews](../README.md)
