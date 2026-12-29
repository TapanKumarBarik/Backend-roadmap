# How Prompts Actually Work

> **Difficulty**: Beginner to Intermediate | **Estimated Time**: 75m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Prompt Conditioning:**
> **A prompt is not a command to a program. It is the first part of one long list of tokens, and the model's weights, which never change during your request, compute a probability for the next token given everything in that list.** The chat roles (system, user, assistant) are flattened into that list by a template, the model reads all of it at once through attention, and the work it did on the early tokens is stored (the KV cache) so that an identical beginning can be reused. Three practical rules follow from this: what you write shifts probabilities and does not execute logic, the template your model was trained on is part of the prompt, and anything that changes near the front of the prompt costs you the reuse of everything behind it.

---

After this lesson you can say exactly what an API does with a `messages` array before the model sees it, show with a real model that the same words give very different results as raw text and inside the chat template, show that a prompt moves probabilities and does not switch rules on and off (including why "is not" does not remove "Paris"), explain what the KV cache stores and prove with a real run that a change at the front of a prompt alters the stored state of every later token while a change at the end alters one, compute what prefix reuse does to the input bill with a formula you can check, and read a model's `config.json` to size the cache. The model runs in this lesson are real runs of Qwen2.5-0.5B (base and instruct) on this machine's CPU; where a number is a price it is a made-up round figure and says so.

## 1. The question this lesson answers

You write a prompt, send it to an API, and text comes back. It is tempting to picture a small program that reads your instructions, understands them and obeys. This lesson replaces that picture with the mechanism, because the mechanism explains behaviour that the "understanding" picture cannot: why a model that is excellent in a chat window continues your sentence instead of answering it when you send the same words as raw text, why putting a timestamp at the top of a long prompt can multiply the input bill, why "do not mention X" often makes X more likely, and why a prompt that works today can behave differently after a template or model change.

The questions to carry through the lesson:

1. What happens between your `messages` array and the first computation inside the model?
2. What does the model compute, what stays frozen, and what is the only thing your prompt can change?
3. What is stored while the model reads your prompt, and when can a second request reuse it?
4. How do you check all of this on real artifacts instead of believing it?

---

## 2. Visual Mental Models

### From messages to one flat list of tokens

```mermaid
flowchart TD
    A["messages: system, user, assistant"] -- "chat template" --> B["one string with control tokens"]
    B -- "tokenizer" --> C["one list of token ids"]
    C -- "prefill: all tokens at once" --> D["next-token probabilities and a KV cache"]
    D -- "decode: one token per step" --> E["answer, token by token"]
```

The API accepts a structured list because that is convenient for you. The model has no slots for roles. A template (a short text recipe that ships with the model) writes the list as a single string in which special tokens such as `<|im_start|>` and `<|im_end|>` mark who is speaking. That string becomes one list of ids. The model then does two jobs. In **prefill** it reads all prompt tokens in parallel and stores two vectors per token per layer (a key and a value). In **decode** it produces one new token per step, each step reading the stored vectors instead of recomputing them. Section 5 prints each of these stages for a real model.

### What your prompt can change and what it cannot

```mermaid
flowchart TD
    W["Weights: fixed during your request"] --> F["Forward pass"]
    P["Your prompt tokens"] --> F
    F --> L["Probabilities for the next token"]
    L --> S["Sampling or greedy choice"]
    S -- "append the chosen token, repeat" --> P
```

The weights are the same for every request. The only thing your prompt controls is the list of tokens that goes in, and through attention that list changes the numbers inside the forward pass and so the probabilities that come out. The GPT-3 paper states the same design: the model "is applied without any gradient updates or fine-tuning" and tasks are given purely through text. A prompt is therefore evidence the model conditions on, not code it runs. The practical consequence is that a prompt shifts probability mass and never guarantees a branch: you can raise the probability of the answer you want, you can measure how much, and you cannot assume it is 1.

### Why the front of a prompt is special

```mermaid
flowchart TD
    S["Static prefix: role, rules, tool list"] -- "same tokens every request" --> H["KV state reusable"]
    S --> D["Dynamic part: documents, user message"]
    D -- "different every request" --> M["KV state computed again"]
```

Each token's stored vectors depend on every token before it. So if two requests begin with the same tokens, the stored state for that shared beginning is the same and a server can keep it. If the first difference is early, everything after it differs too, even if the later text is identical. This is the single most important systems fact about prompts, and it gets a program (Section 4) and a measurement on a real model (Section 5).

---

## 3. Worked Example: A Support Bot With a Timestamp at the Top

> [!NOTE]
> **A constructed scenario, not a real incident.** The bot, the sizes and the price are invented to make the arithmetic concrete. The price is a made-up round number (2.00 dollars per million uncached input tokens) and the cached-read rate (0.1 of that) is also made up; real providers publish their own rates, which change, so read the current page before you budget. The formula is the part to keep.

**Setup.** A support bot sends a fixed system prompt of 4,000 tokens (role, policy, tool descriptions) and then a 200-token user part on each of 500,000 requests a day. A developer wants the model to know the time and adds the line `Current time: 2026-12-26T09:17:42Z` as the very first line of the system prompt. Nothing in the answers gets worse, and nobody notices.

**What changes.** The first line differs on every request, so the first block of the prompt never matches any earlier request, and because each block's identity includes all the blocks before it, no later block matches either. Let $h$ be the share of the 4,000-token prefix that can be reused and $\alpha$ the price multiplier on a reused token (0.1 here). Billing-equivalent input tokens per request are

$$T = 4000\,\big((1 - h) + h\,\alpha\big) + 200$$

