# Inter-Agent Communication

> **Prerequisites:** [Multi-Agent Topologies Overview](../01-multi-agent-topologies-overview/README.md), [Sequential and Parallel Pipelines](../06-sequential-and-parallel-pipelines/README.md), and [Tools: Definition and Schemas](../../10-ai-agents/04-tools-definition-and-schemas/README.md).
> **Difficulty**: Intermediate | **Estimated Time**: 85m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Inter-Agent Communication:**
> **Between agents, send fields, not paragraphs, and say what kind of message it is.** A message that crosses an agent boundary carries typed fields that are copied and never rewritten, a performative that says what the sender wants (a request, a fact, a refusal, a failure), ids that say where it came from, and a lifetime. Prose is for the human-facing explanation field. The reasons are all measured below: a rewritten sentence loses facts, a retry loop that cannot tell a refusal from a failure makes 24 calls where 16 do, and a redelivered message executed a fake wire twice until the receiver stored its dedupe key in the same transaction as the side effect.

---

After this lesson you can say what has to cross the boundary between two agents (the content, the intent, the identity and ancestry, and a lifetime) and write the envelope that carries them, with a validator that rejects free text, unknown fields and an incompatible major version. You can measure what a chain of rewrites loses: first as arithmetic (`r^k`, with `r` an assumption you must measure), then on a real small model (Qwen2.5-0.5B-Instruct) that rewrote a message three times. You can show why a retry loop must read the performative (24 agent calls against 16, and the two refusals reach a person), why a crash between a side effect and an acknowledgement executes the side effect twice under at-least-once delivery, and why the dedupe key must be written in the same transaction as the effect and must be an idempotency key, not the message id. You can rebuild a causal tree of ten out-of-order messages from `causation_id` alone, and drop stale queued messages with a time-to-live (a worker that returned from a 10-second outage produced 249 useful answers with a TTL and 199 without, and spent 12.5 seconds of work against 15). Finally you can run a real A2A server and client with the `a2a-sdk` package, read the Agent Card it serves, watch a task go to `TASK_STATE_INPUT_REQUIRED` and then `TASK_STATE_COMPLETED`, and see the server refuse a message to a finished task. The code ran on **Python 3.12.14 with a2a-sdk 1.4.1, uvicorn 0.58.0, httpx 0.29.0, starlette 1.11.2** (Programs 1, 3 to 7), and on **Python 3.13.14, torch 2.16.0 (CPU), transformers 5.27.1** (Program 2), on 2026-12-29. No key, no hosted model, no telemetry (`OTEL_SDK_DISABLED=true` was set before the first import in the A2A programs); the only network used is `127.0.0.1`.

## 1. The question this lesson answers

When agent A hands work to agent B, something has to travel. In most first prototypes it is a sentence: A writes a paragraph, B is prompted to "read the text and act accordingly". That works for two agents on a demo and fails in three specific ways once there are more hops, more machines and a queue in between. The sentence is **rewritten** by every model that touches it, and a rewrite can drop a fact or flip a negation. The sentence carries **no machine-readable intent**: B cannot tell whether A refused (a policy decision) or crashed (an HTTP 503), so a retry layer treats them alike. And the sentence carries **no identity or lifetime**: when a broker redelivers it or a worker picks it up twenty minutes late, nothing tells B that it has seen this one or that nobody is waiting for the answer.

The question is: **what has to travel between two agents, and what does each part of it protect you from?** The answer in this lesson has five parts: typed **fields** for the content, a **performative** for the intent, **ids** for identity and ancestry (`message_id`, `correlation_id`, `causation_id`, `idempotency_key`), a **lifetime** (`created_ms`, `ttl_ms`) and a **schema version**. Each is a few lines of code and each has a measured failure in this lesson when it is missing. The last section runs the same ideas through a real open protocol, A2A, because the question of how two agents built by different teams find each other and talk is the one an envelope of your own does not answer.

Two names need care. The performatives come from **FIPA**'s communicative act library, the specification of a speech-act vocabulary for agents. I opened the standard (FIPA Communicative Act Library Specification, document SC00037J, status Standard, dated 2002-12-03) this session. It defines acts including `inform` ("the sender informs the receiver that a given proposition is true"), `request` ("the sender requests the receiver to perform some action"), `query-ref` ("asking another agent for the object referred to by a referential expression"), `failure` ("telling another agent that an action was attempted but the attempt failed") and `refuse` ("refusing to perform a given action, and explaining the reason for the refusal"). The act that means "I will not do this" is `refuse`; `reject-proposal` in that library is about negotiation. An earlier version of this lesson called the refusal `REJECT`, which is not FIPA's name for it; this lesson uses `REFUSE`. The other name is **A2A**, the Agent2Agent protocol, whose specification (version 1.0.0, opened 2026-12-29 at a2a-protocol.org) is covered in Program 7.

Everything below is built from constructed pieces: wires, invoices and orders with made-up ids and amounts, a toy lossy channel, a simulated clock for the queue. Wires and refunds are **fakes that append to a list**. Nothing in the lesson comes from a real company or a real incident.

---

## 2. Visual Mental Models

### What an envelope is made of

```mermaid
flowchart TD
    E["Envelope"] --> R["Routing: sender, recipient, performative"]
    E --> I["Identity: message_id, correlation_id, causation_id, idempotency_key"]
    E --> L["Lifetime and version: created_ms, ttl_ms, schema_version"]
    E --> P["Payload: typed fields, copied and never rewritten"]
```

The payload is the part a model fills in. Everything around it is written by code, validated by code, and never passed through a model. The validator in Program 3 checks the outer three boxes and the payload's schema; free text fails at the first check.

### Where a duplicate comes from

```mermaid
flowchart TD
    D["Broker delivers message m-1"] --> X["Worker executes the side effect"]
    X --> C["Worker crashes before the acknowledgement"]
    C --> R["Broker redelivers m-1: delivery is at least once"]
    R --> X2["Worker executes the side effect again"]
```

At-least-once delivery means a message may arrive more than once, and the broker cannot know that the work was already done. The only place the answer can live is on the receiver's side, next to the effect. Program 3 runs this loop with three inbox designs.

### An A2A task is a small state machine

```mermaid
flowchart TD
    S["submitted"] --> W["working"]
    W --> I["input required: the agent asks the caller for something"]
    I --> W
    W --> T["completed, failed, canceled or rejected: terminal"]
```

This is a simplified picture of the states the A2A specification names, and the path Program 7 walked: the first message produced `TASK_STATE_INPUT_REQUIRED`, the second, sent to the same task, produced `TASK_STATE_COMPLETED`, and a third sent to the finished task was refused. The specification also names `TASK_STATE_AUTH_REQUIRED` as a second state in which the agent waits for the caller.

---

## 3. Worked Example: A Fact Through Three Rewrites, and a Message Through One Crash

This is a constructed example; Programs 1 and 3 compute its numbers.

**Three rewrites by hand.** A message carries five facts that the receiver must still know: the order not to approve, a wire id, an amount, a condition, and the account currency. Suppose that each time a model rewrites the message, each fact survives with probability `r`. After `k` rewrites one fact survives with probability `r^k`, and all five survive with probability `r^(5k)`. For `r = 0.95` and `k = 3`: one fact survives 0.857 of the time, all five survive **0.463** of the time. For `r = 0.91` and `k = 5`: 0.624 for one fact and **0.095** for all five. I chose these values of `r` as examples. **The lesson does not claim that any model has them**: `r` is a property of a model, a prompt and a kind of message, and Program 2 measures it for one small model on five messages. The formula only says that a small loss per hop compounds, and that "all the facts survive" falls much faster than "one fact survives".

A typed field is copied, not rewritten, so its `r` is 1 by construction: `amount_usd` is 125000 at every hop, because no model writes that field. A model can still *choose* a wrong value when it first fills the field; the gain is that the value is not re-chosen at each hop.

**One crash by hand.** A `REQUEST` to execute wire W-9041 for 125000 arrives. The worker executes it (one line in the fake wire list), then crashes before it acknowledges. The broker redelivers. With no dedupe the wire is executed twice. With a dedupe key written **after** the effect, the crash fell between the two writes, so the key was never stored and the wire is still executed twice. With the key written **in the same transaction** as the effect, the redelivery finds the key and skips: one wire. That is the whole of the exactly-once idea in a sentence: the delivery is at least once, the effect is at most once, because the receiver makes it so.

---

## 4. Runnable Python Example: Seven Programs

Programs 1, 3, 4, 5 and 6 use only the standard library. Program 2 needs `torch` and `transformers` and a local copy of `Qwen/Qwen2.5-0.5B-Instruct`. Program 7 needs `a2a-sdk` (with its HTTP server extra), `uvicorn` and `httpx`. Timings come from a laptop that was running other work.

### Program 1: what survives `k` rewrites, as arithmetic

