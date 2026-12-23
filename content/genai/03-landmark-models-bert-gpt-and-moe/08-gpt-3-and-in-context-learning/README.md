# GPT-3 and In-Context Learning

> **Difficulty**: Intermediate | **Estimated Time**: 50m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of In-Context Learning:**
> **The examples go in the prompt, and the weights do not change.** GPT-3's paper defines zero-shot, one-shot and few-shot by one thing only: how many demonstrations are written into the context at inference time, with "no gradient updates or fine-tuning". That makes adaptation free to set up and pay-per-request to use: every demonstration is re-read on every call, and they all have to fit inside the context window.

---

After this lesson you can state what GPT-3 changed (a 175-billion-parameter decoder trained on 300 billion tokens, used through its prompt), rebuild its size and training compute from the paper's tables, read what the zero-, one- and few-shot numbers do and do not show, and work out what the demonstrations cost in tokens and memory. You will also watch a small model change its output when examples are added while a checksum shows its weights did not move.

## 1. Visual Mental Models: Four Ways to Use a Pretrained Model

The paper ([Brown et al., 2020](https://arxiv.org/abs/2005.14165), submitted 28 May 2020, Section 2) lists four settings along a line of how much task-specific data is used:

```mermaid
flowchart TD
    M["Pretrained decoder"] --> FT["Fine-tuning: update the weights on thousands of labelled examples"]
    M --> FS["Few-shot: K demonstrations in the context, no weight update"]
    M --> OS["One-shot: one demonstration plus an instruction"]
    M --> ZS["Zero-shot: only an instruction in words"]
```

Fine-tuning is the usual route of the time (BERT and GPT-1 both used it) and the paper does not use it for GPT-3, "because our focus is on task-agnostic performance". The other three differ only in the prompt. Few-shot lets $K$ be any number from 0 up to the context window, "typically 10 to 100", because the window is $n_{ctx} = 2048$ tokens.

What the 2,048 tokens hold in the few-shot case:

```mermaid
flowchart TD
    I["Instruction in words (optional)"] --> D["K demonstrations: input then answer"]
    D --> Q["The new input, answer left blank"]
    Q --> C["The model continues the text"]
    C --> S["The continuation is the answer"]
```

For a free-form answer the paper decodes with beam search (width 4, length penalty 0.6). For a multiple-choice task it gives $K$ examples with their correct answers, then the question alone, and compares the model's likelihood of each candidate completion, normalised per token for most tasks. There is no task-specific head and no label vocabulary: the "interface" is text.

### The model and its data

The architecture is GPT-2's, with one change: the paper says the layers alternate "dense and locally banded sparse attention patterns" (as in the Sparse Transformer). Eight sizes were trained, all on the same 300 billion tokens, all with a 2,048-token window. The largest has 96 layers, $d_{model} = 12{,}288$, 96 heads of 128 numbers, a batch of 3.2 million tokens and a peak learning rate of $0.6 \times 10^{-4}$ (Table 2.1). The training text was a weighted mix (Table 2.2): filtered Common Crawl, WebText2 (an expanded version of GPT-2's WebText, with links scraped over a longer period), two book corpora (Books1 and Books2) and English Wikipedia. The paper says the sets are "not sampled in proportion to their size": the ones it views as higher quality are sampled more often, which "essentially accepts a small amount of overfitting in exchange for higher quality training data".

---

## 2. Worked Example: The Same Frozen Model, With and Without Examples

> [!NOTE]
> **A constructed experiment, not a result from the paper.** The task and the ten test countries are mine, chosen to be easy. GPT-3 itself cannot be run here, so the mechanism is shown on GPT-2 small and medium. The numbers are from the run below, and they say nothing about GPT-3's accuracy.

**Setup.** The task is "What is the capital of X?". The prompt for $k$ demonstrations is $k$ blocks of `Q: What is the capital of France?` / `A: Paris`, then the test question with `A:` left open. The model is run greedily for 6 new tokens and the first line is read as the answer. Two scores are kept: **exact** (the line equals the capital, a trailing period ignored) and **city inside** (the right city appears anywhere in the line). A SHA-256 hash of every weight is taken before and after to check that nothing changed.

```python
import hashlib
import torch
from transformers import AutoTokenizer, AutoModelForCausalLM

tok = AutoTokenizer.from_pretrained("gpt2")
DEMOS = [("France", "Paris"), ("Italy", "Rome"), ("Egypt", "Cairo"), ("Canada", "Ottawa"),
         ("Brazil", "Brasilia"), ("Kenya", "Nairobi"), ("Peru", "Lima"), ("Norway", "Oslo")]
TESTS = [("Japan", "Tokyo"), ("Spain", "Madrid"), ("Germany", "Berlin"), ("Russia", "Moscow"), ("Greece", "Athens"),
         ("Poland", "Warsaw"), ("Cuba", "Havana"), ("Chile", "Santiago"), ("Sweden", "Stockholm"), ("Turkey", "Ankara")]


def prompt(k, country):
    shots = "".join(f"Q: What is the capital of {c}?\nA: {a}\n\n" for c, a in DEMOS[:k])
    return shots + f"Q: What is the capital of {country}?\nA:"


def answer(model, text):
    ids = tok(text, return_tensors="pt")["input_ids"]
    with torch.no_grad():
        out = model.generate(ids, max_new_tokens=6, do_sample=False, pad_token_id=tok.eos_token_id)
    return tok.decode(out[0, ids.shape[1]:]).split("\n")[0].strip()


def score(model, k):
    """(exact matches, answers that contain the right city somewhere) out of the 10 test countries."""
    exact = contains = 0
    for c, gold in TESTS:
        a = answer(model, prompt(k, c)).rstrip(".").lower()
        exact += a == gold.lower()
        contains += gold.lower() in a
    return exact, contains


def weights_hash(model):
    h = hashlib.sha256()
    for p in model.parameters():
        h.update(p.detach().numpy().tobytes())
    return h.hexdigest()[:16]


print("prompt tokens for k = 0, 1, 2, 4, 8:", [len(tok(prompt(k, "Japan"))["input_ids"]) for k in (0, 1, 2, 4, 8)])
print(f"{'model / scoring':<27}" + "".join(f"  k={k}" for k in (0, 1, 2, 4, 8)) + "   (out of 10)")
for name in ["gpt2", "gpt2-medium"]:
    model = AutoModelForCausalLM.from_pretrained(name).eval()
    before = weights_hash(model)
    rows = [score(model, k) for k in (0, 1, 2, 4, 8)]
    after = weights_hash(model)
    print(f"{name + ', exact':<27}" + "".join(f"{r[0]:>5}" for r in rows))
    print(f"{name + ', city inside':<27}" + "".join(f"{r[1]:>5}" for r in rows) + f"   weights unchanged: {before == after}")
    if name == "gpt2":
        for c, _ in TESTS[:4]:
            print(f"  {c:<8} k=0 -> {answer(model, prompt(0, c))!r:<27} k=1 -> {answer(model, prompt(1, c))!r}")
```

**Output:**

```text
prompt tokens for k = 0, 1, 2, 4, 8: [12, 27, 42, 72, 135]
model / scoring              k=0  k=1  k=2  k=4  k=8   (out of 10)
gpt2, exact                    0   10   10   10   10
gpt2, city inside              6   10   10   10   10   weights unchanged: True
  Japan    k=0 -> 'The capital of Japan is Tokyo' k=1 -> 'Tokyo'
  Spain    k=0 -> 'The capital of Spain is Valencia' k=1 -> 'Madrid'
  Germany  k=0 -> 'The capital of Germany is Berlin' k=1 -> 'Berlin'
  Russia   k=0 -> 'The capital of Russia is the' k=1 -> 'Moscow'
gpt2-medium, exact             0    9    9    9    9
gpt2-medium, city inside       4    9    9    9    9   weights unchanged: True
```

Reading it:

- **Zero examples fail the exact score, not (always) the knowledge.** With $k = 0$ GPT-2 small writes a sentence (`The capital of Japan is Tokyo`), so the exact score is 0 of 10, and a lenient score finds the right city in 6 of 10 answers. One example is enough to move the output into the format of the example: 10 of 10 exact for the small model from $k = 1$ on.
- **Content changes too, for some questions.** For Spain the model's zero-shot answer is `Valencia` and the one-shot answer is `Madrid`; for Russia the zero-shot line is cut at `the`. So the demonstration did more than set a format, for these two.
- **Nothing was learned in the training sense.** The hash of all 124 million (and 355 million) parameters is the same before and after, and no optimizer exists in the program. Whatever changed was computed in the forward pass from the longer input.
- **More examples did not help after the first.** The scores are flat from $k = 1$ to $k = 8$ because the task is easy. The GPT-3 paper's tasks are harder and show gains across $K$.
- **Medium is not better here.** The 355-million model gets 9 of 10 at every $k \ge 1$, one fewer than the small one. With ten test items and one question, that is one answer, not evidence about scale.

---

## 3. Runnable Python Example: Rebuilding GPT-3's Size and Compute From Its Tables

The paper's Table 2.1 gives layers and width for each of the eight models and Table D.1 gives their parameter counts and training compute. The program applies the block formula of the earlier lessons ($12d^2 + 13d$ per layer, plus the two embedding tables, GPT-2's 50,257-entry vocabulary and 2,048 positions) and the paper's compute rule ($6 \times$ parameters $\times$ tokens), and compares them with the paper.

