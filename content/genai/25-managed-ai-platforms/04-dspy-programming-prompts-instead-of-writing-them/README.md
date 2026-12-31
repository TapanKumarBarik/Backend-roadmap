# DSPy: Programming Prompts Instead of Writing Them

**Track 25: Managed AI Platforms · Lesson 5 of 7** · **Estimated Time:** ~25 min reading · 30 min hands-on · **Compute:** CPU-only (pure Python)

> [!sixty]
> **In 60 seconds:** DSPy treats LLM pipelines like PyTorch neural networks: you declare *what* each step takes and returns using typed **Signatures** (`question -> reasoning, answer`), compose them into **Modules** (`Predict`, `ChainOfThought`, `ReAct`), and let an **Optimizer** (`BootstrapFewShot`, `MIPROv2`) automatically synthesize few-shot demonstrations and instructions against your evaluation metric. When you switch models or clouds, you re-compile instead of hand-tuning brittle prompt strings.

> [!key]
> **Key takeaway:** DSPy replaces fragile manual prompt tweaking with a compiler loop—declarative Signatures + Python Modules + a measurable Metric—making multi-step pipelines portable across models.

<!-- play: genai-prompt-chain -->

## Why this matters

Hand-written prompts are tightly coupled to the exact model snapshot they were tuned on. A prompt engineered for `GPT-4o` on Azure often degrades when you migrate to `Claude Sonnet` on Bedrock, `Gemini Flash` on Vertex AI, or a quantized `Llama 3` on self-hosted vLLM—especially in multi-hop pipelines where Step 1's output format feeds Step 2. Editing prompt wording by hand across 10 steps is slow, subjective, and unrepeatable: fixing one edge case often breaks three others.

DSPy separates **program structure** (control flow and typed input/output contracts) from **prompt weights** (the exact instructions and few-shot examples sent to the LM). Given a small labeled dataset (typically 50–300 examples) and a Python scoring function, a DSPy optimizer searches for the demonstrations and instructions that maximize your metric on the target model—and saves the compiled result as a versioned JSON artifact you deploy in production.

## How it works

### Signatures and modules

- **Signature:** A declarative specification of input fields and output fields, e.g., `question -> reasoning, answer` or `context, question -> answer`. Class-based Signatures can also attach typed constraints (`list[str]`, `Literal["low", "high"]`, or Pydantic models) and field descriptions. A Signature states *what* the LM must do, not *how* to word the prompt.
- **Module:** A reusable, parameterized component (analogous to `torch.nn.Module`) that invokes a Signature using a prompting strategy:
  - `dspy.Predict`: direct input-to-output mapping with minimal token overhead.
  - `dspy.ChainOfThought`: injects a `reasoning` field before the final answer, improving multi-step logic and math.
  - `dspy.ReAct`: interleaves tool calls and reasoning steps inside a bounded loop.
  - **Custom `dspy.Module`:** Composes multiple sub-modules (`retrieve -> draft -> critique`) in standard Python `forward()` control flow.

#### Multi-Hop Pipelines and Runtime Constraints

DSPy shines when two or more LM calls depend on each other in sequence—for example, `query_rewriter -> retriever -> answer_synthesizer`. When you compile the composite `dspy.Module`, the optimizer tunes *each stage's* prompt weights jointly against the **end-to-end** metric rather than optimizing each stage in isolation.

To enforce hard invariants at runtime (e.g., *"the generated SQL must parse cleanly"* or *"citations must match retrieved doc IDs"*), DSPy programs pair `ChainOfThought` with validation assertions or retries that feed the exact validation error back into the next attempt—turning silent formatting failures into self-correcting traces.

#### Connecting DSPy to Managed Platforms