With the timestamp first, $h = 0$ and $T = 4{,}200$. With the timestamp moved after the policy (so the 4,000 tokens are identical across requests) and a reuse rate of $h = 0.95$ (the cache is not perfect: entries expire and the first request after a gap is a miss), $T = 780$. The program in Section 4 computes the dollars: 0.008400 against 0.001560 per request, a ratio of 5.38, which over 500,000 requests is 4,200.00 against 780.00 dollars a day at the made-up price. The model's output is identical in both cases except for the one line it can now read in a different place. Latency has the same shape: prefill work on the 4,000 reused tokens is skipped, so time to the first output token falls too (Section 5 measures this on a small model).

**The bigger point of the example.** The same formula says when it pays to make the static prompt longer. A 1,500-token prompt that never reuses its cache costs 1,700 billing-equivalent tokens per request. A 4,500-token prompt that does reuse 85% costs 1,257.5, which is 26% less despite being three times longer. The break-even reuse rate, found by the program, is between 0.70 and 0.75. So "short prompts are cheaper" is false once caching is in play, and "the cache hit rate is a number I should be watching" is true.

**What to do.** Put everything that is the same for every request first, and everything that changes last: the policy before the timestamp, the timestamp before the user message. Then verify, do not assume: two requests that should share a prefix should show a high reused-token count in the provider's usage fields (Section 8).

---

## 4. Runnable Python Example: Block Hashes and the Bill

Two programs, both standard library, so the Run button works. The first simulates what a serving system does with a prompt: cut it into fixed blocks, give each block a hash that covers the block and everything before it, and reuse blocks from earlier requests only up to the first miss. Words stand in for tokens and the block size is 16 tokens; real systems choose their own block sizes, so treat the shape, not the sizes, as the lesson. The price is a made-up round number.

```python
import hashlib

BLOCK = 16  # tokens per cache block (words stand in for tokens here)

def block_hashes(tokens):
    """Chained hash: block i's hash covers every token from the start up to the end of block i."""
    out, chain = [], ""
    for i in range(0, len(tokens) // BLOCK * BLOCK, BLOCK):
        chain = hashlib.sha256((chain + "|" + " ".join(tokens[i:i + BLOCK])).encode()).hexdigest()[:8]
        out.append(chain)
    return out

policy = [f"rule{i}" for i in range(96)]                       # 96 static tokens = 6 blocks
queries = [("08:00:01", "refund duplicate charge order 101"),
           ("08:00:05", "cancel annual plan order 102"),
           ("08:00:09", "update billing address order 103"),
           ("08:00:14", "request invoice copy order 104")]

def run(layout):
    seen, total, cached = set(), 0, 0
    for ts, q in queries:
        if layout == "volatile first":
            toks = ["ts=" + ts] + policy + q.split()
        else:
            toks = policy + ["ts=" + ts] + q.split()
        hs = block_hashes(toks)
        hit = 0
        for h in hs:                                            # reuse stops at the first miss
            if h in seen: hit += 1
            else: break
        seen.update(hs)
        total += len(toks); cached += hit * BLOCK
    return total, cached

PRICE, DISCOUNT = 2.00, 0.10        # MADE-UP round numbers: dollars per million input tokens, cached read at 0.1x
for layout in ("volatile first", "static first"):
    total, cached = run(layout)
    cost = (cached * DISCOUNT + (total - cached)) * PRICE / 1e6
    print(f"{layout:<15} tokens {total}, cached {cached:>3} ({100 * cached / total:4.1f}%), made-up input cost ${cost:.6f}")

print("\nwhere the one changing token sits in a 96-token prompt vs how many tokens the second request reuses")
base = [f"w{i}" for i in range(96)]
first = set(block_hashes(base))
for pos in (0, 15, 16, 47, 48, 80, 95):
    changed = base[:pos] + ["CHANGED"] + base[pos + 1:]
    hit = 0
    for h in block_hashes(changed):
        if h in first: hit += 1
        else: break
    print(f"  change at position {pos:>2}: {hit} of 6 blocks reused = {hit * BLOCK:>2} tokens")
```

**Output:**

```text
volatile first  tokens 408, cached   0 ( 0.0%), made-up input cost $0.000816
static first    tokens 408, cached 288 (70.6%), made-up input cost $0.000298

where the one changing token sits in a 96-token prompt vs how many tokens the second request reuses
  change at position  0: 0 of 6 blocks reused =  0 tokens
  change at position 15: 0 of 6 blocks reused =  0 tokens
  change at position 16: 1 of 6 blocks reused = 16 tokens
  change at position 47: 2 of 6 blocks reused = 32 tokens
  change at position 48: 3 of 6 blocks reused = 48 tokens
  change at position 80: 5 of 6 blocks reused = 80 tokens
  change at position 95: 5 of 6 blocks reused = 80 tokens
```

Read the first two lines. Both layouts send the same 408 tokens in total across four requests, and the same text. With the timestamp first, nothing is ever reused (0 of 408). With the policy first, the first request is a miss (nothing is cached yet) and the next three reuse the 96 policy tokens each, 288 of 408 or 70.6%, and the made-up cost falls from 0.000816 to 0.000298 dollars. The second half shows the rule: a change at position $p$ keeps $\lfloor p/16 \rfloor$ blocks, so a change inside the first block (positions 0 to 15) loses everything, a change at position 47 keeps two blocks (32 tokens), and a change at position 95 still keeps five of six blocks (80 tokens). The block granularity also means the last partial block can never be reused, which is why real providers talk about minimum lengths and multiples of a block size.

<!-- play: genai-prompt-prefix -->

The second program is the cost formula from the worked example, plus the break-even question.

