# How LLMs Actually Generate Text: Decoding Strategies

> **Difficulty**: Advanced | **Estimated Time**: 40m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Decoding:**
> **The model never outputs a word. It outputs a score for every token in its vocabulary, and a separate rule picks one.** That rule (greedy, sampling, a penalty, a cut-off) is a few lines of arithmetic you can run and check yourself, and it is where determinism, repetition and variety come from. Which of these knobs you may set, and what good values are, depends on the provider and the model: OpenAI documents `temperature` and `top_p`; Anthropic's release notes say that on several current models setting `temperature`, `top_p` or `top_k` to a non-default value returns an error (Section 6). Measure on your own prompts instead of copying numbers from a lesson.

---

## 1. Visual Mental Models: The Decoding Loop

A language model does one thing per forward pass: for the text so far it produces a vector of unnormalized scores (**logits**), one per vocabulary entry. The vocabulary is 50,257 entries for GPT-2 (measured in Section 3) and 128,256 for Llama 3 (from its config, in [Track 01, Lesson 08](../../01-tokens-and-language-modeling/08-vocabulary-size-tradeoffs/README.md)). Everything else is a loop around that vector:

**Step 1: From text to a score for every token**

```mermaid
flowchart TD
    Context["Context tokens so far"] --> Model["Forward pass of the model"]
    Model --> RawLogits["Logits: one score per vocabulary entry<br/>(illustrative values: 8.2, 4.1, 1.2, ...)"]
    RawLogits --> RepPen["Penalties on the logits of tokens already seen<br/>(repetition, frequency, presence)"]
    RepPen --> TempScale["Temperature: divide the logits by T"]
```

**Step 2: From scores to one token, and around again**

```mermaid
flowchart TD
    Scaled["Scaled logits"] --> Gate{"Greedy or sampling?"}
    Gate -->|"Greedy (T = 0)"| ArgMax["Take the top token"]
    Gate -->|"Sampling"| Filter["Cut with top-k / top-p / min-p, softmax, draw"]
    ArgMax --> Next["Chosen token"]
    Filter --> Next
    Next --> Done{"Stop token or token limit?"}
    Done -->|"No: append and repeat"| Context2["Context grows by one token"]
    Done -->|"Yes"| Output["Return the text"]
```

The order shown (penalties, then temperature, then the cut) is the one Hugging Face `transformers` 5.27.1 builds; Section 5 prints its list. Other engines may order the steps differently, and for top-p and min-p the order changes the result ([Track 01, Lesson 16](../../01-tokens-and-language-modeling/16-sampling-strategies-greedy-temperature-top-k-top-p/README.md) works that out). Temperature, top-k, top-p, min-p and the penalties are covered there in depth; this lesson is about the loop around them.

---

## 2. Comparison of Decoding Strategies

| Strategy | Rule | What it gives | Where it breaks (and the evidence) |
| :--- | :--- | :--- | :--- |
| **Greedy search** | Take the highest-scoring token at every step | The same output for the same input on the same setup; the default in Hugging Face `transformers` | On long outputs it repeats itself: the Hugging Face guide says it "breaks down when generating longer sequences because it begins to repeat itself". Section 4 shows GPT-2 doing it |
| **Beam search** | Keep several partial sequences and return the one with the highest overall probability | Can "look ahead": a sequence with a higher overall probability even when its first tokens had a lower one (Hugging Face guide) | For open-ended text, Holtzman et al. report that maximization-based decoding such as beam search leads to text that is "bland, incoherent, or gets stuck in repetitive loops". The Hugging Face guide says beam search suits input-grounded tasks such as describing an image or recognizing speech |
| **Temperature** | Divide the logits by $T$ before the softmax | Lower $T$ sharpens the distribution, higher $T$ flattens it | It removes no token by itself, so a long tail of unlikely tokens stays |
| **Top-k** | Keep the $k$ highest tokens | Cuts the tail | $k$ does not depend on how sure the model is |
| **Top-p (nucleus)** | Keep the smallest set of tokens whose probabilities add up to at least $p$ | The set adapts: Section 3 measures 1 token in one position and 1,503 in another | The cut falls where the running total crosses $p$, not where tokens stop being plausible |

Holtzman et al. (published at ICLR 2020) define top-p as "the smallest set such that" the probabilities add up to at least $p$, and report that nucleus sampling gave the best quality of the methods they compared, as measured by human evaluation. That is one paper on GPT-2-era models, not a law for every model today: test on your own task.

---

