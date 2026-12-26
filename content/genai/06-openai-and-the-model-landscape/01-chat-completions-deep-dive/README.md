# Chat Completions Deep Dive

> **Difficulty**: Intermediate | **Estimated Time**: 70m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Chat Completions:**
> **The client owns the conversation, and every parameter is a lever on one of four things: what the model sees, how long it may write, how it picks each token, and when it must stop.** The model remembers nothing between requests, so each turn resends the whole history and the input bill grows with every turn. A 200 response still needs three checks before you trust it: `finish_reason`, a null `content`, and `usage`.

---

After this lesson you can read a chat completions request one field at a time and say what each field changes, compute what a conversation costs when the history is resent every turn, trim the history to a budget without cutting the system message, explain why `temperature` and `top_p` interact (with real GPT-2 probabilities as the evidence), apply the documented frequency and presence penalty formula by hand, and predict what `stop`, `max_completion_tokens` and `n` do to a response. As in Lesson 00, **no key and no paid call are used**: provider behaviour comes from the official reference pages opened on 2026-12-26, and every response shown is from a local stand-in that follows the documented shape. The stand-in's replies are canned text, not model output. The probability numbers in Section 4 are different: they are real next-token probabilities of GPT-2 (124M parameters), captured on this machine.

## 1. The question this lesson answers

Lesson 00 sent one message and read one answer. A real application sends many turns, wants shorter or longer or more varied answers, needs the output to stop at the right place, and has a bill. Which request fields control each of those, which two of them silently fight each other, and what must the client keep, trim or check so that the tenth turn behaves like the first?

---

## 2. Visual Mental Models: The Request, the History Loop, and the Path to a Token

### The request as four groups of levers

```mermaid
flowchart TD
    M["messages<br/>roles and the whole history"] --> L["limits and stopping<br/>max_completion_tokens, stop, n"]
    L --> S["sampling<br/>temperature or top_p, penalties, seed"]
    S --> R["response<br/>choices, finish_reason, usage"]
```

The first group is state, the second is size, the third is randomness, and the fourth is what you must read back. Almost every production bug with this endpoint is a mistake in one group that looks like a mistake in another: a truncated answer (limits) that is blamed on the model, a "random" failure (sampling) that is really a history that was trimmed (messages), a bill that grew (messages) that is blamed on longer answers (limits).

### The history loop

```mermaid
flowchart TD
    A["The user sends turn k"] --> B["Append it to the stored history"]
    B -- "system message plus ALL stored messages" --> C["POST /v1/chat/completions"]
    C -- "choices[0].message" --> D["Append the assistant reply to the history"]
    D -- "wait for the next turn" --> A
```

The loop lives in your code. The provider's API reference lists the message roles as `developer`, `system`, `user`, `assistant` and `tool` (plus a deprecated `function`), and notes that `developer` replaces `system` on current reasoning models. The text-generation guide opened for this lesson describes `developer` messages as instructions from the developer that are prioritised ahead of user messages, and it recommends the newer Responses API over Chat Completions for new text-generation apps; Lesson 02 is about that API, which can hold the history on the server. In this lesson the history is yours.

### From scores to one token

```mermaid
flowchart TD
    Z["The model's raw score for every token"] -- "penalties and logit_bias add to the scores" --> A["Adjusted scores"]
    A -- "divide by temperature, then softmax" --> P["Probabilities"]
    P -- "top_p keeps the smallest set that reaches p" --> K["Candidate tokens"]
    K -- "draw one at random, reproducible with a seed" --> T["The next token"]
```

This is one common order of operations, and it is the order used by the open-source Hugging Face `generate` code (in `transformers` 5.27.1, `utils.py` builds the repetition penalty first and then the temperature, top-k and top-p processors in that sequence). **The provider's pages opened for this lesson do not state the order its own service uses**, so treat the picture as a way to reason about the levers and not as a description of the hosted system. What the documentation does say is precise enough for the next sections: the penalties "work by directly modifying the raw token scores (un-normalized log-probabilities) with an additive contribution", `temperature` is a sampling temperature "between 0 and 2", and `top_p` is "an alternative to sampling with temperature, called nucleus sampling".

### The four stop signals

| `finish_reason` | What the reference says | What the client does |
| :--- | :--- | :--- |
| `stop` | The model hit a natural stop point or a provided stop sequence | The answer is complete. Still check for a null `content` |
| `length` | The maximum number of tokens specified in the request was reached | The answer is cut. Do not parse it or show it as final |
| `content_filter` | Content was omitted due to a flag from the content filters | Show a safe message and log the request id |
| `tool_calls` | The model called a tool | Run the tool and send the result back (Lesson 06) |

---

## 3. Worked Example: Six Turns, a Budget, and a Cut-Off Invoice

> [!NOTE]
> **A constructed scenario, not a real incident.** The conversation, the system message and the invoice are made up. Token counts in this section are a toy (one whitespace-separated word is one token) so they can be checked by eye; Section 5 repeats the count with a real tokenizer. The context limits are small invented numbers chosen so that trimming is visible, not the limit of any model.

**Setup.** A support assistant has a 16-word system message and talks to a customer for six turns about a parcel. At every turn the client sends the system message plus every earlier message plus the new user message. The program records how many tokens each request carries and the running total. It then trims the history to three invented context limits, reserving 20 tokens for the answer, and finally shows what `max_completion_tokens` and `stop` do to a response, including what happens when the cut-off text is JSON.

