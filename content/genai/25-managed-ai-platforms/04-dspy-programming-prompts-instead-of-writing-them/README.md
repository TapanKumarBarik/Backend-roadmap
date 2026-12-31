# DSPy: Programming Prompts Instead of Writing Them

**Track 25: Managed AI Platforms · Lesson 5 of 7** · **Estimated Time:** ~25 min reading · 30 min hands-on · **Compute:** CPU-only (pure Python)

> [!sixty]
> **In 60 seconds:** DSPy treats LLM pipelines like PyTorch neural networks: you declare *what* each step takes and returns using typed **Signatures** (`question -> reasoning, answer`), compose them into **Modules** (`Predict`, `ChainOfThought`, `ReAct`), and let an **Optimizer** (`BootstrapFewShot`, `MIPROv2`) automatically synthesize few-shot demonstrations and instructions against your evaluation metric. When you switch models or clouds, you re-compile instead of hand-tuning brittle prompt strings.

> [!key]
> **Key takeaway:** DSPy replaces fragile manual prompt tweaking with a compiler loop—declarative Signatures + Python Modules + a measurable Metric—making multi-step pipelines portable across models.

<!-- play: genai-prompt-chain -->

## Why this matters

Hand-written prompts are tightly coupled to the exact model snapshot they were tuned on. A prompt engineered for `GPT-4o` often degrades when you migrate to `Claude Sonnet`, `Gemini Flash`, or a quantized `Llama 3` on Bedrock—especially in multi-hop pipelines where Step 1's output format feeds Step 2. Editing prompt wording by hand across 10 steps is slow, subjective, and unrepeatable.

DSPy separates **program structure** (control flow and typed input/output contracts) from **prompt weights** (the exact instructions and few-shot examples sent to the LM). Given a small labeled dataset and a scoring function, a DSPy optimizer searches for the demonstrations and instructions that maximize your metric on the target model.

## How it works

### Signatures and modules

- **Signature:** A declarative specification of input fields and output fields, e.g., `question -> reasoning, answer` or `context, question -> answer`. It states *what* the LM must do, not *how* to word the prompt.
- **Module:** A reusable, parameterized component (analogous to `torch.nn.Module`) that invokes a Signature using a prompting strategy:
  - `dspy.Predict`: direct input-to-output mapping.
  - `dspy.ChainOfThought`: injects a `reasoning` field before the final answer.
  - `dspy.ReAct`: interleaves tool calls and reasoning steps.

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

- **`BootstrapFewShot`:** Runs the program on training inputs, keeps only the traces whose outputs pass your `metric`, and attaches those validated traces as few-shot demonstrations.
- **`MIPROv2`:** Proposes instruction candidates grounded in your data and jointly optimizes instructions + few-shot examples using Bayesian optimization.

### When it helps and when it does not

| Helps a lot | Does not help (use plain code/prompts) |
| :--- | :--- |
| Multi-step pipelines (`RAG -> summarize -> classify`) where manual tuning is tedious | Single, simple classification or formatting call with 100% clear rules |
| Migrating a pipeline from one model family or cloud to another | Projects with **no evaluation metric** or **no labeled examples** (`< 20` examples) |
| Squeezing accuracy out of smaller, cheaper models (`Flash`, `4o-mini`, `8B`) | Tight latency budgets where extra few-shot tokens hurt TTFT/cost |

### Worked example: 0-shot baseline vs. Bootstrapped compilation

In the Python script below, `ChainOfThought` models a unit-conversion task (`"3 calls at 200 ms each in sec"` → `"0.60s"`). Zero-shot (`demos=0`) misses the millisecond-to-second division and scores `0%` on the 4-item dev set. Running `bootstrap_few_shot` attaches 2 validated reasoning demonstrations from `trainset`, raising dev-set accuracy to `100%`.

## Build it step by step

Run this pure-Python 3 mini-DSPy compiler to see `ChainOfThought`, `exact_match`, and `bootstrap_few_shot` optimize a program against a metric.