## 3. What a Real Distribution Looks Like

Textbook examples show a model that is sure ("Paris, 0.88") or a flat list of ten candidates. A real model has a probability for every one of its 50,257 tokens, and the number of tokens that top-p keeps depends entirely on the position. The program below runs GPT-2 small (124 million parameters) on six prompts and counts the tokens that top-p with $p = 0.9$ and min-p with ratio 0.1 would keep.

It needs `torch` and `transformers`, which the browser's Python does not have, so it has no Run button. Run it on your machine (`pip install torch transformers`); the output shown was produced by running it with `transformers` 5.27.1.

### Python (`gpt2_pools.py`)

```python
import torch
from transformers import AutoModelForCausalLM, AutoTokenizer

tok = AutoTokenizer.from_pretrained("gpt2")
model = AutoModelForCausalLM.from_pretrained("gpt2")
model.eval()
print(f"GPT-2 small: {sum(p.numel() for p in model.parameters()):,} parameters, vocabulary {model.config.vocab_size:,}\n")

PROMPTS = [
    "The United States of",
    "1, 2, 3, 4, 5, 6,",
    "def add(a, b):\n    return a",
    "Roses are red, violets are",
    "Once upon a",
    "The capital of France is",
]
print(f"{'prompt':<30} {'top token':<12} {'prob':>6} {'top-p 0.9 keeps':>16} {'min-p 0.1 keeps':>16}")
for prompt in PROMPTS:
    ids = tok(prompt, return_tensors="pt")
    with torch.no_grad():
        logits = model(**ids).logits[0, -1]
    p = torch.softmax(logits, dim=-1)
    srt = torch.sort(p, descending=True)
    cum = torch.cumsum(srt.values, 0)
    keep_p = int((cum < 0.9).sum()) + 1
    keep_min = int((p >= 0.1 * p.max()).sum())
    top = tok.decode([int(srt.indices[0])])
    print(f"{prompt!r:<30} {top!r:<12} {float(srt.values[0]):>6.4f} {keep_p:>16,} {keep_min:>16,}")

ids = tok("The capital of France is", return_tensors="pt")
with torch.no_grad():
    p = torch.softmax(model(**ids).logits[0, -1], dim=-1)
print("\nTop 5 after 'The capital of France is':")
for pr, i in zip(*torch.topk(p, 5)):
    print(f"  {tok.decode([int(i)])!r:<10} {float(pr):.4f}")
print(f"  ' Paris' has rank {int((p > p[tok.encode(' Paris')[0]]).sum()) + 1} with probability {float(p[tok.encode(' Paris')[0]]):.4f}")
```

**Output:**

```text
GPT-2 small: 124,439,808 parameters, vocabulary 50,257

prompt                         top token      prob  top-p 0.9 keeps  min-p 0.1 keeps
'The United States of'         ' America'   0.9660                1                1
'1, 2, 3, 4, 5, 6,'            ' 7'         0.9506                1                1
'def add(a, b):\n    return a' ' +'         0.3042               61                4
'Roses are red, violets are'   ' green'     0.2421               29                8
'Once upon a'                  ' time'      0.1766            1,956                4
'The capital of France is'     ' the'       0.0846            1,503               16

Top 5 after 'The capital of France is':
  ' the'     0.0846
  ' now'     0.0479
  ' a'       0.0462
  ' France'  0.0324
  ' Paris'   0.0322
  ' Paris' has rank 5 with probability 0.0322
```

Read the table row by row. After `The United States of` the model puts 0.9660 on ` America`, so top-p keeps one token and the step is effectively greedy. After `The capital of France is` the best token has only 0.0846, and top-p keeps **1,503** tokens before the running total reaches 0.9. The correct answer, ` Paris`, is the fifth most likely token with 0.0322: GPT-2 small is a 124M-parameter model from 2019 and does not know this reliably, and the table says nothing about larger models. What you can take from it is the shape: the same rule keeps 1 token in one position and over a thousand in another, which is why a fixed $k$ fits neither, and why min-p (4 to 16 tokens in the four less certain rows) and top-p behave so differently on a large vocabulary.

---

## 4. Worked Example: The Missing Stop Condition

> [!NOTE]
> **A constructed scenario, not a real incident.** The setup below is invented to show the mechanism. It names no real company, team or date. Every number is either an assumption stated here or computed from one; nothing is a measurement of a real system, except the GPT-2 output further down, which was produced by running it.