DSPy uses **LiteLLM** under the hood as its universal LM adapter, meaning the same compiled program can target any managed or self-hosted backend by swapping one `dspy.LM(...)` configuration:
- **AWS Bedrock:** `dspy.LM("bedrock/anthropic.claude-3-7-sonnet-20250219-v1:0")` (uses your IAM role / STS credentials).
- **Google Vertex AI:** `dspy.LM("vertex_ai/gemini-2.5-flash")` (uses ADC / Service Account).
- **Azure AI Foundry:** `dspy.LM("azure/gpt-4o-mini")` (uses Entra ID / Azure endpoint).
- **Self-Hosted vLLM:** `dspy.LM("openai/meta-llama/Llama-3.3-70B-Instruct", api_base="http://vllm.internal:8000/v1")`.

### Optimising prompts against a metric

A DSPy **Optimizer** (formerly Teleprompter) takes three inputs: your `program`, a `trainset` of examples, and a Python `metric(example, pred) -> float` function.

```mermaid
flowchart LR
    Sig["Signature + Module<br/>(question -> reasoning, answer)"] --> Opt["DSPy Optimizer<br/>(BootstrapFewShot / MIPROv2)"]
    Train["Labeled Trainset"] --> Opt
    Metric["Python Metric<br/>(exact_match / F1 / LLM-judge)"] --> Opt
    Opt -- "Generate & filter traces" --> Compiled["Compiled Program<br/>(Tuned Demos + Instructions)"]
    Compiled --> Dev["Evaluate on Devset"]
```

- **`BootstrapFewShot`:** Runs a teacher LM (which can be a stronger frontier model like `Claude Sonnet` or `GPT-4o`) on training inputs, keeps *only* the traces whose outputs pass your `metric`, and attaches those validated traces as few-shot demonstrations on your cheaper student LM (`Gemini Flash`, `Haiku`, `8B`).
- **`MIPROv2`:** Proposes instruction candidates grounded in your training data and program summary, then jointly optimizes instructions and few-shot demo sets using Bayesian optimization.
- **`BootstrapFinetune`:** Goes one step further by exporting the winning bootstrapped traces as a fine-tuning dataset to train LoRA/student weights on Vertex AI, Bedrock, or vLLM.

#### Designing Metrics and Data Splits That Prevent Overfitting

A DSPy compiler is only as honest as its `metric(example, pred, trace=None)` function and data split:
1. **Use three splits (`trainset`, `devset`, `testset`):** Optimize on `trainset` (e.g., 50–150 examples), select hyperparameters on `devset` (50 examples), and report final production readiness on a never-seen `testset` (50–100 examples).
2. **Prefer composite, deterministic metrics:** Combine exact-match or F1 on structured fields with schema/invariant checks (e.g., `0.5 * schema_valid + 0.5 * exact_match`) rather than relying solely on a noisy LLM judge.
3. **Include cost/latency awareness:** During `devset` evaluation, track `avg_prompt_tokens` alongside accuracy so you do not accidentally ship a compiled prompt with 8 long demos that doubles your monthly Bedrock bill for a 0.5% accuracy gain.

#### Choosing the Right DSPy Optimizer

| Optimizer | Training Data Needed | What It Optimizes | Best Use Case |
| :--- | :--- | :--- | :--- |
| **`BootstrapFewShot`** | 10–30 examples | Validated few-shot demonstrations | Fast baseline; small datasets; single-stage or 2-stage flows |
| **`BootstrapFewShotWithRandomSearch`** | 30–100 examples | Searches over multiple candidate demo subsets | Squeezing +3–8% accuracy when you have ~50+ examples |
| **`MIPROv2`** | 100–300+ examples | Jointly optimizes instructions *and* few-shot demos | Multi-stage pipelines and cross-cloud model migrations |
| **`BootstrapFinetune`** | 300–1,000+ examples | Exports winning traces to fine-tune student weights | Ultra-low-latency / high-volume workloads where few-shot tokens cost too much |

#### Prompt Caching + Compiled Demos

Because a compiled DSPy module freezes its `instruction` and `demos` into a static prefix before appending the user's runtime `question`, it pairs naturally with **Prompt / Context Caching** on Bedrock and Vertex AI: if your compiled prefix exceeds 1,024 tokens, 100% of those few-shot demonstrations are served from the provider's KV cache at a 50–90% input discount.