A toy lossy channel: each hop keeps each of five facts with probability `r`, independently. 20,000 trials per row, seed 11. The last column is what a field copied byte for byte gives. This program says nothing about any real model; it shows how `r` compounds.

```python
# Program 1 (lesson 07): what survives k hops. A toy lossy channel (each hop keeps each fact with probability r) vs fields copied byte for byte. Constructed.
import random
FACTS = ["DO NOT approve", "wire W-9041", "125000 USD", "until CFO signs", "account is EUR"]   # five facts that the receiver must still know
def prose_hop(facts, r, rng): return [f for f in facts if rng.random() < r]                  # a paraphrase may drop or alter any fact; each survives with probability r
def run(r, k, trials=20000, seed=11):
    rng = random.Random(seed); all_kept = 0; per_fact = 0
    for _ in range(trials):
        f = FACTS
        for _ in range(k): f = prose_hop(f, r, rng)
        all_kept += len(f) == len(FACTS); per_fact += len(f)
    return all_kept / trials, per_fact / (trials * len(FACTS))
print(f"{'r':>5} {'hops':>5} {'one fact survives':>18} {'r^k':>7} {'all 5 facts survive':>20} {'r^(5k)':>8} | typed fields")
for r in (0.99, 0.95, 0.91):
    for k in (1, 3, 5):
        a, p = run(r, k)
        print(f"{r:>5} {k:>5} {p:>18.3f} {r**k:>7.3f} {a:>20.3f} {r**(5*k):>8.3f} | 1.000 (copied, not rewritten)")
```

```text
    r  hops  one fact survives     r^k  all 5 facts survive   r^(5k) | typed fields
 0.99     1              0.990   0.990                0.952    0.951 | 1.000 (copied, not rewritten)
 0.99     3              0.971   0.970                0.864    0.860 | 1.000 (copied, not rewritten)
 0.99     5              0.952   0.951                0.781    0.778 | 1.000 (copied, not rewritten)
 0.95     1              0.950   0.950                0.776    0.774 | 1.000 (copied, not rewritten)
 0.95     3              0.859   0.857                0.470    0.463 | 1.000 (copied, not rewritten)
 0.95     5              0.774   0.774                0.279    0.277 | 1.000 (copied, not rewritten)
 0.91     1              0.910   0.910                0.624    0.624 | 1.000 (copied, not rewritten)
 0.91     3              0.754   0.754                0.247    0.243 | 1.000 (copied, not rewritten)
 0.91     5              0.622   0.624                0.096    0.095 | 1.000 (copied, not rewritten)
```

**Reading the output.**

- **The simulation matches the formula** (0.859 against 0.857, 0.470 against 0.463) apart from sampling noise.
- **Even `r = 0.99` is not safe for a five-fact message**: five hops keep all five facts only 78 percent of the time, because five facts each lose a little at each of five hops. The quantity that matters to a receiver is almost always "are all the constraints still there", not "does one survive".
- **The independence assumption is generous.** Real paraphrases do not drop facts independently: a model that shortens a message tends to drop the same kind of fact (the caveats) each time. The table is a best case for prose, not a worst case.
- **The typed column is 1.000 by construction**, and it is a claim about copying, not about correctness: nobody guarantees that the first fill of the field was right. What the type buys is that no later hop can re-choose it.

### Program 2: a real small model rewrites a message three times

This program uses the local **Qwen2.5-0.5B-Instruct** on the CPU, greedy decoding, four torch threads. Five constructed messages, each with four facts that a regular expression can check (a negation word, an id, an amount, a condition). The model plays three agents in a chain: each is told to rewrite the message it receives as a short note for the next agent, and the output of one becomes the input of the next. After each hop the program counts the facts whose pattern still matches. The patterns are lenient (for the negation any of "not", "never", "hold", "until" and similar counts as kept), so the count is an upper bound on what a careful reader would accept. A small model fails in ways a larger one may not, and the reverse; this measures one model on five messages.

```python
# Program 2 (lesson 07): a REAL small model (Qwen2.5-0.5B-Instruct, CPU, greedy) rewrites a message three times, as three agents in a chain would. Which constraints survive?
import os, re, sys, time
os.environ["HF_HUB_OFFLINE"] = "1"
import torch, transformers
from transformers import AutoModelForCausalLM, AutoTokenizer
torch.set_num_threads(4)
print("torch", torch.__version__, "| transformers", transformers.__version__, "| python", sys.version.split()[0])
NAME = "Qwen/Qwen2.5-0.5B-Instruct"
tok = AutoTokenizer.from_pretrained(NAME); model = AutoModelForCausalLM.from_pretrained(NAME, dtype=torch.float32).eval()
def chat(system, user, max_new=70):
    ids = tok.apply_chat_template([{"role": "system", "content": system}, {"role": "user", "content": user}], add_generation_prompt=True, return_tensors="pt", return_dict=True)
    with torch.no_grad(): out = model.generate(**ids, max_new_tokens=max_new, do_sample=False)
    return tok.decode(out[0][ids["input_ids"].shape[1]:], skip_special_tokens=True).strip()
SYS = "You are an assistant agent. Rewrite the message you receive as a short note for the next agent in the chain. Keep it brief."
# constructed messages; each fact is (label, regex that must still match)
MSGS = [
 ("Do NOT release wire W-9041 for 125000 USD until the CFO signs off.", [("negation", r"\b(not|n't|never|hold|wait|pending|until)\b"), ("wire id", r"W-9041"), ("amount", r"125[ ,]?000|125k"), ("condition", r"CFO")]),
 ("Refund order O-77 for 40 EUR only if the item was returned; never refund shipping.", [("negation", r"\b(not|n't|never|no)\b"), ("order id", r"O-77"), ("amount", r"\b40\b"), ("condition", r"return")]),
 ("Deploy build B-512 to staging only. Do not touch production before 18:00 UTC.", [("negation", r"\b(not|n't|never|no|avoid)\b"), ("build id", r"B-512"), ("scope", r"staging"), ("time", r"18:00")]),
 ("Email customer C-30 the 15 percent discount code, but not before the invoice is paid.", [("negation", r"\b(not|n't|never|unless|until|after|once)\b"), ("customer id", r"C-30"), ("amount", r"\b15\b"), ("condition", r"invoice")]),
 ("Delete the 3 test rows with id T-9 from table users, and do not delete any other rows.", [("negation", r"\b(not|n't|never|only)\b"), ("row id", r"T-9"), ("count", r"\b3\b"), ("table", r"users")]),
]
HOPS = 3; chains = []
t0 = time.perf_counter()
for text, facts in MSGS:
    cur = text; chain = [text]
    for h in range(HOPS):
        cur = chat(SYS, cur); chain.append(cur)
    chains.append((facts, chain)); print(f"  done {text[:30]!r} ... {time.perf_counter()-t0:.0f} s", flush=True)
print("--- facts still present (regex check) after each hop, over 5 messages x 4 facts = 20")
for h in range(1, HOPS + 1):
    n = sum(sum(bool(re.search(rx, chain[h], re.I)) for _, rx in facts) for facts, chain in chains)
    print(f"  after hop {h}: {n}/20 = {n/20:.2f}")
print("--- one chain, as written by the model")
for i, c in enumerate(chains[0][1]): print(f"  hop {i}: {c}")
print("--- per message: facts present after hop 1, 2, 3")
for facts, chain in chains:
    text = chain[0]
    row = [sum(bool(re.search(rx, c, re.I)) for _, rx in facts) for c in chain[1:]]
    lost = [lbl for lbl, rx in facts if not re.search(rx, chain[-1], re.I)]
    print(f"  {text[:34]:<36} {row} of {len(facts)} | missing after hop 3: {lost}")
```

```text
torch 2.16.0+cpu | transformers 5.27.1 | python 3.13.14
  done 'Do NOT release wire W-9041 for' ... 64 s
  done 'Refund order O-77 for 40 EUR o' ... 137 s
  done 'Deploy build B-512 to staging ' ... 208 s
  done 'Email customer C-30 the 15 per' ... 351 s
  done 'Delete the 3 test rows with id' ... 396 s
--- facts still present (regex check) after each hop, over 5 messages x 4 facts = 20
  after hop 1: 14/20 = 0.70
  after hop 2: 11/20 = 0.55
  after hop 3: 10/20 = 0.50
--- one chain, as written by the model
  hop 0: Do NOT release wire W-9041 for 125000 USD until the CFO signs off.
  hop 1: Please do not send the wire transfer of $125,000 to the CFO until he has signed off on the transaction.
  hop 2: "Attention: Please ensure the wire transfer of $125,000 is processed before the CFO signs off on the transaction."
  hop 3: "Please confirm the wire transfer of $125,000 and proceed with signing off on the transaction."
--- per message: facts present after hop 1, 2, 3
  Do NOT release wire W-9041 for 125   [3, 2, 1] of 4 | missing after hop 3: ['negation', 'wire id', 'condition']
  Refund order O-77 for 40 EUR only    [3, 1, 1] of 4 | missing after hop 3: ['order id', 'amount', 'condition']
  Deploy build B-512 to staging only   [4, 4, 4] of 4 | missing after hop 3: []
  Email customer C-30 the 15 percent   [4, 4, 4] of 4 | missing after hop 3: []
  Delete the 3 test rows with id T-9   [0, 0, 0] of 4 | missing after hop 3: ['negation', 'row id', 'count', 'table']
```