```python
import json

def toy_tokens(text):                 # one whitespace-separated word = one token (a toy; Section 5 uses a real tokenizer)
    return len(text.split())

SYSTEM = "You are a concise support assistant for an online shop. Answer in at most two sentences."
TURNS = [  # CONSTRUCTED conversation: (user message, assistant reply)
    ("My order number is 4492 and it has not arrived yet.", "Thanks. I can see order 4492 shipped six days ago."),
    ("Where is the parcel right now?", "It is at the local depot and is out for delivery today."),
    ("Can I change the delivery address?", "Not once a parcel is out for delivery, but you can collect it from the depot."),
    ("Where is the depot?", "The depot is at 14 Mill Road, open from eight in the morning until six."),
    ("Do I need to bring anything?", "Bring a photo ID and the order number 4492."),
    ("Great, thank you.", "You are welcome."),
]

# 1. The stateless rule: turn k sends the system message and ALL earlier turns plus the new user message.
history, billed = [], 0
print(f"{'turn':>4} {'sent now':>9} {'new text':>9} {'billed so far':>14}")
for k, (user, reply) in enumerate(TURNS, 1):
    sent = toy_tokens(SYSTEM) + sum(toy_tokens(m) for m in history) + toy_tokens(user)
    new = toy_tokens(user) + toy_tokens(reply)
    billed += sent
    print(f"{k:>4} {sent:>9} {new:>9} {billed:>14}")
    history += [user, reply]
print("tokens of text actually written in the conversation:",
      toy_tokens(SYSTEM) + sum(toy_tokens(u) + toy_tokens(r) for u, r in TURNS))

# 2. A context budget: keep the system message and as many of the NEWEST messages as fit.
def trim(system, messages, context_limit, reserve_for_answer):
    budget = context_limit - reserve_for_answer - toy_tokens(system)
    kept, used = [], 0
    for m in reversed(messages):
        if used + toy_tokens(m) > budget:
            break
        kept.append(m); used += toy_tokens(m)
    return list(reversed(kept))
msgs = [x for pair in TURNS for x in pair]
for limit in (200, 90, 60):
    kept = trim(SYSTEM, msgs, limit, reserve_for_answer=20)
    print(f"context limit {limit:>3}, 20 reserved for the answer: keeps the newest {len(kept):>2} of {len(msgs)} messages;"
          f" oldest kept: {kept[0][:34]!r}" if kept else f"context limit {limit}: nothing fits")

# 3. Stopping: what the three finish reasons do to a text (the rules from the API reference)
def generate(text, max_completion_tokens=None, stop=None):
    finish = "stop"
    if stop:
        for s in stop[:4]:                                  # up to 4 stop sequences; the returned text does not contain them
            if s in text:
                text, finish = text.split(s)[0], "stop"
    words = text.split()
    if max_completion_tokens is not None and len(words) > max_completion_tokens:
        text, finish = " ".join(words[:max_completion_tokens]), "length"
    return text, finish

invoice = '{"invoice_id": 9921, "tax": {"vat": 12.0, "region": "EU"}, "total": 112.0}'
spaced = invoice.replace(", ", " , ").replace(": ", " : ").replace("{", "{ ").replace("}", " }")   # toy tokens = words
for cap in (None, 8):
    text, finish = generate(spaced, max_completion_tokens=cap)
    compact = text.replace(" , ", ", ").replace(" : ", ": ").replace("{ ", "{").replace(" }", "}")
    try:
        json.loads(compact); verdict = "parses"
    except json.JSONDecodeError as e:
        verdict = f"JSONDecodeError: {e}"
    print(f"cap={cap}: finish_reason={finish!r}, text={compact!r}\n        -> {verdict}")
text, finish = generate("Answer: 42\nUser: and then?", stop=["\nUser:"])
print(f"stop sequence: text={text!r}, finish_reason={finish!r}")
```

**Output:**

```text
turn  sent now  new text  billed so far
   1        27        21             27
   2        43        18             70
   3        61        22            131
   4        81        19            212
   5       102        15            314
   6       114         6            428
tokens of text actually written in the conversation: 117
context limit 200, 20 reserved for the answer: keeps the newest 12 of 12 messages; oldest kept: 'My order number is 4492 and it has'
context limit  90, 20 reserved for the answer: keeps the newest  6 of 12 messages; oldest kept: 'Where is the depot?'
context limit  60, 20 reserved for the answer: keeps the newest  4 of 12 messages; oldest kept: 'Do I need to bring anything?'
cap=None: finish_reason='stop', text='{"invoice_id": 9921, "tax": {"vat": 12.0, "region": "EU"}, "total": 112.0}'
        -> parses
cap=8: finish_reason='length', text='{"invoice_id": 9921, "tax": {'
        -> JSONDecodeError: Expecting property name enclosed in double quotes: line 1 column 30 (char 29)
stop sequence: text='Answer: 42', finish_reason='stop'
```

**Reading the ledger.** The conversation contains 117 tokens of text in total (the 16-word system message plus six user messages and six replies). The client was billed for 428 input tokens across the six calls, 3.7 times as many, because turn 6 alone sent 114 tokens to deliver a 3-word message ("Great, thank you."). The per-call payload grows from 27 to 114 tokens, and what is billed in total grows faster than the number of turns. If every turn adds about the same amount of new text, the payload at turn $k$ is about $s + k\,a$ for a system message of $s$ tokens and $a$ new tokens per turn, so the total over $n$ turns is about $n\,s + a\,n(n+1)/2$: **quadratic in the number of turns**. That is the cost of a stateless API, and it is the reason Lesson 02's server-side state, prompt caching and history trimming exist.

**Reading the trim.** With a limit of 200 nothing is dropped. At a limit of 90 the budget for history is $90 - 20 - 16 = 54$ tokens, and walking from the newest message backwards the program keeps six messages (40 tokens) because the next one, a 16-token reply, would take the total to 56. At 60 the budget is 24 and four messages fit. Two properties of this policy matter. First, the system message is never trimmed: it is subtracted from the budget before any history is counted. Second, trimming is silent: at a limit of 60 the customer's first message with the order number is gone, and the model can only answer correctly because the assistant itself repeated "order number 4492" in a later reply. A fact that was said once and never repeated disappears from a trimmed history without any error.

**Reading the stops.** `generate` applies the two stopping rules the reference describes. With no cap the invoice text parses. With a cap of 8 tokens the text is `{"invoice_id": 9921, "tax": {`, the finish reason is `length`, and `json.loads` raises `JSONDecodeError: Expecting property name enclosed in double quotes: line 1 column 30 (char 29)`. That error message is a real Python message from this run. A worker that parses the content without reading the finish reason will crash on exactly those responses, and will do so only when an answer happens to be long. The last line shows `stop`: the text is cut before the first occurrence of the stop sequence, and the sequence itself is not in the result (the reference says "The returned text will not contain the stop sequence"), and the finish reason is `stop`.

---

## 4. Runnable Python Example: What Temperature, top_p, Penalties and Seeds Do to Real Probabilities

The ledger above was about bytes and bills. This program is about the third lever group, sampling, and it uses **real numbers**: the next-token probabilities of GPT-2 (124M) after the prompt "I would like a cup of", captured on this machine on 2026-12-26 with `torch` 2.16.0 (CPU) and `transformers` 5.27.1 (Section 5, step 1 shows the capture). The program embeds the 40 largest logits and, for six temperatures, the exact log of the sum over all 50,257 tokens, so every probability printed for the 40 listed tokens is exact and the mass of the other 50,217 tokens is exact too (it is whatever is left over).

The program is standard-library Python, so the Run button works. It prints the probabilities at six temperatures, how many tokens `top_p` needs at several temperatures, the effect of the documented penalty formula on three tokens, and seeded draws from a sampler of its own. That last part is **our** sampler, not the provider's: the API's `seed` is a best-effort beta feature, which this program does not model.