### Python (`gpt3_size_and_compute.py`)

```python
# GPT-3 paper, Table 2.1 (name, layers, d_model as printed, heads, d_head) and Table D.1 (parameters in millions)
MODELS = [
    ("Small", 12, 768, 12, 64, 125),
    ("Medium", 24, 1024, 16, 64, 356),
    ("Large", 24, 1536, 16, 96, 760),
    ("XL", 24, 2048, 24, 128, 1_320),
    ("2.7B", 32, 2560, 32, 80, 2_650),
    ("6.7B", 32, 4096, 32, 128, 6_660),
    ("13B", 40, 5140, 40, 128, 12_850),
    ("175B", 96, 12288, 96, 128, 174_600),
]
VOCAB, CONTEXT = 50257, 2048          # GPT-2's vocabulary (the paper reuses GPT-2's tokenization), n_ctx from the paper


def params(layers, d):
    return 12 * layers * d * d + 13 * layers * d + VOCAB * d + CONTEXT * d + 2 * d


print(f"{'model':<8}{'d_model':>8}{'heads x d_head':>16}{'formula (M)':>13}{'Table D.1 (M)':>15}")
for name, layers, d, heads, d_head, paper_m in MODELS:
    note = "" if heads * d_head == d else f"   <- {heads} x {d_head} = {heads * d_head}, not {d}"
    print(f"{name:<8}{d:>8}{heads * d_head:>16}{params(layers, d) / 1e6:>13,.0f}{paper_m:>15,}{note}")

d_fixed = 40 * 128
print(f"\n13B with d_model = {d_fixed} instead of 5140: {params(40, d_fixed) / 1e6:,.0f}M   (Table D.1: 12,850M)")

# Training compute: the paper's own recipe is params x tokens x 6 flops per parameter per token.
n_params, tokens, pf_day = 174_600e6, 300e9, 8.64e19
flops = 6 * n_params * tokens
print(f"\nGPT-3 175B: 6 x {n_params:.4g} x {tokens:.3g} = {flops:.3e} flops = {flops / pf_day:,.0f} petaflop/s-days   (Table D.1: 3.14E+23 and 3.64E+03)")
print(f"tokens seen per parameter: {tokens / n_params:.2f}")
```