```python
PRICE = 2.00      # MADE-UP round price: dollars per million uncached input tokens
ALPHA = 0.10      # made-up: a cached token is billed at 0.1x

def eff_tokens(prefix, tail, h, alpha=ALPHA):
    """Billing-equivalent input tokens: prefix * ((1 - h) + h * alpha) + tail."""
    return prefix * ((1 - h) + h * alpha) + tail

def dollars(tokens): return tokens * PRICE / 1e6

for label, h in (("volatile header first, h = 0.00", 0.0), ("static first, h = 0.95", 0.95)):
    t = eff_tokens(4000, 200, h)
    print(f"{label:<32} billing-equivalent tokens {t:>7.1f}   ${dollars(t):.6f} per request   ${dollars(t) * 500_000:>8.2f} per 500,000 requests")
print(f"ratio: {eff_tokens(4000, 200, 0.0) / eff_tokens(4000, 200, 0.95):.2f}x")

print("\nA bigger static prompt can be cheaper if the cache works:")
old = eff_tokens(1500, 200, 0.0)
new = eff_tokens(4500, 200, 0.85)
print(f"  1,500-token prompt, h = 0:    {old:.1f}")
print(f"  4,500-token prompt, h = 0.85: {new:.1f}  ({100 * (new - old) / old:+.0f}%)")

print("\nhow high must h be before the 4,500-token prompt beats the 1,500-token one with no cache?")
for h in (0.5, 0.7, 0.75, 0.8, 0.9):
    print(f"  h = {h:.2f}: {eff_tokens(4500, 200, h):7.1f} vs {old:.1f}  {'cheaper' if eff_tokens(4500, 200, h) < old else 'dearer'}")
```

**Output:**

```text
volatile header first, h = 0.00  billing-equivalent tokens  4200.0   $0.008400 per request   $ 4200.00 per 500,000 requests
static first, h = 0.95           billing-equivalent tokens   780.0   $0.001560 per request   $  780.00 per 500,000 requests
ratio: 5.38x

A bigger static prompt can be cheaper if the cache works:
  1,500-token prompt, h = 0:    1700.0
  4,500-token prompt, h = 0.85: 1257.5  (-26%)

how high must h be before the 4,500-token prompt beats the 1,500-token one with no cache?
  h = 0.50:  2675.0 vs 1700.0  dearer
  h = 0.70:  1865.0 vs 1700.0  dearer
  h = 0.75:  1662.5 vs 1700.0  cheaper
  h = 0.80:  1460.0 vs 1700.0  cheaper
  h = 0.90:  1055.0 vs 1700.0  cheaper
```

The output reproduces the worked example (4,200.0 against 780.0 billing-equivalent tokens, ratio 5.38) and answers the break-even question: with the 4,500-token prompt the reuse rate must reach somewhere between 0.70 (1,865.0, dearer) and 0.75 (1,662.5, cheaper) to beat the 1,500-token prompt that never reuses. Exactly, it is $4500(1 - 0.9h) + 200 < 1700$, which gives $h > 0.7407$. Notice the asymmetry this exposes: a team that adds documentation to a prompt without checking its cache hit rate can raise its bill several-fold, and a team that measures it can add the same documentation for less than before.

---

## 5. Practical CLI Workflows: Looking at Real Artifacts

These ran on this machine (Windows, CPU only, 4 threads) on 2026-12-26 with Python 3.13, `torch` 2.16.0 (CPU build) and `transformers` 5.27.1. The model is Qwen2.5-0.5B and its instruct version, which the model card describes as 24 layers with 14 query heads and 2 key-value heads (Apache-2.0). A 0.5-billion-parameter model behaves differently from a frontier one: it makes more mistakes and is less robust, so read these runs as demonstrations of mechanism, not as claims about any other model. The programs need `torch` and `transformers` and the two checkpoints, so they are plain blocks; run them in a virtual environment.

### Step 1: what the template does, and what the same words do in three settings

The program renders a small `messages` array with the model's own chat template and prints the string and the first tokens. Then it sends one instruction three ways: to the base model as raw text, to the instruct model as raw text, and to the instruct model inside its chat template, all with greedy decoding (always the most probable next token) for at most 60 new tokens.

```python
import torch, transformers
from transformers import AutoTokenizer, AutoModelForCausalLM
torch.set_grad_enabled(False)
print("torch", torch.__version__, "transformers", transformers.__version__)
tok = AutoTokenizer.from_pretrained("Qwen/Qwen2.5-0.5B-Instruct")

# 1. a messages array becomes ONE string with control tokens, then one list of ids
msgs = [{"role": "system", "content": "You answer in one sentence."},
        {"role": "user", "content": "Why is the sky blue?"}]
text = tok.apply_chat_template(msgs, tokenize=False, add_generation_prompt=True)
print(repr(text))
ids = tok(text, add_special_tokens=False)["input_ids"]
print(len(ids), "tokens; first 8:", [tok.decode([i]) for i in ids[:8]])

# 2. the same instruction, three ways
task = ("Summarize the outage below.\n\nOn Tuesday the payment service returned errors for 40 minutes "
        "because a TLS certificate had expired. Engineers renewed the certificate and added an expiry alert.")
def gen(model, tk, prompt, n=60):
    x = tk(prompt, return_tensors="pt", add_special_tokens=False)
    out = model.generate(**x, max_new_tokens=n, do_sample=False, pad_token_id=tk.eos_token_id)
    return tk.decode(out[0, x["input_ids"].shape[1]:], skip_special_tokens=True)
base = AutoModelForCausalLM.from_pretrained("Qwen/Qwen2.5-0.5B", dtype=torch.float32); btok = AutoTokenizer.from_pretrained("Qwen/Qwen2.5-0.5B")
inst = AutoModelForCausalLM.from_pretrained("Qwen/Qwen2.5-0.5B-Instruct", dtype=torch.float32)
chat = tok.apply_chat_template([{"role": "user", "content": task}], tokenize=False, add_generation_prompt=True)
for name, m, tk, p in (("base model, raw text", base, btok, task),
                       ("instruct model, raw text", inst, tok, task),
                       ("instruct model, chat template", inst, tok, chat)):
    print(f"\n[{name}]\n" + gen(m, tk, p).strip())

# 3. the template adds a system prompt when you give none
bare = tok.apply_chat_template([{"role": "user", "content": "Hi"}], tokenize=False, add_generation_prompt=True)
print("\nno system message given:", repr(bare))
```