```python
import math, random

# Real data: GPT-2 (124M) logits for the next token after "I would like a cup of", captured on this machine
# (torch 2.16.0+cpu, transformers 5.27.1, 2026-12-26). Only the 40 largest logits are kept, plus the exact
# log-partition function over all 50,257 tokens for each temperature, so the probabilities below are exact.
TOP = [(' coffee', -79.52), (' tea', -79.822), (' water', -83.066), (' jo', -83.372), (' hot', -83.444),
       (' this', -83.525), (' milk', -83.707), (' chocolate', -83.863), (' my', -83.909), (' the', -84.166),
       (' espresso', -84.194), (' cocoa', -84.379), (' ice', -84.414), (' warm', -84.437), (' wine', -84.44),
       (' cold', -84.555), (' Tea', -84.617), (' soup', -84.717), (' white', -84.727), (' honey', -84.819),
       (' black', -84.878), (' te', -84.88), (' vanilla', -84.887), (' sugar', -85.016), (' Coffee', -85.021),
       (' ch', -85.095), (' your', -85.103), (' beer', -85.109), (' o', -85.119), (' apple', -85.202),
       (' champagne', -85.279), (' strawberry', -85.297), (' red', -85.307), (' it', -85.431), (' blue', -85.435),
       (' lemon', -85.524), (' fresh', -85.527), (' k', -85.54), (' our', -85.576), (' orange', -85.582)]
LOGZ = {0.2: -397.4001, 0.5: -158.6016, 0.7: -113.0696, 1.0: -78.6674, 1.5: -50.6254, 2.0: -35.7891}

def probs(T):
    """Exact probabilities of the 40 listed tokens at temperature T, and the mass of all other tokens."""
    p = [math.exp(z / T - LOGZ[T]) for _, z in TOP]
    return p, 1.0 - sum(p)

def nucleus(p, top_p):
    """Smallest set of top tokens whose probability reaches top_p (None if the 40 listed are not enough)."""
    total = 0.0
    for k, x in enumerate(p, 1):
        total += x
        if total >= top_p:
            return k
    return None

print(f"{'T':>4} {'P(coffee)':>10} {'P(tea)':>8} {'P(water)':>9} {'other 37 listed':>16} {'unlisted':>9}")
for T in (0.2, 0.5, 0.7, 1.0, 1.5, 2.0):
    p, tail = probs(T)
    print(f"{T:>4} {p[0]:>10.3f} {p[1]:>8.3f} {p[2]:>9.3f} {sum(p[3:]):>16.3f} {tail:>9.3f}")

print("\nnucleus size (tokens needed to reach top_p) by temperature:")
for top_p in (0.5, 0.8, 0.9):
    row = []
    for T in (0.5, 0.7, 1.0, 1.5):
        k = nucleus(probs(T)[0], top_p)
        row.append(f"T={T}: {k if k else '>40'}")
    print(f"  top_p={top_p}: " + "   ".join(row))

# Penalties: mu[j] = mu[j] - c[j]*alpha_frequency - float(c[j] > 0)*alpha_presence   (formula from the OpenAI guide)
counts = {' tea': 2, ' coffee': 1}          # CONSTRUCTED: pretend these were already sampled earlier in the text
def penalised(alpha_f, alpha_p):
    """Probabilities at T = 1 after the penalties. Only 'tea' and 'coffee' were seen before, so only their
    scores change, and the sum over the vocabulary changes only through those two terms."""
    z = dict(TOP)
    new_z = {w: z[w] - c * alpha_f - float(c > 0) * alpha_p for w, c in counts.items()}
    total = math.exp(LOGZ[1.0]) - sum(math.exp(z[w]) for w in counts) + sum(math.exp(v) for v in new_z.values())
    z.update(new_z)
    return {w: math.exp(z[w]) / total for w in (' coffee', ' tea', ' water')}
for af, ap in ((0.0, 0.0), (0.5, 0.0), (0.0, 0.5), (0.5, 0.5), (2.0, 2.0)):
    q = penalised(af, ap)
    print(f"alpha_frequency={af}, alpha_presence={ap}: coffee {q[' coffee']:.3f}  tea {q[' tea']:.3f}  water {q[' water']:.3f}")

# Seeds: our own sampler. The same seed gives the same draws, a different seed gives different ones.
def draw(seed, T, n=8):
    rng = random.Random(seed)
    p, tail = probs(T)
    words = [w for w, _ in TOP] + ['<unlisted>']
    return [rng.choices(words, weights=p + [tail])[0].strip() for _ in range(n)]
print("\nseed 7, T=1.0:", draw(7, 1.0))
print("seed 7, T=1.0:", draw(7, 1.0))
print("seed 8, T=1.0:", draw(8, 1.0))
print("seed 7, T=0.2:", draw(7, 0.2))
```

**Output:**

```text
   T  P(coffee)   P(tea)  P(water)  other 37 listed  unlisted
 0.2      0.819    0.181     0.000            0.000     0.000
 0.5      0.645    0.353     0.001            0.002     0.000
 0.7      0.588    0.382     0.004            0.019     0.006
 1.0      0.426    0.315     0.012            0.104     0.142
 1.5      0.092    0.075     0.009            0.114     0.711
 2.0      0.019    0.016     0.003            0.054     0.908

nucleus size (tokens needed to reach top_p) by temperature:
  top_p=0.5: T=0.5: 1   T=0.7: 1   T=1.0: 2   T=1.5: >40
  top_p=0.8: T=0.5: 2   T=0.7: 2   T=1.0: 10   T=1.5: >40
  top_p=0.9: T=0.5: 2   T=0.7: 2   T=1.0: >40   T=1.5: >40
alpha_frequency=0.0, alpha_presence=0.0: coffee 0.426  tea 0.315  water 0.012
alpha_frequency=0.5, alpha_presence=0.0: coffee 0.408  tea 0.183  water 0.019
alpha_frequency=0.0, alpha_presence=0.5: coffee 0.365  tea 0.270  water 0.017
alpha_frequency=0.5, alpha_presence=0.5: coffee 0.323  tea 0.145  water 0.025
alpha_frequency=2.0, alpha_presence=2.0: coffee 0.029  tea 0.003  water 0.046

seed 7, T=1.0: ['coffee', 'coffee', 'tea', 'coffee', 'tea', 'coffee', 'coffee', 'tea']
seed 7, T=1.0: ['coffee', 'coffee', 'tea', 'coffee', 'tea', 'coffee', 'coffee', 'tea']
seed 8, T=1.0: ['coffee', '<unlisted>', 'coffee', 'tea', 'coffee', 'coffee', '<unlisted>', 'coffee']
seed 7, T=0.2: ['coffee', 'coffee', 'coffee', 'coffee', 'coffee', 'coffee', 'coffee', 'coffee']
```