**Setup (assumptions).** A service asks a model for a short answer: about 60 tokens is what the feature needs. The request sets `temperature` to 0 (greedy) and `max_tokens` to 8,192, with no stop sequence and no repetition control. Assume the model produces one token every 30 ms (an assumed figure; real speeds depend on the model, the hardware and the load).

**What happens.** Greedy decoding is a deterministic walk over the model's own output. If the most likely continuation of some phrase is the phrase again, nothing in the loop leaves it, and the request ends only at the limit. Holtzman et al. show why this is natural for language models: the probability of a repeated phrase increases with each repetition, "creating a positive feedback loop" (their Figure 4). Real GPT-2 small does it on a plain prompt, greedy, 60 new tokens:

```python
from transformers import AutoModelForCausalLM, AutoTokenizer, GenerationConfig, set_seed

tok = AutoTokenizer.from_pretrained("gpt2")
model = AutoModelForCausalLM.from_pretrained("gpt2")
model.eval()

prompt = "Hugging Face is an open-source company"
ids = tok(prompt, return_tensors="pt")
pad = tok.eos_token_id


def text_of(out):
    return tok.decode(out[0], skip_special_tokens=True)


greedy_1 = text_of(model.generate(**ids, max_new_tokens=60, do_sample=False, pad_token_id=pad))
greedy_2 = text_of(model.generate(**ids, max_new_tokens=60, do_sample=False, pad_token_id=pad))
print("greedy, 60 new tokens:")
print(" ", repr(greedy_1))
print("  second greedy run identical:", greedy_1 == greedy_2)
sentence = "The company is based in San Francisco, California."
print(f"  the sentence {sentence!r} appears {greedy_1.count(sentence)} times")

print("\nsampled with top_p=0.9, 60 new tokens:")
runs = {}
for seed in (1, 2):
    set_seed(seed)
    runs[seed] = text_of(model.generate(**ids, max_new_tokens=60, do_sample=True, top_p=0.9, pad_token_id=pad))
    print(f"  seed {seed}:", repr(runs[seed]))
set_seed(1)
again = text_of(model.generate(**ids, max_new_tokens=60, do_sample=True, top_p=0.9, pad_token_id=pad))
print("  seed 1 a second time is identical to the first seed-1 run:", again == runs[1])

print("\nlogits processors built by generate() in transformers", __import__("transformers").__version__)
seq = ids["input_ids"]
for name, kw in [("do_sample=False", dict(do_sample=False)),
                 ("sampling with all knobs", dict(do_sample=True, temperature=0.7, top_k=50, top_p=0.9, min_p=0.05, repetition_penalty=1.2))]:
    cfg = GenerationConfig(max_new_tokens=5, **kw)
    procs = model._get_logits_processor(cfg, seq.shape[1], seq, None, [])
    print(f"  {name:<24}", [type(x).__name__ for x in procs])
```

**Output:**

```text
greedy, 60 new tokens:
  'Hugging Face is an open-source company that provides a platform for developers to create and test their apps.\n\nThe company is based in San Francisco, California.\n\nThe company is based in San Francisco, California.\n\nThe company is based in San Francisco, California.\n\nThe company is based in San Francisco, California'
  second greedy run identical: True
  the sentence 'The company is based in San Francisco, California.' appears 3 times

sampled with top_p=0.9, 60 new tokens:
  seed 1: 'Hugging Face is an open-source company that builds tools for developing and maintaining open source software, primarily written in Python and Java. It also sells open source software for the cloud and mobile platforms, which enable people to collaborate and share ideas in their own projects. We recently partnered with Amazon.com, Microsoft, and Open Source on an open'
  seed 2: 'Hugging Face is an open-source company which runs an open source browser and browser application. It uses Ruby, PHP, Python, Go, jQuery and Angular. It started as an open source project but has since grown into a community where other open source projects are popping up.\n\nThis is not a blog post about coding, but rather'
  seed 1 a second time is identical to the first seed-1 run: True

logits processors built by generate() in transformers 5.27.1
  do_sample=False          []
  sampling with all knobs  ['RepetitionPenaltyLogitsProcessor', 'TemperatureLogitsWarper', 'TopKLogitsWarper', 'TopPLogitsWarper', 'MinPLogitsWarper']
```

Greedy repeated `The company is based in San Francisco, California.` three times and was cut off in a fourth by the 60-token limit; the two sampled runs (top-p 0.9, different seeds) differ from each other and from the greedy text, and the same seed reproduces the same text. (Sampled text can be fluent and still wrong: nothing in either run checks facts. [Lesson 10](../10-limitations-hallucination-knowledge-cutoff-reasoning/README.md) takes that up.)