**Output:**

```text
model    d_model  heads x d_head  formula (M)  Table D.1 (M)
Small        768             768          125            125
Medium      1024            1024          356            356
Large       1536            1536          760            760
XL          2048            3072        1,316          1,320   <- 24 x 128 = 3072, not 2048
2.7B        2560            2560        2,652          2,650
6.7B        4096            4096        6,658          6,660
13B         5140            5120       12,953         12,850   <- 40 x 128 = 5120, not 5140
175B       12288           12288      174,604        174,600

13B with d_model = 5120 instead of 5140: 12,853M   (Table D.1: 12,850M)

GPT-3 175B: 6 x 1.746e+11 x 3e+11 = 3.143e+23 flops = 3,637 petaflop/s-days   (Table D.1: 3.14E+23 and 3.64E+03)
tokens seen per parameter: 1.72
```

The block formula reproduces Table D.1 for every size, to within the rounding of the paper's table (the paper rounds some entries to the nearest 10 million). It also exposes two things in Table 2.1 that a reader would otherwise copy without noticing:

- **The 13B row prints $d_{model} = 5140$.** With 5,140, the count is 12,953 million, 100 million more than Table D.1. With $5{,}120 = 40 \times 128$, the count is 12,853 million, which matches. The printed 5140 is most likely a typo for 5120.
- **The XL row prints 24 heads of 128 numbers with $d_{model} = 2048$.** $24 \times 128 = 3072$, not 2048, while Table D.1's 1,320 million agrees with a width of 2,048. A width of 2,048 allows 16 heads of 128. The table is internally inconsistent in that row, and the parameter count cannot tell which of the heads or the head size is the misprint.

The compute check is the useful result: the paper's own recipe gives $3.143 \times 10^{23}$ floating-point operations, which is 3,637 petaflop/s-days (one such day is $8.64 \times 10^{19}$ operations), matching the table's 3.14E+23 and 3.64E+03. The model saw about 1.7 tokens per parameter. Lesson 11 returns to that ratio, because later models were trained on far more tokens per parameter.

### The data mix