**Temperature.** At $T = 1$ GPT-2 gives " coffee" a probability of 0.426 and " tea" 0.315, and 0.142 of the mass sits on tokens outside the 40 listed (a long tail of rare continuations). Dividing the scores by a smaller $T$ concentrates the mass: at $T = 0.5$ " coffee" has 0.645 and the unlisted tail is below 0.001, and at $T = 0.2$ the two leading tokens hold essentially everything (0.819 and 0.181). Raising $T$ does the opposite: at $T = 1.5$ the two favourites are down to 0.092 and 0.075 and the unlisted tail holds 0.711, and at $T = 2$ it holds 0.908. That is what "more random" means for a model: the probability moves from the plausible tokens to the long tail, which is where nonsense lives. The reference's range for `temperature` is 0 to 2, and the endpoints are not equally safe: 0 is nearly deterministic, and 2 spends most of its mass on tokens the model considers unlikely.

**top_p.** The nucleus is the smallest set of top tokens whose probabilities add up to `top_p`, and the table shows that its size is not a property of `top_p` alone. At $T = 1$, `top_p = 0.5` keeps 2 tokens and 0.8 keeps 10; at $T = 0.7$ the same 0.8 keeps only 2; at $T = 1.5$ even the 40 listed tokens are not enough for 0.5 (the program prints `>40`). So the two settings are not independent knobs: one changes the shape of the distribution and the other cuts it. This is the evidence behind the advice that the reference gives for both parameters, in nearly the same words: "We generally recommend altering this or `top_p` but not both" (for `temperature`) and the mirror sentence for `top_p`. Changing both makes a change in behaviour impossible to attribute. The program cannot say which operation the hosted service applies first, only that in the order of the diagram the nucleus depends on the temperature.

**Penalties.** The advanced-usage guide gives the formula `mu[j] = mu[j] - c[j] * alpha_frequency - float(c[j] > 0) * alpha_presence`, where `mu[j]` is the raw score of token $j$ and `c[j]` is how often that token was sampled before the current position. In the program, " tea" has been sampled twice and " coffee" once (a constructed history). With only a frequency penalty of 0.5, " coffee" loses 0.5 and " tea" loses 1.0, so tea falls from 0.315 to 0.183 while coffee falls only from 0.426 to 0.408. With only a presence penalty of 0.5, both lose the same 0.5 because both have appeared at least once: coffee 0.365, tea 0.270. The guide suggests coefficients "around 0.1 to 1" to reduce repetition somewhat, and says up to 2 can strongly suppress repetition but may noticeably degrade quality. The last row shows why: with both at 2.0, " coffee" and " tea" drop to 0.029 and 0.003, the best listed token is now " water" at 0.046, and almost all of the mass is on tokens that were not penalised. A penalty does not know which repeated word is a repeated mistake and which is the answer the user asked for.

**Seeds.** The two seed 7 lines are identical and the seed 8 line is not: a seeded random generator reproduces its own draws. The provider's `seed` parameter is described as a beta feature with "a best effort to sample deterministically", and the response's `system_fingerprint` is documented as representing "the backend configuration that the model runs with", so that a change in it can explain a change in output. The last line is not proof of anything: 8 draws at $T = 0.2$ happened to be all "coffee", which has a probability of $0.819^8 \approx 0.20$.

---

## 5. Practical CLI Workflows: Capture Real Probabilities, Read the Request the SDK Builds

These ran on this machine on 2026-12-26. Step 1 used a virtual environment with `torch` 2.16.0 (CPU build) and `transformers` 5.27.1; steps 2 to 4 used another with `openai` 3.76.1 and `tiktoken` 0.14.0 and Python 3.12.14, with the stand-in server of Lesson 00 extended as shown. The stand-in follows the documented parameters, and its replies are canned text.

### Step 1: capture the logits behind Section 4

```python
import json, math, torch, transformers
from transformers import AutoTokenizer, AutoModelForCausalLM
tok = AutoTokenizer.from_pretrained("gpt2"); model = AutoModelForCausalLM.from_pretrained("gpt2").eval()
prompt = "I would like a cup of"
ids = tok(prompt, return_tensors="pt")
with torch.no_grad():
    z = model(**ids).logits[0, -1].double()           # one score per token of the 50,257-token vocabulary
top = torch.topk(z, 40)
TEMPS = [0.2, 0.5, 0.7, 1.0, 1.5, 2.0]
logz = {str(T): round(torch.logsumexp(z / T, 0).item(), 4) for T in TEMPS}   # log of the sum over ALL tokens
print("# torch", torch.__version__, "transformers", transformers.__version__, "| vocab", z.shape[0])
print("TOP40 =", [(tok.decode([i]), round(v, 3)) for v, i in zip(top.values.tolist(), top.indices.tolist())][:6], "...")
print("LOGZ =", logz)
```

**Output:**

```text
# torch 2.16.0+cpu transformers 5.27.1 | vocab 50257
TOP40 = [(' coffee', -79.52), (' tea', -79.822), (' water', -83.066), (' jo', -83.372), (' hot', -83.444), (' this', -83.525)] ...
LOGZ = {'0.2': -397.4001, '0.5': -158.6016, '0.7': -113.0696, '1.0': -78.6674, '1.5': -50.6254, '2.0': -35.7891}
```

The raw scores (logits) of GPT-2 are large negative numbers, about -80 here. Only differences matter, because softmax ignores a common shift, so a probability is `exp(score / T - logZ(T))`. The `logZ` row is the exact normaliser for each temperature, which is how Section 4 knows the unlisted tail mass without storing 50,257 numbers. The figure that matters: at $T = 1$ the 40 listed tokens carry 0.858 of the probability and the other 50,217 tokens carry 0.142. (The listing is cut to six tokens above; the full forty are in the Section 4 program.) The logits are what a hosted API would give you back as `logprobs` if you asked: the reference says `logprobs` returns the log probability of each output token and `top_logprobs` (0 to 20) the most likely alternatives, which is the hosted version of this step.

### Step 2: the stand-in, version 2

Lesson 00's stand-in checked the key and the shape. This one also checks the parameters of this lesson, using rules taken from the reference: roles from the documented set, `temperature` between 0 and 2, `top_p` between 0 and 1, at most 4 `stop` sequences, `max_completion_tokens` as a cap, and `n` choices billed together. It also refuses `max_tokens` for any model whose name starts with `reasoning-`, which is the stand-in's way of reproducing the reference's note that reasoning models reject `max_tokens`. The error `message` strings and `code` values are the stand-in's own.