**The arithmetic of the scenario.**

- Output tokens: $8192 / 60 = 136.5$ times more than needed.
- Time at the assumed 30 ms per token: $60 \times 0.03 = 1.8$ s for a normal answer, $8192 \times 0.03 = 245.76$ s (about 4 minutes) for a runaway one. Tokens are produced one after another, so the time grows in step with the count.
- Cost: output tokens are billed, so the output bill of that one request is also 136.5 times larger, whatever the price per token is.

```mermaid
sequenceDiagram
    autonumber
    participant Client as Client
    participant Worker as Inference worker
    participant Dec as Greedy decoder

    Client->>Worker: temperature 0, max_tokens 8192, no stop sequence
    Worker->>Dec: forward pass, take the top token, append
    Note over Dec: The top continuation of a phrase is the same phrase
    Dec-->>Worker: same text again, until the limit
    Worker-->>Client: very long, repetitive reply after about 4 minutes
```

### What Went Wrong, and the Fix

- **The flaw:** nothing bounded the loop except a generous limit. `temperature` 0 gives reproducibility, not quality, and not termination.
- **The fixes**, each to be tested on your own model: set `max_tokens` close to what the task needs; add stop sequences for the format's natural end (OpenAI documents up to 4; vLLM's `stop` strings are not included in the output); consider a repetition control (Section 5 shows a frequency penalty ending a loop in the toy); and watch for a request that runs to its limit as a signal in your monitoring.

---

## 5. Runnable Python Example

The program below uses only the standard library, so the Run button on it runs it in your browser. The output shown was produced by running it. It is a toy: the "model" is a table of made-up logits that depends only on the last token, but the code after the logits (penalty, temperature, cut, draw, stop) is the same arithmetic a real engine does.

### Python (`decoding_engine.py`)

```python
"""
decoding_engine.py
One decoding step (penalty, temperature, truncation, draw) and the loop around it, on a toy model.
The "model" is a table of made-up logits that depends only on the last token; a real model computes
the logits from the whole context, but everything after the logits is the same arithmetic.
Standard library only.
"""
import math
import random
from collections import Counter

EOS = "<eos>"
# made-up logits for the next token, given the last token
LOGITS = {
    "SELECT": {"*": 2.0, "id": 1.6},
    "*": {"FROM": 4.0},
    "id": {"FROM": 4.0},
    "FROM": {"users": 2.0, "orders": 1.1},
    "users": {"WHERE": 1.5, ";": 1.2},
    "orders": {"WHERE": 1.5, ";": 1.2},
    "WHERE": {"id": 3.0},
    ";": {EOS: 5.0},
}


def softmax(logits, temperature=1.0):
    scaled = {t: z / temperature for t, z in logits.items()}
    peak = max(scaled.values())
    exps = {t: math.exp(z - peak) for t, z in scaled.items()}
    total = sum(exps.values())
    return {t: e / total for t, e in exps.items()}


def truncate(probs, top_k=0, top_p=1.0):
    """Keep the top_k tokens, then the smallest set whose probabilities add up to top_p; renormalize."""
    ranked = sorted(probs.items(), key=lambda kv: -kv[1])
    if top_k > 0:
        ranked = ranked[:top_k]
    kept, mass = [], 0.0
    for token, p in ranked:
        kept.append((token, p))
        mass += p
        if mass >= top_p:
            break
    total = sum(p for _, p in kept)
    return {t: p / total for t, p in kept}


def next_token(context, rng, temperature=1.0, top_k=0, top_p=1.0, frequency_penalty=0.0):
    logits = dict(LOGITS[context[-1]])
    counts = Counter(context)
    for t in logits:                                   # penalty acts on the logits, before everything else
        logits[t] -= frequency_penalty * counts[t]
    if temperature == 0:                               # temperature 0 is implemented as "take the top token"
        return max(logits, key=logits.get)
    probs = truncate(softmax(logits, temperature), top_k, top_p)
    return rng.choices(list(probs), weights=list(probs.values()))[0]


def generate(rng, max_new_tokens=12, **knobs):
    context = ["SELECT"]
    reason = "max_new_tokens"
    for _ in range(max_new_tokens):                    # one pass of the loop = one forward pass of a real model
        token = next_token(context, rng, **knobs)
        if token == EOS:
            reason = "stop token"
            break
        context.append(token)
    return " ".join(context), reason


if __name__ == "__main__":
    print("=== 1. One step: the distribution after FROM, and what each rule keeps ===")
    probs = softmax(LOGITS["FROM"])
    print("  full           ", {t: round(p, 4) for t, p in probs.items()})
    print("  top_k=1        ", {t: round(p, 4) for t, p in truncate(probs, top_k=1).items()})
    print("  top_p=0.5      ", {t: round(p, 4) for t, p in truncate(probs, top_p=0.5).items()})
    print("  temperature 0.5", {t: round(p, 4) for t, p in softmax(LOGITS["FROM"], 0.5).items()})

    print("\n=== 2. The loop: greedy, then sampled (seed 4) ===")
    text, why = generate(random.Random(4), temperature=0)
    print(f"  greedy : {text}   [stopped by: {why}]")
    text, why = generate(random.Random(4), temperature=1.0)
    print(f"  sampled: {text}   [stopped by: {why}]")

    print("\n=== 3. Same loop with a frequency penalty of 1.0 on the greedy path ===")
    text, why = generate(random.Random(4), temperature=0, frequency_penalty=1.0)
    print(f"  greedy + penalty: {text}   [stopped by: {why}]")
```