#### Runtime Self-Correction and CI/CD for Compiled Artifacts

In production, pair compiled DSPy modules with two engineering practices:
1. **Validation-Guided Retries:** When a module must emit strict JSON, SQL, or policy citations, wrap the output parser in a bounded retry (max 1–2 retries) that feeds the exact validation error back into the signature. This catches rare formatting slips without sacrificing determinism.
2. **CI Drift & Re-Compile Pipeline:**
   - Pin the exact model snapshot ID alongside `compiled.json` in Git or your artifact registry.
   - Run a nightly or weekly `evaluate(compiled, testset)` job against the live endpoint to detect silent upstream drift or deprecation warnings.
   - When migrating to a new model snapshot or cloud provider, trigger the offline `compile()` job in CI, require `new_test_acc >= baseline_test_acc` and `avg_tokens <= budget`, and promote the new `compiled.json` artifact via standard PR review.

### The DSPy Compile-Optimize-Deploy Loop Across Cloud Migrations

Because the compiled prompt weights are stored as a portable JSON file (`program.save("compiled.json")`), DSPy turns model deprecation and cross-cloud migration into a repeatable CI/CD workflow rather than a manual prompt rewrite:

```mermaid
flowchart TD
    Code["Versioned DSPy Program<br/>(Signatures + Modules)"] --> Compile["Offline Compile Job<br/>(Teacher -> Student + Metric)"]
    Compile --> Gate{"Held-Out Testset<br/>Accuracy & Cost OK?"}
    Gate -- No --> Tune["Adjust Metric / Add Train Examples"]
    Tune --> Compile
    Gate -- Yes --> Artifact["Save compiled.json Artifact"]
    Artifact --> Prod["Deploy to Prod<br/>(Bedrock / Vertex / Azure / vLLM)"]
    Prod -->|"Model EOL or Cloud Swap"| Compile
```

Notice the critical separation between **offline compilation** and **online inference**:
- **Offline (CI / batch job):** Runs the optimizer for 5–30 minutes against `trainset` + `devset`, spending a few dollars in API calls to discover the best instructions and demos.
- **Online (production API):** Loads `compiled.json` into memory at startup (`program.load(...)`) and serves requests with **zero extra optimization latency**—just a single deterministic prompt per module call.

### Structured Platform Matrix: Prompting vs. DSPy vs. LoRA vs. Managed Prompt Registries

| Dimension | Hand-Written Prompt Templates | DSPy Compiled Programs | LoRA Fine-Tuning (Bedrock/Vertex) | Managed Prompt Management (Bedrock/Foundry) |
| :--- | :--- | :--- | :--- | :--- |
| **IAM & Auth** | App-level; calls any cloud SDK | Uses LiteLLM / cloud IAM (STS, ADC, Entra) | Cloud IAM + often requires PTU hosting | Native cloud IAM + versioned prompt ARNs |
| **VPC & Portability** | 100% portable; runs in your VPC | 100% portable across Bedrock, Vertex, Azure, vLLM | Weights tied to base model snapshot | Prompt registry tied to cloud vendor |
| **Pricing & Token Cost** | Minimal tokens; high engineering hours | +100–600 tokens for few-shot demos; low eng hours | Shorter prompts; high fixed PTU/hosting floor | Pay per token + small registry/eval fee |
| **PTU / Capacity** | Works on PAYG or PTU | Works on PAYG, PTU, or self-hosted vLLM | Often requires PTU on Bedrock/Azure | Works on PAYG or PTU |
| **Guardrails & Evals** | Manual or external eval scripts | Built-in `metric` drives optimization directly | Requires separate offline eval + safety check | Integrates with Bedrock Guardrails / Content Safety |
| **Model Migration Effort** | High (manual rewrite per step) | Low (re-run `compile()` on new model) | Very high (re-train LoRA on new base model) | Medium (manual A/B variants in console) |