Table 2.2 lists how much text each source had, the share of the training mix it was given, and how many passes ("epochs") that implied over 300 billion tokens. The program recomputes the last column.

### Python (`gpt3_data_mix.py`)

```python
# GPT-3 paper, Table 2.2: tokens in each dataset, the share of the training mix it was sampled for, and the epochs the paper reports
TOTAL = 300e9                                   # all models saw 300 billion training tokens (Table 2.1)
DATA = [
    # name, tokens in the dataset (billions), weight in the mix (%), epochs the paper reports for 300B tokens
    ("Common Crawl (filtered)", 410, 60, 0.44),
    ("WebText2", 19, 22, 2.9),
    ("Books1", 12, 8, 1.9),
    ("Books2", 55, 8, 0.43),
    ("Wikipedia", 3, 3, 3.4),
]
print(f"{'dataset':<26}{'tokens (B)':>11}{'mix %':>7}{'tokens drawn (B)':>18}{'epochs, computed':>18}{'epochs, paper':>15}")
for name, quantity, weight, paper_epochs in DATA:
    drawn = TOTAL * weight / 100 / 1e9
    print(f"{name:<26}{quantity:>11}{weight:>7}{drawn:>18.1f}{drawn / quantity:>18.2f}{paper_epochs:>15}")
print(f"\nmix weights add up to {sum(w for _, _, w, _ in DATA)}%, so they are rounded")
print("a dataset's share of all tokens seen vs of tokens available:")
available = sum(q for _, q, _, _ in DATA)
for name, quantity, weight, _ in DATA:
    print(f"  {name:<26}{100 * quantity / available:>6.1f}% of the text available, {weight:>2}% of the text seen")
```

**Output:**

```text
dataset                    tokens (B)  mix %  tokens drawn (B)  epochs, computed  epochs, paper
Common Crawl (filtered)           410     60             180.0              0.44           0.44
WebText2                           19     22              66.0              3.47            2.9
Books1                             12      8              24.0              2.00            1.9
Books2                             55      8              24.0              0.44           0.43
Wikipedia                           3      3               9.0              3.00            3.4

mix weights add up to 101%, so they are rounded
a dataset's share of all tokens seen vs of tokens available:
  Common Crawl (filtered)     82.2% of the text available, 60% of the text seen
  WebText2                     3.8% of the text available, 22% of the text seen
  Books1                       2.4% of the text available,  8% of the text seen
  Books2                      11.0% of the text available,  8% of the text seen
  Wikipedia                    0.6% of the text available,  3% of the text seen
```

For three rows the recomputed epochs agree with the paper to rounding (0.44, 2.00 against 1.9, 0.44 against 0.43). For WebText2 and Wikipedia they do not (3.47 against 2.9 and 3.00 against 3.4), and the weights add up to 101%, so the paper's table is rounded in ways it does not spell out. What survives either way is the pattern: filtered Common Crawl is 82% of the text available but 60% of the text seen, and Wikipedia is 0.6% of the text available but 3% of the text seen. High-quality sources were passed over several times (the paper says some were seen "up to 3.4 times") while most of Common Crawl was seen less than once.

---

## 4. What the Results Show: Gains From Examples, and Where They Stop

Every task in the paper is run zero-, one- and few-shot, with a model that never saw a gradient step for the task. The table below is a selection from the paper, for the 175-billion model, and the program computes the gain from each step.

### Python (`gpt3_few_shot_results.py`)

```python
# GPT-3 175B, the paper's own numbers: Table 3.2 (LAMBADA), Table 3.3 (open-domain QA), CoQA text of Section 3.1, Table 3.9 (arithmetic)
RESULTS = [
    # task, zero-shot, one-shot, few-shot
    ("TriviaQA (accuracy %)", 64.3, 68.0, 71.2),
    ("NaturalQS (accuracy %)", 14.6, 23.0, 29.9),
    ("WebQS (accuracy %)", 14.4, 25.3, 41.5),
    ("CoQA (F1)", 81.5, 84.0, 85.0),
    ("LAMBADA (accuracy %)", 76.2, 72.5, 86.4),
    ("2-digit addition (%)", 76.9, 99.6, 100.0),
    ("3-digit subtraction (%)", 48.3, 78.7, 94.2),
    ("5-digit addition (%)", 0.7, 3.5, 9.3),
]
print(f"{'task':<26}{'0-shot':>8}{'1-shot':>8}{'few-shot':>10}{'gain 0 to 1':>13}{'gain 1 to few':>15}")
for task, z, o, f in RESULTS:
    print(f"{task:<26}{z:>8.1f}{o:>8.1f}{f:>10.1f}{o - z:>+13.1f}{f - o:>+15.1f}")
```