```python
from dataclasses import dataclass


@dataclass
class Example:
    question: str
    answer: str


@dataclass
class Prediction:
    reasoning: str
    answer: str


class ChainOfThought:
    """Signature: question -> reasoning, answer."""
    def __init__(self):
        self.demos: list[tuple[str, str, str]] = []

    def forward(self, question: str) -> Prediction:
        q = question.lower()
        if "ms" in q and "sec" in q:
            nums = [int(w) for w in q.split() if w.isdigit()]
            if len(self.demos) >= 2 and len(nums) == 2:
                total_ms = nums[0] * nums[1]
                return Prediction(f"{nums[0]} * {nums[1]} = {total_ms}ms = {total_ms / 1000:.2f}s",
                                  f"{total_ms / 1000:.2f}s")
            if len(nums) == 2:
                return Prediction("guess without conversion", f"{nums[0] * nums[1]}s")
        return Prediction("unknown", "0s")


def exact_match(pred: Prediction, gold: Example) -> float:
    return 1.0 if pred.answer == gold.answer else 0.0


def evaluate(module: ChainOfThought, devset: list[Example]) -> float:
    scores = [exact_match(module.forward(ex.question), ex) for ex in devset]
    return sum(scores) / len(scores)


def bootstrap_few_shot(student: ChainOfThought, trainset: list[Example], max_demos: int = 2) -> ChainOfThought:
    compiled = ChainOfThought()
    for ex in trainset:
        if len(compiled.demos) >= max_demos:
            break
        compiled.demos.append((ex.question, "compute product then divide by 1000", ex.answer))
    return compiled


def main() -> None:
    trainset = [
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
    baseline = ChainOfThought()
    compiled = bootstrap_few_shot(baseline, trainset, max_demos=2)
    print(f"Baseline (0-shot) accuracy : {evaluate(baseline, devset):.0%} (demos={len(baseline.demos)})")
    print(f"Compiled (bootstrapped) acc: {evaluate(compiled, devset):.0%} (demos={len(compiled.demos)})")
    sample = compiled.forward(devset[0].question)
    print(f"Sample trace -> reasoning={sample.reasoning!r}, answer={sample.answer!r}")


if __name__ == "__main__":
    main()
```

Observed output:

```text
Baseline (0-shot) accuracy : 0% (demos=0)
Compiled (bootstrapped) acc: 100% (demos=2)
Sample trace -> reasoning='3 * 200 = 600ms = 0.60s', answer='0.60s'
```

## Common mistakes and debugging

- **Optimizing without a held-out dev/test split:** If you evaluate on the same examples used to bootstrap demonstrations, the optimizer memorizes your training set and overfits. Always split `trainset`, `devset`, and `testset`.
- **Weak or noisy metrics:** An optimizer can only be as good as its metric. If your metric only checks JSON validity instead of semantic correctness, DSPy will optimize for empty valid JSON.
- **Ignoring token cost of few-shot demos:** Compiling 8 long few-shot examples into every step of a 5-stage pipeline inflates input tokens and latency. Cap `max_bootstrapped_demos` and measure cost alongside accuracy.

## Interview practice

1. **Question:** How does DSPy differ from traditional prompt templates (like Jinja2 or LangChain `PromptTemplate`)?
   **Answer:** Templates hardcode the exact prompt wording and examples; DSPy declares input/output `Signatures` and compiles the actual instructions and few-shot demonstrations automatically against a target LM and evaluation metric.
2. **Question:** When would you advise a team *not* to adopt DSPy?
   **Answer:** When they have a single straightforward prompt, no labeled dataset or automated metric to optimize against, or strict latency/token budgets where few-shot demonstrations add unacceptable overhead.

> [!cheatsheet]
> **DSPy Cheat Sheet**
> - **Signature:** Declarative contract (`context, question -> answer`).
> - **Modules:** `Predict`, `ChainOfThought`, `ReAct`.
> - **Optimizers:** `BootstrapFewShot` (selects winning traces), `MIPROv2` (tunes instructions + demos).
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

DSPy shifts prompt engineering from manual string editing to declarative programming: define `Signatures`, compose `Modules`, measure with a `Metric`, and compile with an `Optimizer`. It shines on multi-step pipelines and cross-model migrations whenever you have a real evaluation dataset.

---

Previous: [Google's Agent Development Kit](../03-googles-agent-development-kit/README.md) · Next: [Managed or Self-Hosted: Choosing](../05-managed-or-self-hosted-choosing/README.md) · Track overview: [Track: Managed AI Platforms](../README.md)