**Output:**

```text
=== 1. One step: the distribution after FROM, and what each rule keeps ===
  full            {'users': 0.7109, 'orders': 0.2891}
  top_k=1         {'users': 1.0}
  top_p=0.5       {'users': 1.0}
  temperature 0.5 {'users': 0.8581, 'orders': 0.1419}

=== 2. The loop: greedy, then sampled (seed 4) ===
  greedy : SELECT * FROM users WHERE id FROM users WHERE id FROM users WHERE   [stopped by: max_new_tokens]
  sampled: SELECT * FROM users WHERE id FROM orders ;   [stopped by: stop token]

=== 3. Same loop with a frequency penalty of 1.0 on the greedy path ===
  greedy + penalty: SELECT * FROM users WHERE id FROM orders ;   [stopped by: stop token]
```

Part 1 is one step: after `FROM` the two candidates have probabilities 0.7109 and 0.2891, top-k 1 keeps one, top-p 0.5 keeps one (the first token already passes 0.5), and temperature 0.5 sharpens 0.7109 to 0.8581. Part 2 is the loop. Greedy takes `users` after `FROM` and `WHERE` after `users` every time, so it goes round `FROM users WHERE id` until the limit of 12 new tokens. The sampled run (seed 4) went round once, then drew `orders` and `;`, and the stop token ended it. Part 3: with a frequency penalty of 1.0 the greedy walk is no longer the same walk, because the tokens it has already used get lower scores; it takes `users` the first time, and on the second `FROM` the penalised `users` (2.0 - 1.0 = 1.0) falls below `orders` (1.1), so the run goes on to `orders ;` and stops.

In real engines the order of these steps is a design choice. In `transformers` 5.27.1 `generate()` builds this list of processors (printed by the program in Section 4): `RepetitionPenaltyLogitsProcessor`, `TemperatureLogitsWarper`, `TopKLogitsWarper`, `TopPLogitsWarper`, `MinPLogitsWarper` for sampling, and none for greedy decoding with no penalty.

---

## 6. Practical Hands-On Verification Workflows

### Verification 1: Reproduce the measurements on GPT-2

Install `torch` and `transformers` and run the two programs from Sections 3 and 4. The numbers should match to the printed digits on the same library versions (CPU); other versions or hardware can change the last digits.

### Verification 2: Read what your provider documents (checked 2026-12-23)

Sampling parameters are not the same everywhere, so read the page for your model before you rely on a value:

- **OpenAI** (Chat Completions reference): `temperature` between 0 and 2, default 1; `top_p` between 0 and 1, default 1; for each it says "We generally recommend altering this or `top_p` but not both" (and the same wording the other way round). `seed` is a best-effort request: "Determinism is not guaranteed." `stop` takes up to 4 sequences.
- **Anthropic** (API release notes): the entries for Claude Opus 4.8 (28 May 2026) and Claude Sonnet 5 (30 June 2026) say that setting `temperature`, `top_p` or `top_k` to a non-default value returns a 400 error (for Opus 4.8, "same as on Claude Opus 4.7"); the entry for Claude Haiku 5.5 (7 October 2026) lists the three among changes that "can each return a 400 error". So advice such as "use temperature 0 for extraction" cannot be applied to those models, and other levers (a stricter prompt, validation in your code) have to do the job.
- **vLLM** (`SamplingParams`): "Zero means greedy sampling" for `temperature`; `min_p` is relative to the most likely token; `stop` strings are not in the returned output.