**Output:**

```text
task                        0-shot  1-shot  few-shot  gain 0 to 1  gain 1 to few
TriviaQA (accuracy %)         64.3    68.0      71.2         +3.7           +3.2
NaturalQS (accuracy %)        14.6    23.0      29.9         +8.4           +6.9
WebQS (accuracy %)            14.4    25.3      41.5        +10.9          +16.2
CoQA (F1)                     81.5    84.0      85.0         +2.5           +1.0
LAMBADA (accuracy %)          76.2    72.5      86.4         -3.7          +13.9
2-digit addition (%)          76.9    99.6     100.0        +22.7           +0.4
3-digit subtraction (%)       48.3    78.7      94.2        +30.4          +15.5
5-digit addition (%)           0.7     3.5       9.3         +2.8           +5.8
```

Three patterns are visible, and the paper mentions each:

- **More examples usually help, with a diminishing return on easy tasks.** TriviaQA rises 3.7 then 3.2 points; CoQA 2.5 then 1.0; two-digit addition jumps from 76.9% to 99.6% with one example and then adds 0.4. The paper's abstract-level summary is that zero-shot performance improves steadily with model size while few-shot performance "increases more rapidly".
- **One example is not always between zero and few.** On LAMBADA the one-shot score (72.5) is below the zero-shot one (76.2). The paper says zero-shot uses a different prompt format from the other two, and that its fill-in-the-blank format (which tells the model the answer is exactly one word) "is not effective one-shot, where it always performs worse than the zero-shot setting", perhaps because "all models still require several examples to recognize the pattern". The three columns are therefore not a clean ladder.
- **The gaps are large on tasks that depend on format.** Open-domain questions without a retriever (WebQS) go from 14.4% to 41.5%. Multi-digit arithmetic shows the other end: even five-digit addition reaches only 9.3% with the examples.

A second look at the TriviaQA row with the paper's Table 3.3 shows what "competitive" means. GPT-3's zero-shot 64.3% is above the fine-tuned closed-book T5-11B (50.1%) and its variant with extra pretraining (60.5%), and its few-shot 71.2% is above the 68.0% of a fine-tuned open-domain retrieval system, which is not a closed-book system. The paper marks the comparison with those caveats, and the lesson repeats them because a bare "beats the fine-tuned models" is not what the table says.

---

## 5. Practical CLI Workflows

The checks below take a few minutes and use only the paper, a config file and a tokenizer. They are the first things to run before trusting a prompt design or a model card.

### Workflow 1: read the architecture table from the paper itself

```bash
set -e
# fetch the GPT-3 paper and print the architecture table (Table 2.1) from its text layer
curl -sL -o gpt3.pdf https://arxiv.org/pdf/2005.14165
python - <<'PY'
import pypdf
page = pypdf.PdfReader("gpt3.pdf").pages[7]            # page 8 of the PDF
for line in page.extract_text().splitlines():
    if line.startswith(("Model Name", "GPT-3")) or "Table 2.1" in line:
        print(line)
PY
rm gpt3.pdf
```

**Output:**

```text
Model Name nparams nlayers dmodel nheads dhead Batch Size Learning Rate
GPT-3 Small 125M 12 768 12 64 0.5M 6.0 × 10−4
GPT-3 Medium 350M 24 1024 16 64 0.5M 3.0 × 10−4
GPT-3 Large 760M 24 1536 16 96 0.5M 2.5 × 10−4
GPT-3 XL 1.3B 24 2048 24 128 1M 2.0 × 10−4
GPT-3 2.7B 2.7B 32 2560 32 80 1M 1.6 × 10−4
GPT-3 6.7B 6.7B 32 4096 32 128 2M 1.2 × 10−4
GPT-3 13B 13.0B 40 5140 40 128 2M 1.0 × 10−4
GPT-3 175B or “GPT-3” 175.0B 96 12288 96 128 3.2M 0.6 × 10−4
Table 2.1: Sizes, architectures, and learning hyper-parameters (batch size in tokens and learning rate) of the models
Table 2.1 shows the sizes and architectures of our 8 models. Here nparams is the total number of trainable parameters,
```

The page header and the table rows come straight out of the PDF's text layer (`pip install pypdf` first). The same technique works for any paper's tables, and it is how the 5140 and the 24 x 128 inconsistencies above were found: by checking a printed table against another table in the same paper.

### Workflow 2: how many demonstrations will fit?