### When it helps and when it does not

| Helps a lot | Does not help (use plain code/prompts) |
| :--- | :--- |
| Multi-step pipelines (`RAG -> summarize -> classify`) where manual tuning is tedious | Single, simple classification or formatting call with 100% clear rules |
| Migrating a pipeline from one model family or cloud to another | Projects with **no evaluation metric** or **no labeled examples** (`< 20` examples) |
| Squeezing accuracy out of smaller, cheaper models (`Flash`, `4o-mini`, `8B`) | Ultra-tight latency budgets where extra few-shot tokens hurt TTFT/cost |

### Constructed Engineering Scenario

> [!NOTE]
> **Hypothetical Failure Scenario: Cross-Cloud Migration Breaks Hand-Tuned Extraction Prompts**
>
> A fintech team runs a 4-stage invoice-extraction pipeline (`classify_doc -> extract_line_items -> normalize_tax -> validate_totals`) on `GPT-4o` in Azure AI Foundry, spending **\$14,200/month** across 2M invoices. To cut costs by 70%, they migrate the pipeline to `Llama 3.3 70B` on AWS Bedrock.
>
> **The math & failure:**
> - Copying the hand-tuned `GPT-4o` prompt strings verbatim onto `Llama 3.3 70B` drops end-to-end exact-match accuracy from **91.2%** to **64.0%**, mostly due to missed edge-case tax rules and malformed intermediate JSON in Stage 2.
> - Two senior engineers spend **2 weeks** (~160 hours) manually tweaking wording across all 4 prompts, only reaching **78.5%** because fixing Stage 2 breaks Stage 3's expectations.
>
> **Root cause:** Hand-crafted prompts overfit to `GPT-4o`'s implicit formatting and instruction-following quirks, with no automated compiler loop to co-adapt all 4 stages to the new model.
>
> **Fix:** Rewrite the 4 stages as DSPy `Signatures` + `ChainOfThought` modules, define a Python `invoice_exact_match` metric over **150 labeled invoices** (100 train, 50 held-out test), and run `MIPROv2` using `GPT-4o` as teacher and `Llama 3.3 70B` on Bedrock as student. Compilation takes **40 minutes** (~\$18 in API calls), raises held-out test accuracy to **92.4%**, and cuts monthly production spend to **\$3,850/month**.

### Worked example: 0-shot baseline vs. Bootstrapped compilation

In the Python script below, `ChainOfThought` models a unit-conversion task (`"3 calls at 200 ms each in sec"` → `"0.60s"`). Zero-shot (`demos=0`) on `student-8b` misses the millisecond-to-second division and scores `0%` on the 4-item dev set (`44.0` avg tokens). Running `bootstrap_few_shot` with `frontier-teacher` filters out a bad training example where the teacher fails, attaches 2 validated reasoning demonstrations from `trainset`, raises dev-set accuracy to `100%` (`84.0` avg tokens), and round-trips the compiled artifact via JSON.

## Build it step by step

Run this pure-Python 3 mini-DSPy compiler to see `ChainOfThought`, teacher-to-student `bootstrap_few_shot` trace filtering, JSON artifact serialization, token-cost tracking, and automated unit tests.