```python
"""Stand-in for POST /v1/chat/completions, version 2 (Lesson 01): it checks the parameters the lesson is about.
Every rule below is the stand-in's own implementation of what the API reference describes. It is not a model:
the reply is a fixed text that happens to contain a runaway 'User:' continuation, to make `stop` visible."""
import json

ROLES = {"developer", "system", "user", "assistant", "tool"}
REPLY = "It is out for delivery today.\n\nUser: and tomorrow?\n\nAssistant: It will have arrived."

def toy_tokens(text):
    return len(text.split())

def standin(method, path, headers, body, state):
    state["n"] = state.get("n", 0) + 1
    out = {"content-type": "application/json", "x-request-id": f"req_standin_{state['n']:04d}"}
    def error(status, message, param=None, code=None):
        return status, out, json.dumps({"error": {"message": message, "type": "invalid_request_error",
                                                  "param": param, "code": code}}).encode()
    if not {k.lower(): v for k, v in headers.items()}.get("authorization", "").startswith("Bearer "):
        return error(401, "Missing Bearer key.", code="invalid_api_key")
    req = json.loads(body)
    for i, m in enumerate(req.get("messages", [])):
        if m.get("role") not in ROLES:
            return error(400, f"Invalid value for role: {m.get('role')!r}.", f"messages[{i}].role", "invalid_value")
    if not 0 <= req.get("temperature", 1) <= 2:
        return error(400, "temperature must be between 0 and 2.", "temperature", "invalid_value")
    if not 0 <= req.get("top_p", 1) <= 1:
        return error(400, "top_p must be between 0 and 1.", "top_p", "invalid_value")
    if req["model"].startswith("reasoning-") and "max_tokens" in req:     # the lesson's model of a reasoning model
        return error(400, "max_tokens is not supported with this model. Use max_completion_tokens.", "max_tokens", "unsupported_parameter")
    stop = req.get("stop") or []
    stop = [stop] if isinstance(stop, str) else stop
    if len(stop) > 4:
        return error(400, "stop accepts at most 4 sequences.", "stop", "invalid_value")
    choices, completion_total = [], 0
    for k in range(req.get("n", 1)):
        text, finish = REPLY + (f" (variant {k})" if req.get("n", 1) > 1 else ""), "stop"
        for s in stop:
            if s in text:
                text = text.split(s)[0]                       # the returned text does not contain the stop sequence
        limit = req.get("max_completion_tokens")
        words = text.split()
        if limit is not None and len(words) > limit:
            text, finish = " ".join(words[:limit]), "length"
        completion_total += toy_tokens(text)
        choices.append({"index": k, "message": {"role": "assistant", "content": text, "refusal": None},
                        "logprobs": None, "finish_reason": finish})
    prompt = sum(toy_tokens(m["content"]) for m in req["messages"])
    resp = {"id": f"chatcmpl-standin-{state['n']:04d}", "object": "chat.completion", "created": 1_700_000_000,
            "model": req["model"] + "-standin", "choices": choices,
            "system_fingerprint": "fp_standin_1",
            "usage": {"prompt_tokens": prompt, "completion_tokens": completion_total, "total_tokens": prompt + completion_total}}
    return 200, out, json.dumps(resp).encode()
```

Its reply is a fixed text with a runaway "User:" continuation, the way a model that does not know where to stop might continue, so that `stop` has something to cut. Everything here is a rule of the stand-in and not a statement about any model's behaviour.

### Step 3: the official SDK against the stand-in

```python
import json, openai, tiktoken
from openai import OpenAI
import server

srv = server.start(8771)
print("openai", openai.__version__, "| tiktoken", tiktoken.__version__)
client = OpenAI(base_url="http://127.0.0.1:8771/v1", api_key="sk-test-not-a-real-key", max_retries=0)
msgs = [{"role": "developer", "content": "You are a concise support assistant."},
        {"role": "user", "content": "Where is order 4492?"}]

def show(label, **kw):
    try:
        c = client.chat.completions.create(model="demo-model", messages=msgs, **kw)
    except openai.APIStatusError as e:
        print(f"{label}: {type(e).__name__} {e.status_code} param={e.param} code={e.code}")
        return
    sent = json.loads(server.SEEN[-1]["body"])
    print(f"{label}: sent keys {sorted(set(sent) - {'model', 'messages'})}")
    for ch in c.choices:
        print(f"   choice {ch.index}: finish={ch.finish_reason!r} text={ch.message.content!r}")
    print(f"   usage {c.usage.prompt_tokens}+{c.usage.completion_tokens}={c.usage.total_tokens}, system_fingerprint={c.system_fingerprint}")

show("no limits")
show("stop sequence", stop=["\n\nUser:"])
show("cap of 3 tokens", max_completion_tokens=3)
show("n=2 with stop", n=2, stop="\n\nUser:", temperature=0.2, seed=42)
print("   body sent:", server.SEEN[-1]["body"].decode())
show("temperature 3", temperature=3)
show("top_p 1.5", top_p=1.5)
msgs[0]["role"] = "boss"
show("a made-up role")
msgs[0]["role"] = "developer"
try:
    client.chat.completions.create(model="reasoning-demo", messages=msgs, max_tokens=50)
except openai.BadRequestError as e:
    print(f"reasoning model with max_tokens: {e.status_code} param={e.param} code={e.code}")

# real token counts for the Section 4 conversation, content only
enc = tiktoken.get_encoding("o200k_base")
system = "You are a concise support assistant for an online shop. Answer in at most two sentences."
turns = [("My order number is 4492 and it has not arrived yet.", "Thanks. I can see order 4492 shipped six days ago."),
         ("Where is the parcel right now?", "It is at the local depot and is out for delivery today."),
         ("Can I change the delivery address?", "Not once a parcel is out for delivery, but you can collect it from the depot."),
         ("Where is the depot?", "The depot is at 14 Mill Road, open from eight in the morning until six."),
         ("Do I need to bring anything?", "Bring a photo ID and the order number 4492."),
         ("Great, thank you.", "You are welcome.")]
hist, billed = [], 0
for k, (u, r) in enumerate(turns, 1):
    sent = len(enc.encode(system)) + sum(len(enc.encode(m)) for m in hist) + len(enc.encode(u))
    billed += sent; hist += [u, r]
    print(f"turn {k}: {sent:>3} tokens sent, {billed:>3} so far")
srv.shutdown()
```

**Output (SDK real, server a local stand-in):**