```bash
set -e
# how many demonstrations fit? read the context size from the config, count tokens with the model's own tokenizer
curl -s https://huggingface.co/gpt2/resolve/main/config.json | python -c "import json,sys; c=json.load(sys.stdin); print('gpt2 n_positions =', c['n_positions'])"
python - <<'PY'
from transformers import AutoTokenizer
tok = AutoTokenizer.from_pretrained("gpt2")
demo = "Q: What is the capital of France?\nA: Paris\n\n"
query = "Q: What is the capital of Japan?\nA:"
d, q = len(tok(demo)["input_ids"]), len(tok(query)["input_ids"])
print(f"one demonstration = {d} tokens, the query = {q} tokens")
for window in (1024, 2048):
    print(f"window {window}: at most {(window - q - 6) // d} demonstrations (keeping 6 tokens for the answer)")
PY
```

**Output:**

```text
gpt2 n_positions = 1024
one demonstration = 14 tokens, the query = 12 tokens
window 1024: at most 71 demonstrations (keeping 6 tokens for the answer)
window 2048: at most 145 demonstrations (keeping 6 tokens for the answer)
```

The context size is a config field (`n_positions`) and a demonstration's length is a token count, not a character count. GPT-2 has half the window of GPT-3, so the same prompt design fits half as many demonstrations. Count tokens with the model's own tokenizer, and keep room for the answer and for the instruction.

---

## Going deeper: what the demonstrations cost, and what the paper cautions