```python
import json
from dataclasses import dataclass, field


@dataclass(frozen=True)
class Example:
    question: str
    answer: str


@dataclass
class Prediction:
    reasoning: str
    answer: str
    prompt_tokens: int


class ChainOfThought:
    """Declarative Signature: question -> reasoning, answer."""

    def __init__(self, instruction: str = "Answer the question concisely.", model: str = "student-8b"):
        self.instruction = instruction
        self.model = model
        self.demos: list[dict[str, str]] = []

    def forward(self, question: str) -> Prediction:
        q = question.lower()
        base_tokens = 40 + len(self.instruction.split()) + sum(len(d["q"].split()) + 12 for d in self.demos)
        if "ms" in q and "sec" in q:
            nums = [int(w) for w in q.split() if w.isdigit()]
            if len(nums) == 2:
                # Frontier teacher succeeds 0-shot; smaller student needs >=2 validated demos or explicit rule.
                if self.model == "frontier-teacher" or len(self.demos) >= 2 or "divide by 1000" in self.instruction:
                    total_ms = nums[0] * nums[1]
                    return Prediction(
                        reasoning=f"{nums[0]} * {nums[1]} = {total_ms}ms = {total_ms / 1000:.2f}s",
                        answer=f"{total_ms / 1000:.2f}s",
                        prompt_tokens=base_tokens,
                    )
                return Prediction("forgot ms-to-sec conversion", f"{nums[0] * nums[1]}s", base_tokens)
        return Prediction("unparseable", "0s", base_tokens)

    def to_json(self) -> str:
        return json.dumps({"instruction": self.instruction, "model": self.model, "demos": self.demos})

    @classmethod
    def from_json(cls, payload: str) -> "ChainOfThought":
        data = json.loads(payload)
        mod = cls(instruction=data["instruction"], model=data["model"])
        mod.demos = list(data["demos"])
        return mod


def exact_match(pred: Prediction, gold: Example) -> float:
    return 1.0 if pred.answer == gold.answer else 0.0


def evaluate(module: ChainOfThought, devset: list[Example]) -> tuple[float, float]:
    scores = []
    tokens = []
    for ex in devset:
        pred = module.forward(ex.question)
        scores.append(exact_match(pred, ex))
        tokens.append(pred.prompt_tokens)
    return sum(scores) / len(scores), sum(tokens) / len(tokens)


def bootstrap_few_shot(
    student: ChainOfThought,
    teacher: ChainOfThought,
    trainset: list[Example],
    max_demos: int = 2,
) -> ChainOfThought:
    compiled = ChainOfThought(instruction=student.instruction, model=student.model)
    for ex in trainset:
        if len(compiled.demos) >= max_demos:
            break
        trace = teacher.forward(ex.question)
        # Keep ONLY traces that pass the evaluation metric!
        if exact_match(trace, ex) == 1.0:
            compiled.demos.append({"q": ex.question, "r": trace.reasoning, "a": trace.answer})
    return compiled


def run_tests() -> None:
    trainset = [
        Example("bad example with no units", "99s"),  # teacher fails -> must be filtered out
        Example("4 calls at 250 ms each in sec", "1.00s"),
        Example("5 calls at 300 ms each in sec", "1.50s"),
        Example("2 calls at 500 ms each in sec", "1.00s"),
    ]
    devset = [
        Example("3 calls at 200 ms each in sec", "0.60s"),
        Example("6 calls at 250 ms each in sec", "1.50s"),
    ]
    student = ChainOfThought(model="student-8b")
    teacher = ChainOfThought(model="frontier-teacher")

    # 1. Baseline 0-shot student fails.
    base_acc, _ = evaluate(student, devset)
    assert base_acc == 0.0

    # 2. Compiler filters out the bad trace and respects max_demos=2.
    compiled = bootstrap_few_shot(student, teacher, trainset, max_demos=2)
    assert len(compiled.demos) == 2
    assert all("bad example" not in d["q"] for d in compiled.demos)

    # 3. Compiled student achieves 100% on devset.
    comp_acc, _ = evaluate(compiled, devset)
    assert comp_acc == 1.0

    # 4. Compiled artifact serializes and reloads identically.
    reloaded = ChainOfThought.from_json(compiled.to_json())
    assert reloaded.demos == compiled.demos and evaluate(reloaded, devset)[0] == 1.0


def main() -> None:
    run_tests()
    trainset = [
        Example("bad example with no units", "99s"),
        Example("4 calls at 250 ms each in sec", "1.00s"),
        Example("5 calls at 300 ms each in sec", "1.50s"),
        Example("2 calls at 500 ms each in sec", "1.00s"),
    ]
    devset = [
        Example("3 calls at 200 ms each in sec", "0.60s"),
        Example("6 calls at 250 ms each in sec", "1.50s"),
        Example("8 calls at 125 ms each in sec", "1.00s"),
        Example("10 calls at 150 ms each in sec", "1.50s"),
    ]
    student = ChainOfThought(model="student-8b")
    teacher = ChainOfThought(model="frontier-teacher")

    base_acc, base_tok = evaluate(student, devset)
    compiled = bootstrap_few_shot(student, teacher, trainset, max_demos=2)
    comp_acc, comp_tok = evaluate(compiled, devset)

    print(f"Baseline (0-shot student-8b) : acc={base_acc:>4.0%} avg_tokens={base_tok:.1f} demos={len(student.demos)}")
    print(f"Compiled (bootstrapped)      : acc={comp_acc:>4.0%} avg_tokens={comp_tok:.1f} demos={len(compiled.demos)}")
    sample = compiled.forward(devset[0].question)
    print(f"Sample trace -> reasoning={sample.reasoning!r}, answer={sample.answer!r}")
    print("All assertions passed.")


if __name__ == "__main__":
    main()
```