```text
openai 3.76.1 | tiktoken 0.14.0
no limits: sent keys []
   choice 0: finish='stop' text='It is out for delivery today.\n\nUser: and tomorrow?\n\nAssistant: It will have arrived.'
   usage 10+14=24, system_fingerprint=fp_standin_1
stop sequence: sent keys ['stop']
   choice 0: finish='stop' text='It is out for delivery today.'
   usage 10+6=16, system_fingerprint=fp_standin_1
cap of 3 tokens: sent keys ['max_completion_tokens']
   choice 0: finish='length' text='It is out'
   usage 10+3=13, system_fingerprint=fp_standin_1
n=2 with stop: sent keys ['n', 'seed', 'stop', 'temperature']
   choice 0: finish='stop' text='It is out for delivery today.'
   choice 1: finish='stop' text='It is out for delivery today.'
   usage 10+12=22, system_fingerprint=fp_standin_1
   body sent: {"model":"demo-model","messages":[{"role":"developer","content":"You are a concise support assistant."},{"role":"user","content":"Where is order 4492?"}],"n":2,"seed":42,"stop":"\n\nUser:","temperature":0.2}
temperature 3: BadRequestError 400 param=temperature code=invalid_value
top_p 1.5: BadRequestError 400 param=top_p code=invalid_value
a made-up role: BadRequestError 400 param=messages[0].role code=invalid_value
reasoning model with max_tokens: 400 param=max_tokens code=unsupported_parameter
turn 1:  32 tokens sent,  32 so far
turn 2:  53 tokens sent,  85 so far
turn 3:  73 tokens sent, 158 so far
turn 4:  96 tokens sent, 254 so far
turn 5: 121 tokens sent, 375 so far
turn 6: 138 tokens sent, 513 so far
```

Read the first block. With no extra parameters the request body has only `model` and `messages`: the SDK adds nothing the caller did not ask for, and the defaults you rely on (temperature 1, `top_p` 1, `n` of 1) are the provider's, not the SDK's. `stop` cuts the reply at the first occurrence of the sequence ("It is out for delivery today.") and the sequence is not in the result. A cap of 3 tokens gives `finish='length'` and the text "It is out", the usage line shows `10+3=13`, and the completion count is the toy count of the stand-in. With `n=2` the response has two entries in `choices`, each with an `index` and its own `finish_reason`, and the stand-in reports 12 completion tokens for two six-token choices: the reference says that "when requesting multiple choices, you are billed for generated tokens across all choices". The body printed after it is exactly what the SDK put on the wire, including `"stop":"\n\nUser:"` as a string (the type of `stop` is a string or a list).

The errors show the use of `error.param`: `temperature` and `top_p` out of range name the parameter, the made-up role reports `messages[0].role`, and `max_tokens` on a reasoning model reports `max_tokens` with the code `unsupported_parameter`. The pattern is the useful part. When a parameter that used to work stops working, the 400 tells you which one, and the fix is in the reference's deprecation notes. The reference says `max_tokens` is deprecated ("To set a limit, remove `max_tokens` and set `max_completion_tokens` to a positive integer"), says newer models reject an explicit `n` "even `n=1`", and warns that for some models `stop` must be omitted.

The last lines use `tiktoken` (`o200k_base`) to count the Section 3 conversation, message content only. The real counts are 32, 53, 73, 96, 121 and 138 tokens per call (toy counts were 27, 43, 61, 81, 102 and 114), and 513 in total against 428. The shape is the same and the counts are 20% higher. Content-only counts leave out the per-message formatting that the provider adds, so the real `usage.prompt_tokens` can be higher still. The only number that counts is the one the server returns.

### Step 4: what the SDK accepts, and one more curl

The SDK is a parameter list worth reading once. The next program prints it and the types of five parameters:

```python
import inspect, openai
from openai.resources.chat.completions import Completions
sig = inspect.signature(Completions.create)
skip = ("self", "extra_headers", "extra_query", "extra_body", "timeout")
names = [n for n in sig.parameters if n not in skip]
print("openai", openai.__version__, "| Completions.create takes", len(names), "request parameters:")
print(" ".join(names))
print("\nrequired:", [n for n in names if sig.parameters[n].default is inspect.Parameter.empty])
for n in ("temperature", "max_tokens", "max_completion_tokens", "n", "stop"):
    print(f"{n}: {sig.parameters[n].annotation}")
```

**Output:**

```text
openai 3.76.1 | Completions.create takes 37 request parameters:
messages model audio frequency_penalty function_call functions logit_bias logprobs max_completion_tokens max_tokens metadata modalities moderation n parallel_tool_calls prediction presence_penalty prompt_cache_key prompt_cache_options prompt_cache_retention reasoning_effort response_format safety_identifier seed service_tier stop store stream stream_options temperature tool_choice tools top_logprobs top_p user verbosity web_search_options

required: ['messages', 'model']
temperature: Optional[float] | Omit
max_tokens: Optional[int] | Omit
max_completion_tokens: Optional[int] | Omit
n: Optional[int] | Omit
stop: Union[str, SequenceNotStr[str], None] | Omit
```

The signature has 37 request parameters, of which `messages` and `model` are the only required ones, and `max_tokens` still exists next to `max_completion_tokens` in this SDK version, which is what a deprecation looks like in practice: the old name keeps working in the library while some models reject it at the server. Every parameter type ends in `| Omit`, the SDK's marker for "do not send this key". That is how the first request above carried no `temperature`.

The same stand-in over curl, with five stop sequences against the limit of four, and then a valid request with a stop sequence and a cap of 40 tokens:

```bash
curl -s http://127.0.0.1:8772/v1/chat/completions -H "Content-Type: application/json" \
  -H "Authorization: Bearer sk-test-not-a-real-key" \
  -d '{"model":"demo-model","messages":[{"role":"user","content":"Where is order 4492?"}],"stop":["a","b","c","d","e"]}'
```

```text
{"error": {"message": "stop accepts at most 4 sequences.", "type": "invalid_request_error", "param": "stop", "code": "invalid_value"}}
```

```bash
curl -s http://127.0.0.1:8772/v1/chat/completions -H "Content-Type: application/json" \
  -H "Authorization: Bearer sk-test-not-a-real-key" \
  -d '{"model":"demo-model","messages":[{"role":"user","content":"Where is order 4492?"}],"stop":["\n\nUser:"],"max_completion_tokens":40}'
```

```text
{"id": "chatcmpl-standin-0002", "object": "chat.completion", "created": 1700000000, "model": "demo-model-standin", "choices": [{"index": 0, "message": {"role": "assistant", "content": "It is out for delivery today.", "refusal": null}, "logprobs": null, "finish_reason": "stop"}], "system_fingerprint": "fp_standin_1", "usage": {"prompt_tokens": 4, "completion_tokens": 6, "total_tokens": 10}}
```

