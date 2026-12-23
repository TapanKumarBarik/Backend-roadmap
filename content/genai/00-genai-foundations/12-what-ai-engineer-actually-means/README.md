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

## Further Reading & Sources

- [The Rise of the AI Engineer (Latent Space, 30 June 2023)](https://www.latent.space/p/ai-engineer) - the essay that named the role; an argument and a set of predictions, quoted here for its definition only.
- [Judging LLM-as-a-Judge with MT-Bench and Chatbot Arena (Zheng et al., 2023)](https://arxiv.org/abs/2306.05685) - position, verbosity and self-enhancement bias, and the mitigations quoted in Checkpoint 1.
- [Lost in the Middle: How Language Models Use Long Contexts (Liu et al., 2023)](https://arxiv.org/abs/2307.03172) - the finding behind Checkpoint 3.
- [Building LLM applications for production (Chip Huyen, 11 April 2023)](https://huyenchip.com/2023/04/11/llm-engineering.html) - on versioning and testing prompts and on where the cost of running an application lies.

---

## Next

Continue to **[13-setting-up-your-environment](../13-setting-up-your-environment/README.md)** to set up the environment you will use for the rest of the course: a Python virtual environment, a local model with Ollama, and API keys that stay out of git.