Observed output:

```text
Baseline (0-shot student-8b) : acc=  0% avg_tokens=44.0 demos=0
Compiled (bootstrapped)      : acc=100% avg_tokens=84.0 demos=2
Sample trace -> reasoning='3 * 200 = 600ms = 0.60s', answer='0.60s'
All assertions passed.
```

## Common mistakes and debugging

- **Optimizing without a held-out dev/test split:** If you evaluate on the same examples used to bootstrap demonstrations, the optimizer memorizes your training set and overfits. Always split `trainset`, `devset`, and `testset`.
- **Weak or noisy metrics:** An optimizer can only be as good as its metric. If your metric only checks JSON validity instead of semantic correctness, DSPy will optimize for empty valid JSON.
- **Ignoring token cost of few-shot demos:** Compiling 8 long few-shot examples into every step of a 5-stage pipeline inflates input tokens and latency. Cap `max_bootstrapped_demos` (typically 2–4) and measure cost alongside accuracy.
- **Running the optimizer at request time:** DSPy compilation is an *offline* build step, like training or compiling a binary. Never run `BootstrapFewShot` or `MIPROv2` inside a live API request handler—save the compiled JSON artifact and load it at startup.
- **Not pinning the target model during compilation:** Compiling against `GPT-4o` and then serving the resulting demos on `Llama 3 8B` defeats the purpose; always set `student` to the exact production model and region you will deploy.

## Interview practice

1. **Question:** How does DSPy differ from traditional prompt templates (like Jinja2 or LangChain `PromptTemplate`)?
   **Answer:** Templates hardcode the exact prompt wording and examples; DSPy declares input/output `Signatures` and compiles the actual instructions and few-shot demonstrations automatically against a target LM and evaluation metric.
2. **Question:** When would you advise a team *not* to adopt DSPy?
   **Answer:** When they have a single straightforward prompt, no labeled dataset or automated metric to optimize against, or strict latency/token budgets where few-shot demonstrations add unacceptable overhead.
3. **Question:** Explain teacher-student bootstrapping in DSPy and why it pairs well with managed AI platforms.
   **Answer:** You use a high-capability frontier model (`Claude Sonnet` / `GPT-4o`) as the teacher during offline compilation to generate high-quality reasoning traces, filter them with your `metric`, and attach them as few-shot demos to a fast, cheap student model (`Gemini Flash` / `Haiku` / `8B`) in production—cutting serving cost by 5×–10×.
4. **Question:** How do you deploy a compiled DSPy program in a production microservice without paying optimization overhead per request?
   **Answer:** Run the optimizer in an offline CI/batch job, serialize the compiled instructions and demonstrations to a versioned JSON artifact (`program.save("compiled.json")`), and load that static JSON at container startup (`program.load(...)`).