The reference says `stop` takes "up to 4 sequences", which is the rule the first call trips. The `finish_reason` of the second call is `stop`, since a stop sequence was found before the cap of 40.

---

## 6. Going Deeper: Roles, Logprobs, Bias and Billing Details

**Roles and priority.** The reference lists `developer`, `system`, `user`, `assistant` and `tool` as roles (with `function` deprecated), and says `developer` "replaces `system` on current reasoning models". The text guide gives the priority rule in one sentence: `developer` messages are prioritised ahead of user messages. This is a statement about how the model is trained to weigh instructions, not a security boundary: a user message can still try to change behaviour (Track 07 on prompt engineering and its injection lessons are about that). The `name` field is optional on most roles. An `assistant` message in the history may also carry `tool_calls` and a `refusal`, which you must keep in the history when you resend it, or the next turn will not match what the model said.

**Logprobs and logit bias.** `logprobs: true` returns the log probability of every output token and `top_logprobs` (0 to 20) the alternatives at each position. They are the hosted version of Section 5 step 1, and they are the cheapest uncertainty signal available: a token generated at probability 0.2 is a different thing from one at 0.99. `logit_bias` maps token ids to a number from -100 to 100, which in the reference's words "should result in a ban or exclusive selection of the relevant token". The ids are those of the model's own tokenizer, so a bias written for one model's tokens is wrong for another's.

**n and billing.** `n` returns several independent choices and bills all of them: in the stand-in run, two six-token choices cost 12 completion tokens. Newer models reject an explicit `n`, so a design that depends on several samples per call should generate them with several calls, or a parameter the target model supports. A common use of several samples is picking the most frequent answer, at a cost multiplied by the number of samples.

**The ranges and the exception.** `temperature` is 0 to 2 and `top_p` 0 to 1, but the `top_p` entry adds a warning: "Chat Completions can reject `0` even with reasoning disabled". Both entries also say to omit the parameter to use the model's default. Seen together with the 400 behaviour of Section 5, the safest client sends only the parameters it needs and none it does not, because every extra parameter is one more thing a newer model can refuse.

**Prompt caching and routing parameters.** The reference lists `prompt_cache_key`, `prompt_cache_options` (with a mode and a `ttl`, supported on a model version named in the page) and a deprecated `prompt_cache_retention`, besides `service_tier` and `safety_identifier`. These change how a repeated prefix is billed and routed. Section 3 explains why that matters: the history is a long, repeated prefix. The `usage.prompt_tokens_details.cached_tokens` field, which Lesson 00 listed, is where you see the effect. The prices are not in this lesson (Lesson 16 reads a price page).

**Reproducibility is a budget, not a switch.** The advanced-usage guide says chat completions are "non-deterministic by default", that a `seed` plus identical other parameters gives "mostly deterministic outputs", and that a different `system_fingerprint` means "you may see different outputs due to changes we've made on our systems". A test that asserts exact text equality across days will fail for reasons that have nothing to do with your code. The more robust tests assert on structure (the JSON parses, the field is present, the label is one of five) and on measured rates over many samples.

**What this API does not do for you.** It does not trim your history, does not warn when you drop a fact, does not know your context budget, and does not decide which of several parameters is the one to tune. Section 3's trim function is yours to write and test. Lesson 02 shows the stateful alternative. The context window of a model is published on its model page; this lesson does not quote one because pages change, and uses made-up limits to teach the method: budget equals window, minus the reserved answer, minus the system message.

---

## 7. Hands-On Lab: Budget, Dial, Cut

**Goal.** By the end you will have measured the cost of a resent history, moved the dials of Section 4 and predicted the result, and seen the SDK's wire format for each parameter.

**Setup.** Steps 1 and 2 are standard-library Python (Run button). Step 3 needs `pip install openai tiktoken` and the files of Section 5.

### Step 1: the ledger with your own conversation

Replace `TURNS` in the ledger program with eight turns of your own (keep each message under 20 words). Record the payload at each turn and the total. Then compute `total / (tokens of text written)`. Does the ratio grow faster than the number of turns?

### Step 2: the temperature table for your own tokens

In the sampling program, add a line that prints the probability of " hot" and " milk" at the six temperatures. Does " hot" keep gaining probability as $T$ rises, or does it peak? Write down the temperature at which it is largest among the six, and explain it with the `unlisted` column of Section 4.

### Change one thing and predict

In the sampling program, change `counts = {' tea': 2, ' coffee': 1}` to `counts = {' tea': 1, ' coffee': 1}`. **Predict**, for `alpha_frequency=0.5, alpha_presence=0.0`, whether tea and coffee end up with the same probability, and which of the two is larger.

<details>
<summary>Answer</summary>

With both counts equal to 1, the frequency penalty subtracts the same $1 \times 0.5$ from both scores, so the gap between them stays what it was before any penalty: the ratio of their probabilities is the original ratio, $\exp(-79.52 - (-79.822)) = \exp(0.302) \approx 1.35$. Coffee stays ahead, by the same factor as without any penalty (0.426 against 0.315 at the start). In the original program the counts were 1 and 2, so tea lost twice as much and fell behind. A frequency penalty only changes the order of two tokens when they have been used a different number of times, and a presence penalty never does, since it only distinguishes seen from unseen.
</details>

### Step 3: read the SDK's wire format

Run Section 5 step 3. Add `frequency_penalty=0.5` and `logit_bias={"1234": -100}` to one call and find them in the body the server received. Then add `max_tokens=20` to a call that uses the model name `reasoning-demo` and to a call that uses `demo-model`, and write down which one fails and why.

### Step 4: a 4-line guard

Write a function `check(choice)` that raises on `finish_reason == "length"`, returns `""` with a log line on a null `content`, and returns the text otherwise. Test it against three stand-in responses: no limits, a cap of 3 tokens, and a `refusal` shape taken from Lesson 00's stand-in.

### Stretch

Extend the trim function so that it never splits a (user, assistant) pair, and add a `summary` message that stands for the dropped turns. Decide how many tokens the summary may use, and show with the ledger what the new totals are. No solution is given.

### What you should have noticed

A conversation's input bill is not proportional to its length but to the sum of the lengths of every request. A fact can fall out of a trimmed history with no error. The nucleus a given `top_p` keeps depends on the temperature, so changing both changes two things. A penalty is a fixed shift of a score, so it reorders tokens only when counts differ (frequency) or when something has not yet appeared (presence). And a mid-ranked token does not simply gain probability as the temperature rises: " hot" has 0.0022 at T = 0.7, peaks at 0.0084 at T = 1.0, and falls to 0.0067 and 0.0027 at T = 1.5 and 2.0, because by then the long tail takes the mass.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, each with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: The user pressed "retry" after a timeout, and the answers got odd.</b></summary>

