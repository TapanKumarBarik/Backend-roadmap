# What LLMs Are Genuinely Good At (and Where They Fail)

> **Difficulty**: Intermediate | **Estimated Time**: 35m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of LLM System Design:**
> **Let the model read and write language; let deterministic code check and compute.** A model is a good fit where the input is messy language and its output can be checked by something that cannot be wrong in the same way: a schema, a recomputed total, a source text, a test. It is a poor fit where the answer must be exactly right and nothing can check it. The rest of this lesson turns that sentence into numbers you can run, and says which numbers come from published sources (with their dates) and which are assumptions.

---

## 1. Visual Mental Models: Where a Model Fits

A backend that uses a model has two kinds of parts: a **probabilistic** one (the model, whose output varies and can be wrong in ways that look right) and **deterministic** ones (code, schemas, databases, tests). The design question is which job goes where, and what stands between them.

**Step 1: Jobs that fit a model, and the check each one needs**

```mermaid
flowchart TD
    Z1["Messy text in, structure out<br/>(extraction into a schema)"] --> C1["Check: schema, recomputed totals, values found in the source"]
    Z2["Long text in, short text out<br/>(summaries)"] --> C2["Check: facts traceable to the source; sampled human review"]
    Z3["Language in, code out<br/>(NL to SQL, regex)"] --> C3["Check: parse it, run it read-only, compare on known questions"]
```

**Step 2: Jobs that need deterministic code instead of a guess**

```mermaid
flowchart TD
    R1["Exact arithmetic: money, tax, inventory"] --> D1["Model extracts the numbers; code computes"]
    R2["Exact lookup of a fact"] --> D2["Retrieve it from the source of truth and give it to the model"]
    R3["Very high volume of simple decisions"] --> D3["Price the per-call cost first; a small classifier may fit"]
```

---

## 2. The Capability Matrix, With Evidence

No row below has a "suitability" grade, because a grade would need a measurement on **your** data. Each row says why a model fits the job, what goes wrong, the check to put around it, and what the sources say. Figures come from the pages named in *Further Reading & Sources*; an old figure is dated.

| Job | Why a model fits | What goes wrong | The deterministic check | What a source says |
| :--- | :--- | :--- | :--- | :--- |
| **Extraction into a schema** | Tolerates messy formatting, missing commas, odd phrasing | A value is wrong but well-formed | Validate types; recompute totals; check the value occurs in the source (Section 5) | OpenAI's Structured Outputs "constrains completed, non-refusal model output to your supplied JSON Schema", and the page says to "validate any business rules that the schema does not express". It guarantees structure, not that values are right |
| **Summarization** | Compresses long text into key points | Unsupported statements enter the summary | Trace each claim to the source; review a sample | Vectara's hallucination leaderboard (updated 30 November 2026) measures "how often an LLM introduces hallucinations when summarizing a document": rates for the listed models ran from 1.8% to 24.2% |
| **NL to SQL** | Maps intent onto tables and joins | A query that runs but answers a different question | Parse it, allow only `SELECT`, run it on a read-only replica with a timeout, test on known questions | On the BIRD benchmark (2023) the best model tested, ChatGPT, "only achieves 40.08% in execution accuracy" against "the human result of 92.96%"; that is an old model and benchmark, and the leaderboard has moved |
| **Exact arithmetic** | It has seen many calculations | It predicts digits; it does not compute them | Compute in code (Section 4) | GPT-3 175B, few-shot (2020): 100% on 2-digit addition, 80.2% on 3-digit, 25-26% on 4-digit, 9-10% on 5-digit (Section 3) |
| **Very high-volume simple classification** | It can do it | You pay per token on every call | Price it (Section 3) before choosing | DistilBERT reports being 40% smaller and 60% faster than BERT while keeping 97% of its language understanding; fastText reports classifying "half a million sentences among 312K classes in less than a minute" on a CPU |

The rows differ in one respect that matters more than any grade: for extraction and arithmetic a cheap, exact check exists; for a summary or a SQL query that "looks right" it mostly does not, which is why those need sampling, tests and a read-only sandbox.

