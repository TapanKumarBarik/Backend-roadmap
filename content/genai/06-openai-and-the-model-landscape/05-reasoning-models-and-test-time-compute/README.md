# Reasoning Models and Test-Time Compute

> **Difficulty**: Intermediate | **Estimated Time**: 70m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Reasoning Models:**
> **You pay for, and wait for, tokens you never see.** A reasoning model writes hidden reasoning tokens before its answer. They are billed as output tokens, they occupy the context window, and they count against your output limit, so a limit that was generous for an ordinary model can be used up before the first visible word is written. The result is a finished-looking response with no answer in it, and a bill. Set the budget for reasoning plus answer, read the usage object on every call, and treat an empty visible answer as an error.

---

After this lesson you can say what a reasoning model does differently from an ordinary one, find the hidden reasoning tokens in the usage object, size an output limit so that the answer survives, choose between a larger effort setting and sampling several answers and voting, and say when more compute at inference time stops helping. As in the earlier lessons of this track **no key and no paid call are used**. The provider's behaviour comes from its reasoning guide (opened 2026-12-26) and from the `openai` Python SDK 3.76.1, whose type files are generated from the API description; the research results come from the abstracts of four papers opened the same day. Every program uses a made-up stand-in "model", the token counts, prices and probabilities are invented round numbers, and nothing here ranks real models.

## 1. The question this lesson answers

You switch a task from an ordinary model to a reasoning model and three things happen: the answer takes ten seconds to start, the bill per call is several times higher, and now and then the answer is simply missing. Where did the time and the tokens go, which of your request parameters still mean what they used to, and is the extra compute worth it for your task, compared with the other way of spending compute, which is to ask several times and vote?

---

## 2. Visual Mental Models: Hidden Tokens, a Shared Budget, Two Ways to Spend Compute

### Where the time goes

```mermaid
flowchart TD
    P["Prompt arrives"] -- "ordinary model" --> V1["Visible tokens start at once"]
    P -- "reasoning model: hidden tokens first" --> H["Reasoning tokens: not returned, billed, in the context window"]
    H -- "then" --> V2["Visible tokens"]
```

The provider's reasoning guide says it plainly: reasoning models use internal reasoning tokens before producing a response; "While reasoning tokens are not visible via the API, they still occupy space in the model's context window and are billed as output tokens"; and the exact number is visible in the usage object, under `output_tokens_details`. In Chat Completions the same figure is `completion_tokens_details.reasoning_tokens`, and the SDK's type for it is a plain integer field of the usage details.

### One budget for two jobs

```mermaid
flowchart TD
    L["Output limit: max_completion_tokens or max_output_tokens"] -- "shared by" --> R["Hidden reasoning tokens"]
    L -- "and" --> A["Visible answer tokens"]
    R -- "reasoning uses it all" --> E["Finished with no visible answer"]
```

The SDK describes `max_completion_tokens` as "An upper bound for the number of tokens that can be generated for a completion, including visible output tokens and reasoning tokens", and describes the older `max_tokens` as deprecated and "not compatible with o-series models". The guide, for the Responses API, says that reaching the limit gives "a response with a `status` of `incomplete`" whose `reason` is `max_output_tokens`, and that "This might occur before any visible output tokens are produced." It recommends "reserving at least 25,000 tokens for reasoning and outputs". Section 4 reproduces the failure on a stand-in, and Section 5 does it with the real SDK.

### Two ways to spend more compute

```mermaid
flowchart TD
    Q["A hard question"] -- "sequential: think longer" --> S["One long chain, more hidden tokens"]
    Q -- "parallel: sample N answers" --> N["N shorter chains"]
    N -- "vote, or score with a verifier" --> W["One chosen answer"]
```

Raising `reasoning.effort` is the first way: one chain, longer, run by the provider. Sampling several answers and choosing is the second, and you can do it with any model, including ordinary ones. The papers in Section 6 study both. The cost differs in shape: a longer chain costs wall-clock time as well as tokens, while N parallel samples cost N times the tokens at roughly the wall-clock time of one (the arithmetic is in Section 4.2).

### What a request can say about reasoning

| Setting | What the sources say | Where |
| :--- | :--- | :--- |
| `reasoning_effort` (Chat Completions) or `reasoning.effort` (Responses) | The SDK lists `none`, `minimal`, `low`, `medium`, `high`, `xhigh`, `max`; "Not all reasoning models support every value". The guide: "When you omit effort in either API, the model defaults to `medium`", and "Defaults are also model-dependent rather than universal". | SDK `ReasoningEffort`; guide, "Reasoning effort" |
| Output limit | `max_completion_tokens` (Chat Completions) and `max_output_tokens` (Responses) include the reasoning tokens. | SDK; guide, "Allocating space for reasoning" |
| `developer` message | "On current reasoning models, `developer` messages replace `system` messages." | SDK `ChatCompletionDeveloperMessageParam` |
| `reasoning.summary` | `auto`, `concise` or `detailed`; "Summary formats vary by model. Use `auto` to select the most detailed supported summary." | SDK `Reasoning` |
| Sampling fields | The guide warns that `temperature` and `top_p` can cause an HTTP 400 together with some effort settings ("remove both sampling fields") and that in the Responses API setting `top_p` to `1` "can fail even when the same request succeeds without it". The exact rule is per model. | guide, "Reasoning effort" |
| Reasoning items across turns | In stateless use (`store` false, or a zero-data-retention organisation) reasoning items in the output carry an `encrypted_content` property by default; pass the reasoning items back with the function calls and their outputs. The SDK also lists `reasoning.context` with values `auto`, `current_turn` and `all_turns`. | guide; SDK `Reasoning` |

The old version of this lesson had a table that claimed temperature and top_p are "fixed to 1.0" and penalties "fixed to 0.0" with fixed explanations of why. None of that appears in the pages opened for this lesson, so it is not repeated: the rule is per model, it is on the model page, and the only reliable test is a request.

---

## 3. Worked Example: What a Reasoning Call Costs and Delays

> [!NOTE]
> **A constructed scenario, not a real incident.** The hidden-token counts per effort setting, the speed (60 tokens per second) and the prices ($1 and $8 per million tokens, input and output) are invented round numbers. The method is what carries over: bill by output tokens including the hidden ones, wait for the hidden ones before the first visible one.