Putting $K$ demonstrations in the prompt moves cost from training time to every request. Under stated assumptions (16-bit keys and values, ordinary multi-head attention with no sharing of key and value heads, GPT-3's 96 layers and width 12,288) the key-value cache of one token is $2 \times 96 \times 12{,}288 \times 2 = 4{,}718{,}592$ bytes. The program computes what a made-up classification service pays at several $K$, with 25-token demonstrations, a 30-token query and a 3-token answer.

### Python (`demonstration_cost.py`)

```python
# What the demonstrations cost, with assumptions stated. GPT-3 175B from the paper's Table 2.1: 96 layers, d_model 12288, n_ctx 2048.
LAYERS, D_MODEL, N_CTX = 96, 12288, 2048
BYTES = 2                                   # ASSUMPTION: 16-bit keys and values, ordinary multi-head attention (no sharing)
kv_per_token = 2 * LAYERS * D_MODEL * BYTES
print(f"key-value cache per token: 2 x {LAYERS} x {D_MODEL} x {BYTES} = {kv_per_token:,} bytes = {kv_per_token / 2**20:.1f} MiB")
print(f"a full {N_CTX}-token window: {kv_per_token * N_CTX / 2**30:.1f} GiB per sequence\n")

# A made-up classification service: every request carries k demonstrations of 25 tokens, a 30-token query and a 3-token answer.
DEMO, QUERY, ANSWER = 25, 30, 3
print(f"{'k':>4}{'prompt tokens':>15}{'share of window':>17}{'demo share of prompt':>22}{'cache for the prompt':>22}")
for k in (0, 1, 4, 8, 20, 40, 80):
    prompt = k * DEMO + QUERY
    window = prompt + ANSWER
    demo_share = 100 * k * DEMO / prompt
    cache_mib = prompt * kv_per_token / 2**20
    print(f"{k:>4}{prompt:>15}{100 * window / N_CTX:>16.1f}%{demo_share:>21.1f}%{cache_mib:>19,.0f} MiB")

k_max = (N_CTX - QUERY - ANSWER) // DEMO
print(f"\nlargest k that fits in {N_CTX} tokens: {k_max}   (the paper says 10 to 100 examples typically fit)")
print(f"extra input tokens per 1,000,000 requests at k = 8: {8 * DEMO * 1_000_000:,}")
```

**Output:**

```text
key-value cache per token: 2 x 96 x 12288 x 2 = 4,718,592 bytes = 4.5 MiB
a full 2048-token window: 9.0 GiB per sequence

   k  prompt tokens  share of window  demo share of prompt  cache for the prompt
   0             30             1.6%                  0.0%                135 MiB
   1             55             2.8%                 45.5%                248 MiB
   4            130             6.5%                 76.9%                585 MiB
   8            230            11.4%                 87.0%              1,035 MiB
  20            530            26.0%                 94.3%              2,385 MiB
  40           1030            50.4%                 97.1%              4,635 MiB
  80           2030            99.3%                 98.5%              9,135 MiB

largest k that fits in 2048 tokens: 80   (the paper says 10 to 100 examples typically fit)
extra input tokens per 1,000,000 requests at k = 8: 200,000,000
```

At $K = 8$ the prompt is 230 tokens, 87% of which are the same demonstrations on every request, and 11.4% of the window is used. The cache of that prefix is about 1 GiB per request under these assumptions. The assumptions matter: grouped-query attention (used by Llama 3) would shrink the cache by the ratio of query to key/value heads, and reusing a cached prefix across requests (prompt caching, Lesson 12 of the tokens track) would remove the recomputation. Neither is claimed for GPT-3, whose serving setup is not described in the paper.

The paper is also careful about what the results mean. Four of its own cautions are worth repeating:

1. **"Learning" or "recognizing"?** The paper says there is "ambiguity about whether few-shot learning actually learns new tasks 'from scratch' at inference time, or if it simply recognizes and identifies tasks that it has learned during training". The terms zero-, one- and few-shot are said to be agnostic on this.
2. **Some tasks do not improve.** GPT-3 "does little better than chance" one-shot or few-shot on WIC (does a word have the same sense in two sentences) and ANLI (does one sentence imply another). The authors link this to having only a left-to-right model, which they expect to be weaker at tasks that compare two passages.
3. **Contamination.** Common Crawl may contain test sets. The paper ran an overlap analysis, found the Wikipedia language-modelling sets and the Children's Book Test "almost entirely contained" in the training data and did not report them, and marked PIQA and Winograd results with an asterisk. LAMBADA had substantial genuine overlap, but the clean subset scored within 0.5% of the full set.
4. **The objective itself.** Every token is weighted equally, and "task specification relies on forcing the desired task into a prediction problem". The authors expect pure prediction eventually to need other methods.

---

## Hands-on lab: examples in, weights unchanged

**Goal.** By the end you will have changed a model's answers by editing only its prompt (with a hash proving the weights did not move), rebuilt GPT-3's parameter and compute numbers, found where its tables are inconsistent, and priced the demonstrations.

**Setup.** Steps 2 to 4 are standard-library Python (Run button). Step 1 needs `torch` and `transformers` and downloads GPT-2 small and medium (about 2 GB); the CLI workflows need `curl`, `pypdf` and `transformers`.

### Step 1: Demonstrations change the answer

Run the program of Section 2 (it takes a few minutes on a CPU because it generates 100 answers per model). Look at the $k = 0$ answers for the four countries printed and decide whether each is wrong or only badly formatted.

### Change one thing and predict

Change the scoring line so that a demonstration is only counted if the model's answer is exactly the gold capital (no trailing period stripped) and keep `k = 0`. **Before you run it**, predict whether the exact score for GPT-2 small will move from 0 and why.

<details>
<summary>Answer</summary>

It stays at 0, and it would stay at 0 even with the period rule changed back, because the answers at $k = 0$ are whole sentences (`The capital of Japan is Tokyo`), and no sentence equals the one word `Tokyo`. The "city inside" score of 6 of 10 is the part that separates format from knowledge. The stricter the scoring rule, the more a one-shot prompt looks like it added knowledge, when for several countries it only added a format.
</details>

### Step 2: Size and compute

Run the first program of Section 3. Replace the 13B row's width with 5120 in the table and watch the count; then compute the training compute of the 13B model from its parameters and the 300 billion tokens, and compare it with the 2.31E+22 in Table D.1 (the paper lists 12,850 million parameters there).

### Step 3: The data mix and the results

Run the data-mix program and the results program. Which dataset is seen most often, and which had the lowest share of text seen relative to the text available? Which task in the results table is the only one where one-shot is worse than zero-shot, and what does the paper say about why?

### Step 4: What the demonstrations cost

Run the cost program with `DEMO = 60` (longer demonstrations) and find the largest $K$ that fits. Then change `BYTES` to 1 and `LAYERS` to 80 and describe what the first output line becomes, in words.

### Stretch

For a task of your choice, write the three prompt variants of the paper (instruction only, one demonstration, many demonstrations) and count their tokens with the GPT-2 tokenizer, as in the CLI workflow. Then estimate how many requests per day make a fine-tuned small model cheaper than the few-shot prompt, stating every price you assume. No solution is given.

### What you should have noticed

In-context learning is a way of using the forward pass: the model is unchanged (the hash said so), and the gains came from what was in the window. Demonstrations mostly fix the format and sometimes the content, they cost tokens and memory on every request, and they are bounded by the window. The paper's own tables repay a careful read, because two rows of Table 2.1 do not agree with Table D.1, and the three zero-, one- and few-shot columns are not always a clean ladder (LAMBADA's one-shot score is below its zero-shot score).

---

## Operational Validation Checkpoints

<details>
<summary><b>Checkpoint 1: A teammate says few-shot prompting "trains" the model on the examples. How do you check?</b></summary>