---

## 3. Deep Dive: Arithmetic and Volume

**What the GPT-3 authors measured.** Brown et al. (2020) asked GPT-3 simple arithmetic questions in natural language ("Q: What is 48 plus 76? A: 124."), 2,000 random instances per task, exact answers only. For the largest model with a few examples in the prompt, the paper reports 100% on 2-digit addition, 98.9% on 2-digit subtraction, 80.2% on 3-digit addition, 94.2% on 3-digit subtraction, 25-26% on four-digit operations, 9-10% on five-digit operations, 29.2% on 2-digit multiplication and 21.3% on a one-digit compound such as 9\*(7+5). Accuracy falls as the numbers get longer. **The limit:** this is a 2020 model without tools; current models do better and models with a calculator or code tool do better still, and none of that is measured here. The structural point survives: a model writes digits as text it predicts, and a calculator computes them.

**What volume does to the bill.** Per-call fees add up when the call count is large. Assume (these are assumptions, not quotes) 2,000 requests per second, 300 tokens per request and a price of \$1 per million tokens:

- tokens per second: $2000 \times 300 = 600{,}000$
- tokens per day: $600{,}000 \times 86{,}400 = 51{,}840{,}000{,}000$
- cost per day: $51{,}840 \text{ million tokens} \times \$1 = \$51{,}840$

Replace the assumed numbers with your own and the provider's current price list. The calculation is the lesson, not the number: if the job is a simple, stable decision (is this email spam?), compare that figure with the cost of a small classifier you host yourself, and also with its error rate on your data, which only you can measure.

---

## 4. Worked Example: The Invoice Total

> [!NOTE]
> **A constructed scenario, not a real incident.** The setup below is invented to show the mechanism. It names no real company or team, and every number is computed by the program shown.

**Setup (assumptions).** A portal reads supplier invoices with a model and writes the total it returns to the ledger. The tax rate is 8.25%, applied to the subtotal. A reviewer asks a plain question: *which total is the right one?* Even before a model is involved, "the total" depends on a rounding rule, and deterministic code has to be told which one.

```python
import random
from decimal import Decimal, ROUND_HALF_UP

CENT = Decimal("0.01")
RATE = Decimal("0.0825")                      # 8.25% sales tax: an assumption of this example
LINES = [("Cable", 8, Decimal("14.34")), ("Adapter", 7, Decimal("17.15")), ("Dock", 4, Decimal("2.92"))]


def money(x):
    return x.quantize(CENT, rounding=ROUND_HALF_UP)


def tax_on_subtotal(lines):                    # rule A: tax once, on the subtotal
    return money(sum(q * p for q, p in lines) * RATE)


def tax_per_line(lines):                       # rule B: tax each line, then add up
    return sum(money(q * p * RATE) for q, p in lines)


pairs = [(q, p) for _, q, p in LINES]
subtotal = sum(q * p for q, p in pairs)
print("line amounts:", [str(q * p) for q, p in pairs], "-> subtotal", subtotal)
print(f"rule A, tax on the subtotal : {tax_on_subtotal(pairs)}  -> total {subtotal + tax_on_subtotal(pairs)}")
print(f"rule B, tax on each line    : {tax_per_line(pairs)}  -> total {subtotal + tax_per_line(pairs)}")

as_float = float(subtotal) * 1.0825
print(f"floats, no rounding rule    : {as_float!r}  (rounded: {round(as_float, 2)})")
print("0.1 + 0.2 in floats         :", 0.1 + 0.2, "| in Decimal:", Decimal("0.1") + Decimal("0.2"))

rng = random.Random(1)
N = 100_000
differ = 0
for _ in range(N):
    lines = [(rng.randint(1, 9), Decimal(rng.randint(100, 2000)) / 100) for _ in range(rng.randint(2, 4))]
    differ += tax_on_subtotal(lines) != tax_per_line(lines)
print(f"\n{N:,} random invoices of 2 to 4 lines: the two rules disagree on {differ:,} ({differ / N:.1%})")
```