**Output:**

```text
torch 2.16.0+cpu transformers 5.27.1
'<|im_start|>system\nYou answer in one sentence.<|im_end|>\n<|im_start|>user\nWhy is the sky blue?<|im_end|>\n<|im_start|>assistant\n'
25 tokens; first 8: ['<|im_start|>', 'system', '\n', 'You', ' answer', ' in', ' one', ' sentence']

[base model, raw text]
The service is now back up and running.
The payment service experienced a temporary outage on Tuesday due to a certificate expiration. Engineers successfully renewed the certificate and added an expiry alert, ensuring the service was back online.

[instruct model, raw text]
The error was resolved on Wednesday morning, but the issue is still there.
The company has not yet been able to resolve the problem with the TLS certificate.
What is happening? What can I do?
I'm sorry, but you haven't provided any information about what happened or how long it's been

[instruct model, chat template]
The outage occurred on Tuesday when the payment service experienced issues with its TLS (Transport Layer Security) certificates expiring, leading to a temporary disruption of services for approximately four hours. The engineers promptly updated the certificates and implemented an expiry alert mechanism to notify users about the impending expiration of these security tokens. This

no system message given: '<|im_start|>system\nYou are Qwen, created by Alibaba Cloud. You are a helpful assistant.<|im_end|>\n<|im_start|>user\nHi<|im_end|>\n<|im_start|>assistant\n'
```

The first lines show the flattening. The two messages became one string, `<|im_start|>system\nYou answer in one sentence.<|im_end|>\n<|im_start|>user\n...<|im_end|>\n<|im_start|>assistant\n`, which is 25 tokens, and the first token is the control token `<|im_start|>`. Note the last piece: the template ends with `<|im_start|>assistant\n`, an open assistant turn. That is the cue the model was trained to answer after. Without it, the model sees only a document.

The three generations differ in kind, and the differences are the lesson.

- **Base model, raw text.** It treats your sentence as the start of a document and continues it. Here it first writes "The service is now back up and running." (a sentence that is not in the input) and then a second paragraph that restates the outage in other words, which is close to a summary. "Summarize the outage below." followed by a paragraph looks like text from a report, and a report continues with more report. That the result is usable is the pattern working in your favour, not obedience: the instruction was a piece of the document it was continuing.
- **Instruct model, raw text.** The model was tuned on chats, not on this string, so with no template it continues the text in the style it learned from tuning data: it invents "The error was resolved on Wednesday morning", asks "What is happening? What can I do?" and then starts apologising that nothing was provided. Nothing in the 60 tokens is an answer to the instruction. This is the failure to expect when a prompt that works in a chat product is pasted into a raw completion endpoint, or when a self-hosted server applies the wrong template.
- **Instruct model, chat template.** Now it answers, in the right form. It also gets a fact wrong: the input said 40 minutes and the answer says "approximately four hours", and it adds that engineers "implemented an expiry alert mechanism to notify users", which the input does not say. A small model can follow the format and still alter the content, which is why Section 8 treats "the format is right" and "the content is right" as two separate checks.

The last line of the output is a separate check: a conversation with only a user message "Hi" came out with a system turn the caller never wrote ("You are Qwen, created by Alibaba Cloud. You are a helpful assistant."). That default is part of this model's template, so it is part of every prompt sent through it.

One run, greedy, one prompt (for the instruct model "greedy" means `do_sample=False` with the repetition penalty of 1.1 that its `generation_config.json` ships and that was not changed; the base model ships none; Lesson 04 measures how much such a default can move a score): this shows the kinds of behaviour, it does not measure how often each happens. Lesson 02 is where measured rates over many prompts start.

### Step 2: a prompt moves probabilities, it does not run rules

The next program asks the base model for the probability of the next token after several prompts and prints the top four.

```python
import torch
from transformers import AutoTokenizer, AutoModelForCausalLM
torch.set_grad_enabled(False)
tok = AutoTokenizer.from_pretrained("Qwen/Qwen2.5-0.5B"); model = AutoModelForCausalLM.from_pretrained("Qwen/Qwen2.5-0.5B", dtype=torch.float32).eval()

def top(prompt, k=4):
    x = tok(prompt, return_tensors="pt")
    p = torch.softmax(model(**x).logits[0, -1].float(), -1)       # P(next token | the whole prompt)
    v, i = p.topk(k)
    return ", ".join(f"{tok.decode([int(a)])!r} {float(b):.3f}" for a, b in zip(i, v))

for c in ("France", "Italy", "Japan"):
    print(f"Country: {c} / Capital:  ->", top(f"Country: {c}\nCapital:"))
print()
for p in ("The capital of France is", "The capital of France is not", "Q: What is the capital of France?\nA:"):
    print(f"{p!r:<45} ->", top(p))
```

**Output:**

```text
Country: France / Capital:  -> ' Paris' 0.944, ' Lyon' 0.018, ' Nice' 0.007, ' Par' 0.002
Country: Italy / Capital:  -> ' Rome' 0.750, ' Florence' 0.092, ' Milan' 0.047, ' Roma' 0.036
Country: Japan / Capital:  -> ' Tokyo' 0.858, ' Tok' 0.031, ' Kyoto' 0.028, ' Osaka' 0.012

'The capital of France is'                    -> ' Paris' 0.316, ' ______' 0.115, ' ____' 0.064, ' __' 0.055
'The capital of France is not'                -> ' Paris' 0.203, ' the' 0.070, ' located' 0.068, ' a' 0.055
'Q: What is the capital of France?\nA:'       -> ' Paris' 0.775, ' Lyon' 0.032, ' Nice' 0.032, ' The' 0.028
```

