# Offers and Negotiation

<!-- hero: hld -->
**Track 24: Career & Behavioural Interviews · Lesson 6 of 7** · Prerequisites: [Lesson 5: Hard Questions: Failure, Conflict and Ambiguity](../04-hard-questions-failure-conflict-and-ambiguity/README.md)

> [!sixty]
> 1. **Always evaluate Total Compensation (TC), not just base salary.** Compare guaranteed cash (base), variable cash (annual bonus), annualized equity (RSUs/options), sign-on bonus, and benefits separately—equity at a public company is cash-equivalent, whereas private startup options carry liquidity and dilution risk.
> 2. **Never give the first number during early recruiter screens if you can avoid it.** Deflect politely (*"I'd like to learn more about the role and level first; I'm sure we can find a fair number if there's a mutual fit"*) until you have an offer and leverage.
> 3. **Negotiate politely and with data, never as an ultimatum.** Companies expect senior candidates to negotiate; framing your ask around market data, scope, or competing offers preserves goodwill with your future manager.
> 4. **Use multiple levers when base salary hits a band cap.** Sign-on bonuses, additional equity, level calibration, start date, or a 6-month performance review clause often have far more flexibility than base pay.
> 5. **Get every agreed term in writing before resigning.** Verbal promises ("we'll bump you at 6 months") do not survive manager changes; verify base, equity grant, vesting schedule, and sign-on clawback terms in the formal offer letter.

## Roadmap

Months of technical and behavioural preparation culminate in a 48-hour window where a single well-structured email can add 10–25% to your annual compensation—or where an impulsive "yes" or adversarial demand can leave money on the table or sour your start.

After this lecture you will be able to:
- Break down a tech offer into **guaranteed, variable, and risk-adjusted equity** components.
- Compare competing offers objectively across compensation, level, growth, and risk.
- Deflect premature salary expectations and anchor effectively once you hold an offer.
- Write clear, collaborative negotiation emails that preserve goodwill with recruiters and hiring managers.

> [!key]
> Effective offer negotiation is **collaborative problem-solving**: you anchor on **Total Compensation and level** backed by market/competing data, stay flexible across **levers** (base, equity, sign-on), and confirm every detail in writing without burning goodwill.

---

## 1. Understanding Compensation & Comparing Offers

Total Compensation (TC) in software engineering is typically modeled as:

$$\text{Annual TC} = \text{Base Salary} + \text{Target Bonus} + \frac{\text{Equity Grant}}{\text{Vesting Years}} + \frac{\text{Sign-On Bonus}}{\text{Years}}$$

*Note: Sign-on bonuses are one-time cash in Year 1 (often with a 12- or 24-month prorated clawback if you leave early). Do not count a Year-1 sign-on as recurring Year-2 income.*

```mermaid
flowchart LR
    Offer["Written<br/>Offer"] --> Cash["Guaranteed: Base + Year-1 Sign-on"]
    Offer --> Var["Variable: Performance Bonus"]
    Offer --> Eq["Equity: RSUs vs Startup Options"]
    Offer --> Scope["Non-Cash: Level, Remote, PTO"]
```

> [!model]
> Think of **RSUs at a public company** as **floating-price cash** (liquid on vest, priced daily), whereas **private startup stock options** are **illiquid lottery tickets** unless the company has a clear liquidity path—value options conservatively (often 0× to 0.25× paper value) when comparing against public-company cash/RSUs.

> [!pitfall]
> **Comparing "Year-1 Peak TC" Instead of "Year-2 Steady-State TC."** A \$50k sign-on bonus makes Year 1 look \$50k higher, but your compensation drops by \$50k in Year 2 unless equity appreciation or refreshers cover the cliff. Always calculate both Year-1 and Year-2 TC.

### Offer Comparison Matrix (Example)

| Component | Offer A (Public Tech, L5) | Offer B (Series B Startup, Senior) |
| :--- | :--- | :--- |
| **Base Salary** | \$185,000 (guaranteed) | \$175,000 (guaranteed) |
| **Annual Bonus** | 15% target (\$27,750) | None |
| **Equity (4-yr vest, 1-yr cliff)** | \$240,000 RSUs (\$60k/yr, liquid) | 0.12% ISOs (illiquid; strike price \$2.50, 409A \$2.50) |
| **Sign-On Bonus** | \$25,000 (Year 1 only) | \$10,000 (Year 1 only) |
| **Year-1 TC (Cash + Liquid Eq)** | **\$297,750** | **\$185,000** (+ illiquid options) |
| **Year-2 Steady-State TC** | **\$272,750** | **\$175,000** (+ illiquid options) |
| **Key Non-Cash Factor** | Clear L5→L6 ladder; stable | High ownership scope; exit risk |

---

## 2. Negotiating Without Burning Goodwill

### Golden Rules of Sequencing
1. **Timing:** Your leverage is **lowest** during the initial recruiter screen and **highest** right after the company decides they want to hire you (before you sign).
2. **Enthusiasm first:** Always express genuine excitement about the team and problem *before* discussing numbers. Recruiters advocate harder for candidates who clearly want to join if the math works.
3. **Never lie about competing offers:** Saying you have a \$320k offer when you don't risks getting asked for proof or priced out unnecessarily. Use verified market bands (Levels.fyi, Pave) or real offers honestly.
4. **Bundle your asks:** Don't negotiate base on Tuesday, ask for sign-on on Thursday, and ask for extra PTO on Friday. Present one clear, unified package request.

### Concrete Negotiation Email Templates