**Output:**

```text
line amounts: ['114.72', '120.05', '11.68'] -> subtotal 246.45
rule A, tax on the subtotal : 20.33  -> total 266.78
rule B, tax on each line    : 20.32  -> total 266.77
floats, no rounding rule    : 266.782125  (rounded: 266.78)
0.1 + 0.2 in floats         : 0.30000000000000004 | in Decimal: 0.3

100,000 random invoices of 2 to 4 lines: the two rules disagree on 33,010 (33.0%)
```

Rule A (tax once on the subtotal) and rule B (tax on each line, then add up) disagree by a cent on this invoice: 266.78 against 266.77, and on 33.0% of 100,000 random small invoices. Floats give 266.782125 and need a rounding rule too. Three consequences:

- **Someone has to choose the rule**, in code, once, and write it down. A model asked to "calculate the total" picks one without telling you, and may pick differently on the next call.
- **Recompute, do not trust.** If the model's extraction includes the total printed on the invoice, code that recomputes the total from the lines and compares catches a changed digit, an invented line or a different rounding rule (Section 5, and the lab measures how often).
- **Some wrong answers pass every check.** Two swapped descriptions leave the arithmetic intact and every word still occurs in the source. A check has a coverage, and the lab measures it.

```mermaid
sequenceDiagram
    autonumber
    participant Doc as Invoice text
    participant LLM as Model
    participant Code as Deterministic code
    participant Ledger as Ledger

    Doc->>LLM: messy text
    LLM-->>Code: JSON: vendor, lines, stated total
    Code->>Code: check types, recompute total, find each value in the source
    Code->>Ledger: write only if every check passes
    Code-->>LLM: reject and retry or send to a person
```

### What Went Wrong When It Goes Wrong, and the Fix

- **The flaw:** treating a model's number as a computed number. The model's job is to read; the arithmetic belongs in code.
- **The fix:** typed schema, recomputation with `Decimal` and a stated rounding rule, a grounding check, and a route for rejected documents (retry, or a person).

---

## 5. Runnable Python Example

The program below uses only the standard library, so the Run button on it runs it in your browser. The output shown was produced by running it. The "model output" is written by hand (five JSON strings); no model is called.

### Python (`invoice_pipeline.py`)