The first block shows conditioning at work: change one word in the prompt ("France", "Italy", "Japan") and the top token changes to ' Paris', ' Rome', ' Tokyo' with probabilities 0.944, 0.750 and 0.858. The probabilities are not 1.0, and Italy's second choice is ' Florence' at 0.092. That residual mass is exactly what a sampling temperature above zero would draw from.

The second block is the reason "prompting is not programming". Plain "The capital of France is" gives ' Paris' only 0.316, because the model also expects a quiz blank (' ______' 0.115). Adding the word "not" to give "The capital of France is not" does not remove Paris: it is still the top token at 0.203. A rule such as "do not say Paris" is a pattern of words that nudges probabilities, and in a prompt the nudge from a negation can be weaker than the pull of the fact. Last, the question-and-answer layout ("Q: ... A:") raises ' Paris' to 0.775 without adding any knowledge: the format told the model what kind of text comes next. Format changes probabilities, which is the whole subject of this track.

### Step 3: what is stored, and which changes break it

The program below builds a prompt of 1,135 tokens (a 70-rule policy and a short question), runs the model once, and reads the stored keys of every layer. It then changes one token (at position 0, in the middle, at the end), runs again, and counts the positions whose stored key vector differs in layers 0, 1, 12 and 23. After that it simulates the real saving: it prefills the shared part of two different requests once, then processes only the 20 different tokens on top of the stored state, compares the result with a full prefill, and times both. The model is run in 32-bit floats so the comparison is exact to rounding.

```python
import time, torch, transformers
from transformers import AutoTokenizer, AutoModelForCausalLM
torch.set_num_threads(4); torch.manual_seed(0); torch.set_grad_enabled(False)
print("torch", torch.__version__, "transformers", transformers.__version__)
name = "Qwen/Qwen2.5-0.5B"
tok = AutoTokenizer.from_pretrained(name); model = AutoModelForCausalLM.from_pretrained(name, dtype=torch.float32).eval()

# a static prefix of about 1000 tokens, then a short volatile tail
policy = " ".join(f"Rule {i}: check the invoice number before approving refund class {i % 7}." for i in range(70))
def tail(ts, q): return f"\nTime: {ts}\nQuestion: {q}\nAnswer:"
cfg = model.config
A = policy + tail("08:14:22", "duplicate charge on order 101")
ids = tok(A, return_tensors="pt")["input_ids"]
print("\nprompt tokens:", ids.shape[1])

@torch.no_grad()
def kv(input_ids):
    out = model(input_ids, use_cache=True)
    return out.past_key_values, out.logits[0, -1]

cacheA, _ = kv(ids)
layers = cacheA.layers
def keys(c, l): return c.layers[l].keys[0]          # (kv_heads, seq, head_dim)

def diff_positions(c1, c2, l, tol=1e-4):
    d = (keys(c1, l) - keys(c2, l)).abs().amax(dim=(0, 2))   # per position
    return int((d > tol).sum())

n = ids.shape[1]
def variant(pos):
    v = ids.clone(); v[0, pos] = (v[0, pos] + 1) % cfg.vocab_size; return v
print(f"{'change at position':<22}" + "".join(f"{'layer ' + str(l):>9}" for l in (0, 1, 12, 23)) + "   (positions whose key vector differs, of %d)" % n)
for pos in (0, n // 2, n - 1):
    cb, _ = kv(variant(pos))
    print(f"{pos:<22}" + "".join(f"{diff_positions(cacheA, cb, l):>9}" for l in (0, 1, 12, 23)))

# reuse: prefill the static prefix once, then only the tail, compared with a full prefill
Q = policy + tail("09:31:07", "refund for order 202")
q_ids = tok(Q, return_tensors="pt")["input_ids"]
k = 0
while k < min(n, q_ids.shape[1]) and ids[0, k] == q_ids[0, k]: k += 1
print(f"request A and request B share their first {k} of {n} / {q_ids.shape[1]} tokens")

import copy
@torch.no_grad()
def full(x): return model(x, use_cache=True)
@torch.no_grad()
def reuse(x, pre):
    c = copy.deepcopy(pre)
    return model(x[:, k:], past_key_values=c, use_cache=True)
pre = model(q_ids[:, :k], use_cache=True).past_key_values
o_full = full(q_ids); o_re = reuse(q_ids, pre)
print("max |logit difference| full prefill vs reused prefix:", float((o_full.logits[0, -1] - o_re.logits[0, -1]).abs().max()))
print("same next token:", int(o_full.logits[0, -1].argmax()) == int(o_re.logits[0, -1].argmax()), repr(tok.decode([int(o_full.logits[0, -1].argmax())])))
def med(f, r=5):
    ts = []
    for _ in range(r):
        t = time.perf_counter(); f(); ts.append(time.perf_counter() - t)
    return sorted(ts)[r // 2]
tf = med(lambda: full(q_ids)); tr = med(lambda: reuse(q_ids, pre))
print(f"prefill of {q_ids.shape[1]} tokens: {tf * 1000:.0f} ms; only the last {q_ids.shape[1] - k} tokens on a cached prefix: {tr * 1000:.0f} ms (median of 5, this CPU, one run)")

# KV bytes per token, from the config and from the real cache
hd = cfg.hidden_size // cfg.num_attention_heads
calc = 2 * cfg.num_hidden_layers * cfg.num_key_value_heads * hd * 4
real = sum(l.keys.numel() + l.values.numel() for l in cacheA.layers) * 4 / n
print(f"KV bytes per token, float32: formula {calc}, measured from the cache {real:.0f}; in bf16 it is {calc // 2}")
```

**Output:**