**Setup.** One task, 120 input tokens, a 240-token visible answer, at three effort settings with 300, 900 and 2,400 hidden reasoning tokens. What is billed, how much of it does the user see, and how long is the wait for the first visible token?

```python
# What you pay for and wait for when a model thinks first. Every number is invented.
HIDDEN = {"low": 300, "medium": 900, "high": 2400}    # hidden reasoning tokens for one task
VISIBLE = 240                                         # tokens of the answer the user reads
PROMPT = 120                                          # input tokens
RATE = 60                                             # output tokens per second, hidden or visible
P_IN, P_OUT = 1.0, 8.0                                # made-up dollars per million tokens

print(f"{'effort':7s} {'billed out':>10s} {'visible share':>13s} {'wait for 1st visible token':>27s} {'whole answer':>13s} {'$ per call':>11s}")
for effort, hid in HIDDEN.items():
    out = hid + VISIBLE
    cost = (PROMPT * P_IN + out * P_OUT) / 1_000_000
    print(f"{effort:7s} {out:10d} {VISIBLE / out:13.1%} {hid / RATE:25.1f} s {out / RATE:11.1f} s {cost:11.6f}")

noreason = (PROMPT * P_IN + VISIBLE * P_OUT) / 1_000_000
print(f"\nthe same answer from a model that does not think first: billed out {VISIBLE}, first token after {1 / RATE:.2f} s, "
      f"whole answer {VISIBLE / RATE:.1f} s, ${noreason:.6f} per call")
print(f"high effort costs {(PROMPT * P_IN + (HIDDEN['high'] + VISIBLE) * P_OUT) / 1e6 / noreason:.1f} times as much per call as no thinking, for the same 240 visible tokens")
```

**Output:**

```text
effort  billed out visible share  wait for 1st visible token  whole answer  $ per call
low            540         44.4%                       5.0 s         9.0 s    0.004440
medium        1140         21.1%                      15.0 s        19.0 s    0.009240
high          2640          9.1%                      40.0 s        44.0 s    0.021240

the same answer from a model that does not think first: billed out 240, first token after 0.02 s, whole answer 4.0 s, $0.002040 per call
high effort costs 10.4 times as much per call as no thinking, for the same 240 visible tokens
```

**Reading the table.** At `low` effort, 540 tokens are billed and 44 percent of them are visible. At `high`, 2,640 are billed and 9 percent are visible: the user reads the same 240 tokens and the bill is almost five times that of `low` ($0.021240 against $0.004440). The wait for the first visible token is the hidden tokens divided by the speed: 5, 15 and 40 seconds. The last two lines compare with a model that does not think first, for the same 240 visible tokens: the first token after 0.02 s and a whole answer after 4 s, at $0.002040 per call. High effort costs 10.4 times as much per call in this made-up setting. Whether that is worth it is a question about the pass rate of the task, which the next sections and the lab put numbers on, not a property of the model.

**Two consequences for design.** First, anything that sits between the model and a person (a loading indicator, a timeout of 30 seconds, a proxy with a 60 second read timeout as in Lesson 03) must expect a long silence before the first token, and the stream during thinking carries no answer text. Second, the output limit has to cover the hidden tokens, which Section 4 shows going wrong.

---

## 4. Runnable Python Example: Running Out of Budget, and Voting

### 4.1 The stand-in reasoner and the budget experiment

This program is standard-library Python (the Run button works). `respond` is a pure function that follows the shapes the SDK documents for Chat Completions (`choices[0].finish_reason`, `usage.completion_tokens_details.reasoning_tokens`) and for the Responses API (`status`, `incomplete_details`, `output_tokens_details`, a `reasoning` item before the `message` item). Its rules are the stand-in's own and are all invented: hidden tokens depend on the effort (300, 900, 2,400 for an "easy" task) and are multiplied by 1, 2 or 4 for prompts that start with `easy:`, `medium:` or `hard:`; the visible answer is 40 words; the hidden tokens are spent first, and what is left of the limit is spent on the answer; some parameters are rejected on the reasoner. The experiments below the marker line `# ---- experiments ----` change one thing at a time.