```python
"""
invoice_pipeline.py
The model's job: read a messy document and return JSON. Our job: never trust the JSON until code has checked it.
Three layers: (1) structure and types, (2) the arithmetic recomputed from the extracted lines,
(3) every extracted value appears in the source text. Standard library only.
"""
import json
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP

CENT = Decimal("0.01")
TAX_RATE = Decimal("0.0825")        # the tax rate printed on the invoice, as an assumption of this example

SOURCE = ("Invoice 1042 from Northwind Supply. Cable x8 @ 14.34; Adapter x7 @ 17.15; Dock x4 @ 2.92. "
          "Sales tax 8.25% on the subtotal. Total due: 266.78")


def money(x):
    return x.quantize(CENT, rounding=ROUND_HALF_UP)


def layer1_structure(raw):
    """Parse and type-check. Returns (data, problem)."""
    try:
        data = json.loads(raw)
        lines = []
        for item in data["items"]:
            quantity, price = item["quantity"], Decimal(str(item["unit_price"]))
            if not isinstance(quantity, int) or isinstance(quantity, bool) or quantity <= 0:
                return None, f"quantity must be a positive integer, got {quantity!r}"
            if price <= 0:
                return None, "unit_price must be positive"
            lines.append((str(item["description"]), quantity, price))
        return {"vendor": str(data["vendor"]), "lines": lines, "stated_total": Decimal(str(data["stated_total"]))}, None
    except (KeyError, TypeError, ValueError, InvalidOperation) as err:
        return None, f"{type(err).__name__}: {err}"


def layer2_arithmetic(data):
    subtotal = sum(q * p for _, q, p in data["lines"])
    total = subtotal + money(subtotal * TAX_RATE)
    if total != data["stated_total"]:
        return f"recomputed total {total} but the extraction says {data['stated_total']}"
    return None


def layer3_grounding(data, source):
    missing = [v for v in [data["vendor"]] + [d for d, _, _ in data["lines"]] + [str(q) for _, q, _ in data["lines"]]
               + [str(p) for _, _, p in data["lines"]] + [str(data["stated_total"])] if v not in source]
    return f"not found in the source: {missing}" if missing else None


def check(raw):
    data, problem = layer1_structure(raw)
    if problem:
        return "REJECT (structure)", problem
    for name, fn in (("arithmetic", lambda: layer2_arithmetic(data)), ("grounding", lambda: layer3_grounding(data, SOURCE))):
        problem = fn()
        if problem:
            return f"REJECT ({name})", problem
    return "ACCEPT", "all three layers passed"


def extraction(items, total="266.78", vendor="Northwind Supply"):
    return json.dumps({"vendor": vendor, "items": [{"description": d, "quantity": q, "unit_price": p} for d, q, p in items], "stated_total": total})


GOOD = [("Cable", 8, "14.34"), ("Adapter", 7, "17.15"), ("Dock", 4, "2.92")]
CASES = {
    "A  faithful copy": extraction(GOOD),
    "B  a digit swapped in a price": extraction([("Cable", 8, "14.34"), ("Adapter", 7, "17.51"), ("Dock", 4, "2.92")]),
    "C  a quantity left out": json.dumps({"vendor": "Northwind Supply", "items": [{"description": "Dock", "unit_price": "2.92"}], "stated_total": "266.78"}),
    "D  total 'fixed' by the model": extraction(GOOD, total="266.87"),
    "E  two descriptions swapped": extraction([("Adapter", 8, "14.34"), ("Cable", 7, "17.15"), ("Dock", 4, "2.92")]),
}

if __name__ == "__main__":
    print("source:", SOURCE, "\n")
    for name, raw in CASES.items():
        verdict, why = check(raw)
        print(f"{name:<32} {verdict:<20} {why}")
```

**Output:**

```text
source: Invoice 1042 from Northwind Supply. Cable x8 @ 14.34; Adapter x7 @ 17.15; Dock x4 @ 2.92. Sales tax 8.25% on the subtotal. Total due: 266.78 

A  faithful copy                 ACCEPT               all three layers passed
B  a digit swapped in a price    REJECT (arithmetic)  recomputed total 269.51 but the extraction says 266.78
C  a quantity left out           REJECT (structure)   KeyError: 'quantity'
D  total 'fixed' by the model    REJECT (arithmetic)  recomputed total 266.78 but the extraction says 266.87
E  two descriptions swapped      ACCEPT               all three layers passed
```