```text
torch 2.16.0+cpu transformers 5.27.1

prompt tokens: 1135
change at position      layer 0  layer 1 layer 12 layer 23   (positions whose key vector differs, of 1135)
0                             1     1135     1135     1135
567                           1      568      568      568
1134                          1        1        1        1
request A and request B share their first 1114 of 1135 / 1134 tokens
max |logit difference| full prefill vs reused prefix: 1.5735626220703125e-05
same next token: True ' '
prefill of 1134 tokens: 6603 ms; only the last 20 tokens on a cached prefix: 644 ms (median of 5, this CPU, one run)
KV bytes per token, float32: formula 24576, measured from the cache 24576; in bf16 it is 12288
```

How to read the table. A change at position 0 changed the stored key vector of all 1,135 positions in layers 1, 12 and 23. A change in the middle (position 567) changed 568 positions, which is the changed token and every token after it (1,135 - 567). A change at the last position changed exactly one. This is the causal mask doing its job: position $j$ only looks at positions up to $j$, so a change at $p$ can only affect positions $p$ and later, and it does affect all of them from layer 1 on.

Layer 0 is the instructive exception. Only one position differs there in all three rows (the changed token itself), because layer 0 sees only the raw token embeddings, and a token's embedding does not depend on the tokens before it. From layer 1 on, each position has absorbed information from earlier positions, so everything after the change is different. A later run on the same prompt with the change at position 900 gave 235 differing positions in layers 12 and 23 and 234 in layer 1 (one position's difference was below the 0.0001 threshold used), against the 235 the rule 1,135 - 900 predicts.

The second half measures the saving. Request A and request B (a different timestamp and a different question) share their first 1,114 tokens, so only the last 20 tokens of B are new. With the stored state of the shared 1,114 tokens, the next-token logits differ from a full prefill by at most 1.57e-5, and the greedy next token is the same. That is the claim that matters: reuse changes nothing about the answer. It is also not bitwise identical, which is one of several reasons that two runs of the same prompt are not guaranteed to agree to the last digit. On this CPU, one run, median of five repeats, prefill of 1,134 tokens took 6,603 ms and the 20-token tail on the stored state 644 ms, about ten times faster. Other work was running on this machine, so treat the ratio as typical, not the milliseconds. Last line: the stored state costs 24,576 bytes per token in 32-bit floats, and the program checks the formula against the actual tensors (24,576 both ways), which in 16-bit floats is 12,288 bytes.

### Step 4: size the cache from a config file

The formula for the stored state per token is $2 \times L \times n_{kv} \times d_{head} \times b$: two tensors (keys and values), $L$ layers, $n_{kv}$ key-value heads, $d_{head}$ numbers per head, $b$ bytes per number. All four sizes are in the model's `config.json`.

```python
import json
from huggingface_hub import hf_hub_download

for repo in ("Qwen/Qwen2.5-0.5B-Instruct", "NousResearch/Meta-Llama-3-8B-Instruct"):
    c = json.load(open(hf_hub_download(repo, "config.json")))
    hd = c.get("head_dim") or c["hidden_size"] // c["num_attention_heads"]
    per_tok = 2 * c["num_hidden_layers"] * c["num_key_value_heads"] * hd * 2      # K and V, bf16 = 2 bytes
    print(f"{repo}: layers {c['num_hidden_layers']}, query heads {c['num_attention_heads']}, kv heads {c['num_key_value_heads']}, head dim {hd}")
    print(f"   KV cache per token {per_tok:,} bytes = {per_tok / 1024:.0f} KiB;  8,192 tokens = {per_tok * 8192 / 2**30:.2f} GiB;  one copy of a 4,000-token prefix = {per_tok * 4000 / 2**20:.0f} MiB")
```

**Output:**

```text
Qwen/Qwen2.5-0.5B-Instruct: layers 24, query heads 14, kv heads 2, head dim 64
   KV cache per token 12,288 bytes = 12 KiB;  8,192 tokens = 0.09 GiB;  one copy of a 4,000-token prefix = 47 MiB
NousResearch/Meta-Llama-3-8B-Instruct: layers 32, query heads 32, kv heads 8, head dim 128
   KV cache per token 131,072 bytes = 128 KiB;  8,192 tokens = 1.00 GiB;  one copy of a 4,000-token prefix = 500 MiB
```

Qwen2.5-0.5B-Instruct stores 12 KiB per token and the 8-billion-parameter Llama 3 Instruct stores 128 KiB per token (32 layers, 8 key-value heads of 128 numbers each, from the config published by the NousResearch mirror). A full 8,192-token context is one GiB for the larger model per concurrent sequence, which is why a serving system cares whether the 4,000-token prefix of 50 concurrent requests exists once or 50 times: 500 MiB once, or about 24 GiB if every request keeps its own copy. Sharing one stored prefix across requests is therefore a memory saving as well as a compute saving.

---

## 6. Going Deeper

**What a provider says about prefix reuse.** The three pages below were opened on 2026-12-25; read the current versions before relying on any limit or price in them. vLLM's automatic prefix caching page says that each block's hash covers every token before it and that reuse stops at the first block that differs, which is the chained hash of Section 4. Anthropic's prompt caching page defines the cacheable prefix as `tools`, then `system`, then `messages`, in that order, and says that changes at each level invalidate that level and all subsequent levels; a change to a tool definition therefore invalidates the whole cache. OpenAI's page says cache reuse requires the entire rendered prefix to match, reports the reused amount in the usage field `cached_tokens`, bills reused tokens at a reduced rate, and adds the caveat that caching "does not guarantee that every request reuses stored KV tensors or has lower latency". Minimum prompt lengths, block sizes, lifetimes and discounts differ by provider and by model and change over time; none of them is stated as a fact in this lesson.

**What "frozen weights" does and does not mean.** The weights do not change while you prompt. The behaviour still changes, because the hidden states, which are what the next layer reads, are functions of the prompt. In Step 3 the keys of layer 1 and above moved for every token after the change even though no weight did. This is the sense in which a prompt "programs" the model: it selects a trajectory through a fixed function. It is also why in-context learning (Lesson 03) has no memory beyond the context: remove the examples and the effect is gone.

