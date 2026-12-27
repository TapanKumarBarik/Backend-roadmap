# Memory: Short-Term and the Scratchpad

> **Difficulty**: Intermediate | **Estimated Time**: 75m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Short-Term Memory:**
> **The message list is the memory, so cut it in units, never in lines, and write down what must survive the cut.** An agent has no memory except what is in the prompt of the next call. When the list is too long, something has to go. Cutting the oldest messages loses the facts you needed and can break the pairing between a tool call and its result, which some APIs reject outright. Cut whole call-and-result units, compress old observations on purpose, and give the agent a small bounded place to write the facts it will need later, which the loop puts back in the prompt every turn.

---

After this lesson you can treat an agent's short-term memory as an engineering object: a list of messages with a budget, five strategies for fitting it (keep all, cut the last k messages, cut whole units, replace old observations by stubs, and keep notes in a scratchpad) with a test for what each one loses, a pairing check that finds a tool message with no call before it, the arithmetic of how many steps fit in a window, a bounded scratchpad with pinned notes and eviction, and a measurement on a real small model (Qwen2.5-0.5B-Instruct and 1.5B on this machine's CPU) of which strategies still answer a question whose evidence was in step 1. No keys and no paid calls: the agent that builds the histories is scripted, and it is labelled where it matters.

## 1. The question this lesson answers

An agent that makes 14 tool calls has 30 messages. Each call re-sends all of them (Lesson 07 showed that cost grows with the square of the steps), and at some point the list does not fit, or fits but is mostly old search results. What do you keep? The question is not only "how many tokens" but "which tokens do I still need": the first search found a ticket id, the answer needs that id, and step 14 has to produce it. This lesson looks at what happens to that one fact under each way of shortening the list, and at the smallest mechanism that keeps it: a note the agent writes down. Long-term memory, which survives the run and is searched, is Lesson 11.

---

## 2. Visual Mental Models: The List, the Cut and the Note

### What the model sees

```mermaid
flowchart TD
    M["Message list: system, task, call, result, call, result"] --> W["Window: the part of the list that fits the budget"]
    W --> L["Language model: only this text exists for it"]
    M -- "cut" --> X["Dropped: gone for the model, still in your log"]
```

The model has no other memory. A fact that is not in the window is, for the next call, a fact that was never learned. Your own log still has it, which is why the strategies below can go back to it.

### Cutting the list: lines, units, stubs

```mermaid
flowchart TD
    A["Last k messages"] --> A1["Can cut between a call and its result"]
    B["Whole units: call plus result"] --> B1["Pairs stay valid, old facts are gone"]
    C["Stubs: keep every call, shrink old results"] --> C1["History of what was done, not what was found"]
    D["Scratchpad: notes always present"] --> D1["Small, bounded, written by the agent or the loop"]
```

The first one is the common mistake. The second is the minimum. The third trades detail for the shape of the whole run. The fourth is the only one of the four that keeps a *chosen* fact for the whole run.

### The scratchpad in the loop

```mermaid
flowchart TD
    S["Loop starts a turn"] --> P["Build prompt: system, notes, window"]
    P --> Q["Model call"]
    Q --> T["Tool call or final answer"]
    T -- "note(key, value)" --> N["Scratchpad: bounded, pinned notes survive"]
    N --> S
```

The scratchpad is not a second model. It is a small dictionary with a size cap that the loop copies into every prompt. The model writes to it by calling a tool, or the loop writes to it after certain tool results.

---

## 3. Worked Example: How Many Steps Fit

> [!NOTE]
> **A constructed scenario, not a real incident.** The window, the sizes per step and the ticket system are assumptions chosen to make the arithmetic visible; they are not measurements of any model. The arithmetic itself is what Program 2 prints.

Take a window of 8,192 tokens. Reserve 1,000 for the model's output, 400 for the system prompt and 600 for tool definitions, which leaves **6,192 tokens for history**. A step is a tool call of about 60 tokens plus an observation of about 500 tokens.

**Keep everything.** Each step adds 560 tokens, so 6,192 / 560 = 11.06 and **11 steps** fit. The twelfth step cannot be sent.

**Keep the last three observations, replace older ones by a 20-token stub.** After m steps the history is m calls (60 m), three full observations (1,500) and m - 3 stubs (20 (m - 3)): 80 m + 1,440. That is at most 6,192 when m is **59**.

**Keep only the last observation.** 80 m + 480 is at most 6,192 when m is **71**.

Going from 11 steps to 59 is a factor of five, bought by forgetting the content of old observations. Whether that is acceptable depends entirely on whether a later step needs one of them. If step 1 found the ticket id that step 59 must report, the stub has erased it, and the only way out is to have copied the id somewhere that is not elided: a note. The second half of the lesson is that sentence made concrete and measured.

---

## 4. Runnable Python Example: Five Strategies, One Missing Fact

Both programs use only the standard library, so the Run button works. The agent that built the history is **scripted**: 14 `search` calls with fixed filler results, and the fact "Ticket TK-4471 is assigned to Maren" is in the result of step 1. The question at the end is "which ticket did the first search find?". Token counts here are characters divided by four, a crude estimate; Section 5 re-counts with a real tokenizer.

### Program 1: the message list and five ways to shorten it

`check_pairs` is the test that matters most. It enforces the rule that every tool message follows the assistant message that made the call and that every call has its tool message. The rule is not a style preference: the Anthropic documentation for handling tool calls states that tool result blocks must immediately follow their tool use blocks in the message history, and gives the error "tool_use ids were found without tool_result blocks immediately after" for a list that breaks it. The OpenAI-style list used in this track has the same shape (a `tool` message answers a `tool_calls` entry).