```python
import json

# A stand-in for a reasoning model. Every number is invented. The rules are the stand-in's own,
# written to follow what the provider's guide and the SDK describe:
#   - hidden reasoning tokens are billed as output tokens and count against the output limit,
#   - a model can run out of budget before it writes a single visible token,
#   - some sampling fields are rejected on reasoning models.
HIDDEN = {"none": 0, "minimal": 150, "low": 300, "medium": 900, "high": 2400}   # invented, for an "easy" task
DIFFICULTY = {"easy": 1, "medium": 2, "hard": 4}                               # multiplier chosen by the prompt prefix
VISIBLE = 40                                                                   # words in the visible answer
REJECTED_ON_REASONER = ("temperature", "top_p", "presence_penalty", "frequency_penalty", "max_tokens")

def plan(body, chat):
    """Decide how many hidden and visible tokens the stand-in spends. Returns (error, hidden, visible, finished)."""
    model = body.get("model")
    if model not in ("demo-chat", "demo-reasoner"):
        return ("model_not_found", f"The model '{model}' does not exist", "model"), 0, 0, False
    reasoner = model == "demo-reasoner"
    if reasoner:
        for bad in REJECTED_ON_REASONER:
            if bad in body:
                return ("unsupported_parameter", f"Unsupported parameter: '{bad}' is not supported with this model.", bad), 0, 0, False
    effort = (body.get("reasoning_effort") if chat else (body.get("reasoning") or {}).get("effort")) or "medium"
    if reasoner and effort not in HIDDEN:
        return ("invalid_value", f"Unsupported value: '{effort}'", "reasoning_effort"), 0, 0, False
    text = json.dumps(body.get("messages") or body.get("input"))
    level = next((v for k, v in DIFFICULTY.items() if f'"{k}:' in text), 1)
    need = HIDDEN[effort] * level if reasoner else 0
    limit = body.get("max_completion_tokens") if chat else body.get("max_output_tokens")
    if limit is None:
        limit = 10**9
    hidden = min(need, limit)
    visible = min(VISIBLE, limit - hidden) if hidden == need else 0
    return None, hidden, visible, visible == VISIBLE

def respond(method, path, body_bytes):
    """Pure function: (method, path, body) -> (status, response object)."""
    if method != "POST" or path not in ("/v1/chat/completions", "/v1/responses"):
        return 404, {"error": {"message": f"Unknown URL ({method} {path}).", "type": "invalid_request_error", "param": None, "code": None}}
    body = json.loads(body_bytes)
    chat = path == "/v1/chat/completions"
    err, hidden, visible, finished = plan(body, chat)
    if err:
        code, message, param = err
        return (404 if code == "model_not_found" else 400), {"error": {"message": message, "type": "invalid_request_error", "param": param, "code": code}}
    answer = " ".join(f"w{i}" for i in range(visible))
    prompt = len(json.dumps(body.get("messages") or body.get("input")).split())
    if chat:
        usage = {"prompt_tokens": prompt, "completion_tokens": hidden + visible, "total_tokens": prompt + hidden + visible,
                 "completion_tokens_details": {"reasoning_tokens": hidden}}
        return 200, {"id": "chatcmpl-standin", "object": "chat.completion", "created": 1_700_000_000, "model": body["model"],
                     "choices": [{"index": 0, "message": {"role": "assistant", "content": answer, "refusal": None},
                                  "finish_reason": "stop" if finished else "length"}], "usage": usage}
    output = []
    if body["model"] == "demo-reasoner":
        output.append({"type": "reasoning", "id": "rs_standin", "summary": []})
    if visible:
        output.append({"type": "message", "id": "msg_standin", "status": "completed" if finished else "incomplete", "role": "assistant",
                       "content": [{"type": "output_text", "text": answer, "annotations": []}]})
    usage = {"input_tokens": prompt, "input_tokens_details": {"cached_tokens": 0}, "output_tokens": hidden + visible,
             "output_tokens_details": {"reasoning_tokens": hidden}, "total_tokens": prompt + hidden + visible}
    return 200, {"id": "resp_standin", "object": "response", "created_at": 1_700_000_000, "status": "completed" if finished else "incomplete",
                 "model": body["model"], "output": output, "usage": usage, "instructions": None, "previous_response_id": None,
                 "store": True, "truncation": "disabled", "error": None, "parallel_tool_calls": True, "tool_choice": "auto",
                 "tools": [], "metadata": {}, "temperature": 1.0, "top_p": 1.0,
                 "incomplete_details": None if finished else {"reason": "max_output_tokens"}}

# ---- experiments ----
def call(model, effort, limit, task):
    body = {"model": model, "messages": [{"role": "user", "content": f"{task}: solve it"}], "max_completion_tokens": limit}
    if model == "demo-reasoner":
        body["reasoning_effort"] = effort
    return respond("POST", "/v1/chat/completions", json.dumps(body).encode())

def verdict(status, r):
    if status != 200:
        return f"HTTP {status} {r['error']['code']}"
    ch, u = r["choices"][0], r["usage"]
    hid = u["completion_tokens_details"]["reasoning_tokens"]
    shown = len(ch["message"]["content"].split())
    tag = "answer" if ch["finish_reason"] == "stop" else ("EMPTY" if shown == 0 else "cut")
    return f"{tag:6s} finish={ch['finish_reason']:6s} billed output={u['completion_tokens']:5d} (hidden {hid:5d}, visible {shown:2d})"

print("same prompt, same limit, different effort (task: easy, limit 1000)")
for effort in ("low", "medium", "high"):
    print(f"  {effort:6s}", verdict(*call("demo-reasoner", effort, 1000, "easy")))
print("\nsame effort (medium), different limit (task: easy, needs 900 hidden + 40 visible)")
for limit in (500, 900, 920, 940, 2000):
    print(f"  limit {limit:5d}", verdict(*call("demo-reasoner", "medium", limit, "easy")))
print("\nsame effort and limit, harder task (medium, limit 2000)")
for task in ("easy", "medium", "hard"):
    print(f"  {task:6s}", verdict(*call("demo-reasoner", "medium", 2000, task)))
print("\nnon-reasoning model, limit 30:", verdict(*call("demo-chat", None, 30, "hard")))
print("rejected parameter:", respond("POST", "/v1/chat/completions",
      json.dumps({"model": "demo-reasoner", "messages": [{"role": "user", "content": "easy: hi"}], "temperature": 0.7}).encode()))
```

**Output:**

```text
same prompt, same limit, different effort (task: easy, limit 1000)
  low    answer finish=stop   billed output=  340 (hidden   300, visible 40)
  medium answer finish=stop   billed output=  940 (hidden   900, visible 40)
  high   EMPTY  finish=length billed output= 1000 (hidden  1000, visible  0)

same effort (medium), different limit (task: easy, needs 900 hidden + 40 visible)
  limit   500 EMPTY  finish=length billed output=  500 (hidden   500, visible  0)
  limit   900 EMPTY  finish=length billed output=  900 (hidden   900, visible  0)
  limit   920 cut    finish=length billed output=  920 (hidden   900, visible 20)
  limit   940 answer finish=stop   billed output=  940 (hidden   900, visible 40)
  limit  2000 answer finish=stop   billed output=  940 (hidden   900, visible 40)

same effort and limit, harder task (medium, limit 2000)
  easy   answer finish=stop   billed output=  940 (hidden   900, visible 40)
  medium answer finish=stop   billed output= 1840 (hidden  1800, visible 40)
  hard   EMPTY  finish=length billed output= 2000 (hidden  2000, visible  0)

non-reasoning model, limit 30: cut    finish=length billed output=   30 (hidden     0, visible 30)
rejected parameter: (400, {'error': {'message': "Unsupported parameter: 'temperature' is not supported with this model.", 'type': 'invalid_request_error', 'param': 'temperature', 'code': 'unsupported_parameter'}})
```

**What it says.**