**Base, instruct and reasoning models.** A base model is trained to continue text; an instruct model is further trained on chat-formatted examples with a template, and to answer after the assistant marker. Step 1 showed the practical difference. Models trained to produce a long reasoning trace before the answer exist too; this lesson does not run one, so it makes no claim about how they treat prompts. Lesson 04 covers prompting for step-by-step reasoning on models that can be run here.

**Why determinism is not a prompting guarantee.** Greedy decoding picks the largest probability, so the same prompt on the same weights usually repeats. It does not repeat if the template, the model version, the numeric precision or the batch composition changes. Step 3 showed a difference of 1.57e-5 in logits between two mathematically equal ways to compute the same thing; when two candidate tokens are that close, the argmax can flip. Treat any single output as one draw from a distribution, and see Lesson 05 for what to do about it.

**The template is part of the prompt.** The last lines of Step 1's output show that Qwen's template writes a default system prompt when you give none, so a prompt you thought was "just a user message" is not. Print the rendered string whenever behaviour is surprising. A missing generation prompt, a duplicated start-of-text token, or a template from another model version all show up in that one line.

**Where the numbers in this lesson came from.** Probabilities and generations are single runs of one small model (Qwen2.5-0.5B, with the instruct version for chat), on this machine, 2026-12-26. They illustrate mechanism, not the quality of any model you will call over an API.

---

## 7. Hands-On Lab: Reuse, Template, Probabilities

**Goal.** By the end you will have changed a prefix cache simulation and predicted its result, printed a template of your own, and watched a prompt shift probabilities. Steps 1 and 2 are standard-library Python (Run button); steps 3 and 4 need `torch` and `transformers`.

### Step 1: reuse by position

Run the program of Section 4 and read the position table. Then change `BLOCK = 16` to `BLOCK = 8` and, before running, write down how many tokens the second request reuses for changes at positions 15, 47 and 95.

### Change one thing and predict

With 8-token blocks, **predict** the reused tokens for a change at position 15, 47 and 95 (the prompt has 96 tokens).

<details>
<summary>Answer</summary>

The rule is $\lfloor p / B \rfloor \times B$ tokens. With $B = 8$: position 15 keeps 1 block, 8 tokens; position 47 keeps 5 blocks, 40 tokens; position 95 keeps 11 blocks, 88 tokens. The smaller block loses less when the change is near the end of the cacheable region, which is why systems with small blocks reuse more of a prompt. The cost is more hashes to store and look up.
</details>

### Step 2: the cost formula

Edit `l00_cost` so the policy is 8,000 tokens and the user part 300. Find the lowest reuse rate at which the 8,000-token prompt (with a 0.1 multiplier) costs no more than a 2,000-token prompt with no reuse and the same 300-token tail. Write the inequality first.

### Step 3: your own template

Render a `messages` array of your own (a system prompt of one sentence, two user turns and one assistant turn) with Qwen's template and count the tokens of the control markers. What does the template add that you did not write?

### Step 4: probabilities

Take the program of Step 2 in Section 5 and add three prompts of your own: one with a negation, one with an instruction placed before the question and one with the question placed first. Record the top-1 probability of each and say which direction each change moved it.

### Stretch

Make the KV program time the reuse for a 3,000-token prefix and a 200-token tail on your machine. Is the saving still about tenfold? What happens to the saving if the tail is 1,000 tokens? No solution is given.

### What you should have noticed

Position, not content, decides whether a prefix is reusable. The template adds tokens you never wrote and they are part of the prompt. A prompt changes probabilities by amounts you can read off, and none of those amounts is a guarantee.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report; each is a failure mode that follows from the mechanism above.

<details>
<summary><b>Checkpoint 1: The input bill went up after a harmless-looking prompt change.</b></summary>

**Situation.** Quality is unchanged, but the reused-token count in the usage data dropped to zero after a deployment that added a line to the system prompt.

**Question.** What do you check first?

**Answer.** Diff the first 100 to 1,000 tokens of the rendered request (system prompt, tool definitions, then messages) between two requests that should share a prefix. Look for a timestamp, a request id, a user name, or a list that is serialised in a different order each time. The check that makes this routine: render two requests that differ only in per-request fields, find the first differing token, and fail the build if it is inside the static region. In the provider's usage fields the signal is a reused-token count (`cached_tokens` for OpenAI, the cache read count for Anthropic) that stays near zero while the prompt length is above the minimum that provider documents. A **pass** is a first-difference position at the start of the dynamic part; a **fail** is a position inside the static part.
</details>

<details>
<summary><b>Checkpoint 2: Tool definitions or JSON keys come out in a different order.</b></summary>

**Situation.** The same tool list is built from a dictionary or a set, and its serialised order depends on how it was assembled, so two requests with identical content have different prefixes.

**Question.** How do you show it, and what is the fix?

**Answer.** Hash the serialised prefix for two builds of the same content. The program below does it with two dictionaries that are equal in Python but were built in a different order.

```python
import hashlib, json

tool_a = {"name": "lookup_order", "description": "Find an order", "parameters": {"order_id": "string", "region": "string"}}
tool_b = {"parameters": {"region": "string", "order_id": "string"}, "description": "Find an order", "name": "lookup_order"}   # same content, other insertion order

def h(s): return hashlib.sha256(s.encode()).hexdigest()[:10]
print("same data:", tool_a == tool_b)
print("json.dumps as is  :", h(json.dumps(tool_a)), h(json.dumps(tool_b)), "-> prompts differ" if json.dumps(tool_a) != json.dumps(tool_b) else "-> prompts equal")
print("sort_keys=True    :", h(json.dumps(tool_a, sort_keys=True)), h(json.dumps(tool_b, sort_keys=True)), "-> prompts differ" if json.dumps(tool_a, sort_keys=True) != json.dumps(tool_b, sort_keys=True) else "-> prompts equal")
```