5. **Question:** What happens if your DSPy `metric` is an LLM-as-a-Judge that has high variance?
   **Answer:** Noisy judge scores mislead `MIPROv2` and `BootstrapFewShot` into selecting suboptimal demos. Prefer deterministic checks (exact match, schema validation, unit tests, F1) wherever possible, or use a calibrated rubric with low temperature (`0.0`) for LLM judges.
6. **Question:** How does `MIPROv2` improve on `BootstrapFewShot`?
   **Answer:** `BootstrapFewShot` only selects validated few-shot input/output traces while leaving the instruction string static. `MIPROv2` also generates data-aware instruction candidates and uses Bayesian search to jointly optimize both instructions and demo sets.
7. **Question:** Can DSPy help if you decide to move from Bedrock PAYG to self-hosted vLLM with an 8B model?
   **Answer:** Yes—because your pipeline is defined as `Signatures` and `Modules`, you simply point DSPy's LM config to your vLLM OpenAI-compatible endpoint and re-compile against your metric (or use `BootstrapFinetune` to export traces for LoRA training).

> [!cheatsheet]
> **DSPy Cheat Sheet**
> - **Signature:** Declarative contract (`context, question -> answer`).
> - **Modules:** `Predict`, `ChainOfThought`, `ReAct`.
> - **Optimizers:** `BootstrapFewShot` (selects winning traces), `MIPROv2` (tunes instructions + demos).
> - **Deployment:** Compile offline → save `compiled.json` → load in prod (`0` compile overhead at runtime).
> - **Prerequisite:** Labeled examples + deterministic or LLM-judge `metric(ex, pred)`.

## Quiz

<details>
<summary>1. What does a DSPy `Signature` specify?</summary>

**Answer:** The typed input and output fields (and optional short docstring) of an LM step, without hardcoding prompt wording or few-shot examples.
</details>

<details>
<summary>2. What is the difference between `dspy.Predict` and `dspy.ChainOfThought`?</summary>

**Answer:** `ChainOfThought` automatically inserts an intermediate `reasoning` output field before the final answer fields, whereas `Predict` maps inputs directly to outputs.
</details>

<details>
<summary>3. What three ingredients does a DSPy optimizer require?</summary>

**Answer:** A DSPy program (module), a training set of examples, and an evaluation metric function.
</details>

<details>
<summary>4. Why is DSPy especially useful when migrating from one model or cloud to another?</summary>

**Answer:** You can re-run the compiler/optimizer against the new model using the same Signatures, modules, and metric rather than manually rewriting every prompt string.
</details>

<details>
<summary>5. True or False: DSPy eliminates the need for evaluation datasets and metrics.</summary>

**Answer:** **False.** DSPy *depends* on a measurable metric and labeled examples; without them, the optimizer has nothing to optimize against.
</details>

<details>
<summary>6. What risk arises if you attach too many bootstrapped demonstrations to a pipeline?</summary>

**Answer:** Higher input-token cost, slower time-to-first-token (TTFT), and potential context-window crowding.
</details>

Test yourself with the full 16-question quiz: [DSPy: Programming Prompts Instead of Writing Them Quiz](/practice/quiz/genai-25-04-dspy-programming-prompts-instead-of-writing-them/).

## References

- [DSPy Official Documentation](https://dspy.ai/)
- [DSPy Signatures & Modules Guide](https://dspy.ai/learn/programming/signatures/)
- [DSPy Optimizers Overview](https://dspy.ai/learn/optimization/optimizers/)

## Summary

DSPy shifts prompt engineering from manual string editing to declarative programming: define `Signatures`, compose `Modules`, measure with a `Metric`, and compile offline into portable artifacts with an `Optimizer`. It shines on multi-step pipelines, teacher-to-student distillation, and cross-cloud migrations whenever you have a real evaluation dataset.

---

Previous: [Google's Agent Development Kit](../03-googles-agent-development-kit/README.md) · Next: [Managed or Self-Hosted: Choosing](../05-managed-or-self-hosted-choosing/README.md) · Track overview: [Track: Managed AI Platforms](../README.md)