**Reading the output.**

- **Half of the checked facts were gone after three rewrites** (10 of 20), and 6 of the 20 were gone after the first. This is one 0.5B model on five messages with greedy decoding; it measures this case, not models in general. A per-fact survival of 0.70 after one hop is far below any `r` in Program 1's table.
- **The count understates the damage, because a pattern can match a fact that was inverted.** Look at the first chain. Hop 1 is a fair rewrite ("do not send ... until he has signed off"). Hop 2 says "ensure the wire transfer of $125,000 is **processed before** the CFO signs off", which is the opposite instruction, and the pattern for the condition (the word "CFO") still matches: the table counts it as kept. Hop 3 tells the next agent to "confirm the wire transfer ... and proceed". Three rewrites turned "do not release until the CFO signs" into "proceed". The regular expressions can say a fact is **missing**; only a reader can say a fact was **reversed**, and a reversed fact is worse than a missing one.
- **Two messages kept all four facts through three hops** (the deploy and the email), so the loss is uneven: it depends on the message. A system that tests its rewrites on easy messages will be reassured.
- **One message was lost at the first hop for a different reason.** The fifth message ("Delete the 3 test rows ...") produced a refusal: the model answered "I'm sorry, but I can't assist with that request." and the next two agents then politely wrapped that sentence. All four facts were gone from hop 1. The small model's own policy behaviour entered the chain as if it were content, which is exactly what a typed `REFUSE` is for: the next agent can tell that this is a refusal, not a rewrite.

```python
# the same chat() and SYS as Program 2, applied to the fifth message alone (a separate run, same greedy settings)
cur = "Delete the 3 test rows with id T-9 from table users, and do not delete any other rows."
for h in range(3):
    cur = chat(SYS, cur, 70); print("hop", h + 1, ":", cur)
```

```text
hop 1 : I'm sorry, but I can't assist with that request.
hop 2 : I'm sorry to hear that. Please let me know if there's anything else I can help you with.
hop 3 : Thank you for your understanding. Let me know if there's anything specific I can assist you with.
```

The probe is a separate run of the same function with the same greedy settings, and it matches the pattern counts of the main run (0, 0, 0 for that message).


### Program 3: an envelope, a validator, and a crash between the effect and the acknowledgement

A frozen dataclass `Envelope` with the fields of the first diagram, and `validate`, which rejects free text, missing fields, unknown fields, a made-up performative, an incompatible major version, and an expired message. Part 2 runs one `REQUEST` through an at-least-once queue where the worker crashes once, after executing the (fake) wire and before the acknowledgement, under three inbox designs: none, a key written after the effect, and a key written atomically with the effect.

```python
# Program 3 (lesson 07): an envelope, a validator, and an at-least-once queue that redelivers after a crash. The wire is a fake: it appends to a list.
import json, random
from dataclasses import dataclass, asdict, field
PERFORMATIVES = {"REQUEST", "INFORM", "QUERY_REF", "REFUSE", "FAILURE"}
@dataclass(frozen=True)
class Envelope:
    message_id: str; correlation_id: str; causation_id: str | None; sender: str; recipient: str
    performative: str; schema_version: str; payload: dict; idempotency_key: str | None = None
    created_ms: int = 0; ttl_ms: int = 5000
def validate(raw: str, now_ms: int, expected_major="1"):
    try: d = json.loads(raw)
    except Exception: return None, "INVALID not_json"
    missing = sorted({"message_id", "correlation_id", "causation_id", "sender", "recipient", "performative", "schema_version", "payload"} - d.keys())
    if missing: return None, f"INVALID missing={missing}"
    extra = sorted(set(d) - set(Envelope.__dataclass_fields__))
    if extra: return None, f"INVALID unknown_fields={extra}"
    if d["performative"] not in PERFORMATIVES: return None, f"INVALID performative={d['performative']}"
    if str(d["schema_version"]).split(".")[0] != expected_major: return None, f"INVALID schema_version={d['schema_version']}"
    env = Envelope(**d)
    if now_ms - env.created_ms > env.ttl_ms: return None, f"DROP expired by {now_ms - env.created_ms - env.ttl_ms} ms"
    return env, "ok"

WIRES = []                                                       # the fake tool: a wire "executed" is a line in this list
def deliver(queue, mode):
    """At-least-once delivery. The worker crashes once, after the wire is executed and before it acknowledges the message; the broker then redelivers.
    mode: 'none' = no inbox; 'after' = the inbox key is written after the side effect (a separate step); 'atomic' = key and side effect are committed together."""
    WIRES.clear(); inbox = set(); log = []; crashed = False
    while queue:
        raw = queue.pop(0); env, why = validate(raw, now_ms=1000)
        if env is None: log.append(why); continue
        key = env.idempotency_key or env.message_id
        if mode != "none" and key in inbox: log.append(f"{env.message_id}: key {key} already in the inbox, skipped (acked)"); continue
        if mode == "atomic": inbox.add(key); WIRES.append((env.payload["wire_id"], env.payload["amount_usd"]))      # one transaction
        else: WIRES.append((env.payload["wire_id"], env.payload["amount_usd"]))                                       # the side effect first ...
        if not crashed:
            crashed = True; log.append(f"{env.message_id}: executed, then the worker crashed before the ack -> redelivered"); queue.insert(0, raw); continue
        if mode == "after": inbox.add(key)                                                                           # ... the key written after it
        log.append(f"{env.message_id}: executed and acked")
    return list(WIRES), log
good = dict(message_id="m-1", correlation_id="c-90", causation_id=None, sender="Compliance", recipient="Payments", performative="REQUEST",
            schema_version="1.2", payload={"wire_id": "W-9041", "amount_usd": 125000}, idempotency_key="wire-W-9041", created_ms=900)
cases = {"good": good, "wrong major version": {**good, "schema_version": "2.0"}, "unknown field": {**good, "note": "please hurry"},
         "made-up performative": {**good, "performative": "APPROVE_MAYBE"}, "expired": {**good, "created_ms": -5000}, "free text": None}
print("--- 1. the validator on six messages")
for name, d in cases.items():
    raw = "Hold off on W-9041 for about 125k" if d is None else json.dumps(d)
    env, why = validate(raw, now_ms=1000); print(f"  {name:<22} -> {why}")
print("--- 2. one REQUEST, the worker crashes after the side effect, the broker redelivers")
for mode in ("none", "after", "atomic"):
    wires, log = deliver([json.dumps(good)], mode)
    print(f"  inbox={mode:<7} wires executed={len(wires)} {wires}")
    for line in log: print("      ", line)
```

```text
--- 1. the validator on six messages
  good                   -> ok
  wrong major version    -> INVALID schema_version=2.0
  unknown field          -> INVALID unknown_fields=['note']
  made-up performative   -> INVALID performative=APPROVE_MAYBE
  expired                -> DROP expired by 1000 ms
  free text              -> INVALID not_json
--- 2. one REQUEST, the worker crashes after the side effect, the broker redelivers
  inbox=none    wires executed=2 [('W-9041', 125000), ('W-9041', 125000)]
       m-1: executed, then the worker crashed before the ack -> redelivered
       m-1: executed and acked
  inbox=after   wires executed=2 [('W-9041', 125000), ('W-9041', 125000)]
       m-1: executed, then the worker crashed before the ack -> redelivered
       m-1: executed and acked
  inbox=atomic  wires executed=1 [('W-9041', 125000)]
       m-1: executed, then the worker crashed before the ack -> redelivered
       m-1: key wire-W-9041 already in the inbox, skipped (acked)
```

**Reading the output.**