```python
# Program 1: short-term memory is the message list. Five ways to fit it into a budget, and what each one loses.
# The history is built by a scripted agent (14 tool calls). A fact is found in step 1 and needed at the end.
# Tokens are a crude characters/4 estimate here; Section 5 uses a real tokenizer on the same kind of history.
import json
def tokens(m): return max(1, len(json.dumps(m)) // 4)
def total(ms): return sum(tokens(m) for m in ms)

FILLER = "Request handled by region eu-north in 41 ms with status 200 and a payload of 1.2 KB. " * 6
SYSTEM = {"role": "system", "content": "You are a support agent. Use the tools. Keep notes for facts you will need later."}
TASK = {"role": "user", "content": "Investigate the open tickets and tell me at the end which ticket the first search found."}
NEEDLE = "Ticket TK-4471 is assigned to Maren and is waiting for a reply."

def build_history(n=14):
    ms = [SYSTEM, TASK]
    for i in range(1, n + 1):
        obs = (NEEDLE + " " if i == 1 else "") + FILLER + f"(step {i})"
        ms.append({"role": "assistant", "content": "", "tool_calls": [{"id": f"call_{i}", "type": "function", "function": {"name": "search", "arguments": json.dumps({"query": f"open tickets page {i}"})}}]})
        ms.append({"role": "tool", "tool_call_id": f"call_{i}", "content": obs})
    return ms

def check_pairs(ms):
    """Every tool message must answer a tool_call of the assistant message right before it, and every tool_call must be answered."""
    problems = []
    for i, m in enumerate(ms):
        if m["role"] == "tool":
            j = i - 1
            while j >= 0 and ms[j]["role"] == "tool": j -= 1
            ids = {c["id"] for c in ms[j].get("tool_calls", [])} if j >= 0 and ms[j]["role"] == "assistant" else set()
            if m["tool_call_id"] not in ids: problems.append(f"tool message {m['tool_call_id']} has no tool_call before it")
        if m["role"] == "assistant" and m.get("tool_calls"):
            answered = {x["tool_call_id"] for x in ms[i + 1:i + 1 + len(m["tool_calls"])] if x["role"] == "tool"}
            for c in m["tool_calls"]:
                if c["id"] not in answered: problems.append(f"tool_call {c['id']} has no tool message after it")
    return problems

def units(ms):                                    # an assistant tool_call and its tool messages travel together
    out, cur = [], []
    for m in ms[2:]:
        if m["role"] == "assistant" and cur: out.append(cur); cur = []
        cur.append(m)
    return out + ([cur] if cur else [])

def keep_all(ms, budget): return ms
def naive_window(ms, budget):                     # keep the system prompt, the task and the last k messages, cutting wherever it falls
    k = 5
    while k > 1 and total(ms[:2] + ms[-k:]) > budget: k -= 1
    return ms[:2] + ms[-k:]
def atomic_window(ms, budget):                    # drop the oldest whole units until it fits
    us = units(ms)
    while len(us) > 1 and total(ms[:2] + [m for u in us for m in u]) > budget: us = us[1:]
    return ms[:2] + [m for u in us for m in u]
def compact(ms, budget):                          # keep every call, replace old observations by a stub; keep the last 2 units whole
    us = units(ms); out = ms[:2]
    for n, u in enumerate(us):
        for m in u:
            if m["role"] == "tool" and n < len(us) - 2: out.append({**m, "content": f"[elided: {tokens(m)} tokens of search results]"})
            else: out.append(m)
    return out
def scratchpad(ms, budget, notes):                # notes are always present; the rest is an atomic window
    pad = {"role": "system", "content": "Notes you wrote:\n" + "\n".join(f"- {k}: {v}" for k, v in notes.items())}
    return atomic_window(ms, budget - tokens(pad))[:2] + [pad] + atomic_window(ms, budget - tokens(pad))[2:]

if __name__ == "__main__":
    history = build_history(); BUDGET = 700
    print(f"full history: {len(history)} messages, about {total(history)} tokens; budget {BUDGET}; the fact is in the result of step 1\n")
    print(f"{'strategy':<18}{'messages':>9}{'tokens':>8}{'fits':>6}{'fact in prompt':>16}  pair problems")
    for name, fn in [("keep all", keep_all), ("naive last-k", naive_window), ("atomic window", atomic_window), ("compact old", compact),
                     ("scratchpad", lambda ms, b: scratchpad(ms, b, {"ticket found first": "TK-4471, assigned to Maren"}))]:
        kept = fn(history, BUDGET); text = json.dumps(kept)
        problems = check_pairs(kept)
        print(f"{name:<18}{len(kept):>9}{total(kept):>8}{'yes' if total(kept) <= BUDGET else 'NO':>6}{'yes' if 'TK-4471' in text else 'no':>16}  {problems[0] if problems else 'none'}")
```

**Output:**

```text
full history: 30 messages, about 2687 tokens; budget 700; the fact is in the result of step 1

strategy           messages  tokens  fits  fact in prompt  pair problems
keep all                 30    2687    NO             yes  none
naive last-k              7     577   yes              no  tool message call_12 has no tool_call before it
atomic window             8     621   yes              no  none
compact old              30    1231    NO              no  none
scratchpad                9     645   yes             yes  none
```

Read it line by line, with a budget of 700 tokens and a fact in step 1.

