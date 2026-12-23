# What "AI Engineer" Actually Means: The Production Skillset

> **Difficulty**: Beginner-Intermediate | **Estimated Time**: 30m | **Hands-On**: Professional Competency & Evals

> [!TIP]
> **The Golden Rule of the AI Engineer:**
> **Software engineering rigor beats prompt wizardry.** Anyone can get an impressive GenAI demo working in an afternoon by stitching together API calls in a notebook. The work that makes it a product is the engineering around the model: an automated evaluation set (evals) that says whether a change helped, defences against prompt injection, output contracts that code can check, token costs that someone has added up, and latency that someone has measured.

---

## 1. Visual Mental Models: The Engineering Spectrum

The term "AI Engineer" was argued for in a June 2023 essay, [The Rise of the AI Engineer](https://www.latent.space/p/ai-engineer) (Latent Space, 30 June 2023). Its claim is that a new software-engineering specialty was forming between traditional machine learning and backend work, made up of engineers "working on productionizing AI APIs and OSS models", and that "when it comes to shipping AI products, you want engineers, not researchers". The essay is an opinion piece with predictions, not a measurement, and job titles in the real world vary from company to company. Treat the picture below as one useful way to draw the lines.

```mermaid
flowchart TD
    MLE["MLE: Trains weights, loss, PyTorch/CUDA"] <-->|"Weights & LoRAs"| AIE["AIE: Foundation models, RAG, Evals, guardrails"]
    AIE <-->|"APIs & Data Stores"| SWE["SWE: DBs, HTTP APIs, K8s/CI-CD, SRE"]
```

---

## 2. Structural Role Comparison

| Dimension | Machine Learning Engineer (MLE) | AI Engineer (AIE) | Traditional Backend Engineer (SWE) |
| :--- | :--- | :--- | :--- |
| **Primary Artefact** | Model weights (`.safetensors`, `.pt`), loss curves | Retrieval pipelines, evaluation sets, prompts and tool schemas | Service endpoints, database schemas, message queues |
| **Primary Unit of Work** | Epochs, gradient updates, learning rates | Context windows, tokens, prompt templates | HTTP status codes, SQL queries, transactions |
| **Typical Technology** (examples, not requirements) | PyTorch, JAX, Hugging Face | Hosted model APIs, pgvector or Qdrant, LangGraph, Pydantic, Instructor | PostgreSQL, Redis, Kafka, Docker, Kubernetes |
| **Approach to Models** | "How do I train a better model?" | "How do I build reliable software on a model I did not train?" | "How do I deploy and scale this service?" |
| **Typical Failure** | Overfitting, validation loss that diverges | Hallucinated answers, a prompt injection that works, a token bill nobody expected | A 500 error, an exhausted connection pool, a deadlock |

The table is a sketch. The tools named are real projects (checked on PyPI, 2026-12-23), but nobody is required to use them, and the lines blur: many AI engineers fine-tune, and many MLEs build serving systems.

---

## 3. The Six Core Competencies of an AI Engineer

**Step 1: Quality, Grounding & Contracts (Competencies 1-3)**

```mermaid
flowchart TD
    C1["1. Eval-Driven Dev: Golden datasets, LLM-as-Judge"] --> C2["2. Retrieval & RAG: Chunking, hybrid search, reranking"]
    C2 --> C3["3. Structured Outputs: JSON Schema, Pydantic/Zod"]
```

**Step 2: Security, Economics & Context (Competencies 4-6)**

```mermaid
flowchart TD
    C4["4. Guardrails & Security: Injection defense, PII masking"] --> C5["5. Cost & Latency: Semantic caching, cascades, streaming"]
    C5 --> C6["6. Context Engineering: System prompts, few-shot, compaction"]
```

Where this course teaches each one: evals in [track 15](../../15-evaluation-observability-and-safety/README.md) and [track 18](../../18-evaluation-harnesses-and-benchmarks/README.md); retrieval in [track 09](../../09-retrieval-augmented-generation/README.md); structured outputs in [track 07, module 08](../../07-prompt-engineering/08-structured-output-prompting/README.md); security in [track 23](../../23-ai-security-and-governance/README.md); cost and release gates in [track 26](../../26-llmops-in-production/README.md); context in [track 24](../../24-context-engineering/README.md).

---

## 4. Worked Example: A Prompt Fix That Passes the Demo and Breaks Two Other Answers

> [!NOTE]
> **A constructed scenario, not a real incident.** The setup below is invented to show how the mechanism fails. It names no real company, team or date. Every number comes from the 8-case example in Section 5, which you can run, and nothing here is a measurement from a real system.

**Setup.** An assistant answers questions about contracts. A reviewer notices that the summary of an NDA does not mention liability, so the prompt is edited to say "ALWAYS highlight liability". The reviewer re-checks the NDA question by hand: it now mentions the liability cap, and the change is merged.

```mermaid
sequenceDiagram
    autonumber
    participant D as Developer
    participant A as Assistant
    participant U as User

    D->>A: Edit prompt: ALWAYS highlight liability
    D->>A: Re-check the one question that prompted the edit
    A-->>D: Mentions the liability cap, looks fixed
    U->>A: When does this lease expire?
    A-->>U: June 2028. WARNING: NO LIABILITY CLAUSE FOUND.
```

**Why it happens.** A prompt is not a function with one input. An instruction like "always" applies to every question the assistant ever receives, including ones the reviewer did not think of. Without a stored set of questions and checks, the only test is the question that was in the reviewer's head.

**The arithmetic.** With a golden set of 8 questions (Section 5), each with facts the answer must contain and words it must not contain:

- before the edit: 5 of 8 pass;
- after the edit: 2 questions are fixed (the NDA question and the late-fee question) and 2 are broken (the lease-expiry answer and the renewal answer now carry the unwanted warning), so still 5 of 8 pass;
- the score did not move, yet two answers that were right are now wrong. Looking at the total alone would have shown no problem; looking at each case shows two regressions.

**What would catch it.**

1. A golden set kept in the repository and run on every prompt change.
2. A gate that blocks a change when any case that used to pass now fails, not only when the total drops (the program in Section 5).
3. For a larger set, a paired comparison of the cases that changed, because a few cases flipping either way is noise: the lab shows how large a set must be before a small improvement can be told apart from luck.

---

## 5. Runnable Python Example: An Evaluation Gate

The program below is standard-library Python, so it has a Run button. The model answers are **recorded by hand** for the example (two prompt versions, V1 and V2): no model is called, so the program shows the gate, not the model.

### Python (`eval_gate.py`)

```python
# The golden set: a question, the facts a correct answer must contain, and words it must not contain.
GOLDEN = [
    {"id": "nda-liability", "must": ["liability cap"],  "forbid": []},
    {"id": "lease-expiry",  "must": ["june 2028"],      "forbid": ["warning"]},
    {"id": "notice-period", "must": ["30 days"],        "forbid": ["warning"]},
    {"id": "late-fee",      "must": ["2%", "per month"], "forbid": []},
    {"id": "governing-law", "must": ["england"],        "forbid": ["warning"]},
    {"id": "renewal",       "must": ["12 months"],      "forbid": ["warning"]},
    {"id": "deposit",       "must": ["one month"],      "forbid": []},
    {"id": "subletting",    "must": ["written consent"], "forbid": ["warning"]},
]

# Recorded answers of two prompt versions. They are written by hand for this example: no model is called.
V1 = {
    "nda-liability": "The NDA runs for two years and covers all shared documents.",
    "lease-expiry": "The lease expires in June 2028.",
    "notice-period": "Either side must give 30 days notice.",
    "late-fee": "A late fee applies.",
    "governing-law": "The contract is governed by the law of England.",
    "renewal": "It renews automatically for 12 months.",
    "deposit": "The deposit is refundable.",
    "subletting": "Subletting needs the landlord's written consent.",
}
V2 = {   # after the prompt was changed to "ALWAYS highlight liability"
    "nda-liability": "The NDA has a liability cap of 1,000,000.",
    "lease-expiry": "The lease expires in June 2028. WARNING: NO LIABILITY CLAUSE FOUND.",
    "notice-period": "Either side must give 30 days notice.",
    "late-fee": "A late fee of 2% per month applies.",
    "governing-law": "The contract is governed by the law of England.",
    "renewal": "It renews automatically for 12 months. WARNING: NO LIABILITY CLAUSE FOUND.",
    "deposit": "The deposit is refundable.",
    "subletting": "Subletting needs the landlord's written consent.",
}


def passes(case, answer):
    text = answer.lower()
    return all(m in text for m in case["must"]) and not any(f in text for f in case["forbid"])


def run(answers):
    return {c["id"]: passes(c, answers[c["id"]]) for c in GOLDEN}


old, new = run(V1), run(V2)
print(f"{'case':<14} {'v1':<5} {'v2':<5} change")
for c in GOLDEN:
    a, b = old[c["id"]], new[c["id"]]
    change = "" if a == b else ("FIXED" if b else "REGRESSION")
    print(f"{c['id']:<14} {'pass' if a else 'FAIL':<5} {'pass' if b else 'FAIL':<5} {change}")

fixed = [i for i in old if not old[i] and new[i]]
broken = [i for i in old if old[i] and not new[i]]
print(f"\nv1 passes {sum(old.values())} of {len(GOLDEN)}, v2 passes {sum(new.values())} of {len(GOLDEN)}")
print(f"fixed {len(fixed)}, broken {len(broken)}: {broken}")

# The gate: the score must not drop AND no case that passed may start failing.
allowed = sum(new.values()) >= sum(old.values()) and not broken
print("gate:", "MERGE" if allowed else "BLOCK")   # in CI, a BLOCK would be a non-zero exit code
```

**Output:**

```text
case           v1    v2    change
nda-liability  FAIL  pass  FIXED
lease-expiry   pass  FAIL  REGRESSION
notice-period  pass  pass  
late-fee       FAIL  pass  FIXED
governing-law  pass  pass  
renewal        pass  FAIL  REGRESSION
deposit        FAIL  FAIL  
subletting     pass  pass  

v1 passes 5 of 8, v2 passes 5 of 8
fixed 2, broken 2: ['lease-expiry', 'renewal']
gate: BLOCK
```

The gate does two things the total alone cannot: it lists the cases that changed, and it blocks the change because `lease-expiry` and `renewal` regressed even though the pass count is equal. In a real pipeline the last line would be a non-zero exit code that fails the pull request, and the `V1` and `V2` dictionaries would be calls to your application.

---

## 6. Practical CLI Workflows: A Schema Check in a Pipeline

A model that is asked for JSON does not always return it. A one-line gate in a CI step turns "usually works" into a pass or a failure. (Single quotes around the program work in Bash and zsh; PowerShell needs different quoting.)

```bash
python -c 'import json,sys; d=json.loads(sys.stdin.read()); missing={"verdict","reason"}-set(d); assert not missing, f"schema broken, missing {sorted(missing)}"; print("schema ok")' <<< '{"verdict":"pass","reason":"matches the policy"}'
echo "exit $?"
```

Run the same command with a reply that lacks a field, and then with a reply that wraps the JSON in chatty text (`Sure! Here is the JSON: ...`). The outputs, with the Python traceback shortened to its last line:

```text
schema ok
exit 0
AssertionError: schema broken, missing ['reason']
exit 1
json.decoder.JSONDecodeError: Expecting value: line 1 column 1 (char 0)
exit 1
```

The first reply passes; the second parses but breaks the contract; the third does not parse at all. All three are normal behaviour of a model that was asked politely for JSON, which is why the contract belongs in code, not in the prompt (structured outputs are the subject of [track 07, module 08](../../07-prompt-engineering/08-structured-output-prompting/README.md)).

---

## Going deeper: when does "the score improved" mean anything?

Section 4 ends with "a few cases flipping either way is noise", and the checklist in the Golden Rule says an evaluation set tells you whether a change helped. Both sentences hide a mechanism: a pass rate on a finite set of cases is an estimate, and two versions scored on the same cases are not two independent estimates. Step 1 and Step 2 of the lab print the numbers behind the five points below.

1. **A pass rate has an interval.** 14 passes in 20 cases is 70%, but the 95% Wilson score interval (a standard interval for a proportion, used here because it behaves at small sizes) runs from 48.1% to 85.5%. On 100 cases the same 70% runs from 60.4% to 78.1%, and on 1,000 cases from 67.1% to 72.8%. The interval narrows with the square root of the number of cases, so ten times more cases buys about three times more precision.
2. **Comparing two intervals is the wrong test.** 70 of 100 against 74 of 100 has heavily overlapping intervals (60.4% to 78.1% and 64.6% to 81.6%), but it does not follow that the difference is noise: both versions answered the same 100 questions, and most questions got the same verdict from both.
3. **Only the cases that changed carry information.** Count the cases that went from fail to pass (gains) and from pass to fail (losses). If the new prompt were no better, a changed case would be a gain or a loss with equal probability, so the number of gains is a Binomial with probability 1/2. The exact two-sided p-value of that split is the **sign test** (the exact form of McNemar's test, which [track 18, module 01](../../18-evaluation-harnesses-and-benchmarks/01-evaluation-in-practice-harnesses-inspect-and-regression-gates/README.md) applies to real runs). The example of Section 5 has 2 gains and 2 losses: p = 1.0. Even a clean 4 gains against 1 loss gives p = 0.375, and it takes 20 gains against 8 losses to reach p = 0.036.
4. **So how many cases does a gate need?** The lab simulates a change that is truly better: of every 100 cases 10 start passing and 5 stop passing, a net gain of 5 points. On a 20-case set the new prompt scored higher in 63% of 1,000 simulated runs and **lower in 19%**, and the sign test never reached p below 0.05. At 100 cases it did in 18% of runs, at 200 cases in 37%, and at 500 cases in 78%. A small golden set can tell you that something broke; it cannot tell you reliably that a small improvement is real.
5. **Two different jobs, two different gates.** A **regression gate** ("no case that passed may fail") needs no statistics and works on 8 cases, which is why Section 5 blocks the change. An **improvement claim** ("this prompt is better") needs a paired test and a set large enough for the effect you care about. Mixing them up produces either a gate that blocks nothing or a merged "improvement" that was luck.

*The limits.* The simulation draws every case independently with fixed gain and loss rates; real cases are correlated (several questions hit the same weakness), real graders add their own noise (an LLM judge may flip on a re-run), and the +5 points is a number chosen for the example, not an estimate from a real system. Treat the table as the shape of the problem, not as a sample-size recommendation.

---

## Hands-on lab: how big must a golden set be?

**Goal.** By the end you will have computed an interval for a pass rate, run the exact sign test on the cases that changed, simulated how often a golden set of each size notices a real improvement, and used both on the gate of Section 5.

**Setup.** Standard-library Python only, so every step has a Run button (Python 3.13.14 produced the outputs; the simulation is seeded, so you get the same numbers).

### Step 1: An interval for a pass rate, and the sign test

```python
from math import comb, sqrt


def wilson(passed, n, z=1.96):
    """95% Wilson score interval for a pass rate."""
    p = passed / n
    centre = (p + z * z / (2 * n)) / (1 + z * z / n)
    half = z * sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / (1 + z * z / n)
    return centre - half, centre + half


def sign_test(gains, losses):
    """Exact two-sided p-value: if gaining and losing a case were equally likely, how surprising is this split?"""
    n, k = gains + losses, min(gains, losses)
    if n == 0:
        return 1.0
    tail = sum(comb(n, i) for i in range(k + 1)) / 2 ** n
    return min(1.0, 2 * tail)


print("pass rate and its 95% interval")
for passed, n in ((14, 20), (16, 20), (70, 100), (74, 100), (700, 1000), (740, 1000)):
    lo, hi = wilson(passed, n)
    print(f"  {passed:>3} of {n:<4} = {passed / n:.0%}   interval {lo:.1%} to {hi:.1%}")

print("\nsign test on the cases that changed (gains = fixed, losses = broken)")
for gains, losses in ((2, 2), (3, 0), (4, 1), (8, 4), (12, 4), (20, 8)):
    print(f"  fixed {gains:>2}, broken {losses:>2}: p = {sign_test(gains, losses):.4f}")
```

**Output:**

```text
pass rate and its 95% interval
   14 of 20   = 70%   interval 48.1% to 85.5%
   16 of 20   = 80%   interval 58.4% to 91.9%
   70 of 100  = 70%   interval 60.4% to 78.1%
   74 of 100  = 74%   interval 64.6% to 81.6%
  700 of 1000 = 70%   interval 67.1% to 72.8%
  740 of 1000 = 74%   interval 71.2% to 76.6%

sign test on the cases that changed (gains = fixed, losses = broken)
  fixed  2, broken  2: p = 1.0000
  fixed  3, broken  0: p = 0.2500
  fixed  4, broken  1: p = 0.3750
  fixed  8, broken  4: p = 0.3877
  fixed 12, broken  4: p = 0.0768
  fixed 20, broken  8: p = 0.0357
```

Read the first block down the rows: 74 of 100 (64.6% to 81.6%) and 70 of 100 (60.4% to 78.1%) cannot be separated by their intervals, and even at 1,000 cases (67.1% to 72.8% against 71.2% to 76.6%) the intervals still overlap a little, although the paired test in the second block is the better tool. Read the second block: the Section 5 split (fixed 2, broken 2) has p = 1.0, and 3 gains with no loss is still only p = 0.25.

### Step 2: How often does a set of each size notice a real improvement?

```python
import random
from math import comb


def sign_test(gains, losses):
    n, k = gains + losses, min(gains, losses)
    if n == 0:
        return 1.0
    return min(1.0, 2 * sum(comb(n, i) for i in range(k + 1)) / 2 ** n)


# A change that is truly better: of every 100 cases, 10 start passing and 5 stop passing (net +5 points).
P_GAIN, P_LOSS, TRIALS = 0.10, 0.05, 1000
rng = random.Random(0)
print(f"{'cases':>5}  {'new score higher':>16}  {'new score LOWER':>15}  {'sign test p<0.05':>16}")
for n in (20, 50, 100, 200, 500):
    higher = lower = significant = 0
    for _ in range(TRIALS):
        gains = losses = 0
        for _ in range(n):
            r = rng.random()
            if r < P_GAIN:
                gains += 1
            elif r < P_GAIN + P_LOSS:
                losses += 1
        higher += gains > losses
        lower += gains < losses
        significant += gains > losses and sign_test(gains, losses) < 0.05
    print(f"{n:>5}  {higher / TRIALS:>16.0%}  {lower / TRIALS:>15.0%}  {significant / TRIALS:>16.0%}")
```

**Output:**

```text
cases  new score higher  new score LOWER  sign test p<0.05
   20               63%              19%                0%
   50               79%              13%                6%
  100               88%               6%               18%
  200               96%               2%               37%
  500              100%               0%               78%
```

The change is genuinely better in every simulated run (each size was run 1,000 times), yet on 20 cases it looks worse in 19% of them. The last column is the one that matters for a claim of improvement: even 500 cases detect this +5-point change in only 78% of runs.

### Step 3: Use it on the gate of Section 5

Run the Section 5 program again and compare its two answers with the sign test from Step 1: 2 gains and 2 losses is p = 1.0, so on statistics alone the 8-case set says nothing about whether V2 is better. The gate still blocks it, because the regression gate asks a different question: did any case that passed start failing?

### Change one thing and predict

In the Section 5 program, edit the V2 answer for `lease-expiry` and delete the sentence "WARNING: NO LIABILITY CLAUSE FOUND." from it. **Before you run it**, write down how many cases V2 passes, how many it broke, and what the gate says. Then do the same after also deleting the warning from the `renewal` answer, and look up in Step 1 how convincing the result is by the sign test.

<details>
<summary>Answer</summary>

```text
case           v1    v2    change
nda-liability  FAIL  pass  FIXED
lease-expiry   pass  pass  
notice-period  pass  pass  
late-fee       FAIL  pass  FIXED
governing-law  pass  pass  
renewal        pass  FAIL  REGRESSION
deposit        FAIL  FAIL  
subletting     pass  pass  

v1 passes 5 of 8, v2 passes 6 of 8
fixed 2, broken 1: ['renewal']
gate: BLOCK
```

With only `lease-expiry` repaired, V2 passes 6 of 8, 2 cases are fixed and 1 is broken (`renewal`), and the gate still says BLOCK. After repairing `renewal` as well:

```text
case           v1    v2    change
nda-liability  FAIL  pass  FIXED
lease-expiry   pass  pass  
notice-period  pass  pass  
late-fee       FAIL  pass  FIXED
governing-law  pass  pass  
renewal        pass  pass  
deposit        FAIL  FAIL  
subletting     pass  pass  

v1 passes 5 of 8, v2 passes 7 of 8
fixed 2, broken 0: []
gate: MERGE
```

V2 passes 7 of 8 against 5 of 8, with 2 gains and no loss, and the gate says MERGE. By the sign test (2 gains, 0 losses) p = 0.5, so the evidence that V2 is better is weak: the gate passed the change because nothing regressed, not because 8 cases proved an improvement. If the improvement matters, add cases.
</details>

### Stretch

Change `P_GAIN` and `P_LOSS` in Step 2 so that the true improvement is +2 points (for example 6 gains and 4 losses per 100 cases) and find the smallest set that notices it in at least 80% of runs. Then change the simulation so that cases come in groups of 5 that always flip together (a shared weakness) and see what happens to the last column.

### What you should have noticed

A total hides which cases changed, and a small set hides how little it knows. The 8-case gate in Section 5 is good at one job (catching a regression, which needs no statistics) and weak at another (proving an improvement, which needs the paired test and many cases). Deciding which of the two you are asking is most of the skill the lesson calls "evaluation-driven development".

---

## 7. Operational Validation Checkpoints

Confirm your understanding of the AI Engineer's role and responsibilities.

<details>
<summary><b>Checkpoint 1: Why is "LLM-as-a-judge" used in evaluation pipelines, and what are its risks?</b></summary>

**Mechanism and tradeoffs:**
- **Mechanism:** one model, given a rubric, scores or ranks the outputs of another, because many qualities (helpfulness, tone, whether a summary is faithful) cannot be checked with a string match. It is cheaper and faster than human review.
- **Risks** named by [Zheng et al. (2023), "Judging LLM-as-a-Judge with MT-Bench and Chatbot Arena"](https://arxiv.org/abs/2306.05685): **position bias** (a preference for an answer because of where it sits), **verbosity bias** (a preference for longer answers) and **self-enhancement bias** (a preference for answers the judge itself wrote; the paper says its data was too limited to conclude that this exists). In the paper's tests GPT-4 gave a consistent verdict, with the two answers swapped, in 65.0% of cases under the default prompt.
- **Mitigation from the paper:** swap the answers and run the judge twice, counting a win only when both orders agree; give the judge a reference answer where one exists; check the judge against human labels before trusting it (the paper reports GPT-4 agreeing with humans above 80% on its benchmarks, which is a result for that setup, not a guarantee for yours).
</details>

<details>
<summary><b>Checkpoint 2: What is the biggest difference between testing a classical backend API and a GenAI system?</b></summary>

**Exact versus statistical.**
- **Classical test:** exact assertions. `assert response.status == 200` either passes or fails, and it does so the same way every run.
- **GenAI test:** the output wording varies, and a question can be answered right in one phrasing and wrong in another. So you check properties that survive rewording (required facts present, forbidden words absent, valid JSON for the schema) over a set of cases, and you read the result as a pass rate over many cases with the uncertainty that comes with a finite set, as in the lab.
</details>

<details>
<summary><b>Checkpoint 3: What is "context window budgeting" and why does an AI engineer do it?</b></summary>

**The budget:** a model with a very large context window can accept a very large prompt, but each input token costs money and time, and a long prompt is not read evenly. [Liu et al. (2023), "Lost in the Middle"](https://arxiv.org/abs/2307.03172) found that "performance is often highest when relevant information occurs at the beginning or end of the input context".

**The cost arithmetic**, with an invented price so the numbers are checkable: suppose input tokens cost 1.00 dollar per million (a placeholder, not any provider's price). A 1,000,000-token prompt then costs 1,000,000 / 1,000,000 x 1.00 = 1.00 dollar per request, and 1,000 requests an hour for a day (24,000 requests) cost 24,000 dollars. A 2,000-token prompt costs 2,000 / 1,000,000 x 1.00 = 0.002 dollars, and 24,000 requests cost 48 dollars. The ratio is the ratio of the prompt sizes, 500 to 1, whatever the real price is.

An AI engineer trims the context to what the question needs, and measures the latency instead of assuming it (the environment check in the next lesson prints one).
</details>

---

## Key takeaways

- **What does the Section 5 gate catch that a total score does not?** V1 and V2 both pass 5 of 8 cases, but V2 fixed 2 cases and broke 2 (`lease-expiry` and `renewal`), so the gate blocks the change.
- **What is an AI engineer, in one line, according to the essay that named the role?** An engineer "working on productionizing AI APIs and OSS models" (its words), a specialty between machine learning and backend work; the essay is an opinion with predictions, not a measurement.
- **How uncertain is 14 passes out of 20?** The 95% Wilson interval for 70% runs from 48.1% to 85.5%, against 60.4% to 78.1% for 70 of 100 and 67.1% to 72.8% for 700 of 1,000.
- **Which cases carry the information when two prompts are compared on one set?** The ones that changed: with 2 gains and 2 losses the sign test gives p = 1.0, and it takes 20 gains against 8 losses to reach p = 0.036.
- **Can a 20-case golden set confirm a real +5-point improvement?** No: in the simulation the new prompt scored lower in 19% of runs and the sign test never reached p below 0.05, and even 500 cases detected it in only 78% of runs.
- **Which biases does an LLM judge have?** Position bias, verbosity bias and self-enhancement bias (Zheng et al. 2023); GPT-4 stayed consistent with the answers swapped in 65.0% of their cases under the default prompt, so swap the order and count a win only when both orders agree.

## Glossary: terms in one line

- **golden set**: a stored list of questions with the checks a correct answer must pass, run on every change.
- **regression**: a case that passed before a change and fails after it.
- **evaluation-driven development**: changing a prompt or pipeline only when the stored evaluation shows no regression and, where claimed, an improvement.
- **Wilson interval**: a 95% range for a pass rate that stays sensible for small sets and for rates near 0% or 100%.
- **sign test**: the exact test that asks whether the cases that flipped from fail to pass outnumber those that flipped the other way more than chance allows.
- **LLM-as-a-judge**: a model that scores another model's output against a rubric, with known position, verbosity and self-enhancement biases.

---

## Further Reading & Sources

- [The Rise of the AI Engineer (Latent Space, 30 June 2023)](https://www.latent.space/p/ai-engineer) - the essay that named the role; an argument and a set of predictions, quoted here for its definition only.
- [Judging LLM-as-a-Judge with MT-Bench and Chatbot Arena (Zheng et al., 2023)](https://arxiv.org/abs/2306.05685) - position, verbosity and self-enhancement bias, and the mitigations quoted in Checkpoint 1.
- [Lost in the Middle: How Language Models Use Long Contexts (Liu et al., 2023)](https://arxiv.org/abs/2307.03172) - the finding behind Checkpoint 3.
- [Building LLM applications for production (Chip Huyen, 11 April 2023)](https://huyenchip.com/2023/04/11/llm-engineering.html) - on versioning and testing prompts and on where the cost of running an application lies.

---

## Next

Continue to **[13-setting-up-your-environment](../13-setting-up-your-environment/README.md)** to set up the environment you will use for the rest of the course: a Python virtual environment, a local model with Ollama, and API keys that stay out of git.