#### Template 1: Deflecting Early Salary Expectations
> "Thanks for asking! Right now I'm focused on learning more about the team, technical scope, and where I'd fit in your leveling framework. I'm confident that if we're a mutual fit, we can align on a competitive package—could you share the approved compensation band for this role?"

#### Template 2: Collaborative Counter-Offer (With Market / Competing Data)
> "Hi [Recruiter Name],
>
> Thank you so much for extending the offer—I really enjoyed speaking with [Hiring Manager] and the team, and I'm very excited about the backend architecture work ahead.
>
> After reviewing the full package and comparing it with [my current competing offer / market benchmarks for Senior Backend roles in this band], I was hoping we could bridge a gap on total compensation. If we can bring the base salary to **\$[Target Base]** and add a **\$[Target Sign-On]** sign-on bonus (or increase the equity grant to **\$[Target Equity]**), I would be thrilled to sign right away and withdraw from my other processes.
>
> Let me know what flexibility exists on your end—I'm happy to jump on a quick call to discuss!"

#### Template 3: When Base Salary Hits a Band Cap
> "I completely understand that \$190k is the top of the L5 base band. Given that constraint, could we bridge the gap via a **\$25k sign-on bonus** or an additional **\$40k in RSUs** over 4 years? If either of those works, I'm ready to accept today."

---

## 3. Common Mistakes to Avoid

1. **Accepting on the spot during the offer call**—always say *"Thank you, I'm very excited! Please send over the written details so I can review everything carefully and get back to you in 24–48 hours."*
2. **Negotiating over aggressive ultimatums**—avoid *"Give me \$X or I walk"* unless you are genuinely ready to walk away immediately.
3. **Ignoring equity mechanics**—failing to check **vesting cliff** (usually 1 year), **post-termination exercise window** (90 days vs 7–10 years for startup options), and **sign-on clawback** rules.
4. **Resigning from your current job before background checks clear and the written offer is signed.**

---

## Interview questions

> [!interview]
> **Why should you avoid giving a specific salary number during the initial recruiter screen?**  
> Early in the process, you don't yet know the exact level (L4 vs L5) or full scope of the role. Giving a number too early anchors you—if you guess low, you leave money on the table; if you guess high, you risk being screened out before proving your value in the interview loop.

> [!interview]
> **What is the "Year-1 cliff" trap when comparing two engineering job offers?**  
> A large Year-1 sign-on bonus inflates Year-1 Total Compensation, but disappears in Year 2. If equity refreshers don't replace that sign-on bonus, your take-home pay drops in Year 2—so you should always compare both Year-1 TC and Year-2 steady-state TC.

> [!interview]
> **If a recruiter says "Our base salary is capped at the top of the band," what alternative levers can you negotiate?**  
> You can negotiate a one-time **sign-on bonus**, a larger **equity grant**, **level recalibration** (if your interview scores justify the next band), **relocation/remote stipend**, or an earlier **start date / performance review cycle**.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Offers & Negotiation Quiz](/practice/quizzes/career-offers-and-negotiation/).

<details>
<summary><strong>1. Why should startup stock options be valued more conservatively than public-company RSUs?</strong></summary>

Public RSUs are liquid cash-equivalents upon vesting, whereas private startup options have strike prices, dilution risk, tax implications, and no guaranteed liquidity event.
</details>

<details>
<summary><strong>2. When is your negotiation leverage highest in the hiring process?</strong></summary>

Right after the company extends an offer (they have invested interviewing hours and want you to close), before you sign.
</details>

<details>
<summary><strong>3. Why should you bundle all your compensation requests into one conversation rather than asking piecemeal?</strong></summary>

Asking for base on Tuesday, sign-on on Thursday, and start date on Friday frustrates recruiters and slows approvals; one unified request is easier to take to the compensation committee.
</details>

<details>
<summary><strong>4. What should you check regarding a sign-on bonus before counting on it?</strong></summary>

Check the clawback clause (typically prorated or full repayment if you leave within 12–24 months) and note that it does not recur in Year 2.
</details>

<details>
<summary><strong>5. What is a "post-termination exercise window" (PTEW) in a startup option grant?</strong></summary>

The time limit (often 90 days unless extended) you have to pay cash to exercise vested options after leaving the company before forfeiting them.
</details>

<details>
<summary><strong>6. What should you do immediately when a recruiter calls with a verbal offer?</strong></summary>

Express enthusiasm, ask for the full written breakdown (base, bonus, equity, benefits), and ask for 24–48 hours to review before responding.
</details>

---

## One-Page Master Cheat Sheet

> [!cheatsheet] Offers and Negotiation — Master Cheat Sheet
> ### 1. Total Compensation Formula
> - $\text{TC} = \text{Base} + \text{Bonus} + (\text{Equity} / \text{Vesting Years}) + \text{Sign-On (Year 1)}$
> - Compare **Year-1 TC** and **Year-2 Steady-State TC** separately.
>
> ### 2. Negotiation Levers (When Base Is Capped)
> - Sign-on bonus, RSU/option grant size, level calibration, start date, PTO/stipend.
>
> ### 3. Offer Review Checklist
> - [ ] Expressed enthusiasm before presenting a single, bundled counter-offer
> - [ ] Checked vesting schedule (cliff, cadence) and option exercise window (PTEW)
> - [ ] Verified sign-on clawback terms and Year-2 steady-state compensation
> - [ ] Received all final agreed terms in writing before resigning current role

---

Previous: [Hard Questions: Failure, Conflict and Ambiguity](../04-hard-questions-failure-conflict-and-ambiguity/README.md) · Next: [Running an Interview Loop as the Interviewer](../06-running-an-interview-loop-as-the-interviewer/README.md) · Track overview: [Track: Career and Behavioural Interviews](../README.md)