**Situation.** A call timed out. The application had already appended the user's message to the stored history before the call, and it appends it again when the user retries.

**Question.** What does the next request contain and how do you prevent it?

**Answer.** Two identical consecutive `user` messages. The model sees a repeated question, and the request is larger by one message. Append the user message to a local copy, send it, and commit it to the stored history only after a successful response (or roll back on any error, including a timeout). A pass is a test that fails a call and then asserts the stored history is unchanged. The `X-Client-Request-Id` of Lesson 00 does not deduplicate anything, so it cannot save you here.
</details>

<details>
<summary><b>Checkpoint 2: Sometimes the worker crashes on `json.loads`.</b></summary>

**Situation.** A worker asks for a JSON object and parses `choices[0].message.content`. It works for weeks and then fails on some inputs with `Expecting property name enclosed in double quotes` or `Unterminated string`.

**Question.** What do you check first, and what are the fixes?

**Answer.** The `finish_reason` of the failing responses: if it is `length`, the output hit `max_completion_tokens` mid-object, exactly as in the Section 3 run. Reject `length` before parsing, and raise the cap to the largest object you expect plus a margin, measured from your own logs of `usage.completion_tokens`. If it is `stop` and the JSON is still invalid, the model produced invalid JSON, and the answer is a schema-enforcing mode (Lesson 07). A pass is a test with a truncated response that returns an error object to the caller instead of crashing the worker.
</details>

<details>
<summary><b>Checkpoint 3: A parameter that worked yesterday now returns a 400.</b></summary>

**Situation.** After a model name is changed in configuration, calls fail with a 400 whose `error.param` is `max_tokens`, `n`, `stop` or `temperature`.

**Question.** What is the cause and what is the policy?

**Answer.** Models differ in which parameters they accept. The chat reference says `max_tokens` is deprecated and rejected by reasoning models, that newer models reject an explicit `n` (even 1), that `stop` should be omitted for some models, and that `top_p` of 0 may be rejected. Read `error.param`, fix the one parameter, and then make it a rule: keep per-model parameter sets in one place, send only parameters you need, and run a call-shape test against each model name you put in configuration before it ships. A pass is a model name that cannot reach production without a recorded successful test call.
</details>

---

## Key takeaways

- **Why does a chat cost more every turn?** The API is stateless, so each call resends the system message and all earlier messages: in the six-turn example, 117 tokens of text became 428 billed input tokens (3.7 times), and turn 6 sent 114 tokens for a 3-word message. The total grows quadratically with the number of turns.
- **What does trimming a history do wrong silently?** It removes old facts without an error: with a limit of 60, the first message holding the order number was gone. Trim from the oldest, never touch the system message, and reserve room for the answer.
- **What must you read before trusting a 200?** `finish_reason` (`length` means the text is cut and JSON will not parse), a null `content` (refusal or tool call), and `usage`.
- **What does temperature really do?** It reshapes the probabilities: for GPT-2 after "I would like a cup of", " coffee" has 0.645 at T = 0.5, 0.426 at T = 1 and 0.092 at T = 1.5, while the unlisted tail grows from under 0.001 to 0.142 to 0.711.
- **Why change temperature or top_p but not both?** The nucleus depends on the temperature: `top_p = 0.8` keeps 2 tokens at T = 0.7 and 10 at T = 1.0. The reference gives the same advice for both parameters.
- **What do the penalties do?** They subtract from raw scores: `mu[j] - c[j] * alpha_frequency - float(c[j] > 0) * alpha_presence`. Frequency reorders tokens used a different number of times, and presence only separates seen from unseen. Values near 2 degrade the output.
- **What do `stop`, `max_completion_tokens` and `n` change?** `stop` (up to 4 sequences) ends the text before the sequence and returns `stop`; `max_completion_tokens` cuts and returns `length`; `n` returns several choices and bills the tokens of all of them.
- **Why does a parameter stop working?** Models differ: `max_tokens` is deprecated and rejected by reasoning models, newer models reject an explicit `n`, and `error.param` names the culprit. Send only what you need.

## Glossary: terms in one line

- **message role**: the field that marks a message as `developer`, `system`, `user`, `assistant` or `tool`.
- **history**: the list of earlier messages that the client resends on every call.
- **context window**: the largest number of tokens a model can read and write in one call.
- **max_completion_tokens**: an upper bound on the tokens generated for one completion, covering visible output and reasoning tokens.
- **finish_reason**: why generation stopped: `stop`, `length`, `content_filter` or `tool_calls`.
- **temperature**: a number from 0 to 2 that divides the scores before they become probabilities, so smaller means more concentrated.
- **top_p (nucleus sampling)**: keep the smallest set of tokens whose probabilities add up to p and draw from them.
- **frequency and presence penalty**: additive changes to a token's raw score, scaled by how often it was used (frequency) or by whether it was used at all (presence).
- **seed**: a best-effort request for repeatable sampling, to be read together with `system_fingerprint`.
- **logprobs**: the log probabilities of the generated tokens and of the top alternatives, returned on request.

---

## Further Reading & Sources

Opened on 2026-12-26 for this lesson unless noted.

- [OpenAI API reference: chat completions](https://developers.openai.com/api/reference/resources/chat) - request parameters (temperature, top_p, penalties, stop, n, seed, max_completion_tokens, max_tokens, logit_bias, logprobs), the response object and finish reasons. Read in two parts, characters 0 to 200,000 of a page of about 228,000.
- [OpenAI guide: advanced usage](https://developers.openai.com/api/docs/guides/advanced-usage.md) - the frequency and presence penalty formula, reproducible outputs with `seed` and `system_fingerprint`, logprobs.
- [OpenAI guide: text generation](https://developers.openai.com/api/docs/guides/text) - message roles and priority, and the recommendation of the Responses API.
- [OpenAI API reference: overview](https://developers.openai.com/api/reference/overview) and [error codes](https://developers.openai.com/api/docs/guides/error-codes) - opened for Lesson 00 on 2026-12-25.
- The `transformers` 5.27.1 source, `generation/utils.py`, for the order of the logits processors in the open-source `generate` function, and the `openai` 3.76.1 package for the signature of `chat.completions.create`.
- The model whose probabilities are used: [openai-community/gpt2](https://huggingface.co/openai-community/gpt2).

---

## Next

Continue to **[02-the-responses-api-and-statefulness](../02-the-responses-api-and-statefulness/README.md)** to see how the Responses API keeps the history on the server, and what you give up in return.