A call that sets both knobs on an OpenAI model (not run for this lesson, it needs a key and a model name):

```bash
curl -s https://api.openai.com/v1/chat/completions \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $OPENAI_API_KEY" \
  -d "{\"model\": \"$MODEL\", \"messages\": [{\"role\": \"user\", \"content\": \"Name three colours.\"}], \"temperature\": 0, \"max_tokens\": 20, \"seed\": 7}" | jq '.choices[0].message.content, .system_fingerprint'
```

Run it twice. With `seed` set and `temperature` 0 the two answers should usually match, and the documentation says that is not guaranteed; compare the `system_fingerprint` value, which describes the backend configuration, when they differ.

---

## 7. Operational Validation Checkpoints

### Scenario 1: Temperature and top-p together
<details>
<summary><strong>Question:</strong> A teammate sets <code>temperature = 1.2</code> and <code>top_p = 0.7</code> on the same request and then cannot tell which of the two caused a change in quality. Why does the documentation advise against changing both?</summary>

**Answer:**
OpenAI's reference says "We generally recommend altering this or `top_p` but not both", for both parameters. The reason is not in that sentence; here is the reasoning, which you can verify with the Lesson 16 lab: temperature changes the probabilities, and top-p then cuts by comparing a running total of those probabilities with $p$, so the same $p$ keeps a different set of tokens at a different temperature. Change one, hold the other at its default (1.0 for both on OpenAI models), and measure.
</details>

### Scenario 2: Frequency versus presence penalty
<details>
<summary><strong>Question:</strong> What is the difference between a frequency penalty and a presence penalty, and which one would you reach for to stop a phrase from repeating many times?</summary>

**Answer:**
Both are additive penalties on the logits of tokens already generated. The **frequency** penalty grows with the count: `logit -= frequency_penalty * count`. The **presence** penalty is flat: `logit -= presence_penalty` for any token that has appeared at least once (vLLM's definitions: frequency "based on their frequency in the generated text so far", presence "based on whether they appear"). For a phrase that repeats many times the frequency penalty keeps getting heavier with each repeat, so it eventually wins; a presence penalty takes its full effect on the first repeat and then stops growing. Neither can tell a harmful repetition from a required one (a JSON key, a closing brace), so test on your outputs.
</details>

### Scenario 3: Beam search for a story
<details>
<summary><strong>Question:</strong> Why does the research literature advise against beam search for open-ended story generation?</summary>

**Answer:**
Holtzman et al. report that decoding methods which maximize likelihood, such as beam search, "lead to degeneration": text that is "bland, incoherent, or gets stuck in repetitive loops". In their Table 1 the share of repeated text was 0.28% for human text, 73.66% for greedy decoding and 28.94% for beam search with a beam of 16 (their setup, GPT-2 Large, so not a rule for every model). Their conclusion is that "maximization is an inappropriate decoding objective for open-ended text generation". For tasks tied to an input (translation, captioning, recognition) the Hugging Face guide says beam search is a good fit.
</details>

---

## Further Reading & Sources

- [The Curious Case of Neural Text Degeneration (Holtzman, Buys, Du, Forbes, Choi; ICLR 2020)](https://arxiv.org/abs/1904.09751) - nucleus sampling; why maximization-based decoding repeats itself; Table 1 and Figure 4.
- [Hugging Face Transformers: generation strategies](https://huggingface.co/docs/transformers/en/generation_strategies) - greedy search as the default, a default maximum of 20 new tokens, sampling, beam search.
- [OpenAI Chat Completions API reference](https://developers.openai.com/api/reference/resources/chat) - `temperature`, `top_p`, `seed`, `stop` and `max_completion_tokens`, as read on 2026-12-23.
- [Claude API release notes](https://platform.claude.com/docs/en/release-notes/overview) - the entries for Claude Opus 4.8, Claude Sonnet 5 and Claude Haiku 5.5 about sampling parameters.
- [vLLM `SamplingParams`](https://docs.vllm.ai/en/latest/api/vllm/sampling_params/) - definitions of temperature, top-p, top-k, min-p, `stop` and the penalties.

---

## Next

Continue to **[09-what-llms-are-genuinely-good-at](../09-what-llms-are-genuinely-good-at/README.md)** to establish a capability matrix: where LLMs are reliable in backend systems and where they need deterministic code around them.