**Hash the weights and time the call.** Compute a checksum of all parameters before and after a generation call with the examples in the prompt. In the lab it was identical for GPT-2 small and medium, and the program contains no optimizer. What changed was the input: the same function was evaluated on a longer context. Nothing carries over to the next request unless you put the examples in it again.
</details>

<details>
<summary><b>Checkpoint 2: Zero-shot scored 0% on your exact-match metric and few-shot 100%. Did the examples add knowledge?</b></summary>

**Not necessarily.** Re-score the zero-shot outputs with a lenient rule (does the right answer appear in the text?) and read some of them. In the lab the zero-shot lenient score was 6 of 10 for the small model while exact match was 0 of 10, because the answers were full sentences. If the lenient score is also low, the demonstrations added knowledge or at least changed what the model chose to say (Spain: `Valencia` became `Madrid`). Report both scores.
</details>

<details>
<summary><b>Checkpoint 3: Your 80-example prompt works in a test and fails in production for long inputs. What is the first thing to count?</b></summary>

**Tokens against the window.** Count the instruction, the demonstrations, the longest real input and the answer length in the model's tokenizer, and compare the sum with the context size. In the cost program, 80 demonstrations of 25 tokens leave 48 tokens for the query and the answer in a 2,048-token window. A longer input is either truncated, which can remove the question, or rejected. Also check that the window of the model in production is the one you tested: GPT-2's is 1,024 tokens, GPT-3's 2,048.
</details>

---

## Key takeaways

- **What distinguishes zero-, one- and few-shot in the GPT-3 paper?** Only the number of demonstrations in the context at inference time (none, one, or typically 10 to 100) with no gradient updates, bounded by the 2,048-token window.
- **How big was GPT-3 and how much did it train on?** 175 billion parameters, 96 layers, $d_{model}$ 12,288, trained on 300 billion tokens; $6 \times 174.6\text{B} \times 300\text{B} = 3.143 \times 10^{23}$ operations, which is 3,637 petaflop/s-days.
- **Is the architecture new?** It is GPT-2's, with alternating dense and locally banded sparse attention; the block formula $12d^2 + 13d$ plus embeddings reproduces every size in Table D.1.
- **Do demonstrations change the weights?** No: the hash of every parameter was identical before and after in the lab, and the prompt alone moved GPT-2 small from 0 of 10 exact answers to 10 of 10.
- **Is a jump from zero- to few-shot always knowledge?** No: zero-shot answers were whole sentences, so the exact score was 0 while 6 of 10 contained the right city; the paper's own LAMBADA columns are not a clean ladder because zero-shot uses a different prompt format and the fill-in-the-blank format fails one-shot.
- **What do the examples cost?** Under the lesson's assumptions 4,718,592 bytes of cache per token, and at 8 demonstrations of 25 tokens 87% of every prompt is the same text and about 1 GiB of cache per request.
- **Where did few-shot GPT-3 not help?** The paper reports near-chance few-shot results on WIC and ANLI, and it left out the benchmarks that were almost entirely in the training data.

## Glossary: terms in one line

- **in-context learning**: using examples or instructions written in the prompt to steer a frozen model, with no weight update.
- **demonstration**: one worked example (input and answer) placed in the prompt.
- **few-shot, one-shot, zero-shot**: the setting with many, one, or no demonstrations in the prompt.
- **context window**: the maximum number of tokens the model can read at once, 2,048 for GPT-3.
- **petaflop/s-day**: $8.64 \times 10^{19}$ floating-point operations, the unit the GPT-3 paper uses for training compute.
- **data contamination**: test examples appearing in the training text, which can inflate a benchmark score.
- **key-value cache**: the keys and values of already-read tokens, kept so they are not recomputed for each new token.

---

## Further Reading & Sources

- [Language Models are Few-Shot Learners (Brown et al., 2020)](https://arxiv.org/abs/2005.14165) - Section 2 (settings, Tables 2.1 and 2.2), Section 3 (results), Section 5 (limitations), Appendix C (contamination) and Appendix D (Table D.1, compute).
- [Language Models are Unsupervised Multitask Learners (Radford et al., 2019)](https://cdn.openai.com/better-language-models/language_models_are_unsupervised_multitask_learners.pdf) - the GPT-2 architecture and the zero-shot idea that GPT-3 scaled.
- [`gpt2` configuration on the Hugging Face Hub](https://huggingface.co/gpt2/blob/main/config.json) - the 1,024-position window used in the CLI workflow.

---

## Next

Continue to **[09-gpt-4-and-beyond](../09-gpt-4-and-beyond/README.md)** to see what the GPT-4 technical report does and does not say about its model, and why the numbers to trust are the ones the report publishes.