Case A passes. Case B (one digit swapped in a price) and case D (a total the model "fixed") are caught by the recomputation: the layers look at the *lines* and compare with the total the document states. Case C is caught by the structure layer. **Case E, two descriptions swapped, is accepted**: the numbers still add up and every word occurs in the source. A line-level grounding check (each description with its own quantity and price, as in the source's `Cable x8 @ 14.34` format) would catch E, at the price of knowing the format; and the grounding layer here is deliberately weak (it only asks whether a string occurs somewhere in the text: a quantity of `8` would pass if the digit 8 appeared anywhere). Choosing a check is choosing which mistakes you are willing to let through.

---

## 6. Practical Hands-On Verification Workflows

### Verification 1: Break the pipeline on purpose

Run Section 5 with your own edits: change a unit price, remove the `stated_total` from the extraction, change `TAX_RATE`. For each edit, predict which layer rejects it before you run.

### Verification 2: Measure your extractor before you trust it

The recipe, with no model call in it (use the model you plan to deploy for step 2):

1. Collect 100 or more real documents of the kinds you will see and label the correct fields by hand.
2. Run the extractor and compare field by field. Report per-field accuracy, not one number.
3. Run the layers of Section 5 on the outputs and count what each catches and what slips through.
4. Report the result with its uncertainty (the lab's Step 2 shows what "0 errors in 100" supports).

### Verification 3: Read the structured-output guarantee for your provider

OpenAI's Structured Outputs guide distinguishes JSON mode from Structured Outputs: "While both ensure valid JSON is produced, only Structured Outputs ensure schema adherence." It also says "Your application still needs to handle refusals, incomplete responses, and API errors". Other providers differ in what they guarantee: read yours.

---

## 7. Operational Validation Checkpoints

### Scenario 1: SQL write access for a support bot
<details>
<summary><strong>Question:</strong> Why should an AI-powered customer service bot not be given raw SQL write access to the database?</summary>

**Answer:**
Because the model's output is text influenced by whatever is in its context, including the user's message. OWASP's Top 10 for LLM Applications (2025 edition) lists **Prompt Injection** (LLM01: "when user prompts alter the LLM's behavior or output in unintended ways"), **Improper Output Handling** (LLM05: "insufficient validation, sanitization, and handling of the outputs generated by large language models") and **Excessive Agency** (LLM06). Its advice for LLM05 includes treating the model "as any other user, adopting a zero-trust approach" and using "parameterized queries or prepared statements for all database operations involving LLM output". On prompt injection it says "it is unclear if there are fool-proof methods of prevention", and that RAG and fine-tuning "do not fully mitigate" it. So: let the model produce a structured request such as `{"action": "update_address", "new_address": "..."}` and let a service you wrote check permissions, validate the fields and run a parameterized statement.
</details>

### Scenario 2: Runtime translation of UI strings
<details>
<summary><strong>Question:</strong> When is it an anti-pattern to call a model for translation?</summary>

**Answer:**
This is engineering judgment, not a measured result. Static interface strings ("Submit", "Cancel") do not change between requests, so translating them on every page load pays for the same answer repeatedly and adds latency and a source of variation; translate once at build time, review, and store the result in your normal localization files. A model is a better fit for text that arrives at run time and has no prepared translation (a support email, a review), with the caveat from Section 2 that a translation needs a sampled human review, since nothing in the code can check it.
</details>

### Scenario 3: The role of the model in a text-to-SQL pipeline
<details>
<summary><strong>Question:</strong> Describe the pipeline and where the checks sit.</summary>

**Answer:**
One reasonable design (not the only one): (1) give the model only the table definitions it needs; (2) ask for a single `SELECT`; (3) parse the statement in your code and reject anything that is not a read, add a row limit, and reject statements that touch tables outside an allow-list; (4) run it on a read-only replica or user with a timeout; (5) log the question, the statement and the outcome, and test the whole pipeline on a set of questions with known answers. The BIRD result in Section 2 is why step 5 is not optional: a statement that executes can still answer the wrong question.
</details>

---

## Further Reading & Sources

- [Language Models are Few-Shot Learners (Brown et al., 2020)](https://arxiv.org/abs/2005.14165) - Section 3.9.1, the arithmetic results quoted in Section 3.
- [Can LLM Already Serve as A Database Interface? A BIg Bench for Large-Scale Database Grounded Text-to-SQLs (BIRD)](https://arxiv.org/abs/2305.03111) - the 40.08% and 92.96% execution accuracies in the abstract.
- [Vectara hallucination leaderboard](https://github.com/vectara/hallucination-leaderboard) - hallucination rate when summarizing documents; the figures move, read the current page.
- [OpenAI: Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs) - what is guaranteed (schema adherence) and what the application must still validate.
- [OWASP Top 10 for LLM Applications (2025)](https://genai.owasp.org/llm-top-10/) - prompt injection, improper output handling, excessive agency.
- [DistilBERT (Sanh et al., 2019)](https://arxiv.org/abs/1910.01108) and [Bag of Tricks for Efficient Text Classification (fastText, Joulin et al., 2016)](https://arxiv.org/abs/1607.01759) - small classifiers for high-volume jobs.

---

## Next

Continue to **[10-limitations-hallucination-knowledge-cutoff-reasoning](../10-limitations-hallucination-knowledge-cutoff-reasoning/README.md)** to see the structural limits behind these failures: hallucination, knowledge cutoffs and reasoning errors.