- **Same limit, rising effort.** With a limit of 1,000, `low` (340 billed) and `medium` (940 billed) deliver the 40 visible words, but `high` needs 2,400 hidden tokens, runs into the limit at 1,000 and returns `EMPTY`: finish reason `length`, no visible word, 1,000 output tokens billed. A configuration that worked at one effort setting fails at the next.
- **Same effort, rising limit.** The medium task needs 900 hidden plus 40 visible tokens. A limit of 500 or even 900 gives an empty answer, billed in full; 920 gives a half answer (20 of 40 words, `cut`); 940 is the first limit that gives the whole answer; 2,000 pays no more than 940, because **the limit is a ceiling, not a purchase**: you are billed for what is generated.
- **Same effort and limit, harder task.** The same call with a limit of 2,000 passes for an `easy` and a `medium` prompt (940 and 1,840 billed) and returns an empty answer for a `hard` one, because the hidden need is multiplied by the difficulty and you cannot know the difficulty of every input in advance.
- **An ordinary model with a limit of 30** returns 30 words, `cut`, with 0 hidden tokens: the two failures are different and need different handling, a cut answer is usable as a preview, an empty one is not.
- **Rejected parameters.** The stand-in returns a 400 for `temperature` on the reasoner (its own policy, modelled on the guide's warning above). The rule on a real model is on its page.

<!-- play: genai-api-budget -->

### 4.2 Sampling several answers and voting

The second way to spend compute needs no special model. This program draws N answers from a made-up answer distribution (invented probabilities), takes a plurality vote (ties broken at random) and measures how often the vote is right in 20,000 trials per setting, with a fixed seed. It also prints the token and time arithmetic for N parallel and N sequential samples at 300 tokens each and a made-up 50 tokens per second.

```python
import random
from collections import Counter

# A made-up "model": each sample is an independent draw from a fixed answer distribution.
# The probabilities are invented. Only the voting arithmetic is real.
SCENES = {
    "errors are scattered": {"42": 0.60, "40": 0.10, "41": 0.10, "43": 0.10, "44": 0.10},
    "one popular mistake":  {"42": 0.35, "40": 0.45, "41": 0.10, "43": 0.05, "44": 0.05},
    "right answer only narrowly the most common": {"42": 0.30, "40": 0.25, "41": 0.25, "43": 0.10, "44": 0.10},
}
TRUTH = "42"
TOKENS_PER_SAMPLE = 300
TRIALS = 20000

def vote(samples, rng):
    counts = Counter(samples)
    top = max(counts.values())
    return rng.choice(sorted(a for a, c in counts.items() if c == top))     # ties broken at random

def accuracy(dist, n, rng):
    answers, weights = list(dist), list(dist.values())
    ok = sum(vote(rng.choices(answers, weights, k=n), rng) == TRUTH for _ in range(TRIALS))
    return ok / TRIALS

rng = random.Random(2026)
for name, dist in SCENES.items():
    print(f"{name}: one sample is right {dist[TRUTH]:.0%} of the time")
    print("   N    majority vote right   tokens per question")
    for n in (1, 3, 5, 9, 21, 51):
        print(f"  {n:3d}   {accuracy(dist, n, rng):17.1%}   {n * TOKENS_PER_SAMPLE:12,d}")
    print()

# what N samples cost in time: in parallel the wall time is about one sample, in sequence it is N samples
RATE = 50   # invented tokens per second
for n in (1, 9, 51):
    print(f"N={n:2d}: parallel wall time about {TOKENS_PER_SAMPLE / RATE:4.1f} s, one after another {n * TOKENS_PER_SAMPLE / RATE:6.1f} s, tokens billed {n * TOKENS_PER_SAMPLE:,}")
```

**Output:**

```text
errors are scattered: one sample is right 60% of the time
   N    majority vote right   tokens per question
    1               60.6%            300
    3               71.4%            900
    5               83.3%          1,500
    9               94.1%          2,700
   21               99.7%          6,300
   51              100.0%         15,300

one popular mistake: one sample is right 35% of the time
   N    majority vote right   tokens per question
    1               34.9%            300
    3               35.1%            900
    5               36.4%          1,500
    9               35.3%          2,700
   21               30.4%          6,300
   51               21.0%         15,300

right answer only narrowly the most common: one sample is right 30% of the time
   N    majority vote right   tokens per question
    1               30.5%            300
    3               32.1%            900
    5               35.3%          1,500
    9               38.6%          2,700
   21               46.1%          6,300
   51               54.0%         15,300

N= 1: parallel wall time about  6.0 s, one after another    6.0 s, tokens billed 300
N= 9: parallel wall time about  6.0 s, one after another   54.0 s, tokens billed 2,700
N=51: parallel wall time about  6.0 s, one after another  306.0 s, tokens billed 15,300
```

**What it says.** The three scenes are three kinds of model error, and the vote behaves differently in each.

- **Errors are scattered** (right 60 percent of the time, four wrong answers at 10 percent each): the vote is right 71.4 percent of the time with 3 samples, 83.3 with 5, 94.1 with 9 and 99.7 with 21. The cost grows linearly (2,700 tokens for N=9, against 300) while the benefit shrinks after N=21.
- **One popular mistake** (right 35 percent, a wrong answer at 45 percent): the vote does not help, and **gets worse as N grows**: 35.1 percent at N=3, 30.4 at N=21 and 21.0 at N=51, because the repeated wrong answer wins more and more often. This is the case where more compute buys confidence in the wrong answer. A voting scheme cannot repair a mistake that the model makes consistently.
- **The right answer is only narrowly the most common** (30 percent against 25 and 25): the vote helps slowly: 32.1 at N=3, 46.1 at N=21, 54.0 at N=51, at a cost of 15,300 tokens per question.

The last block is about time. In parallel N samples take about the time of one (6.0 s here) and cost N times the tokens; one after another they take N times as long (306 s for N=51). Parallel sampling is also subject to your rate limits (Lesson 00), which this program does not model.

---

## 5. Practical CLI Workflows: The Real SDK Against the Stand-In

These ran on 2026-12-26 with Python 3.12.14 and `openai` 3.76.1, over a local HTTP server that wraps the function of Section 4.1. The server reads that program's file, cuts it at the marker line and executes the part above it, so the two cannot differ.

### Step 1: the server

```python
"""Serve rsim.py's pure function over HTTP so that the official SDK or curl can talk to it."""
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

src = open("rsim.py", encoding="utf-8").read().split("# ---- experiments ----")[0]
exec(src)                                    # defines respond() and the constants, but runs no experiment

class H(BaseHTTPRequestHandler):
    def do_POST(self):
        body = self.rfile.read(int(self.headers.get("Content-Length") or 0))
        status, obj = respond("POST", self.path, body)
        data = json.dumps(obj).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)
    def log_message(self, *a):
        pass

if __name__ == "__main__":
    ThreadingHTTPServer(("127.0.0.1", int(sys.argv[1]) if len(sys.argv) > 1 else 8796), H).serve_forever()
```

### Step 2: the client and the guard

```python
import os
from openai import OpenAI, BadRequestError

client = OpenAI(base_url=os.environ["BASE_URL"], api_key="not-a-real-key")     # a stand-in: any key text works

def ask_chat(effort, limit, task="easy", **extra):
    return client.chat.completions.create(
        model="demo-reasoner", reasoning_effort=effort, max_completion_tokens=limit,
        messages=[{"role": "developer", "content": "Answer briefly."}, {"role": "user", "content": f"{task}: solve it"}], **extra)

def classify(r):
    """What a client must check before it trusts a reasoning answer."""
    ch, u = r.choices[0], r.usage
    hidden = u.completion_tokens_details.reasoning_tokens
    text = ch.message.content or ""
    if ch.finish_reason == "stop":
        return f"ok: {len(text.split())} visible words, {hidden} hidden tokens, {u.completion_tokens} billed ({hidden / u.completion_tokens:.0%} hidden)"
    if not text:
        return f"EXHAUSTED IN REASONING: no visible text, {u.completion_tokens} output tokens billed for nothing"
    return f"CUT: {len(text.split())} visible words, finish_reason={ch.finish_reason}"

print("chat completions, official SDK against the stand-in")
for effort, limit in (("low", 1000), ("medium", 1000), ("high", 1000), ("high", 5000)):
    print(f"  effort={effort:6s} max_completion_tokens={limit:5d}  {classify(ask_chat(effort, limit))}")

try:
    ask_chat("medium", 1000, temperature=0.7)
except BadRequestError as e:
    print("\nwith temperature=0.7 ->", e.status_code, e.code, "| param:", e.param, "|", e.message)

print("\nresponses api, same budget problem")
for limit in (500, 940):
    r = client.responses.create(model="demo-reasoner", input="easy: solve it", reasoning={"effort": "medium"}, max_output_tokens=limit)
    kinds = [item.type for item in r.output]
    why = r.incomplete_details.reason if r.incomplete_details else None
    print(f"  max_output_tokens={limit}: status={r.status}, reason={why}, output items={kinds}, "
          f"reasoning_tokens={r.usage.output_tokens_details.reasoning_tokens}, visible words={len(r.output_text.split())}")

# a retry policy: double the budget until visible text arrives, with a cap, and count the waste
spent, limit = 0, 400
while True:
    r = ask_chat("medium", limit)
    spent += r.usage.completion_tokens
    if r.choices[0].finish_reason == "stop" or limit >= 3200:
        break
    limit *= 2
print(f"\nretry with doubling from 400: stopped at limit {limit} with finish_reason={r.choices[0].finish_reason}; "
      f"billed output tokens over all tries {spent} (the successful try alone: {r.usage.completion_tokens})")
```

**Output:**

```text
chat completions, official SDK against the stand-in
  effort=low    max_completion_tokens= 1000  ok: 40 visible words, 300 hidden tokens, 340 billed (88% hidden)
  effort=medium max_completion_tokens= 1000  ok: 40 visible words, 900 hidden tokens, 940 billed (96% hidden)
  effort=high   max_completion_tokens= 1000  EXHAUSTED IN REASONING: no visible text, 1000 output tokens billed for nothing
  effort=high   max_completion_tokens= 5000  ok: 40 visible words, 2400 hidden tokens, 2440 billed (98% hidden)

with temperature=0.7 -> 400 unsupported_parameter | param: temperature | Error code: 400 - Unsupported parameter: 'temperature' is not supported with this model.

responses api, same budget problem
  max_output_tokens=500: status=incomplete, reason=max_output_tokens, output items=['reasoning'], reasoning_tokens=500, visible words=0
  max_output_tokens=940: status=completed, reason=None, output items=['reasoning', 'message'], reasoning_tokens=900, visible words=40

retry with doubling from 400: stopped at limit 1600 with finish_reason=stop; billed output tokens over all tries 2140 (the successful try alone: 940)
```

**Reading the output.** The `classify` function is the guard of this lesson: a reasoning response is trusted only when `finish_reason` is `stop`; a finish reason of `length` with no visible text is `EXHAUSTED IN REASONING`, and the guard says how many output tokens were billed for it. With `high` and a limit of 1,000 the guard fires (1,000 tokens billed, nothing to show); with a limit of 5,000 it passes, with 2,440 billed, 98 percent of them hidden. Rejected sampling parameters arrive as `BadRequestError` with the status, the `code` and the `param` of the error body. In the Responses API the same failure has a different face: `status` is `incomplete`, `incomplete_details.reason` is `max_output_tokens`, the output holds only a `reasoning` item and no `message`, and `output_text` is empty; at 940 the response is `completed` with both items.

**The retry line.** The last line is a naive repair: start at 400 and double until the answer appears. It succeeded at 1,600 but billed 2,140 output tokens over three tries (400, then 800, then 940) for a successful try that cost 940 alone. Doubling wastes up to the cost of the failed tries, so a better policy is to **set the limit from measured usage** (the high percentiles of `reasoning_tokens` on your own traffic) and retry once with a larger limit at most.

### Step 3: curl, to see the raw usage object

```bash
python reason_server.py 8796 &
curl -s http://127.0.0.1:8796/v1/chat/completions -H "Content-Type: application/json" \
  -d '{"model":"demo-reasoner","reasoning_effort":"high","max_completion_tokens":1000,"messages":[{"role":"user","content":"easy: solve it"}]}'
curl -s http://127.0.0.1:8796/v1/chat/completions -H "Content-Type: application/json" \
  -d '{"model":"demo-reasoner","max_tokens":100,"messages":[{"role":"user","content":"easy: hi"}]}'
```

```text
{"id": "chatcmpl-standin", "object": "chat.completion", "created": 1700000000, "model": "demo-reasoner", "choices": [{"index": 0, "message": {"role": "assistant", "content": "", "refusal": null}, "finish_reason": "length"}], "usage": {"prompt_tokens": 6, "completion_tokens": 1000, "total_tokens": 1006, "completion_tokens_details": {"reasoning_tokens": 1000}}}
```

```text
{"error": {"message": "Unsupported parameter: 'max_tokens' is not supported with this model.", "type": "invalid_request_error", "param": "max_tokens", "code": "unsupported_parameter"}}
```

The first reply is the empty answer as it looks on the wire: `content` is `""` (the stand-in's choice; whether a real service sends an empty string or null in that case was not observed for this lesson, so a client should accept both), `finish_reason` is `length`, `completion_tokens` equals the limit and equals `reasoning_tokens`. The second is the stand-in's rejection of `max_tokens`, following the SDK's note that it is not compatible with o-series models.

### Step 4: what the SDK itself lists

```python
import typing, inspect, re
from openai.types.shared import ReasoningEffort, Reasoning
from openai.types.chat import completion_create_params as p
from openai.types.chat.chat_completion_developer_message_param import ChatCompletionDeveloperMessageParam
from openai.types import CompletionUsage
from openai.types.completion_usage import CompletionTokensDetails
from openai.types.responses import ResponseUsage

def clean(doc):
    return re.sub(r"\s+", " ", doc or "").strip()

print("reasoning_effort values listed by the SDK:", [v for v in typing.get_args(typing.get_args(ReasoningEffort)[0])])
print("Reasoning config fields:", list(Reasoning.model_fields))
print("summary values:", typing.get_args(typing.get_args(Reasoning.model_fields["summary"].annotation)[0]))
hints = typing.get_type_hints(p.CompletionCreateParamsBase, include_extras=True)
print("\nchat params with 'token' in the name:", [k for k in hints if "token" in k])
src = inspect.getsource(p)
for name in ("max_completion_tokens", "max_tokens"):
    m = re.search(name + r': [^\n]*\n\s+"""(.*?)"""', src, re.S)
    print(f"\n{name}: {clean(m.group(1))[:330]}")
print("\ndeveloper message:", clean(ChatCompletionDeveloperMessageParam.__doc__))
print("\nchat usage detail fields:", list(CompletionTokensDetails.model_fields))
print("responses usage fields:", list(ResponseUsage.model_fields))
```

```text
reasoning_effort values listed by the SDK: ['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max']
Reasoning config fields: ['context', 'effort', 'experimental', 'generate_summary', 'mode', 'summary']
summary values: ('auto', 'concise', 'detailed')

chat params with 'token' in the name: ['max_completion_tokens', 'max_tokens']

max_completion_tokens: An upper bound for the number of tokens that can be generated for a completion, including visible output tokens and [reasoning tokens](https://developers.openai.com/api/docs/guides/reasoning).

max_tokens: The maximum number of [tokens](https://platform.openai.com/tokenizer) that can be generated in the chat completion. This value can be used to control [costs](https://openai.com/api/pricing/) for text generated via API. This value is now deprecated in favor of `max_completion_tokens`, and is not compatible with [o-series models](

developer message: Developer-provided instructions that the model should follow, regardless of messages sent by the user. On current reasoning models, `developer` messages replace `system` messages.

chat usage detail fields: ['accepted_prediction_tokens', 'audio_tokens', 'reasoning_tokens', 'rejected_prediction_tokens', 'text_tokens']
responses usage fields: ['input_tokens', 'input_tokens_details', 'output_tokens', 'output_tokens_details', 'total_tokens']
```

The program reads the installed package, not the provider, so it shows what this SDK version knows: seven effort values, the fields of the reasoning configuration (among them `effort`, `summary`, `context`), the two token-limit parameters on a chat request, and the fields of the usage details in both APIs. It does not show which model accepts which effort value, and the SDK says so ("Not all reasoning models support every value"): that is on the model page and in the guide.

---

## 6. Going Deeper: What the Research Says, and Where Compute Stops Helping

**Self-consistency.** Wang et al. (arXiv 2203.11171, first submitted 21 March 2022) propose replacing greedy decoding in chain-of-thought prompting by sampling a diverse set of reasoning paths and picking the most consistent answer. Their abstract reports gains over chain-of-thought prompting of +17.9 percent on GSM8K, +11.0 on SVAMP, +12.2 on AQuA, +6.4 on StrategyQA and +3.9 on ARC-challenge. That is Section 4.2's "scattered errors" scene in a real setting; the paper's conditions (models, number of samples) are in the paper and not reproduced here.

**Verifiers and best-of-N.** Cobbe et al. (arXiv 2110.14168, October 2021) introduce GSM8K, a dataset of 8.5K grade-school math word problems, train verifiers that judge the correctness of completions, and at test time generate many candidates and pick the one the verifier ranks highest; they report that verification significantly improves performance on GSM8K. The idea is a vote with a trained scorer in place of counting.

**Process against outcome.** Lightman et al. (arXiv 2305.20050, May 2023) compare outcome supervision (feedback on the final result) with process supervision (feedback on each step) and state that "process supervision significantly outperforms outcome supervision" on MATH problems, with their process-supervised model solving 78 percent of a representative subset of the MATH test set; they release PRM800K, 800,000 step-level human labels. A scorer that sees steps can notice a right answer reached by wrong reasoning, which a scorer that sees only the final answer cannot.

**Allocating compute per prompt.** Snell et al. (arXiv 2408.03314, August 2024) study how test-time compute scales, with search against process-based verifiers and with adapting the response distribution per prompt, and find that the best way to scale test-time compute depends on prompt difficulty. Their abstract reports that a compute-optimal strategy improves efficiency by more than 4 times compared with a best-of-N baseline, and that in a FLOPs-matched evaluation, on problems where a smaller base model has non-trivial success, extra test-time compute can outperform a model 14 times larger. The practical reading is the one in this lesson's budget experiments: **easy and hard inputs deserve different amounts of compute**, and a single fixed setting wastes it on one end or fails on the other.

**Where more compute does not help.** Section 4.2's second scene is the clearest case: if the model's most common answer is wrong, more samples make the wrong answer win more often (21 percent right at N=51 where one sample is right 35 percent of the time). Another case is a task where the hidden reasoning is not the bottleneck: lookups, formatting and extraction gain nothing from 2,000 hidden tokens, but cost them. A third is a verifier that can be fooled: when you pick the best of many candidates by an imperfect score, you also select candidates that score well for the wrong reasons. This lesson did not measure that effect, and none of the abstracts above quantifies it, so treat it as a risk to test with your own held-out checks.

**Prompting a reasoning model.** The guide advises that reasoning models "usually work best when you give them a clear goal, strong constraints, and an explicit output contract", and that `reasoning.effort` is "a tuning knob, not the primary way to recover quality". So when answers are wrong, tighten the task and the output contract before turning the effort up.

**Reading the reasoning.** The reasoning tokens themselves are not returned. The Responses API can return a **summary** of them when you ask (`reasoning.summary`), whose format varies by model; the guide and the SDK both present summaries as an aid for debugging and understanding, and nothing in the pages read says a summary is the same text as the hidden tokens, so do not build logic on it.

**Cost control without losing the answer.** Four levers follow from the experiments: choose the lowest effort that meets your quality bar on your fixtures (the model selection guide's wording is "keep the lightest setting that meets your quality bar"), set the output limit from measured `reasoning_tokens` plus the answer length with headroom, log reasoning tokens as their own metric so that a change in the share is noticed, and route easy inputs to a cheaper setting or model.

---

## 7. Hands-On Lab: Find the Budget That Fits, Then Vote

**Goal.** By the end you will have measured the smallest limit that gives a whole answer at each effort, seen an empty answer with your own eyes, and decided between a longer chain and a vote on invented numbers.

**Setup.** Steps 1 to 3 use only the standard library (Run button). Step 4 needs `pip install openai` and the files of Section 5.

### Step 1: find the smallest limit that works

In Section 4.1 write a loop over `limit` from 100 to 3,000 in steps of 10 and print, for each effort and each of the `easy` and `medium` tasks, the smallest limit for which `finish_reason` is `stop`. Compare with the hidden need plus 40 visible tokens.

### Change one thing and predict

In the second block of Section 4.1 (effort medium, task easy), add the limit 939 to the list. **Predict** the finish reason, the number of visible words and the billed output tokens.

<details>
<summary>Answer</summary>

The hidden reasoning (900 tokens) completes, leaving 39 tokens of budget for the 40-word answer, so the stand-in returns 39 visible words, `finish_reason` `length`, and bills 939 output tokens: a `cut` answer, one word short. The step from 939 to 940 is the step from a truncated answer to a whole one, which is why a limit sized exactly to the average will fail for about half of the calls whose need varies.
</details>

### Step 2: make the guard stricter

Extend `classify` so that it returns a different label when `finish_reason` is `length` and the answer is not empty (`CUT`), and so that it computes the share of the billed output that was hidden. Which of the two labels should an application retry, and which should it show with a warning? Decide, then compare with Checkpoint 1 in Section 8.

### Step 3: vote, with a cost

In Section 4.2 add a scene of your own: the right answer at 50 percent, the rest spread over eight wrong answers of 6.25 percent each. At what N does the vote reach 95 percent? **Predict** first, using the first scene (60 percent per sample reached 94.1 percent at N=9). Then run it, convert your N to tokens per question at 300 tokens per sample, and compare with the `high` call of Section 3 (2,640 billed tokens, 40 s before the first visible token): which is cheaper in tokens, and which answers sooner if the samples run in parallel?

<details>
<summary>Answer</summary>

A weaker sample needs more votes. With the same seed and 20,000 trials per row, the run gave 50.7 percent at N=1, 60.7 at N=3, 77.5 at N=5, 84.9 at N=7, 91.0 at N=9, 94.0 at N=11, 97.7 at N=15 and 99.4 at N=21, so 95 percent is reached between N=11 and N=15. At 300 tokens per sample that is 3,300 to 4,500 tokens, more than the 2,640 of the `high` call: in tokens the longer chain is cheaper here (the vote would have to stop below N=8.8 to match it, and at N=9 it is only at 91 percent). In time the vote is sooner: the parallel samples finish in about 6 s, against 40 s before the first visible token of the `high` call, if your rate limits allow 11 to 15 parallel requests. Which one to pick depends on whether you are paying with tokens or with seconds, and on whether the errors are scattered at all. All of these numbers are from invented distributions.
</details>

### Step 4: the real SDK

Start the server of Section 5, run the client, then call the stand-in with `reasoning_effort="xhigh"`, a value that is in the SDK's list, and read the error you get. What does the result say about "the SDK lists it" and "this model accepts it"?

<details>
<summary>Answer</summary>

The stand-in answered 400 with the code `invalid_value`, the param `reasoning_effort` and the message "Unsupported value: 'xhigh'" (the stand-in's own policy: it implements only five of the seven values). The SDK's type hints do not stop you from sending the value, and the SDK's own description says not all reasoning models support every value, so the list in the SDK tells you what the API family knows, and only a request (or the model page) tells you what one model accepts.
</details>

### Stretch

Change the stand-in so that it returns `content: null` instead of `""` when no visible text was produced, and make the guard work with both. Then add a `reasoning.summary` field to the Responses reply of the stand-in and teach the client to log the summary without ever using it for a decision. No solution is given.

### What you should have noticed

The visible answer is a small part of what you pay for, and the limit you set is shared with the hidden part. An empty answer and a cut answer are different failures. A vote is a way to buy accuracy only when the model's errors are scattered, and it can buy confident wrongness when they are not.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, each with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: After moving to a reasoning model, some answers are blank and the bill went up.</b></summary>

**Situation.** A service moved from an ordinary model to a reasoning model and kept its old `max_completion_tokens` of 1,000. A share of calls return an empty string, and cost per call has risen.

**Question.** What do you check, and what is the fix?

**Answer.** Look at `finish_reason` and `usage.completion_tokens_details.reasoning_tokens` on the blank responses: a finish reason of `length` with reasoning tokens close to the limit means the whole budget went on thinking. The old limit was sized for visible tokens only; the SDK says the current limit includes reasoning tokens, and the guide recommends reserving at least 25,000 tokens for reasoning and outputs. Raise the limit using measured usage, add the guard of Section 5 that fails loudly on empty answers, and alert on the share of calls that hit the limit. A pass is a test with a hard input (the stand-in's `hard:` prompt) that returns `EXHAUSTED IN REASONING` before the change and an answer after it.
</details>

<details>
<summary><b>Checkpoint 2: The request that worked on the old model now returns a 400.</b></summary>

**Situation.** The same request body, with `temperature` and `max_tokens`, now gets a 400 from a reasoning model.

**Question.** What is the approach, and what should you not do?

**Answer.** Read the error: the `param` field names the offender. Per the SDK, `max_tokens` is deprecated and not compatible with o-series models, so move to `max_completion_tokens` (or `max_output_tokens` in the Responses API); per the guide, sampling fields can cause 400s with some effort settings, so remove `temperature` and `top_p` and test. Do not copy a rule from a table of "fixed values" in a blog or an old lesson: the rule is per model and lives on the model page and in the guide. A pass is a request builder that has one code path per model class and a test that sends each class a minimal request.
</details>

<details>
<summary><b>Checkpoint 3: Someone proposes sampling 21 answers and voting.</b></summary>

**Situation.** A single call is right about 60 percent of the time on your fixtures. A colleague proposes 21 samples with a majority vote.

**Question.** What do you measure before you agree?

**Answer.** First, whether the errors are scattered or concentrated: on your fixtures, count how often the most common wrong answer appears. If one wrong answer dominates, the vote makes things worse (Section 4.2). Second, the real cost: 21 times the tokens per question, the rate-limit headroom for 21 parallel calls and the latency of the slowest sample. Third, the alternative: raise effort once, or improve the prompt's output contract. A pass is a table with the measured pass rate at N=1, 5, 9, 21 on your fixtures, the tokens per question at each, and a decision based on the cost per solved task (Lesson 04).
</details>

---

## Key takeaways

- **What is different about a reasoning model?** It writes hidden reasoning tokens first. The guide says they are not visible via the API, occupy context window space and are billed as output tokens; in the lesson's made-up table, 2,400 hidden tokens made 2,640 billed for a 240-token answer, 9 percent visible.
- **Where do I find the hidden tokens?** In the usage object: `output_tokens_details.reasoning_tokens` in the Responses API and `completion_tokens_details.reasoning_tokens` in Chat Completions. Log them as their own metric.
- **What does the output limit cover?** Reasoning plus answer: the SDK says `max_completion_tokens` includes reasoning tokens, and the guide recommends reserving at least 25,000 tokens for reasoning and outputs.
- **What does running out look like?** In Chat Completions, `finish_reason` of `length` and possibly no visible text; in the Responses API, status `incomplete` with the reason `max_output_tokens`, which the guide says might occur before any visible output. In the stand-in, a limit of 900 for a 900-token reasoning need gave an empty answer billed in full.
- **Is a bigger limit a bigger bill?** No, you pay for what is generated: limits of 940 and 2,000 both billed 940 tokens in the experiment.
- **Which parameters still mean what they did?** Do not assume: the guide warns that sampling fields can cause HTTP 400s, the SDK says `max_tokens` is not compatible with o-series models and that `developer` messages replace `system` messages on current reasoning models; the rest is per model.
- **When does a vote help?** When errors are scattered: 60 percent per sample became 94.1 percent at N=9 in the lesson's simulation. When one wrong answer dominates, it hurts: 35 percent became 21 percent at N=51.
- **Which is better, a longer chain or more samples?** Neither in general; the research (Snell et al.) finds that the best allocation depends on prompt difficulty. Measure pass rate, tokens and latency on your own inputs and compare cost per solved task.

## Glossary: terms in one line

- **reasoning tokens**: hidden tokens a reasoning model generates before its answer; billed as output, not returned.
- **reasoning effort**: a request setting (`reasoning_effort` or `reasoning.effort`) that tells the model how much to think; supported values depend on the model.
- **test-time compute**: computation spent at inference time, by longer reasoning or by several samples, to improve one answer.
- **output limit**: the cap on generated tokens, `max_completion_tokens` or `max_output_tokens`, shared by reasoning and answer.
- **incomplete response**: a Responses API result with status `incomplete`, for example with the reason `max_output_tokens`.
- **self-consistency**: sampling several reasoning paths and taking the most common final answer.
- **best-of-N**: generating N candidates and keeping the one a scorer ranks highest.
- **verifier**: a model or program that scores candidate answers, sometimes step by step (process reward model).
- **developer message**: the instruction role that replaces the system message on current reasoning models, per the SDK.
- **reasoning summary**: an optional, model-dependent description of the reasoning that the Responses API can return, not the hidden tokens themselves.

---

## Further Reading & Sources

Opened on 2026-12-26 for this lesson unless noted.

- [OpenAI guide: reasoning models](https://developers.openai.com/api/docs/guides/reasoning) - hidden reasoning tokens and billing, effort values and default, `max_output_tokens` and the 25,000-token recommendation, incomplete responses, summaries, encrypted reasoning items, sampling-field warnings, prompting advice.
- [OpenAI guide: model selection](https://developers.openai.com/api/docs/guides/model-selection) - "keep the lightest setting that meets your quality bar" (opened for Lesson 04).
- [Wang et al., Self-Consistency Improves Chain of Thought Reasoning in Language Models](https://arxiv.org/abs/2203.11171) - abstract: sampled reasoning paths and the reported gains.
- [Cobbe et al., Training Verifiers to Solve Math Word Problems](https://arxiv.org/abs/2110.14168) - abstract: GSM8K and verifier-based selection of candidates.
- [Lightman et al., Let's Verify Step by Step](https://arxiv.org/abs/2305.20050) - abstract: process against outcome supervision, 78 percent on a MATH subset, PRM800K.
- [Snell et al., Scaling LLM Test-Time Compute Optimally can be More Effective than Scaling Model Parameters](https://arxiv.org/abs/2408.03314) - abstract: compute-optimal allocation, more than 4 times over best-of-N, comparison with a model 14 times larger.
- The `openai` 3.76.1 Python package: `types/shared/reasoning_effort.py`, `types/shared/reasoning.py`, `types/chat/completion_create_params.py` (`max_completion_tokens`, `max_tokens`, `reasoning_effort`), `types/chat/chat_completion_developer_message_param.py`, `types/completion_usage.py`, read from the installed package.

---

## Next

Continue to **[06-function-calling-basics](../06-function-calling-basics/README.md)** to see how a model asks your code to run a function, and how to keep that loop safe.
