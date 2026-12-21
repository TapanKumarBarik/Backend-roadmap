# Running an Interview Loop as the Interviewer

<!-- hero: hld -->
**Track 24: Career & Behavioural Interviews · Lesson 7 of 7** · Prerequisites: [Lesson 6: Offers and Negotiation](../05-offers-and-negotiation/README.md)

> [!sixty]
> 1. **A good interview loop measures role-relevant signals consistently, not "who I'd like to grab coffee with."** Structured rubrics cut bias and predict on-the-job performance far better than unstructured gut-feel chats.
> 2. **Separate verbatim observations from your score.** Write down exact quotes, designs, and trade-offs during the interview; apply the rubric *after* the call without peeking at other interviewers' feedback.
> 3. **Calibrate your questions so every candidate gets a fair, comparable bar.** Use standardized core prompts with pre-defined follow-ups and clear "Strong Hire / Hire / No Hire" behavioral anchors.
> 4. **Manage the clock for the candidate.** If a candidate spends 20 minutes on boilerplate setup or backstory, gently redirect them to the high-signal trade-off areas rather than letting them run out of time silently.
> 5. **Write actionable, evidence-backed scorecards.** "Seemed smart, good vibe" is useless in a debrief; cite specific strengths, gaps, and level-calibrated evidence so the hiring manager can make a defensible decision.

## Roadmap

As you grow into a Senior or Staff engineer, you stop only *taking* interviews and start *running* them. Poorly run interviews reject great engineers over trivial trivia, hire polished talkers who cannot ship, and expose the company to inconsistent, biased decisions.

After this lecture you will be able to:
- Design a **structured interview scorecard** with observable criteria and anchored ratings.
- Ask calibrated core questions with fair follow-up probes while managing interview time.
- Mitigate common cognitive biases (halo effect, similarity bias, recency bias).
- Write crisp, evidence-first debrief feedback that hiring committees can act on immediately.

> [!key]
> Running an effective interview loop means **collecting standardized, role-relevant evidence** against an **anchored rubric**, isolating your score before debriefing, and writing **observation-based feedback** free of gut-feel bias.

---

## 1. Designing Questions and a Scorecard

Unstructured interviews ("let's just chat about their resume for 45 minutes") have notoriously low predictive validity because every candidate gets different difficulty and different grading standards.

```mermaid
flowchart TD
    Role["1. Define Role Competencies"] --> Q["2. Standardize Prompt + Probes"]
    Q --> Notes["3. Capture Verbatim Notes"]
    Notes --> Score["4. Submit Independent Scorecard"]
    Score --> Debrief["5. Calibrated Debrief"]
```

> [!model]
> Think of an interview loop like a **distributed monitoring suite**: each interviewer is an independent sensor measuring a specific competency (coding, HLD, behavioural ownership). If sensors talk to each other *before* recording their readings, you get **correlated false positives** (groupthink) instead of independent signal.

> [!pitfall]
> **The "Gotcha Trivia" Interview.** Asking obscure language trivia (*"What is the exact byte layout of a Go interface header?"*) or trick brainteasers tests memorization, not engineering judgment. Always test skills the candidate will actually use in the first 6 months on the job.

### Sample Behavioural Interviewer Rubric (Senior Backend, L5)

| Competency | No Hire (Red Flag) | Hire (Meets L5 Bar) | Strong Hire (Exceeds L5 Bar) |
| :--- | :--- | :--- | :--- |
| **Ownership** | Blames others for misses; waits for manager to assign next steps | Owns end-to-end delivery of features and incident fixes; follows up post-launch | Proactively spots systemic risks across teams and ships lasting guardrails |
| **Technical Judgment** | Picks buzzwords without trade-offs; cannot explain alternatives | Weighs latency, cost, and complexity; explains why Option A beat Option B | Anticipates second-order failure modes (backpressure, migrations, rollback) unprompted |
| **Collaboration** | Dismissive of PMs/peers; frames disagreements as personal | Aligns stakeholders with data; listens and adapts under feedback | Elevates team standards (RFCs, mentoring) and resolves cross-team deadlocks |

---

## 2. Avoiding Bias & Managing the Room

Even experienced interviewers fall into predictable cognitive traps unless they build habits against them:

| Bias | How It Shows Up | Concrete Mitigation |
| :--- | :--- | :--- |
| **Halo / Horn Effect** | Candidate nails Q1 (or flubs Q1) and you unconsciously grade Q2–Q4 the same way | Score each competency independently using separate rows in your notes |
| **Similarity ("Mini-Me") Bias** | Preferring a candidate who uses your favorite language, went to your school, or talks like you | Anchor strictly on the rubric's observable behaviours, not personal rapport |
| **Recency / Anchor Bias** | Reading another interviewer's "Strong No Hire" before finishing your own write-up | **Never read other scorecards** until you have submitted your own rating |
| **Unfair Pacing** | Letting a nervous candidate burn 20 minutes on irrelevant details | Actively coach the clock: *"That context is super helpful—let's jump to how you designed the fix."* |

### Candidate Experience Rules
- **Leave 5–10 minutes at the end** for the candidate's questions—top candidates are interviewing *you* too.
- **Keep your camera on, take visible notes respectfully,** and tell the candidate upfront: *"I'll be typing notes so I don't miss your details—I'm listening closely."*

---

## 3. Writing Feedback Others Can Use

A hiring manager reading 5 scorecards in a debrief needs **evidence**, not adjectives.