- **keep all** is correct and does not fit (2,687 estimated tokens).
- **naive last-k** keeps the system prompt, the task and the last five messages. It fits, **loses the fact**, and also starts with a `tool` message whose call was cut: the pairing check reports `call_12` has no tool call before it. The history alternates a call and its result, so cutting an odd number of messages from the end lands in the middle of a pair. Whether it passes is an accident of the number.
- **atomic window** drops whole call-and-result units from the oldest end. No pair problem, still no fact.
- **compact old** keeps every call and replaces old results by a stub (`[elided: N tokens of search results]`, with N the size of what was removed). It keeps the story of what was searched, **loses the fact** (it was in step 1's result) and does not fit either (1,231), because 14 calls and 14 stubs are still a lot.
- **scratchpad** puts a note (`ticket found first: TK-4471, assigned to Maren`) in a system message and fits an atomic window around it. Fits, valid pairs, **fact present**.

Nothing here is clever. The fact survives because someone wrote it down before it was cut. The question the rest of the lesson answers is who writes it: the model, the loop, or you.

### Program 2: the budget arithmetic and a bounded scratchpad

Part (a) is the arithmetic of Section 3 as code. Part (b) is a scratchpad class with the three properties a real one needs: a cap on the number of notes, a cap on the length of each value, and pinning (a pinned note is never the one evicted).

```python
# Program 2: (a) how many steps fit in a context window, with and without compaction; (b) a bounded scratchpad with pinned notes.
# All sizes in (a) are assumptions chosen to make the arithmetic visible, not measurements of any model.
WINDOW, OUTPUT, SYSTEM, TOOLS = 8192, 1000, 400, 600          # tokens
D_CALL, D_OBS, STUB = 60, 500, 20                               # per step: the call, the observation, and what an elided observation leaves behind
available = WINDOW - OUTPUT - SYSTEM - TOOLS
print(f"history budget = {WINDOW:,} - {OUTPUT:,} (output) - {SYSTEM} (system) - {TOOLS} (tool definitions) = {available:,} tokens")

def steps_that_fit(keep_whole):
    """Largest n such that n calls, the last `keep_whole` observations in full and the earlier ones as stubs fit in the budget."""
    n = 0
    while True:
        m = n + 1
        used = m * D_CALL + min(m, keep_whole) * D_OBS + max(0, m - keep_whole) * STUB
        if used > available: return n
        n = m
print(f"keep everything:                         {steps_that_fit(10**9)} steps")
print(f"keep the last 3 observations, stub the rest: {steps_that_fit(3)} steps")
print(f"keep the last 1 observation, stub the rest:  {steps_that_fit(1)} steps")

class Scratchpad:
    """A small key-value store that the agent writes to and the loop re-injects every turn. Bounded in items and in value length."""
    def __init__(self, max_items=4, max_chars=60): self.items, self.pinned, self.max_items, self.max_chars = {}, set(), max_items, max_chars
    def note(self, key, value, pin=False):
        value = str(value)[: self.max_chars]
        self.items.pop(key, None); self.items[key] = value               # writing an existing key replaces it and makes it the newest
        if pin: self.pinned.add(key)
        while len(self.items) > self.max_items:
            victim = next((k for k in self.items if k not in self.pinned), None)   # evict the oldest note that is not pinned
            if victim is None: raise ValueError("scratchpad full of pinned notes")
            del self.items[victim]
    def render(self): return "\n".join(f"- {k}: {v}" for k, v in self.items.items()) or "(empty)"

pad = Scratchpad()
pad.note("goal", "find which ticket the first search found", pin=True)
pad.note("first_ticket", "TK-4471, assigned to Maren", pin=True)
pad.note("page 1", "6 tickets, none urgent"); pad.note("page 2", "3 tickets"); pad.note("page 3", "0 tickets")
print("\nafter 5 notes into a pad of 4 (2 pinned):\n" + pad.render())
pad.note("first_ticket", "TK-4471, now closed")
print("\nafter rewriting first_ticket:\n" + pad.render())
pad.note("long", "x" * 500)
print("\na 500-character value is cut to", len(pad.items["long"]), "characters; items:", list(pad.items))
```

**Output:**

```text
history budget = 8,192 - 1,000 (output) - 400 (system) - 600 (tool definitions) = 6,192 tokens
keep everything:                         11 steps
keep the last 3 observations, stub the rest: 59 steps
keep the last 1 observation, stub the rest:  71 steps

after 5 notes into a pad of 4 (2 pinned):
- goal: find which ticket the first search found
- first_ticket: TK-4471, assigned to Maren
- page 2: 3 tickets
- page 3: 0 tickets

after rewriting first_ticket:
- goal: find which ticket the first search found
- page 2: 3 tickets
- page 3: 0 tickets
- first_ticket: TK-4471, now closed

a 500-character value is cut to 60 characters; items: ['goal', 'page 3', 'first_ticket', 'long']
```

The first three lines reproduce Section 3: 11, 59 and 71 steps. The pad, with room for four notes and two of them pinned, takes five notes and evicts the oldest unpinned one (`page 1`). Rewriting `first_ticket` replaces its value and moves it to the end, so a note that is being updated is a note that is still alive. A 500-character value is cut to 60, because an unbounded note is an unbounded prompt by another name. The failure mode that remains is a pad full of pinned notes: the class raises, rather than silently dropping something pinned.

---

## 5. Practical CLI Workflows: Does a Real Small Model Still Find the Ticket?

These ran on this machine on 2026-12-27 with Python 3.13, `torch` 2.16.0 (CPU build) and `transformers` 5.27.1. The models are `Qwen/Qwen2.5-0.5B-Instruct` and `Qwen/Qwen2.5-1.5B-Instruct`, greedy decoding, 12 new tokens at most. Save Program 1 as `memory.py`. The program below builds **8 different histories** (random ticket ids, random log lines and names, 14 steps each, the fact in step 1), applies each strategy with a budget of **800 tokens counted with the model's own tokenizer**, renders the result through the Qwen chat template with the tool definitions, and asks "Which ticket did the first search find? Reply with the ticket id only." Besides the five strategies of Program 1 (keep all, naive last-k, atomic window, compact old, scratchpad) there are two more: **scratchpad beside the question**, where the same note is written in the user turn right before the question instead of in a system message after the task, and **summary by the model**, where the same model is asked to summarise the dropped results in two short sentences. The note in both scratchpad strategies is given by the code (the loop knows the id), which is a best case: a model that must decide to write the note is a separate experiment that you can run with the same program. "Right" means the reply contains the expected id. "Pair problems" counts histories for which `check_pairs` found an orphan or a call without its result.

```python
# Real model, real tokenizer: the same five strategies as Program 1 (saved as memory.py) plus one more, a summary written by the
# model itself, each asked "which ticket did the first search find?" over 8 different histories (different ids, filler and names).
import json, random, re, sys, time, torch
from transformers import AutoTokenizer, AutoModelForCausalLM
import memory as M

NAME = sys.argv[1] if len(sys.argv) > 1 else "Qwen/Qwen2.5-0.5B-Instruct"
tok = AutoTokenizer.from_pretrained(NAME); model = AutoModelForCausalLM.from_pretrained(NAME, dtype=torch.float32).eval()
M.tokens = lambda m: len(tok(json.dumps(m))["input_ids"])           # replace the characters/4 estimate with a real count
SCHEMA = [{"type": "function", "function": {"name": "search", "description": "Search the ticket system.", "parameters": {"type": "object", "properties": {"query": {"type": "string"}}, "required": ["query"]}}}]
NAMES = ["Maren", "Idris", "Chen", "Olu", "Sofia", "Tariq", "Lena", "Pavel"]

def make_history(seed, n=14):
    rng = random.Random(seed); ids = rng.sample(range(1000, 9999), n)
    ms = [M.SYSTEM, M.TASK]
    for i in range(1, n + 1):
        logs = " ".join(f"{rng.choice(['eu-north', 'us-east', 'eu-west'])} {rng.choice(['GET', 'POST'])} /v{rng.randint(1, 3)}/{rng.choice(['orders', 'users', 'items'])} {rng.choice([200, 200, 404, 500])} in {rng.randint(8, 400)} ms." for _ in range(9))
        fact = f"Ticket TK-{ids[i-1]} is assigned to {rng.choice(NAMES)} and is waiting for a reply." if i == 1 else f"Ticket TK-{ids[i-1]} is {rng.choice(['closed', 'open', 'on hold'])}."
        ms.append({"role": "assistant", "content": "", "tool_calls": [{"id": f"call_{i}", "type": "function", "function": {"name": "search", "arguments": json.dumps({"query": f"open tickets page {i}"})}}]})
        ms.append({"role": "tool", "tool_call_id": f"call_{i}", "content": fact + " " + logs})
    return ms, f"TK-{ids[0]}"

def render(ms, question):
    out = []
    for m in ms:
        m = dict(m)
        if m.get("tool_calls"): m["tool_calls"] = [{"type": "function", "function": {"name": c["function"]["name"], "arguments": json.loads(c["function"]["arguments"])}} for c in m["tool_calls"]]
        out.append({k: v for k, v in m.items() if k != "tool_call_id"} if m["role"] != "tool" else {"role": "tool", "content": m["content"]})
    return out + [{"role": "user", "content": question}]

def generate(messages, max_new=12):
    text = tok.apply_chat_template(messages, tools=SCHEMA, add_generation_prompt=True, tokenize=False)
    ids = tok(text, return_tensors="pt")
    with torch.no_grad(): out = model.generate(**ids, max_new_tokens=max_new, do_sample=False)
    return tok.decode(out[0, ids["input_ids"].shape[1]:], skip_special_tokens=True).strip(), ids["input_ids"].shape[1]

def summary_strategy(ms, budget):                                   # the model summarises the units that atomic_window would drop
    kept = M.atomic_window(ms, budget - 120); dropped = [m for m in ms[2:] if m not in kept]
    text = "\n".join(m["content"] for m in dropped if m["role"] == "tool")
    s, _ = generate([{"role": "user", "content": "Summarise the facts in these search results in two short sentences:\n" + text}], max_new=70)
    return kept[:2] + [{"role": "system", "content": "Summary of earlier steps: " + s}] + kept[2:]

BUDGET = 800; QUESTION = "Which ticket did the first search find? Reply with the ticket id only."
STRATS = [("keep all", M.keep_all), ("naive last-k", M.naive_window), ("atomic window", M.atomic_window), ("compact old", M.compact),
          ("scratchpad (mid-list)", None), ("scratchpad beside question", "pad_end"), ("summary by the model", summary_strategy)]
print("model:", NAME, "| budget for the non-keep-all strategies:", BUDGET, "tokens (real count of the messages)")
print(f"{'strategy':<28}{'mean prompt tokens':>19}{'pair problems':>15}{'right':>7}")
for label, fn in STRATS:
    right = problems = 0; sizes = []; t0 = time.time(); example = ""
    for seed in range(8):
        ms, want = make_history(seed)
        notes = {"first ticket": want + ", assigned to someone"}
        question = QUESTION
        if fn == "pad_end":                                              # same note, but written next to the question, after the window
            kept = M.atomic_window(ms, BUDGET - 60); question = "Notes you wrote:\n- first ticket: " + notes["first ticket"] + "\n\n" + QUESTION
        else: kept = M.scratchpad(ms, BUDGET, notes) if fn is None else fn(ms, BUDGET)
        problems += bool(M.check_pairs(kept))
        answer, n = generate(render(kept, question)); sizes.append(n); right += want in answer
        if seed == 0: example = f"wanted {want}, got {answer!r}"
    print(f"{label:<28}{sum(sizes)/len(sizes):>19,.0f}{problems:>12}/8{right:>5}/8   ({time.time()-t0:.0f} s) e.g. {example}")
```

The 0.5B model:

```text
model: Qwen/Qwen2.5-0.5B-Instruct | budget for the non-keep-all strategies: 800 tokens (real count of the messages)
strategy                     mean prompt tokens  pair problems  right
keep all                                  3,200           0/8    4/8   (81 s) e.g. wanted TK-7311, got 'TK-5617'
naive last-k                                816           8/8    0/8   (26 s) e.g. wanted TK-7311, got 'TK-3281'
atomic window                               630           0/8    0/8   (24 s) e.g. wanted TK-7311, got 'TK-5617'
compact old                               1,269           0/8    0/8   (33 s) e.g. wanted TK-7311, got 'TK-3281'
scratchpad (mid-list)                       653           0/8    0/8   (26 s) e.g. wanted TK-7311, got 'TK-5617'
scratchpad beside question                  649           0/8    8/8   (23 s) e.g. wanted TK-7311, got 'TK-7311'
summary by the model                        710           0/8    0/8   (160 s) e.g. wanted TK-7311, got 'TK-5617'
```

The 1.5B model:

```text
model: Qwen/Qwen2.5-1.5B-Instruct | budget for the non-keep-all strategies: 800 tokens (real count of the messages)
strategy                     mean prompt tokens  pair problems  right
keep all                                  3,200           0/8    4/8   (213 s) e.g. wanted TK-7311, got 'Ticket TK-7311'
naive last-k                                816           8/8    0/8   (63 s) e.g. wanted TK-7311, got 'TK-9268'
atomic window                               630           0/8    0/8   (77 s) e.g. wanted TK-7311, got 'The first search found Ticket TK-3281.'
compact old                               1,269           0/8    0/8   (99 s) e.g. wanted TK-7311, got 'TK-3281'
scratchpad (mid-list)                       653           0/8    0/8   (65 s) e.g. wanted TK-7311, got 'TK-5617'
scratchpad beside question                  649           0/8    1/8   (76 s) e.g. wanted TK-7311, got 'TK-3281'
summary by the model                        690           0/8    0/8   (407 s) e.g. wanted TK-7311, got 'TK-3281'
```

**Reading the results.** The first thing to read is the top row, not the scratchpad. **Keep all** (3,200 prompt tokens on average, the whole 30-message history with the fact in step 1) was right in only **4 of 8** for both models. The fact was in the prompt in all eight, and in the printed example (0.5B, first history) the answer was the most recent ticket in the list, "TK-5617"; I did not read all of the failed answers. That is the position effect of Section 6 in a small model: a fact in the first third of 3,200 tokens is not a fact the model reliably uses, and "does it fit" is not "will it be used".

The cut strategies lose the fact, as Program 1 predicted: **naive last-k** (816 tokens) had a pair problem in **8 of 8** histories and was right in 0; **atomic window**, **compact old** and the **model-written summary** were right in 0 of 8 for both models. The summary is the most expensive row (160 s for the 0.5B model and 407 s for the 1.5B on this shared machine, against 20 to 100 s for the other cut strategies) and it did not carry the fact into a right answer in any of the 16 runs; the summaries were not printed, so I cannot say what they contained.

Then the scratchpad rows, which are the surprise. The note **in a system message in the middle of the list** (the design of Program 1) was right in **0 of 8** for both models, although `check_pairs` was clean and the note was in the prompt: in the printed examples both models answered with the latest ticket in the window, "TK-5617". The same note written **in the user turn right beside the question** was right in **8 of 8** for the 0.5B model and in **1 of 8** for the 1.5B model. So the bigger model did *not* do better. In its printed example it answered with TK-3281, the first search result still visible in the window, which suggests (I did not read all eight answers) that it read "the first search" literally and trusted the history over the note. The follow-up program below changes only the wording next to the question, adding a sentence that says the oldest results were removed and that the notes are the only record of them.

```python
# Real model, real tokenizer: the same five strategies as Program 1 (saved as memory.py) plus one more, a summary written by the
# model itself, each asked "which ticket did the first search find?" over 8 different histories (different ids, filler and names).
import json, random, re, sys, time, torch
from transformers import AutoTokenizer, AutoModelForCausalLM
import memory as M

NAME = sys.argv[1] if len(sys.argv) > 1 else "Qwen/Qwen2.5-0.5B-Instruct"
tok = AutoTokenizer.from_pretrained(NAME); model = AutoModelForCausalLM.from_pretrained(NAME, dtype=torch.float32).eval()
M.tokens = lambda m: len(tok(json.dumps(m))["input_ids"])           # replace the characters/4 estimate with a real count
SCHEMA = [{"type": "function", "function": {"name": "search", "description": "Search the ticket system.", "parameters": {"type": "object", "properties": {"query": {"type": "string"}}, "required": ["query"]}}}]
NAMES = ["Maren", "Idris", "Chen", "Olu", "Sofia", "Tariq", "Lena", "Pavel"]

def make_history(seed, n=14):
    rng = random.Random(seed); ids = rng.sample(range(1000, 9999), n)
    ms = [M.SYSTEM, M.TASK]
    for i in range(1, n + 1):
        logs = " ".join(f"{rng.choice(['eu-north', 'us-east', 'eu-west'])} {rng.choice(['GET', 'POST'])} /v{rng.randint(1, 3)}/{rng.choice(['orders', 'users', 'items'])} {rng.choice([200, 200, 404, 500])} in {rng.randint(8, 400)} ms." for _ in range(9))
        fact = f"Ticket TK-{ids[i-1]} is assigned to {rng.choice(NAMES)} and is waiting for a reply." if i == 1 else f"Ticket TK-{ids[i-1]} is {rng.choice(['closed', 'open', 'on hold'])}."
        ms.append({"role": "assistant", "content": "", "tool_calls": [{"id": f"call_{i}", "type": "function", "function": {"name": "search", "arguments": json.dumps({"query": f"open tickets page {i}"})}}]})
        ms.append({"role": "tool", "tool_call_id": f"call_{i}", "content": fact + " " + logs})
    return ms, f"TK-{ids[0]}"

def render(ms, question):
    out = []
    for m in ms:
        m = dict(m)
        if m.get("tool_calls"): m["tool_calls"] = [{"type": "function", "function": {"name": c["function"]["name"], "arguments": json.loads(c["function"]["arguments"])}} for c in m["tool_calls"]]
        out.append({k: v for k, v in m.items() if k != "tool_call_id"} if m["role"] != "tool" else {"role": "tool", "content": m["content"]})
    return out + [{"role": "user", "content": question}]

def generate(messages, max_new=12):
    text = tok.apply_chat_template(messages, tools=SCHEMA, add_generation_prompt=True, tokenize=False)
    ids = tok(text, return_tensors="pt")
    with torch.no_grad(): out = model.generate(**ids, max_new_tokens=max_new, do_sample=False)
    return tok.decode(out[0, ids["input_ids"].shape[1]:], skip_special_tokens=True).strip(), ids["input_ids"].shape[1]

def summary_strategy(ms, budget):                                   # the model summarises the units that atomic_window would drop
    kept = M.atomic_window(ms, budget - 120); dropped = [m for m in ms[2:] if m not in kept]
    text = "\n".join(m["content"] for m in dropped if m["role"] == "tool")
    s, _ = generate([{"role": "user", "content": "Summarise the facts in these search results in two short sentences:\n" + text}], max_new=70)
    return kept[:2] + [{"role": "system", "content": "Summary of earlier steps: " + s}] + kept[2:]

BUDGET = 800; QUESTION = "Which ticket did the first search find? Reply with the ticket id only."
# Follow-up to q1.py: the note beside the question, in two wordings. "plain" is q1.py's; "explained" says why the history looks incomplete.
WORDINGS = {"plain": "Notes you wrote:\n- first ticket: {fact}\n\n",
            "explained": "The oldest search results were removed from this conversation to save space. Your notes are the only record of them.\nNotes you wrote:\n- first ticket: {fact}\n\n"}
print("model:", NAME, "| same 8 histories, atomic window, note beside the question")
print(f"{'wording':<12}{'mean prompt tokens':>19}{'right':>7}")
for label, template in WORDINGS.items():
    right = 0; sizes = []; example = ""; t0 = time.time()
    for seed in range(8):
        ms, want = make_history(seed)
        kept = M.atomic_window(ms, BUDGET - 80)
        answer, n = generate(render(kept, template.format(fact=want + ", assigned to someone") + QUESTION)); sizes.append(n); right += want in answer
        if seed == 0: example = f"wanted {want}, got {answer!r}"
    print(f"{label:<12}{sum(sizes)/len(sizes):>19,.0f}{right:>5}/8   ({time.time()-t0:.0f} s) e.g. {example}")
```

```text
model: Qwen/Qwen2.5-1.5B-Instruct | same 8 histories, atomic window, note beside the question
wording      mean prompt tokens  right
plain                       649    1/8   (75 s) e.g. wanted TK-7311, got 'TK-3281'
explained                   671    3/8   (67 s) e.g. wanted TK-7311, got 'TK-3281'
```

```text
model: Qwen/Qwen2.5-0.5B-Instruct | same 8 histories, atomic window, note beside the question
wording      mean prompt tokens  right
plain                       649    8/8   (20 s) e.g. wanted TK-7311, got 'TK-7311'
explained                   671    8/8   (24 s) e.g. wanted TK-7311, got 'TK-7311'
```

With the explanation the 1.5B model went from 1 of 8 to 3 of 8 and the 0.5B model stayed at 8 of 8. Three things follow. First, **where the note is and what it says about itself matter as much as whether it exists**: a note competes with a history that looks complete, and a model that follows the literal question will trust the history. Say in the prompt that the history is partial and the notes are the record. Second, **do not choose a memory design from one model**: the same prompt gave 8 of 8 and 1 of 8, in the opposite order to the model sizes, and the only way to know is the test of this section on the model you use, with the question whose evidence was cut. Third, **every number here is 8 histories**: read 0, 1, 3 and 8 of 8 as "fails", "mostly fails", "partly" and "works" and not as rates. The one design that gave a clean 8 of 8 on one model is a design you still have to verify on the next.

---

## 6. Going Deeper: Why Position Matters, and What the Literature Calls This

All pages in this section were opened on 2026-12-27.

**Position inside a long context.** Liu et al. (2023), *Lost in the Middle: How Language Models Use Long Contexts*, test models on multi-document question answering and key-value retrieval while moving the position of the relevant information. They report that performance is often highest when the relevant information is at the beginning or the end of the input context and degrades significantly when it is in the middle, a U-shaped curve, even for models built for long contexts. That is a result about the models they tested in 2023; check it for yours. The practical reading for an agent is not "never use long contexts" but "do not rely on the middle": put the notes and the task where they are read (near the start or the end), and do not assume that a fact in the thirtieth message of a long list is as available as one in the last.

**Context as a managed resource.** Packer et al. (2023), *MemGPT: Towards LLMs as Operating Systems*, borrow the idea of virtual memory: a limited main context and an external context, with the model itself calling functions to move information between them. That is the scratchpad of this lesson with the paging done by the model, and the long-term store of Lesson 11 behind it. Sumers et al. (2023), *Cognitive Architectures for Language Agents* (CoALA), describe working memory as the part that persists across the model calls of a decision cycle, and give it a place next to the long-term memories; in that vocabulary, the message list and the scratchpad are working memory. Neither paper's results are re-run here; they are the names for what the programs above do.

**Who writes the note.** Three designs exist. The *loop* writes it, by rules: after a tool result that matches a pattern, store the id. It is reliable and narrow. The *model* writes it by calling a `note` tool: flexible, and it forgets or writes the wrong thing like any model call. A *summariser* (a second call) rewrites the dropped part into a shorter text: it keeps what the summariser decides is important, which is not the same as what the final question needs, and it costs a model call each time. The measurement of Section 5 compares the last with the first; whichever you choose, test it on a question whose evidence was cut.

**Compaction is lossy by design.** A stub says that something was there and how big it was. That is often enough ("I already searched page 3"), and never enough to answer a question about its content. If a result is likely to matter later, extract the fact before eliding it, or keep the result in a store the agent can query again (Lesson 11), which is cheaper than keeping it in the prompt.

**Tool results are the bulk.** In Program 1 the tool messages are most of the tokens. Capping the size of an observation when it is produced (Lesson 06 shows a bounded output that is still valid JSON) is the first and cheapest cut, and it makes every later strategy work with smaller units.

**Pairs are a protocol, not a taste.** A list that cuts between a call and its result may be rejected by the API, or accepted and misread by the model. Test it in the same place you test for the budget: after any change to how the list is shortened, run the pairing check over a sample of real histories.

---

## 7. Hands-On Lab: Budgets, Stubs, Notes, and the Parity Trap

**Goal.** See how each strategy behaves as the budget changes, how the size of a stub moves the number of steps that fit, how a bounded pad evicts, and why the last-k strategy passes the pairing check for some values of k and fails for others.

**Setup.** The standard library, and Program 1 saved as `memory.py`.

```python
# Lab for Lesson 10: three experiments on Program 1 (saved as memory.py) and the budget arithmetic of Program 2.
import json
import memory as M

history = M.build_history()
print(f"Step 1: the same 30-message history under different budgets (fact needed from step 1; full history about {M.total(history)} tokens)")
print(f"  {'budget':>6}  {'naive last-k':<22}{'atomic window':<22}{'scratchpad':<22}")
for budget in (400, 700, 1200, 2000, 3000):
    cells = []
    for fn in (M.naive_window, M.atomic_window, lambda ms, b: M.scratchpad(ms, b, {"first ticket": "TK-4471, assigned to Maren"})):
        kept = fn(history, budget); ok = M.total(kept) <= budget
        cells.append(f"{len(kept):>2} msgs fact {'yes' if 'TK-4471' in json.dumps(kept) else 'no ':<3} {'fits' if ok else 'OVER'}")
    print(f"  {budget:>6}  " + "  ".join(f"{c:<20}" for c in cells))

print("\nStep 2: what one stub costs. Compaction keeps every call and replaces old observations by a stub; how many steps fit in the window?")
WINDOW, OUTPUT, SYSTEM, TOOLS = 8192, 1000, 400, 600
available = WINDOW - OUTPUT - SYSTEM - TOOLS
def steps_that_fit(keep_whole, d_obs=500, stub=20, d_call=60, overhead=0):
    n = 0
    while True:
        m = n + 1
        if overhead + m * d_call + min(m, keep_whole) * d_obs + max(0, m - keep_whole) * stub > available: return n
        n = m
for stub in (20, 60, 150):
    print(f"  stub of {stub:>3} tokens per elided observation: {steps_that_fit(3, stub=stub)} steps fit (last 3 observations in full)")
for overhead in (0, 300, 1000):
    print(f"  scratchpad of {overhead:>4} tokens re-sent every turn: {steps_that_fit(3, overhead=overhead)} steps fit")

print("\nStep 3: a scratchpad is bounded, so something is evicted. Notes written in order, pad of 3, goal pinned")
class Pad:
    def __init__(self, max_items): self.items, self.pinned, self.max_items = {}, set(), max_items
    def note(self, key, value, pin=False):
        self.items.pop(key, None); self.items[key] = value
        if pin: self.pinned.add(key)
        while len(self.items) > self.max_items:
            victim = next((k for k in self.items if k not in self.pinned), None)
            if victim is None: raise ValueError("pad full of pinned notes")
            del self.items[victim]
pad = Pad(3); pad.note("goal", "find the first ticket", pin=True)
for i, (k, v) in enumerate([("page 1", "6 tickets"), ("first ticket", "TK-4471"), ("page 2", "3 tickets"), ("page 3", "0 tickets")], 1):
    pad.note(k, v); print(f"  after note {i} ({k!r}): {list(pad.items)}")
print("  the fact 'first ticket' was written in note 2 and is evicted by note 4; pinned, it would have stayed, at the price of a slot")

print("\nPredict check: naive last-k with k = 1..10 messages kept after the task (budget ignored)")
for k in range(1, 11):
    kept = history[:2] + history[-k:]
    problems = M.check_pairs(kept)
    print(f"  k={k:>2}: {'ok' if not problems else problems[0]}")
```

**Output:**

```text
Step 1: the same 30-message history under different budgets (fact needed from step 1; full history about 2687 tokens)
  budget  naive last-k          atomic window         scratchpad            
     400   5 msgs fact no  fits   4 msgs fact no  fits   5 msgs fact yes fits
     700   7 msgs fact no  fits   8 msgs fact no  fits   9 msgs fact yes fits
    1200   7 msgs fact no  fits  14 msgs fact no  fits  13 msgs fact yes fits
    2000   7 msgs fact no  fits  22 msgs fact no  fits  23 msgs fact yes fits
    3000   7 msgs fact no  fits  30 msgs fact yes fits  31 msgs fact yes fits

Step 2: what one stub costs. Compaction keeps every call and replaces old observations by a stub; how many steps fit in the window?
  stub of  20 tokens per elided observation: 59 steps fit (last 3 observations in full)
  stub of  60 tokens per elided observation: 40 steps fit (last 3 observations in full)
  stub of 150 tokens per elided observation: 24 steps fit (last 3 observations in full)
  scratchpad of    0 tokens re-sent every turn: 59 steps fit
  scratchpad of  300 tokens re-sent every turn: 55 steps fit
  scratchpad of 1000 tokens re-sent every turn: 46 steps fit

Step 3: a scratchpad is bounded, so something is evicted. Notes written in order, pad of 3, goal pinned
  after note 1 ('page 1'): ['goal', 'page 1']
  after note 2 ('first ticket'): ['goal', 'page 1', 'first ticket']
  after note 3 ('page 2'): ['goal', 'first ticket', 'page 2']
  after note 4 ('page 3'): ['goal', 'page 2', 'page 3']
  the fact 'first ticket' was written in note 2 and is evicted by note 4; pinned, it would have stayed, at the price of a slot

Predict check: naive last-k with k = 1..10 messages kept after the task (budget ignored)
  k= 1: tool message call_14 has no tool_call before it
  k= 2: ok
  k= 3: tool message call_13 has no tool_call before it
  k= 4: ok
  k= 5: tool message call_12 has no tool_call before it
  k= 6: ok
  k= 7: tool message call_11 has no tool_call before it
  k= 8: ok
  k= 9: tool message call_10 has no tool_call before it
  k=10: ok
```

### Step 1: the budget sweep

From 400 to 2,000 tokens the atomic window never has the fact and the scratchpad always does; the naive window stays at 7 messages from 700 up because it never grows back after shrinking (it starts at five and only reduces). At 3,000 tokens the atomic window fits the whole history (30 messages) and finds the fact simply because nothing was cut. **Reading.** A cut strategy is not wrong at every budget. The question is which budget you will be at when the run gets long, and the answer for an agent is always "too small for the oldest facts".

### Step 2: the price of a stub and of a pad

With 20-token stubs 59 steps fit, with 60-token stubs 40, with 150-token stubs 24. A scratchpad that is re-sent every turn takes from the same budget: 300 tokens costs 4 steps (55 fit instead of 59), 1,000 tokens costs 13 (46). **Reading.** A stub that says what was searched (the query and the size of what was removed) is more useful and costs more; the pad is cheap as long as it is small. Both prices come out of the same 6,192 tokens, so decide the sizes together.

### Step 3: eviction

In a pad with room for three notes, the goal pinned, the notes `page 1`, `first ticket`, `page 2`, `page 3` written in turn: `page 1` goes first, then `first ticket`. **Reading.** First-in-first-out eviction keeps the newest notes, which is often right and here is wrong, because the oldest note was the one that mattered. Either pin it (and pay a slot), or eviction should be by value (Lesson 11 scores notes by recency, importance and relevance).

### Change one thing and predict

In Program 1, `naive_window` starts at k = 5 messages kept after the task. Suppose the budget is large enough that k never shrinks and you try k = 1, 2, 3, ... 10. **Predict** for which k the pairing check passes.

<details>
<summary>Answer</summary>

It passes for every even k and fails for every odd k (the last lines of the lab output). The history alternates assistant message, tool message, so the last k messages begin with a call only when k is even; when k is odd the first kept message is a tool message whose call was cut: `call_14` for k = 1, `call_13` for k = 3, and so on. A window of the last k *messages* is correct by accident of parity, and a change in how many messages one step produces (two parallel tool calls in one assistant message give three messages per step) turns a working window into a broken one. Cut by units.
</details>

### Step 4: ask your own model

Take the program of Section 5, change the question to one that needs a fact from the middle of the history (step 7, say) and run it. Which strategy loses it, and does the scratchpad still help if the note is about step 1? What would you have to write down to cover both?

### Stretch

Add a seventh strategy to Section 5: an atomic window plus a scratchpad that the loop fills by rule (every tool result that matches `TK-\d+` adds a note), and compare it with the model-written summary on the 8 histories. No solution is given.

### What you should have noticed

The window is a budget, and every strategy spends it differently. A cut by messages can break the call-and-result pairing by accident. A fact survives a cut only if it is written somewhere the cut does not reach, and that place must be bounded too.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: The API rejects a request after the history was trimmed.</b></summary>

**Situation.** Long conversations fail with an error about a tool result without its tool call, or about a tool call without a result. Short ones are fine.

**Question.** Where is the bug, and which test finds it?

**Answer.** In the trimming code, which cut between a call and its result. Run `check_pairs` over every list your trimming function returns, in a test that feeds it histories of many lengths and with parallel calls, and make the trimmer work on units. Log the pairing result in production so that a request that would be rejected is caught on your side.
</details>

<details>
<summary><b>Checkpoint 2: The agent forgets the user's constraint after twenty steps.</b></summary>

**Situation.** A constraint stated in the task ("only tickets from the last 7 days") is respected early and ignored late. The first message is still in the list.

**Question.** What do you check, and what do you change?

**Answer.** First check whether it is still in the prompt after trimming (print the window for the failing step). If it is, the cause may be position or distraction rather than absence, in line with the position results of Section 6: restate the task and constraints in a pinned note near the end of the prompt on every turn. If it is not, the trimmer dropped the first user message: keep the system prompt and the task as fixed parts, as Program 1 does.
</details>

<details>
<summary><b>Checkpoint 3: The summary step makes answers worse.</b></summary>

**Situation.** You added a model-written summary of dropped steps. Costs went up and answers on later questions got worse.

**Question.** How do you decide whether to keep it?

**Answer.** Build a test of questions whose evidence is in the part that is summarised (as in Section 5), and run it with and without the summary, counting right answers and tokens. A summary that does not keep the facts the questions need is a cost with no benefit. If it helps for some kinds of fact, extract those facts by rule instead of summarising everything.
</details>

---

## Key takeaways

- **Where does an agent's short-term memory live?** In the message list of the next call; a fact that is not in that list is not known to the model, whatever happened earlier.
- **Why cut the list in units rather than in messages?** Because a tool result must follow its tool call: the Anthropic documentation says tool results must immediately follow their tool use blocks, and Program 1's last-k window broke that rule for every odd k.
- **How many steps fit in a window?** It depends on what is kept: in the arithmetic of Section 3 (6,192 history tokens, 60-token calls, 500-token observations) 11 steps with everything, 59 with the last three observations and 20-token stubs, 71 with only the last.
- **What does compaction lose?** The content of old observations; it keeps the shape of the run, and cannot answer a question about what an elided result said.
- **What keeps a fact through the cuts?** A note in a bounded scratchpad that the loop re-sends each turn; in Program 1 only the scratchpad strategy held the fact within the 700-token budget.
- **Who should write the notes?** Code rules are reliable and narrow, the model is flexible and fallible, and a summariser keeps what it judges important; test whichever you choose on questions whose evidence was cut.
- **What is the cost of a scratchpad?** The tokens it takes from the budget every turn: a 1,000-token pad cost 13 of the 59 steps in the lab.
- **Does a fact in the prompt become a fact in the answer?** Not always: with the whole history kept, both small models found the fact from step 1 in only 4 of 8 runs, and a note in the middle of the list was used in 0 of 8; written beside the question it worked 8 of 8 for one model and 1 of 8 for the other, and Liu et al. report the same kind of position effect.

## Glossary: terms in one line

- **short-term memory**: the messages in the prompt of the next model call.
- **context window**: the maximum number of tokens a model can read in one call, which the prompt and the reply share.
- **window (strategy)**: the part of the message list that is kept when the whole does not fit.
- **unit**: an assistant tool call together with the tool messages that answer it; the smallest piece that can be cut safely.
- **orphan tool message**: a tool message whose tool call is not in the list.
- **compaction**: replacing old content by something shorter, such as a stub.
- **stub**: a short placeholder left where an observation was removed.
- **scratchpad**: a small bounded store of notes that the loop puts into every prompt.
- **pinning**: marking a note so that eviction never removes it.
- **eviction**: removing a note to make room for a new one.

---

## Further Reading & Sources

All of these were opened for this lesson on 2026-12-27.

- [Handle tool calls (Anthropic)](https://platform.claude.com/docs/en/agents-and-tools/tool-use/handle-tool-calls) - tool results must immediately follow their tool use blocks, and the error message for a list that breaks the rule.
- [Lost in the Middle: How Language Models Use Long Contexts (Liu et al., 2023)](https://arxiv.org/abs/2307.03172) - performance by position of the relevant information.
- [MemGPT: Towards LLMs as Operating Systems (Packer et al., 2023)](https://arxiv.org/abs/2310.08560) - main context and external context, with function calls to move data between them.
- [Cognitive Architectures for Language Agents (Sumers et al., 2023)](https://arxiv.org/abs/2309.02427) - working memory and long-term memories for language agents.
- [Qwen/Qwen2.5-0.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct) and [Qwen/Qwen2.5-1.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct) - the models of Section 5.
- Related lessons: [Lesson 07: The agent loop, termination and limits](../07-the-agent-loop-termination-and-limits/README.md), [Lesson 06: Tool execution and error handling](../06-tool-execution-and-error-handling/README.md), [Context windows explained](../../01-tokens-and-language-modeling/11-context-windows-explained/README.md) and [Compaction and summarisation](../../24-context-engineering/03-compaction-and-summarisation/README.md).

---

## Next

Continue to **[11-memory-long-term-and-vector-backed](../11-memory-long-term-and-vector-backed/README.md)**: facts that must outlive the run, stored outside the prompt and found again by meaning, with real embeddings and an index.