**Output:**

```text
same data: True
json.dumps as is  : 6f856ed596 4f94c7d94d -> prompts differ
sort_keys=True    : 4c6416738e 4c6416738e -> prompts equal
```

`tool_a == tool_b` is true, yet `json.dumps` gives different strings and different hashes, so a prefix cache would treat them as different prompts. With `sort_keys=True` both give the same string. The fix is to serialise deterministically (sorted keys, fixed list order, no sets) and to test it with a unit test that builds the same tools two ways and compares the strings. A **pass** is equal strings from different construction orders; a **fail** is any difference.
</details>

<details>
<summary><b>Checkpoint 3: The chat model rambles or asks questions when called through a raw completion path.</b></summary>

**Situation.** A prompt that works in a chat window returns continuation-style text, invented context or questions when you send it through a self-hosted server or a completion endpoint.

**Question.** What do you check?

**Answer.** Print the exact string the model receives. For a chat model it must contain the model's role markers and end with the open assistant turn (for Qwen, `<|im_start|>assistant\n`). Step 1 of Section 5 is the reproduction: the instruct model fed the same instruction as raw text produced "What is happening? What can I do?" and an apology, and with the template produced an answer. A **pass** is a rendered string with the expected markers and a generation prompt at the end; a **fail** is a bare instruction string, a template from another model family, or a stop token that is not the model's end-of-turn marker. Also check the content separately: in Step 1 the correct format still carried a wrong duration, so compare numbers in the answer against the input.
</details>

---

## Key takeaways

- **What does an API do with my messages before the model sees them?** A chat template flattens the roles into one string with control tokens, which is tokenised into one list of ids; for Qwen2.5-0.5B-Instruct a system and a user message of a few words became 25 tokens ending with an open assistant turn.
- **Does a prompt change the model?** No. The weights are fixed (the GPT-3 paper applies the model "without any gradient updates or fine-tuning"); the prompt changes the hidden states and so the next-token probabilities.
- **Can a prompt guarantee a rule?** No: it shifts probabilities. "The capital of France is not" still gave ' Paris' 0.203 as the top token, and a Q and A layout raised it from 0.316 to 0.775 without adding facts.
- **Why does the same instruction behave differently as raw text and inside the template?** The instruct model was tuned on chat-formatted text: as raw text it invented context and asked questions, and in the template it answered (while still changing "40 minutes" into "approximately four hours").
- **What is the KV cache?** The key and value vectors every layer computes for every token; a later request that starts with the same tokens can reuse them, and with 1,114 of 1,134 tokens shared the 20-token tail took 644 ms against 6,603 ms for a full prefill, with logits equal to within 1.6e-5.
- **Why does the position of a change matter?** A change at position p alters the stored state of every token from p onward (1,135 of 1,135 for position 0, 568 for position 567, 1 for position 1,134), so reuse is the number of whole blocks before the first difference.
- **What does reuse do to the bill?** prefix tokens times ((1 - h) + h times alpha), plus tail tokens: at a made-up 0.1 multiplier, the same request is 4,200.0 billing-equivalent tokens with no reuse and 780.0 with 95% reuse of the 4,000-token prefix.
- **How much memory does the stored state take?** 2 x layers x kv heads x head dim x bytes per number: 12,288 for Qwen2.5-0.5B and 131,072 for Llama 3 8B in 16-bit numbers, read from `config.json`.

## Glossary: terms in one line

- **prompt**: the full list of tokens the model reads before producing the next token, not just your latest message.
- **chat template**: the text recipe that turns a messages array into one string with role markers.
- **control token**: a special token such as `<|im_start|>` that marks structure and is not ordinary text.
- **prefill**: reading all prompt tokens in parallel to build the stored state and the first next-token distribution.
- **decode**: producing one token per step, each step reading the stored state.
- **KV cache**: the stored key and value vectors for every layer and every token already processed.
- **prefix caching**: reusing the stored state of an identical beginning across requests.
- **greedy decoding**: always choosing the most probable next token.
- **in-context conditioning**: changing the output by changing the input tokens while the weights stay fixed.

---

## Further Reading & Sources

Opened for this lesson (dates are when they were read).

- [Language Models are Few-Shot Learners (Brown et al., 2020)](https://arxiv.org/abs/2005.14165) - the abstract's statement that GPT-3 "is applied without any gradient updates or fine-tuning" (2026-12-25).
- [Qwen2.5-0.5B-Instruct model card](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct) - 24 layers, 14 query heads and 2 key-value heads, context length, Apache-2.0 (2026-12-25).
- [vLLM: Automatic Prefix Caching](https://docs.vllm.ai/en/latest/features/automatic_prefix_caching.html) - chained block hashes and reuse up to the first differing block (2026-12-25).
- [Anthropic: Prompt caching](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) - cache prefix order (tools, system, messages) and what invalidates it (2026-12-25; only the first part of the page was read).
- [OpenAI: Prompt caching](https://developers.openai.com/api/docs/guides/prompt-caching) - whole-prefix matching, the `cached_tokens` usage field, the caveat on latency (2026-12-25).
- Model files used: [Qwen/Qwen2.5-0.5B](https://huggingface.co/Qwen/Qwen2.5-0.5B), [Qwen/Qwen2.5-0.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct) and the `config.json` of [NousResearch/Meta-Llama-3-8B-Instruct](https://huggingface.co/NousResearch/Meta-Llama-3-8B-Instruct) (a mirror of Meta's Llama 3 8B Instruct).

---

## Next

Continue to **[01-anatomy-of-a-good-prompt](../01-anatomy-of-a-good-prompt/README.md)** to take apart a prompt into the parts that change behaviour, and to measure which of them matter.