### Weak Scorecard (Unusable in Debrief)
> **Rating: Lean Hire.** "Really nice person, good energy. Answered the conflict question well and seemed to know distributed systems. A bit rambling at first, maybe mid-to-senior level."

### Strong Scorecard (Evidence-First, Calibrated)
> **Rating: Hire (Calibrated at L5 Senior).**
> - **Ownership (Hire):** Described migrating a 12k-RPS Django billing endpoint to Go + Redis reservation counters. Clearly owned the design, chaos test, and PM alignment (persuaded PM with \$80k oversell risk estimate).
> - **Failure & Learning (Strong Hire):** Candidly owned a production outage caused by missing TTL jitter in a cache deploy. Rolled back in 12m, ran a blameless postmortem, and shipped `singleflight` coalescing + a PR launch checklist.
> - **Gap / Probe Note:** Spent ~4 minutes on initial backstory before I redirected; once focused, trade-off depth on Redis vs Postgres sharding was strong.
> - **Recommendation:** Meets L5 Senior bar; recommend checking deep database internals in the HLD round since we didn't have time to probe Postgres vacuuming.

---

## 4. Common Mistakes to Avoid

1. **Reading peer scorecards before writing yours**—contaminates independent signal and ruins debrief calibration.
2. **Changing your question every week**—without a stable question bank, you lose all sense of what an "average" vs "top 10%" answer sounds like.
3. **Writing feedback 3 days later**—memory decays fast; submit your scorecard within 2 hours while quotes and trade-offs are fresh.
4. **Conflating "I'm not sure" with "No Hire"**—if you ran out of time to probe a competency, state *"Insufficient signal on X due to time"* so the debrief can check another round instead of inventing a negative score.

---

## Interview questions

> [!interview]
> **Why should interviewers submit their scorecards before reading anyone else's feedback?**  
> Reading peer feedback first introduces **anchoring and groupthink bias**, turning 4 independent signals into 1 loud opinion. Independent submission ensures the hiring debrief surfaces genuine discrepancies in evidence (e.g., strong in coding, weak in ownership).

> [!interview]
> **What is the difference between "verbatim observation" and "interpretation" in interview notes?**  
> Observation is what the candidate actually said or built (*"Chose Redis Lua script over DB sharding due to 10-day deadline"*); interpretation is your judgment (*"Demonstrates pragmatic L5 trade-off judgment"*). Separating them lets the hiring committee verify your rating against real evidence.

> [!interview]
> **How should you handle a candidate who is rambling on backstory during a behavioural interview?**  
> Interrupt politely and constructively to protect their time: *"Thanks, that gives me a clear picture of the system—to make sure we have time for your decisions, could you walk me through the options you weighed and what you chose?"*

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Running an Interview Loop Quiz](/practice/quizzes/career-running-an-interview-loop/).

<details>
<summary><strong>1. Why do structured interviews with standardized prompts outperform unstructured "resume chats"?</strong></summary>

Standardized prompts and anchored rubrics ensure every candidate is evaluated on the same role-relevant criteria, reducing bias and improving predictive validity.
</details>

<details>
<summary><strong>2. What is the "Halo Effect" in interviewing?</strong></summary>

Letting one strong (or weak) answer early in the interview unconsciously bias your ratings on all subsequent competencies.
</details>

<details>
<summary><strong>3. When should you submit your written scorecard after an interview?</strong></summary>

Within 1–2 hours while verbatim details are fresh, and strictly before reading any other interviewer's feedback.
</details>

<details>
<summary><strong>4. What should you write if you ran out of time to assess one of your assigned competencies?</strong></summary>

Explicitly mark "Insufficient signal due to time" so the debrief looks for that signal in other rounds rather than guessing or penalizing the candidate.
</details>

<details>
<summary><strong>5. Why are "gotcha" language trivia questions poor predictors of senior engineering performance?</strong></summary>

They measure short-term memorization of obscure facts rather than real-world problem solving, trade-off analysis, and system ownership.
</details>

<details>
<summary><strong>6. What makes an interview debrief constructive when two interviewers disagree on a candidate?</strong></summary>

Comparing the exact verbatim evidence each interviewer collected against the level rubric rather than debating subjective "vibes" or seniority of the interviewers.
</details>

---

## One-Page Master Cheat Sheet

> [!cheatsheet] Running an Interview Loop — Master Cheat Sheet
> ### 1. Before & During the Interview
> - Use a **standardized prompt** mapped to role competencies and anchored L4/L5/L6 bars.
> - Take **verbatim notes** on actions, trade-offs, and metrics; redirect rambling politely.
> - Reserve **5–10 minutes** at the end for candidate questions.
>
> ### 2. After the Interview (Scorecard Rules)
> - Submit within **2 hours**; **never peek** at peer feedback first.
> - Separate **Observations** (quotes/facts) from **Score** (rubric rating).
> - Flag *"Insufficient signal"* honestly instead of guessing.
>
> ### 3. Bias-Free Debrief Checklist
> - [ ] Evaluated against job-relevant rubric, not "culture fit / mini-me" vibe
> - [ ] Each competency scored independently (no Halo/Horn carryover)
> - [ ] Feedback cites concrete quotes, trade-offs, and level calibration

---

Previous: [Offers and Negotiation](../05-offers-and-negotiation/README.md) · Track overview: [Track: Career and Behavioural Interviews](../README.md)