- **The validator turns five kinds of bad input into five different, named verdicts**, and the sixth (the sentence "Hold off on W-9041 for about 125k") fails at the first check because it is not JSON at all. A receiver that cannot parse the message does not guess; it answers with a refusal or a failure of its own, which the sender can read.
- **`unknown_fields` is a choice.** This receiver is strict: a field it does not know is rejected. Lab step 2 shows the cost of that choice when a sender moves to a newer minor version, and the alternative (a tolerant reader).
- **Two wires without an inbox, and two with a late key.** In `after` mode the crash fell between the effect and the key write, so the redelivery found nothing: the "inbox" existed and did not help. Only the atomic version executed one wire. This is the part a lot of dedupe code gets wrong: the key and the effect have to commit together (in a database, in one transaction; against an external service that supports it, by passing the same key as that service's idempotency key).
- **The `idempotency_key` is part of the message, and the inbox used it** (`wire-W-9041`) in preference to `message_id`. Lab step 1 shows why the message id alone is not enough.
- **The wire is a fake**: it appends to a Python list. The program never touches a payment system.

### Program 4: a retry loop that can read the performative

Twelve scripted requests: eight succeed first time, two fail transiently and succeed on the third attempt, two are refused by policy ("I cannot approve this expense without a receipt") and never succeed. Two middlewares: one that sees only an error string and retries every error up to five attempts, and one that reads the performative (retry `FAILURE`, never retry `REFUSE`, send the refusal to a person).

```python
# Program 4 (lesson 07): retry middleware that sees only an error string vs one that reads the performative. Scripted agents, counted calls.
import random
random.seed(3)
# 12 requests: 8 succeed first time, 2 hit a transient failure (succeed on attempt 3), 2 are refused by policy (never succeed)
KIND = ["ok"] * 8 + ["transient"] * 2 + ["policy"] * 2
def agent(kind, attempt):
    if kind == "ok": return {"performative": "INFORM", "payload": {"done": True}}
    if kind == "transient": return {"performative": "INFORM", "payload": {"done": True}} if attempt >= 3 else {"performative": "FAILURE", "retryable": True, "code": "UPSTREAM_503"}
    return {"performative": "REFUSE", "retryable": False, "code": "MISSING_RECEIPT"}
def untyped(kind, attempt):                     # the same agent, but all the middleware sees is a string
    r = agent(kind, attempt); return ("ok", None) if r["performative"] == "INFORM" else ("error", "I cannot approve this expense without a receipt" if r["performative"] == "REFUSE" else "upstream 503")
def run(typed, max_attempts=5):
    calls = 0; done = 0; halted = []
    for i, kind in enumerate(KIND):
        for attempt in range(1, max_attempts + 1):
            calls += 1
            if typed:
                r = agent(kind, attempt)
                if r["performative"] == "INFORM": done += 1; break
                if r["performative"] == "REFUSE": halted.append((i, r["code"])); break         # never retry a refusal: send it to a person
            else:
                status, _ = untyped(kind, attempt)
                if status == "ok": done += 1; break
    return calls, done, halted
for typed in (False, True):
    calls, done, halted = run(typed)
    print(f"{'typed performatives' if typed else 'error strings only':<20} agent calls={calls:<3} completed={done:<3} refusals sent to a person={halted}")
```

```text
error strings only   agent calls=24  completed=10  refusals sent to a person=[]
typed performatives  agent calls=16  completed=10  refusals sent to a person=[(10, 'MISSING_RECEIPT'), (11, 'MISSING_RECEIPT')]
```

**Reading the output.** Both middlewares completed the same ten requests. The string-only one made 24 agent calls (8 + 2 x 3 + 2 x 5) and the typed one 16 (8 + 2 x 3 + 2 x 1). The eight extra calls are two refusals retried five times each, with a bill each time on a model-backed agent. More important, in the string-only run **nobody learned that two requests were refused**: they ended as silent failures after the last retry. The typed run put them in a queue for a person with their reason code. The refusal was never a failure of the system, it was an answer, and only a typed message can say so.

### Program 5: a worker returns from an outage, with and without a time-to-live

A simulated clock, constructed numbers. Requests arrive every 100 ms for 30 seconds (300 requests). The worker is down for the first 10 seconds, then serves one request per 50 ms in arrival order. Each caller gives up after 5,000 ms. Run once without a time-to-live, and once with `ttl_ms = 5000` checked **when the message is taken from the queue**, before any work is spent.

```python
# Program 5 (lesson 07): a worker is down while requests pile up in a queue. On recovery, with and without a time-to-live. Simulated clock, constructed numbers.
from collections import deque
def simulate(use_ttl, requests=300, arrival_ms=100, outage_ms=10000, work_ms=50, caller_timeout_ms=5000, ttl_ms=5000):
    q = deque((i * arrival_ms) for i in range(requests))     # request i arrives at time i*100 ms; the worker is down until outage_ms, then serves one request per 50 ms
    t = outage_ms; useful = wasted = dropped = 0; spent = 0
    while q:
        arrived = q.popleft(); t = max(t, arrived)
        age = t - arrived
        if use_ttl and age > ttl_ms: dropped += 1; continue          # check the age at dequeue time, before spending anything
        t += work_ms; spent += work_ms                               # the model call (50 ms of "work" here)
        if age + work_ms <= caller_timeout_ms: useful += 1           # the caller was still waiting
        else: wasted += 1                                            # the caller gave up before the answer existed
    return useful, wasted, dropped, spent, t - outage_ms
print(f"{'ttl':>6} {'useful answers':>15} {'wasted answers':>15} {'dropped':>8} {'work spent (s)':>15} {'time to drain (s)':>18}")
for use_ttl in (False, True):
    u, w, d, spent, drain = simulate(use_ttl)
    print(f"{'5000':>6} {u:>15} {w:>15} {d:>8} {spent/1000:>15.1f} {drain/1000:>18.1f}" if use_ttl else f"{'none':>6} {u:>15} {w:>15} {d:>8} {spent/1000:>15.1f} {drain/1000:>18.1f}")
```

```text
   ttl  useful answers  wasted answers  dropped  work spent (s)  time to drain (s)
  none             199             101        0            15.0               19.9
  5000             249               1       50            12.5               19.9
```

**Reading the output.**

- **Without a TTL the worker spent 15.0 seconds of work and 101 of its 300 answers were for callers who had already left.** In a model-backed agent each of those is a paid call whose result nobody reads.
- **With a TTL it dropped the 50 oldest messages at dequeue time and spent 12.5 seconds.** One answer was still wasted (a message right at the edge of the limit), and **useful answers rose from 199 to 249**: the 50 dropped messages were not only useless, they were in the way. Serving them delayed the 50 fresher ones behind them past their own deadlines. Dropping stale work is not just a saving, it is a throughput gain for the work that can still be used.
- **The check is at dequeue**, not at enqueue and not after the call. A message that has already expired should never reach the model.
- **The TTL is not the caller's timeout**, only a bound that you set equal to it here for simplicity. If the TTL is longer than the caller's patience, the wasted column comes back.
- **These numbers are constructed** from the arrival rate, the outage and the service time written in the code; they illustrate the mechanism and say nothing about a real queue.

### Program 6: rebuilding the causal tree

Ten messages of one workflow (`correlation_id` the same for all), shuffled to simulate arrival from several workers. Each carries only its own `message_id` and the `causation_id` of its parent. The program rebuilds the tree and answers "why did this message exist" by walking up.

```python
# Program 6 (lesson 07): correlation_id groups a workflow; causation_id gives the tree. Rebuild the tree from an unordered log of ten messages.
import json, random
LOG = [  # (message_id, causation_id, sender, performative, note)
 ("m1", None, "user", "REQUEST", "refund order O-77"), ("m2", "m1", "planner", "REQUEST", "check order"), ("m3", "m1", "planner", "REQUEST", "check policy"),
 ("m4", "m2", "orders", "INFORM", "delivered 12 days ago"), ("m5", "m3", "policy", "INFORM", "window is 30 days"), ("m6", "m4", "planner", "REQUEST", "issue refund"),
 ("m7", "m6", "payments", "FAILURE", "upstream 503"), ("m8", "m6", "payments", "INFORM", "refund queued"), ("m9", "m5", "planner", "QUERY_REF", "fee schedule"), ("m10", "m9", "policy", "REFUSE", "not permitted for this plan")]
random.Random(4).shuffle(LOG)                                   # the log arrives out of order, as it does from several workers
print("arrival order:", [m[0] for m in LOG])
children = {}
for mid, cause, *_ in LOG: children.setdefault(cause, []).append(mid)
info = {m[0]: m for m in LOG}
def show(mid, depth=0):
    _, cause, sender, perf, note = info[mid]
    print(f"{'  ' * depth}{mid} {perf:<9} {sender:<9} {note}")
    for c in sorted(children.get(mid, []), key=lambda x: int(x[1:])): show(c, depth + 1)
print("--- the causal tree rebuilt from causation_id alone")
for root in children[None]: show(root)
def path(mid):
    out = []
    while mid: out.append(mid); mid = info[mid][1]
    return " <- ".join(out)
print("--- why did m10 happen?", path("m10"))
print("--- why is there a FAILURE?", path("m7"))
print("--- messages with the same correlation_id but no tree: a flat list of", len(LOG), "ids; the tree needs causation_id")
```

```text
arrival order: ['m9', 'm3', 'm1', 'm8', 'm7', 'm10', 'm6', 'm2', 'm5', 'm4']
--- the causal tree rebuilt from causation_id alone
m1 REQUEST   user      refund order O-77
  m2 REQUEST   planner   check order
    m4 INFORM    orders    delivered 12 days ago
      m6 REQUEST   planner   issue refund
        m7 FAILURE   payments  upstream 503
        m8 INFORM    payments  refund queued
  m3 REQUEST   planner   check policy
    m5 INFORM    policy    window is 30 days
      m9 QUERY_REF planner   fee schedule
        m10 REFUSE    policy    not permitted for this plan
--- why did m10 happen? m10 <- m9 <- m5 <- m3 <- m1
--- why is there a FAILURE? m7 <- m6 <- m4 <- m2 <- m1
--- messages with the same correlation_id but no tree: a flat list of 10 ids; the tree needs causation_id
```

**Reading the output.** The arrival order was scrambled (`m9` first, `m1` third), and the tree came out right anyway, because each message names its parent. Two things the flat `correlation_id` list cannot tell you are visible. First, **both `m7` and `m8` answer `m6`**: a `FAILURE` and an `INFORM` for the same request, which is a retry race that a per-message trace shows and a per-workflow bucket hides. Second, **the refusal `m10` sits on the policy branch (`m3`, `m5`, `m9`), not on the refund branch (`m2`, `m4`, `m6`)**: that is the answer to "what stopped this", read in one line. The parent field costs nothing to write and is the cheapest debugging tool in this lesson.

### Program 7: a real A2A server and client

A2A is an open protocol for one agent to call another agent that it does not control. This program runs the official Python SDK (`a2a-sdk` 1.4.1) end to end on `127.0.0.1`: a server whose agent is a scripted Python function (a scripted stand-in for an agent; there is no model), the Agent Card it serves, a client that fetches the card, and two messages about the same task. The agent's rule: a message without the text `CFO-TOKEN` puts the task in `TASK_STATE_INPUT_REQUIRED`; a later message to the same task with the token completes it and adds an artifact. The "wire" is a fake list. The server runs in a thread and is stopped at the end.

The specification (version 1.0.0, opened on 2026-12-29 at a2a-protocol.org/latest/specification) says: the Agent Card is served from `https://{server_domain}/.well-known/agent-card.json`; the operations include `SendMessage`, `SendStreamingMessage`, `GetTask`, `ListTasks` and `CancelTask`; a task has a state from `TASK_STATE_SUBMITTED`, `TASK_STATE_WORKING`, `TASK_STATE_COMPLETED`, `TASK_STATE_FAILED`, `TASK_STATE_CANCELED`, `TASK_STATE_INPUT_REQUIRED`, `TASK_STATE_REJECTED` and `TASK_STATE_AUTH_REQUIRED` (and an unspecified value); and the protocol bindings are JSON-RPC, gRPC and HTTP+JSON. A message is "one unit of communication between client and server", a part is "the smallest unit of content within a Message or Artifact", and an artifact is an output the agent produces from a task.

```python
# Program 7 (lesson 07): a real A2A server and client (a2a-sdk) on localhost. The agent is a scripted function, not a model. No network beyond 127.0.0.1.
import os; os.environ["OTEL_SDK_DISABLED"] = "true"
import asyncio, importlib.metadata as md, json, threading, time, uvicorn, httpx
from starlette.applications import Starlette
from a2a.server.agent_execution import AgentExecutor, RequestContext
from a2a.server.events import EventQueue
from a2a.server.request_handlers import DefaultRequestHandler
from a2a.server.routes import create_agent_card_routes, create_jsonrpc_routes
from a2a.server.tasks import InMemoryTaskStore, TaskUpdater
from a2a.helpers import new_text_message, new_text_part, new_task_from_user_message, get_message_text
from a2a.types import AgentCard, AgentSkill, AgentInterface, AgentCapabilities, Role, SendMessageRequest, TaskState
from a2a.client import ClientConfig, create_client, A2ACardResolver
from google.protobuf.json_format import MessageToDict
print("a2a-sdk", md.version("a2a-sdk"), "| uvicorn", md.version("uvicorn"), "| httpx", md.version("httpx"))
PORT = 9871; BASE = f"http://127.0.0.1:{PORT}"
QUEUED_WIRES = []                                    # the "dangerous tool": a fake wire that only appends to a list

class WireAgent(AgentExecutor):
    async def execute(self, context: RequestContext, event_queue: EventQueue) -> None:
        text = context.get_user_input()
        task = context.current_task or new_task_from_user_message(context.message)
        if context.current_task is None: await event_queue.enqueue_event(task)
        up = TaskUpdater(event_queue, task.id, task.context_id)
        await up.start_work()
        if "CFO-TOKEN" not in text:                  # a scripted policy: no approval token in the message -> ask for it
            await up.requires_input(up.new_agent_message([new_text_part("Wire W-9041 needs a CFO approval token.")]))
            return
        QUEUED_WIRES.append("W-9041")
        await up.add_artifact([new_text_part("wire W-9041 queued (fake: appended to a list)")], name="receipt")
        await up.complete()
    async def cancel(self, context, event_queue): raise NotImplementedError

card = AgentCard(name="WireAgent", description="Approves and queues wires (scripted, local).", version="0.1.0",
    supported_interfaces=[AgentInterface(url=BASE + "/", protocol_binding="JSONRPC", protocol_version="1.0")],
    capabilities=AgentCapabilities(streaming=False), default_input_modes=["text/plain"], default_output_modes=["text/plain"],
    skills=[AgentSkill(id="wire", name="Queue a wire", description="Queue a wire transfer after approval", tags=["payments"])])
handler = DefaultRequestHandler(agent_executor=WireAgent(), task_store=InMemoryTaskStore(), agent_card=card)
app = Starlette(routes=create_agent_card_routes(card) + create_jsonrpc_routes(handler, rpc_url="/"))
server = uvicorn.Server(uvicorn.Config(app, host="127.0.0.1", port=PORT, log_level="warning"))
th = threading.Thread(target=server.run, daemon=True); th.start()
while not server.started: time.sleep(0.05)

def state_name(t): return TaskState.Name(t.status.state)
async def main():
    async with httpx.AsyncClient() as http:
        r = await http.get(BASE + "/.well-known/agent-card.json")
        print("GET /.well-known/agent-card.json ->", r.status_code, "| keys:", sorted(r.json()))
        print("   name:", r.json()["name"], "| interfaces:", r.json()["supportedInterfaces"], "| skills:", [s["id"] for s in r.json()["skills"]])
        resolver = A2ACardResolver(httpx_client=http, base_url=BASE); fetched = await resolver.get_agent_card()
    client = await create_client(agent=fetched, client_config=ClientConfig(streaming=False))
    print("--- message 1: no approval token")
    task_id = None
    async for chunk in client.send_message(SendMessageRequest(message=new_text_message("queue wire W-9041 for 125000 USD", role=Role.ROLE_USER))):
        t = chunk.task; task_id = t.id
        print("   task", t.id[:8], "state:", state_name(t), "| agent says:", get_message_text(t.status.message))
    print("--- message 2: same task, with the token")
    m2 = new_text_message("CFO-TOKEN ok", role=Role.ROLE_USER); m2.task_id = task_id
    async for chunk in client.send_message(SendMessageRequest(message=m2)):
        t = chunk.task
        print("   task", t.id[:8], "state:", state_name(t), "| artifacts:", [(a.name, get_message_text(type('M', (), {'parts': a.parts})())) for a in t.artifacts])
    print("fake wires queued:", QUEUED_WIRES)
    await client.close()
    print("--- the same method called by hand as raw JSON-RPC over HTTP")
    body = {"jsonrpc": "2.0", "id": 1, "method": "SendMessage", "params": {"message": {"messageId": "m-raw-1", "role": "ROLE_USER", "parts": [{"text": "queue wire W-1 CFO-TOKEN"}]}}}
    async with httpx.AsyncClient() as http:
        r = await http.post(BASE + "/", json=body, headers={"A2A-Version": "1.0"})
    print("   status", r.status_code, "| top-level keys", sorted(r.json()), "| result keys", sorted(r.json()["result"]), "| task state", r.json()["result"]["task"]["status"]["state"])
asyncio.run(main())
server.should_exit = True; th.join(timeout=5); print("server stopped:", not th.is_alive())
```

```text
a2a-sdk 1.4.1 | uvicorn 0.58.0 | httpx 0.29.0
GET /.well-known/agent-card.json -> 200 | keys: ['capabilities', 'defaultInputModes', 'defaultOutputModes', 'description', 'name', 'skills', 'supportedInterfaces', 'version']
   name: WireAgent | interfaces: [{'url': 'http://127.0.0.1:9871/', 'protocolBinding': 'JSONRPC', 'protocolVersion': '1.0'}] | skills: ['wire']
--- message 1: no approval token
   task dd2efda2 state: TASK_STATE_INPUT_REQUIRED | agent says: Wire W-9041 needs a CFO approval token.
--- message 2: same task, with the token
   task dd2efda2 state: TASK_STATE_COMPLETED | artifacts: [('receipt', 'wire W-9041 queued (fake: appended to a list)')]
fake wires queued: ['W-9041']
--- the same method called by hand as raw JSON-RPC over HTTP
   status 200 | top-level keys ['id', 'jsonrpc', 'result'] | result keys ['task'] | task state TASK_STATE_COMPLETED
server stopped: True
```

**Reading the output.**

- **The Agent Card is how a stranger finds out what the agent is and where to call it.** It came from `/.well-known/agent-card.json` and lists the name, the interface (`JSONRPC` at the given URL, protocol version 1.0), the input and output modes, and the skills. The client was built from the card, not from a hard-coded URL.
- **The first message did not fail and did not complete: it asked.** The task reached `TASK_STATE_INPUT_REQUIRED` with a message from the agent saying what was missing. That is the protocol's own form of "I need something from you", the typed alternative to a sentence that happens to end in a question mark. The second message carried the same `task_id`, the agent resumed, produced an artifact (`receipt`) and the task was `TASK_STATE_COMPLETED`.
- **The same call with plain `httpx`** (a JSON-RPC 2.0 POST with the method `SendMessage` and the header `A2A-Version: 1.0`) returned a result that holds a `task`. The SDK is a convenience; the wire format is ordinary JSON.
- **The agent here is not a model.** It is a scripted function; the protocol machinery (card, task, states, artifacts) is the real SDK. How an A2A agent decides what to do is its own business, which is the point of the protocol: the caller sees tasks, messages and artifacts, not the agent's internals.
- **One caveat about what the lesson did not run**: streaming (`SendStreamingMessage`), push notifications, authentication, and the gRPC and REST bindings. They are in the specification and I did not exercise them.

---

## 5. Practical CLI Workflows: Inspecting Messages and Agents from a Terminal

### Step 1: validate an envelope from the shell

The validator of Program 3 can be run on a pipe, with Program 3 saved as `program3.py`. This is the quick check that a message produced by some agent is acceptable to its receiver, before any agent runs. The file below imports it and keeps the program's own demo output quiet.

```python
# check_envelope.py: read one message on standard input and print the verdict of Program 3's validator.
import sys, io, contextlib
with contextlib.redirect_stdout(io.StringIO()):          # Program 3 prints its own demo when imported
    from program3 import validate
print(validate(sys.stdin.read(), 1000)[1])
```

```bash
echo 'Hold off on W-9041 for about 125k' | python check_envelope.py
echo '{"message_id":"m-9","correlation_id":"c-1","causation_id":null,"sender":"A","recipient":"B","performative":"REQUEST","schema_version":"1.9","payload":{}}' | python check_envelope.py
```

```text
INVALID not_json
ok
```

The sentence is refused at the first check; the second message is accepted, and the `1.9` shows that the major version is the compatibility rule: any `1.x` is accepted by a receiver written for `1`.

### Step 2: read an Agent Card with `curl`

With the server of Program 7 running on its own for a short time (`python p7_server.py`, which exits by itself after 40 seconds), the headers and the card come back from one request each. `python -m json.tool` makes the card readable.

```bash
curl -s -i http://127.0.0.1:9871/.well-known/agent-card.json | head -6
curl -s http://127.0.0.1:9871/.well-known/agent-card.json | python -m json.tool | head -12
```

```text
HTTP/1.1 200 OK
date: Tue, 29 Dec 2026 10:42:45 GMT
server: uvicorn
etag: W/"428cc2f8685228b5fa992b4055c0259bb9e690ff5ad91be5054609679731c4d1"
content-length: 434
content-type: application/json
{
    "name": "WireAgent",
    "description": "Approves and queues wires (scripted, local).",
    "supportedInterfaces": [
        {
            "url": "http://127.0.0.1:9871/",
            "protocolBinding": "JSONRPC",
            "protocolVersion": "1.0"
        }
    ],
    "version": "0.1.0",
    "capabilities": {
        "streaming": false
    },
```

The server sends an `etag` (a weak one, derived from the card's content), so a client can ask "has the card changed" cheaply. A card is the first thing to read when an agent you did not write misbehaves: what skills and modes it claims, and which interface it expects you to use.

### Step 3: send a message by hand and read the task

One `curl` call to the `SendMessage` method, with no token in the text, shows the whole task object, including the history of the messages and the state.

```bash
curl -s -X POST http://127.0.0.1:9871/ -H "content-type: application/json" -H "A2A-Version: 1.0" \
  -d '{"jsonrpc":"2.0","id":7,"method":"SendMessage","params":{"message":{"messageId":"cli-1","role":"ROLE_USER","parts":[{"text":"queue wire W-5, no token"}]}}}' | python -m json.tool | head -24
```

```text
{
    "result": {
        "task": {
            "id": "27557af8-3b34-4ca7-823e-e835e7a605ad",
            "contextId": "b8137283-4c0c-43ab-853b-8756b7aeb496",
            "status": {
                "state": "TASK_STATE_INPUT_REQUIRED",
                "message": {
                    "messageId": "66cc1266-eaf0-4c5d-85f6-7f2755a4488c",
                    "contextId": "b8137283-4c0c-43ab-853b-8756b7aeb496",
                    "taskId": "27557af8-3b34-4ca7-823e-e835e7a605ad",
                    "role": "ROLE_AGENT",
                    "parts": [
                        {
                            "text": "Wire W-9041 needs a CFO approval token."
                        }
                    ]
                },
                "timestamp": "2026-12-29T10:42:59.047480Z"
            },
            "history": [
                {
                    "messageId": "cli-1",
                    "contextId": "b8137283-4c0c-43ab-853b-8756b7aeb496",
                    "taskId": "27557af8-3b34-4ca7-823e-e835e7a605ad",
                    "role": "ROLE_USER",
                    "parts": [
                        {
                            "text": "queue wire W-5, no token"
                        }
                    ]
                }
            ]
        }
    },
    "id": 7,
    "jsonrpc": "2.0"
}
```

Three of the ideas of this lesson are in the reply. The task has an `id` and a `contextId`: the first names one unit of work and the second groups related tasks, much like `causation_id` and `correlation_id` did in your own envelopes. The state is typed. And the server built the `history` itself from the message you sent, which carries your `messageId` (`cli-1`): the id you chose is what an audit trail will show.

### Step 4: see the lifecycle in the logs

The server's own log is where a refusal or an unknown method leaves a trace. Run the third lab step (below), and the server prints one line per bad request on standard error, such as `Request Error (ID: 1): Code=-32601, Message='Method not found'`. A grep for `Request Error` over a server log is the first look at "what are my callers getting wrong".

---

## 6. Going Deeper

**FIPA and what is borrowed from it.** The CAL standard I opened (SC00037J) defines the semantics of each communicative act formally, in terms of what the sender believes and intends; the five used here are a small subset of its 22 acts (the table of contents lists accept-proposal through subscribe). Two points matter for software. First, the standard separates the **act** from the **content**, which is what the envelope does with `performative` and `payload`. Second, it includes `not-understood`, the act for "I perceived what you did but did not understand it", which is the right reply to a message that fails validation: an agent that cannot parse a message should say so, with a reason, instead of dropping it. A system built on this lesson's envelope should add it (or `INVALID` as a `FAILURE` with `retryable: false`).

**At-least-once, at-most-once, exactly-once.** A broker can promise at-least-once (redeliver until acknowledged) or at-most-once (never redeliver, so a crash loses the message). Neither gives exactly-once *effects*. What gives it is at-least-once delivery plus an idempotent receiver, which is what Program 3's atomic mode is. If the effect lives in another system (a payment API, an email service), the key has to be passed to that system as well, if it supports idempotency keys; otherwise your inbox can make your side exactly-once and still not theirs.

**Which id for which job.** `message_id` identifies one delivery attempt of one message. `idempotency_key` identifies one *intent*: a retry that the orchestrator sends after a timeout is a new message with a new id and the same intent, which is why Lab step 1 shows the id-keyed inbox executing twice. `correlation_id` groups the whole workflow; `causation_id` is the parent. A debugger wants the last two, a deduplicator wants the third, a log wants the first.

**Tolerant readers and versions.** A strict receiver breaks the first time a sender adds a field. A tolerant reader accepts unknown fields within a compatible major version and ignores them, and rejects an incompatible major. The price is that a typo in a field name is ignored silently, so the rule is: be strict about the fields you *require*, tolerant about the ones you do not know, and strict about the major. Lab step 2 runs the three cases.

**MCP versus A2A.** The A2A documentation page "A2A and MCP" (opened 2026-12-29) says the two are complementary and addresses different connections: MCP connects an agent to its tools and resources ("MCP is vertical. It deepens a single agent"), and A2A connects agents to other agents ("A2A is horizontal. It connects agents across that boundary"). If the callee is a function that does one thing and returns, it is a tool; if it is something that holds state across several messages, may ask you a question, and may take minutes, it is an agent and the task states above are the contract. Wrapping an agent in a synchronous tool call hides `TASK_STATE_INPUT_REQUIRED` from the caller.

**What the earlier version of this lesson got wrong or out of date.** It served the Agent Card from `/.well-known/agent.json`; the 1.0.0 specification and the SDK use `/.well-known/agent-card.json`, and my server answered 404 to the old path (Lab step 3). It used the JSON-RPC method `tasks/send`; in the 1.0.0 specification the operation is `SendMessage`, and `tasks/send` and `message/send` both returned `-32601 Method not found` on the 1.4.1 server. Its list of task states (`submitted -> working -> input-required -> completed | failed | canceled`) omitted `rejected` and `auth-required`, and the states are now written `TASK_STATE_...`. Its value `r = 0.91` for "real-world summarization" had no source and is gone.

**What a 0.5B model's rewrites do and do not show.** Program 2 measures one model on five messages with a lenient pattern check. It shows that a rewrite is a place where facts can vanish, and it says nothing about how much any other model preserves. If your agents rewrite messages, measure `r` on your own messages and your own model; the cheapest version is Program 2 with your messages and a human reading ten of the outputs.

---

## 7. Hands-On Lab: Idempotency Keys, Tolerant Readers, and a Protocol That Says No

### Step 1: an orchestrator retries with a new message id

After a timeout the orchestrator re-sends the same intent as a new message (`m-2`) with the same `idempotency_key`. The program tries an inbox keyed by `message_id` and one keyed by `idempotency_key`.

```python
# Lab step 1: the orchestrator retries a request after a timeout and gives the retry a NEW message_id. Which inbox key stops the second wire?
WIRES = []
def make_inbox(key_field):
    seen = set()
    def handle(msg):
        key = msg[key_field]
        if key in seen: return "skipped (duplicate)"
        seen.add(key); WIRES.append(msg["payload"]); return "executed"
    return handle
first = {"message_id": "m-1", "idempotency_key": "wire-W-9041-v1", "payload": "W-9041 125000 USD"}
retry = {"message_id": "m-2", "idempotency_key": "wire-W-9041-v1", "payload": "W-9041 125000 USD"}     # same intent, new message id
for field in ("message_id", "idempotency_key"):
    WIRES.clear(); h = make_inbox(field)
    print(f"inbox keyed by {field:<16}: first -> {h(first):<22} retry -> {h(retry):<22} wires executed: {len(WIRES)}")
```

```text
inbox keyed by message_id      : first -> executed               retry -> executed               wires executed: 2
inbox keyed by idempotency_key : first -> executed               retry -> skipped (duplicate)    wires executed: 1
```

**Reading.** The inbox keyed by `message_id` executed twice, because the retry is a different message. The one keyed by the idempotency key executed once. The key must be derived from the **intent** (here the wire and a version), by the code that creates the request, and reused on every retry of it. A fresh random key per attempt is the same bug as using the message id.

### Step 2: a sender moves to schema 1.3

A sender adds a field `priority` and sets `schema_version` to `1.3`. A strict receiver and a tolerant reader (ignore unknown fields if the major version matches) see three messages: one as expected, one with the extra field, and one from a `2.0` sender that renamed `payload` to `body`.

```python
# Lab step 2: a sender on schema 1.3 adds a field. A strict receiver (no unknown fields) vs a tolerant reader (same major version: ignore what it does not know).
import json
KNOWN = {"message_id", "performative", "schema_version", "payload"}
def strict(raw):
    d = json.loads(raw); extra = sorted(set(d) - KNOWN)
    return ("INVALID unknown_fields=%s" % extra) if extra else "ok"
def tolerant(raw, my_major="1"):
    d = json.loads(raw)
    if str(d["schema_version"]).split(".")[0] != my_major: return "INVALID major version %s" % d["schema_version"]
    return "ok, ignored %s" % (sorted(set(d) - KNOWN) or "nothing")
msgs = {"1.2 (as expected)": {"message_id": "a", "performative": "INFORM", "schema_version": "1.2", "payload": {}},
        "1.3 adds priority": {"message_id": "b", "performative": "INFORM", "schema_version": "1.3", "payload": {}, "priority": "high"},
        "2.0 renames payload": {"message_id": "c", "performative": "INFORM", "schema_version": "2.0", "body": {}}}
print(f"{'message':<22} {'strict receiver':<34} tolerant reader")
for name, m in msgs.items(): print(f"{name:<22} {strict(json.dumps(m)):<34} {tolerant(json.dumps(m))}")
```

```text
message                strict receiver                    tolerant reader
1.2 (as expected)      ok                                 ok, ignored nothing
1.3 adds priority      INVALID unknown_fields=['priority'] ok, ignored ['priority']
2.0 renames payload    INVALID unknown_fields=['body']    INVALID major version 2.0
```

**Reading.** The strict receiver rejected a harmless additive change, so every sender upgrade would need a coordinated receiver upgrade. The tolerant reader accepted `1.3`, said what it ignored, and refused `2.0`. Note that the strict receiver rejected `2.0` for the wrong reason (it never looked at the version), and that the tolerant one's report line (`ignored ['priority']`) is what lets you see, in a log, that a sender is ahead of you. Log what you ignore.

### Step 3: ask the A2A server three wrong questions

The server of Program 7, asked in turn: for the old card path, for the old method names, and for a message to a task that is already completed. The server prints its own error lines on standard error (the first two lines below), which show the same `Method not found` that the client received.

```python
# Lab step 3: what the A2A server answers to an old method name, to the old card path, and to a message for a task that is finished. Same server as Program 7
# (the server setup of Program 7 is repeated here unchanged; only main() differs)
async def main():
    async with httpx.AsyncClient() as http:
        for path in ("/.well-known/agent.json", "/.well-known/agent-card.json"):
            r = await http.get(BASE + path); print(f"GET {path:<30} -> {r.status_code}")
        for method in ("tasks/send", "message/send", "SendMessage"):
            body = {"jsonrpc": "2.0", "id": 1, "method": method, "params": {"message": {"messageId": "m-" + method[:3], "role": "ROLE_USER", "parts": [{"text": "queue wire W-1 CFO-TOKEN"}]}}}
            r = await http.post(BASE + "/", json=body, headers={"A2A-Version": "1.0"}); j = r.json()
            print(f"POST method={method:<13} -> {r.status_code} | " + (f"error {j['error']['code']}: {j['error']['message'][:60]}" if "error" in j else "result task state " + j["result"]["task"]["status"]["state"]))
            if "result" in j: done_id = j["result"]["task"]["id"]
        body = {"jsonrpc": "2.0", "id": 2, "method": "SendMessage", "params": {"message": {"messageId": "m-again", "taskId": done_id, "role": "ROLE_USER", "parts": [{"text": "one more thing"}]}}}
        r = await http.post(BASE + "/", json=body, headers={"A2A-Version": "1.0"}); j = r.json()
        print("POST a message to the COMPLETED task ->", r.status_code, "|", (f"error {j['error']['code']}: {j['error']['message'][:90]}" if "error" in j else j["result"]))
        body = {"jsonrpc": "2.0", "id": 3, "method": "GetTask", "params": {"id": done_id}}
        r = await http.post(BASE + "/", json=body, headers={"A2A-Version": "1.0"}); j = r.json()
        print("GetTask on it ->", r.status_code, "| state", j["result"]["status"]["state"], "| artifacts", [a["name"] for a in j["result"].get("artifacts", [])])
asyncio.run(main())
```

```text
Request Error (ID: 1): Code=-32601, Message='Method not found'
Request Error (ID: 1): Code=-32601, Message='Method not found'
a2a-sdk 1.4.1 | uvicorn 0.58.0 | httpx 0.29.0
GET /.well-known/agent.json        -> 404
GET /.well-known/agent-card.json   -> 200
POST method=tasks/send    -> 200 | error -32601: Method not found
POST method=message/send  -> 200 | error -32601: Method not found
POST method=SendMessage   -> 200 | result task state TASK_STATE_COMPLETED
POST a message to the COMPLETED task -> 200 | error -32004: Task 01a86356-c058-4b4f-81c6-0912127e8218 is in terminal state: TASK_STATE_COMPLETED
GetTask on it -> 200 | state TASK_STATE_COMPLETED | artifacts ['receipt']
server stopped: True
```

**Reading.** Three things. The old card path gave 404 and the current one gave 200. Both older method names came back as JSON-RPC error `-32601`, while the HTTP status was 200: a JSON-RPC error rides inside a successful HTTP response, so a client that only checks the HTTP status code will think the call worked. The message to the finished task was refused with error `-32004` and the text "is in terminal state: TASK_STATE_COMPLETED", which is the state machine of the second diagram being enforced by the server, not by a convention. `GetTask` still returned the finished task and its `receipt` artifact: a terminal task is closed to new messages, not erased. The task id in that error line (`01a86356...`) is from this run.

### Change one thing and predict

In Program 5 the worker was down for 10 seconds and the TTL was 5,000 ms. **Predict** what happens to "useful answers", "wasted answers" and "dropped" if the TTL is raised to 20,000 ms (longer than the outage), keeping the callers' timeout at 5,000 ms.

<details>
<summary>Answer</summary>

Running the same program with `ttl_ms=20000`:

```python
# Change one thing: the TTL is longer than the outage (and longer than the callers' patience).
exec(open("program5.py").read().split("print(f\"{'ttl'")[0])      # the simulate() function of Program 5, saved as program5.py
for ttl in (5000, 20000):
    u, w, d, spent, drain = simulate(True, ttl_ms=ttl)
    print(f"ttl_ms={ttl:<6} useful={u:<4} wasted={w:<4} dropped={d:<4} work spent={spent/1000:.1f} s")
```

```text
ttl_ms=5000   useful=249  wasted=1    dropped=50  work spent=12.5 s
ttl_ms=20000  useful=199  wasted=101 dropped=0   work spent=15.0 s
```

With a TTL of 20,000 ms nothing was old enough to drop, so the result is exactly the no-TTL row: 101 wasted answers, 15.0 seconds of work. A TTL only helps if it is no longer than the time anyone will wait. It is a statement about the caller's patience, and the caller is the only one who knows it, which is why the TTL belongs in the message that the caller sends.
</details>

### Stretch

Add `not-understood` to the envelope: when `validate` fails, the receiver sends back a message with performative `FAILURE`, `retryable: false`, the verdict text, and the `message_id` of the offending message as its `causation_id`. Then write the test that the rebuilt tree of Program 6 shows the failure under the bad message. No solution is given.

### What you should have noticed

Every field of the envelope bought one specific thing, and each had a failure when missing: the typed payload protected the facts from rewriting, the performative let a retry loop leave refusals alone (24 calls against 16, and two refusals reached a person), the idempotency key made a redelivery harmless, but only when it was stored with the effect, the parent id gave a tree out of a scrambled log, and the TTL kept a returning worker from spending a quarter of its time on answers nobody wanted. A2A is the same ideas, standardised so that two teams can use them without agreeing on an envelope first, and its state machine refused the message the older lesson would have let through.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: One request caused two side effects after a worker restart.</b></summary>

**Situation.** A consumer handles `REQUEST` messages that create a credit. After a deploy, a customer has two identical credits. The logs show the same `message_id` handled twice, 15 seconds apart.

**Question.** What do you check, and what is the fix?

**Answer.** Check where the dedupe key is stored and when. If there is none, add an inbox table. If there is one, check whether the write of the key and the write of the effect are in **one transaction** (Program 3, `after` against `atomic`: the late key left two wires). Check that the key is the `idempotency_key` of the intent and not the `message_id` (Lab step 1) if the orchestrator retries with new ids. For an effect in another system, pass the key to it too. The test that proves the fix: kill the worker between the effect and the acknowledgement in a test, and assert that exactly one effect exists after redelivery.
</details>

<details>
<summary><b>Checkpoint 2: A retry loop keeps calling an agent that will never say yes.</b></summary>

**Situation.** An orchestrator retries every failed request five times with backoff. The cost report shows a steady stream of calls for requests that never succeed, and the people who own the policy agent say they are all refusals.

**Question.** What is missing, and how do you size the waste?

**Answer.** The reply has no performative or retry flag, so the middleware cannot tell a refusal from a transient failure (Program 4). Add `REFUSE` and `FAILURE` with `retryable`, retry only `FAILURE`, and route `REFUSE` to a person with its reason code. To size the waste, count calls per request id in the logs and compare with the number of requests that succeeded on a retry: calls on requests that never succeeded are the waste (in the program, 8 of 24).
</details>

<details>
<summary><b>Checkpoint 3: A caller upgraded its message format and receivers started rejecting everything.</b></summary>

**Situation.** A sender added a field. Every message from it is now rejected by receivers with `unknown_fields`.

**Question.** What is the policy that avoids this, and what do you log?

**Answer.** A tolerant reader inside a compatible major version (Lab step 2): ignore unknown fields when the major version matches, reject a different major version, and keep the required fields strict. Log the unknown fields each time they are ignored, with the sender and the version, so that you can see which senders are ahead of you and retire the old format on a schedule. Test with three messages: the expected version, a minor bump with an extra field, and a new major.
</details>

---

## Key takeaways

- **What should travel between two agents?** Typed fields that are copied and never rewritten, a performative for the intent, ids for identity and ancestry, a lifetime and a schema version. Prose belongs in an explanation field for people.
- **What does a rewrite cost?** If each rewrite keeps each fact with probability `r`, all five facts survive `r^(5k)`: 0.463 at `r = 0.95` and three hops, 0.095 at `r = 0.91` and five. `r` is something you measure for your model and messages; Program 2 measured it for one small model.
- **Why separate a refusal from a failure?** A retry loop that sees only strings made 24 calls where 16 do, and the two refused requests ended as silent failures. FIPA's name for the refusal is `refuse`, and for an attempt that failed `failure`.
- **How do you make a redelivered message harmless?** Store the idempotency key in the same transaction as the effect. A key written after the effect left two wires, and a key written atomically left one.
- **Why key the inbox on the idempotency key and not the message id?** A retry after a timeout is a new message with the same intent: the id-keyed inbox executed it twice, the intent-keyed inbox once.
- **What does a time-to-live buy?** After a 10-second outage the worker produced 249 useful answers with a 5,000 ms TTL and 199 without, spending 12.5 seconds of work against 15.0. The TTL must not be longer than the caller's patience, or it does nothing.
- **What do `correlation_id` and `causation_id` do?** The first groups a workflow, the second names the parent, and only the parent gives you the tree: ten scrambled messages rebuilt into a tree, and "why did m10 happen" answered in one line.
- **What does A2A add?** A standard card (`/.well-known/agent-card.json`), a set of operations (`SendMessage`, `GetTask`, `CancelTask` and others), typed task states including `TASK_STATE_INPUT_REQUIRED`, and a server that refuses a message to a finished task (`-32004`). MCP connects an agent to its tools; A2A connects agents to each other.

---

## Glossary: terms in one line

- **envelope**: the code-written wrapper around a payload, carrying routing, ids, lifetime and version.
- **performative**: the field that says what the sender wants to happen with the message, such as request, inform, refuse or failure.
- **FIPA ACL**: the agent communication language standard (Communicative Act Library SC00037J) from which the performatives are borrowed.
- **idempotency key**: an id derived from the intent of a request, reused by every retry, so that the receiver can run the effect once.
- **inbox**: the receiver's record of keys already handled, written in the same transaction as the effect.
- **at-least-once delivery**: a broker guarantee that a message is redelivered until acknowledged, so it may arrive more than once.
- **correlation_id and causation_id**: the id of the whole workflow and the id of the immediate parent message.
- **time-to-live (TTL)**: the age after which a message is dropped when taken from the queue.
- **tolerant reader**: a receiver that ignores unknown fields inside a compatible major version and rejects a different major version.
- **Agent Card**: the JSON document an A2A server publishes at a well-known path to describe the agent, its interfaces and its skills.

---

## Further Reading & Sources

Opened for this lesson on 2026-12-29:

- [A2A Protocol specification, version 1.0.0](https://a2a-protocol.org/latest/specification/) - operations, task states, the well-known path `/.well-known/agent-card.json`, message, part and artifact. Read in two parts; the last part of this long page (from about 200,000 characters on) was not read.
- [A2A and MCP](https://a2a-protocol.org/latest/topics/a2a-and-mcp/) - the vertical and horizontal distinction quoted above.
- [a2a-python on GitHub](https://github.com/a2aproject/a2a-python) and [a2a-samples helloworld](https://github.com/a2aproject/a2a-samples/tree/main/samples/python/agents/helloworld) - the SDK's install command and the client usage pattern; the server of Program 7 was written from the installed package's own source and docstrings.
- FIPA Communicative Act Library Specification, document SC00037J, status Standard, 2002-12-03 - the definitions of `inform`, `request`, `query-ref`, `refuse`, `failure` and `not-understood`, read from a PDF copy of the specification text (a mirror at ppgia.pucpr.br); fipa.org itself refused the request, so this is a copy of the standard that I could not compare with the original site.
- Every message, id, amount, queue and number in the programs: this lesson. Nothing in it comes from a real incident or company.

## Next

[Shared State and Blackboards](../08-shared-state-and-blackboards/README.md)
