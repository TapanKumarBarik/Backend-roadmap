# What Makes Something an Agent

> **Prerequisites:** [Track 06, Module 06: Function Calling Basics](../../06-openai-and-the-model-landscape/06-function-calling-basics/README.md), [Track 07, Module 10: Prompt Chaining](../../07-prompt-engineering/10-prompt-chaining/README.md) and [Track 09, Module 01: Naive RAG End to End](../../09-retrieval-augmented-generation/01-naive-rag-end-to-end/README.md).
> **Difficulty**: Intermediate | **Estimated Time**: 60m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Agent Architecture:**
> **A model is not an agent. An agent is a loop that the host program runs around a model.** The model reads the state and proposes the next action. The host program checks the proposal, executes it, records what really happened, decides whether to go round again, and stops the run when a limit is reached. Everything that makes an agent safe or expensive (the action list, the observations, the budget, the stop rule) is ordinary code that you write and test, not behaviour you hope the model has.

---

After this lesson you can say precisely what separates an agent from a single model call and from a fixed workflow, draw the loop and say which half of it the model owns and which half your code owns, compute what a loop of k steps costs in input tokens and why that cost grows faster than k, compute how a per-step success rate decays over a run, and run a small agent runtime whose policy is a scripted function so that you can watch the loop, the tool registry and the guards work without a model in the way. A small real model (Qwen2.5-0.5B-Instruct) is used twice, once to measure real prompt lengths and once to show what a model does when it must answer without looking. No API key and no paid call is used anywhere in this lesson. Every service, fault and number in the worked example is **constructed**.

## 1. The question this lesson answers

The word "agent" is used for a chat window with a tool attached, for a script that calls a model three times in a fixed order, and for a program that spends an hour browsing, editing files and running tests. If those are all agents then the word carries no information, and you cannot decide how to build, test or budget any of them. The question for this lesson is: **what is the smallest definition of "agent" that changes how you write the program, and what does the program around the model have to contain for the definition to hold?**

The answer used in the whole track comes in three parts. First, a definition by control flow, taken from Anthropic's engineering article on building effective agents: in a workflow the paths are fixed by your code; in an agent the model decides the path. Second, a runtime that makes the definition concrete: a loop that keeps a message history, lets the model propose an action, executes it in code, appends the real observation and repeats until the model finishes or a guard fires. Third, the costs that come with the loop and do not exist in a single call: input tokens that grow with every step, a success probability that shrinks with every step, and a failure mode (the run that never ends) that a single call cannot have.

The track builds from scratch on purpose. Track 11 introduces frameworks. They are easier to judge once you have written the loop they wrap, the way a web framework is easier to judge once you have read a raw HTTP request.

---

## 2. Visual Mental Models: Who Owns the Control Flow

### The spectrum from one call to an agent

```mermaid
flowchart TD
    A["One model call: messages in, text out"] --> B["Augmented call: retrieval, a tool, memory, fixed order"]
    B --> C["Workflow: several calls, the path is written in code"]
    C --> D["Agent: the model chooses the next step until it stops"]
```

Read the picture as a transfer of control, from the top to the bottom. In a single call the program decides everything and the model fills in text. In an augmented call the program still decides everything (retrieve, then call, then maybe run one tool the model asked for) and the model fills in more. In a workflow the program contains several model calls and the branches between them are `if` statements that you wrote. In an agent the branches are chosen by the model at run time, from what it has seen so far, and the number of steps is not known in advance. Anthropic's article draws exactly this line: workflows are "systems where LLMs and tools are orchestrated through predefined code paths", while in agents "LLMs dynamically direct their own processes and tool usage". The article says that agents suit "open-ended problems where it's difficult or impossible to predict the required number of steps", and recommends finding "the simplest solution possible" before adding complexity. That is a cost argument as much as a design one, and Section 4 puts numbers on it.

### The loop, and who owns each half

```mermaid
flowchart TD
    S["State: system prompt, goal, every step so far"] --> M["Model proposes: a tool call or a final answer"]
    M --> G{"Host guards: known tool, valid arguments, budget left, not a repeat?"}
    G -- "a guard fails" --> X["Stop with a named reason"]
    G -- "all pass" --> E["Host executes the tool and captures the real result"]
    E --> S
```

The model owns one box, the second. Everything else belongs to the host program. The state is a list of messages that the host appends to. The guard is a function. The execution is a function call in your process, and the observation that goes back into the state is whatever that function returned, including an error string. The loop ends in exactly two ways: the model produces a final answer instead of an action, or a guard stops it. A design where only the first exit exists is a design where a confused model can run you out of money, which is the reason the guard box is in the picture and is never optional.

### Five parts that must all be there

A system is an agent in the sense of this track when it has all five of these, and each is a thing you can point at in the code:

| Part | What it is in code | What goes wrong without it |
| :--- | :--- | :--- |
| State | the message list, appended to every step | the model forgets what it already tried and starts over |
| Sensing | tool results returned by real code (a status code, rows, an exit code) | the model invents the result of its own action |
| Action list | a registry of named tools with schemas | the model asks for something that does not exist, or something you did not want to allow |
| Policy | the model, choosing the next tool or finishing | the path is fixed, so you have a workflow |
| Guards | a step limit, a token budget, a repeat check, a timeout | one bad run is unbounded |

Two of the five are the model's contribution (the policy, and the ability to read the state). Three are code you write. This ratio is the main thing to carry out of the lesson.

---

## 3. Worked Example: A 502 Behind a Gateway

> [!NOTE]
> **A constructed scenario, not a real incident.** The services, the faults and every status code below are made up for illustration. The token counts and probabilities are arithmetic that Program 1 prints. The price used is a made-up round 1.00 per million input tokens, chosen so the ratios are easy to read, and not any provider's price.

**Setup.** A payments system has three services: a `gateway` that clients call, an `auth-svc` behind it, and a `db-primary` behind that. The goal given to the agent is "The gateway returns 502. Fix it." There are two possible hidden faults. In fault A the certificate of `auth-svc` has expired. In fault B the database process has stopped, which makes `auth-svc` unreachable-database and the gateway fail. The agent has three tools: `probe(service)` reads a status, `rotate_cert(service)` renews a certificate, and `restart(service)` restarts a service. It cannot read the hidden state directly, only call the tools.

**What a fixed workflow does.** A developer who has seen fault A writes a three-step script: probe the gateway, rotate the certificate of `auth-svc`, probe the gateway again. On fault A it works. On fault B it runs the same three steps, the rotation does nothing, and the final probe still says 502. The script has no way to take a different path because the paths were fixed when it was written. This is not a criticism of workflows. If faults of type A were the only ones that ever occurred, the script would be cheaper, faster and more predictable than any agent, and the right choice.

**What the loop does.** The agent probes the gateway, reads that the gateway blames `auth-svc`, probes `auth-svc`, reads the detail of that service, and chooses its next action from the text it just read: rotate the certificate if the detail says the certificate expired, or probe the database if the detail says the database is unreachable. After it acts it probes the gateway again to verify, and only then finishes. On fault A that is 4 tool calls and on fault B it is 5. The extra call is the price of generality: the agent spent one call on looking before acting.

**What the loop costs.** Say the fixed part of the prompt (system text, tool descriptions, the goal) is 1,200 tokens and each step adds 450 tokens of thought, tool call and observation. A stateless chat API receives the whole history on every call, so call number t carries the 1,200 plus t earlier steps. For a 5-step run the input is 1,200 + 1,650 + 2,100 + 2,550 + 3,000, which is 10,500 tokens, against 6,000 for five independent 1,200-token calls: 1.75 times as much. At 20 steps it is 109,500 against 24,000, which is 4.6 times. The ratio grows with k because the sum of 0, 1, 2, ... k-1 earlier steps grows with the square of k.

**What the loop risks.** If each step is right with probability 0.95, and the steps are independent (an assumption: errors in an agent are usually correlated, which makes the true picture different but not better), a 10-step run is right with probability 0.95 to the power 10, which is 59.9%. Section 4 prints the table. The consequence for design is to keep k small, to make each step checkable by code, and to avoid asking an agent to do what a function can do.

**Where it goes wrong, and the fix.** The worked example hides one trap: the observation is the only evidence the model has. If a read tool returns stale data (a cached status, a replica that lags) right after a fix, the model concludes that the fix did nothing and acts again. Program 3 builds exactly that and shows what two guards do about it.

---

## 4. Runnable Python Example: Cost, Reliability, the Runtime and the Guards

All three programs use only the standard library, so the Run button works. The first prints the cost and reliability tables. The second is the agent runtime with a scripted policy. The third demonstrates guards. In all of them the **policy is a scripted stand-in for the model, so the loop is deterministic**: it is a plain function that reads the messages and returns the next action. What the programs verify is the loop, the registry, the guards and the arithmetic, which are code. They say nothing about how well any real model would choose actions.

### Program 1: what k steps cost and how often k steps succeed

```python
# What an agent loop costs, as arithmetic. The price is a MADE-UP round number, not any provider's.
P0 = 1200          # tokens of system prompt + tool descriptions + goal, sent on every turn
DELTA = 450        # tokens each step (thought + action + observation) adds to the history
PRICE_IN = 1.00    # made-up currency units per million input tokens

def loop_tokens(k, keep_last=None):
    """Input tokens summed over k model calls. keep_last=n keeps only the last n steps in the prompt."""
    total = 0
    for t in range(k):                       # turn t sees t earlier steps
        steps_in_prompt = t if keep_last is None else min(t, keep_last)
        total += P0 + steps_in_prompt * DELTA
    return total

def closed_form(k):
    return k * P0 + k * (k - 1) // 2 * DELTA

print(f"{'k':>2} {'loop sum':>9} {'formula':>9} {'k single calls':>14} {'ratio':>6} {'cost':>8} | {'keep last 3':>11} {'saving':>7} | p=.95  p=.98  p=.99")
for k in (1, 2, 3, 5, 8, 10, 15, 20):
    s = loop_tokens(k)
    assert s == closed_form(k)               # the loop and the formula agree
    singles = k * P0
    kept = loop_tokens(k, keep_last=3)
    print(f"{k:>2} {s:>9,} {closed_form(k):>9,} {singles:>14,} {s / singles:>5.1f}x {s * PRICE_IN / 1e6:>8.4f} | {kept:>11,} {1 - kept / s:>6.0%} | "
          f"{0.95 ** k:5.1%} {0.98 ** k:5.1%} {0.99 ** k:5.1%}")

# How good must one step be for a k-step run to succeed 90% of the time?
print()
for k in (3, 5, 10, 20):
    need = 0.90 ** (1 / k)
    print(f"k={k:>2}: per-step success needed for a 90% run: {need:.4f}")
```

**Output:**

```text
 k  loop sum   formula k single calls  ratio     cost | keep last 3  saving | p=.95  p=.98  p=.99
 1     1,200     1,200          1,200   1.0x   0.0012 |       1,200     0% | 95.0% 98.0% 99.0%
 2     2,850     2,850          2,400   1.2x   0.0029 |       2,850     0% | 90.2% 96.0% 98.0%
 3     4,950     4,950          3,600   1.4x   0.0050 |       4,950     0% | 85.7% 94.1% 97.0%
 5    10,500    10,500          6,000   1.8x   0.0105 |      10,050     4% | 77.4% 90.4% 95.1%
 8    22,200    22,200          9,600   2.3x   0.0222 |      17,700    20% | 66.3% 85.1% 92.3%
10    32,250    32,250         12,000   2.7x   0.0323 |      22,800    29% | 59.9% 81.7% 90.4%
15    65,250    65,250         18,000   3.6x   0.0653 |      35,550    46% | 46.3% 73.9% 86.0%
20   109,500   109,500         24,000   4.6x   0.1095 |      48,300    56% | 35.8% 66.8% 81.8%

k= 3: per-step success needed for a 90% run: 0.9655
k= 5: per-step success needed for a 90% run: 0.9791
k=10: per-step success needed for a 90% run: 0.9895
k=20: per-step success needed for a 90% run: 0.9947
```

The first block checks that summing the prompts of a simulated loop gives exactly the closed-form expression k times P0 plus k(k-1)/2 times delta, for every k in the table. The ratio column compares the loop against the same number of independent calls: 1.4 times at 3 steps, 2.7 times at 10 and 4.6 times at 20. The reason is visible in the "keep last 3" columns, which model a runtime that drops everything but the last three steps from the prompt. That one change cuts the input by 29% at 10 steps and by 56% at 20, and it is the simplest of the context-management techniques that Lessons 10 and 16 develop. It has a price that the arithmetic does not show: a model that cannot see step 4 cannot learn from the mistake it made in step 4.

The three right-hand columns give the success probability of a k-step run when each step succeeds with probability 0.95, 0.98 or 0.99. A 10-step run at 0.95 per step succeeds 59.9% of the time, and at 20 steps the rate is 35.8%. The last four lines turn the question around: to have a 90% chance that a 20-step run is right, each step has to be right 99.47% of the time. These are products of independent probabilities, which real agent steps are not: if the model misreads the first observation, every later step is likely to be wrong too, so the true curve depends on the task. The product is the reason to count steps and to put a check, in code, after the steps that matter.

### Program 2: the agent runtime, a fixed workflow, and two faults

```python
# A minimal agent runtime with a SCRIPTED policy (a plain function standing in for the model, so the loop is deterministic).
# Everything here is code: the registry, the loop, the guards. Only the policy is a stand-in.
import json
from dataclasses import dataclass

def make_world(fault):
    """A hidden world. The agent cannot read this dict; it can only call tools."""
    w = {"gateway": (502, "upstream_error: auth-svc"), "auth-svc": (503, "tls_cert_expired"), "db-primary": (200, "healthy")}
    if fault == "db":
        w["auth-svc"] = (503, "db_unreachable"); w["db-primary"] = (0, "process_stopped")
    return w

def build_tools(world):
    def probe(service):
        s, d = world.get(service, (404, "unknown service")); return f"{service}: status={s} detail={d}"
    def rotate_cert(service):
        if world.get(service, (0, ""))[1] == "tls_cert_expired":
            world[service] = (200, "healthy"); world["gateway"] = (200, "healthy"); return f"{service}: certificate rotated"
        return f"{service}: rotate_cert had no effect"
    def restart(service):
        if service == "db-primary" and world["db-primary"][0] == 0:
            world["db-primary"] = (200, "healthy"); world["auth-svc"] = (200, "healthy"); world["gateway"] = (200, "healthy")
            return "db-primary: restarted"
        return f"{service}: restart had no effect"
    obj = lambda p: {"type": "object", "properties": {"service": {"type": "string"}}, "required": ["service"]}
    return {n: {"fn": f, "schema": obj(n), "description": d} for n, f, d in
            [("probe", probe, "Read the status of a service."), ("rotate_cert", rotate_cert, "Rotate a TLS certificate."), ("restart", restart, "Restart a service.")]}

@dataclass
class Step:
    thought: str; action: str; args: dict; observation: str

def run_agent(goal, policy, tools, max_steps=8, max_repeats=2):
    messages = [{"role": "system", "content": "You fix services. Use tools."}, {"role": "user", "content": goal}]
    steps, seen = [], {}
    for n in range(1, max_steps + 1):
        d = policy(messages)                                   # the only non-deterministic part in a real agent
        if "final" in d:
            return "COMPLETED", d["final"], steps
        sig = json.dumps([d["action"], d["args"]], sort_keys=True)
        seen[sig] = seen.get(sig, 0) + 1
        if seen[sig] > max_repeats:
            return "ABORT_CYCLE", None, steps
        obs = tools[d["action"]]["fn"](**d["args"])            # the HOST executes; the policy only proposes
        call_id = f"call_{n}"
        messages.append({"role": "assistant", "content": d["thought"], "tool_calls": [{"id": call_id, "type": "function",
                         "function": {"name": d["action"], "arguments": json.dumps(d["args"])}}]})
        messages.append({"role": "tool", "tool_call_id": call_id, "content": obs})
        steps.append(Step(d["thought"], d["action"], d["args"], obs))
    return "ABORT_MAX_STEPS", None, steps

def policy(messages):
    """Scripted stand-in for the model. It reads only the messages, never the world."""
    last = messages[-1]["content"]
    if messages[-1]["role"] == "user":
        return {"thought": "Look at the entry point first.", "action": "probe", "args": {"service": "gateway"}}
    if "status=200" in last and last.startswith("gateway"):
        return {"final": "The gateway is healthy again."}
    if last.startswith("gateway") and "upstream_error:" in last:
        up = last.split("upstream_error: ")[1].split()[0]
        return {"thought": f"The gateway blames {up}; look there.", "action": "probe", "args": {"service": up}}
    if "tls_cert_expired" in last:
        return {"thought": "Expired certificate.", "action": "rotate_cert", "args": {"service": last.split(":")[0]}}
    if "db_unreachable" in last:
        return {"thought": "It cannot reach its database; look at the database.", "action": "probe", "args": {"service": "db-primary"}}
    if "process_stopped" in last:
        return {"thought": "The database process is stopped.", "action": "restart", "args": {"service": "db-primary"}}
    return {"thought": "Fixed something; verify at the entry point.", "action": "probe", "args": {"service": "gateway"}}

def fixed_workflow(tools):
    """The same job as a developer-written script: three steps, always the same."""
    return [tools["probe"]["fn"]("gateway"), tools["rotate_cert"]["fn"]("auth-svc"), tools["probe"]["fn"]("gateway")]

if __name__ == "__main__":
    for fault in ("cert", "db"):
        print(f"=== fault: {fault} ===")
        w = make_world(fault); out = fixed_workflow(build_tools(w))
        print("fixed workflow :", " | ".join(out))
        w = make_world(fault)
        status, answer, steps = run_agent("The gateway returns 502. Fix it.", policy, build_tools(w))
        for i, s in enumerate(steps, 1):
            print(f"agent step {i}: {s.action}({s.args['service']}) -> {s.observation}")
        print(f"agent result   : {status}, {answer!r}, {len(steps)} tool calls")
```

**Output (scripted policy, no model: both runs are produced by the program above):**

```text
=== fault: cert ===
fixed workflow : gateway: status=502 detail=upstream_error: auth-svc | auth-svc: certificate rotated | gateway: status=200 detail=healthy
agent step 1: probe(gateway) -> gateway: status=502 detail=upstream_error: auth-svc
agent step 2: probe(auth-svc) -> auth-svc: status=503 detail=tls_cert_expired
agent step 3: rotate_cert(auth-svc) -> auth-svc: certificate rotated
agent step 4: probe(gateway) -> gateway: status=200 detail=healthy
agent result   : COMPLETED, 'The gateway is healthy again.', 4 tool calls
=== fault: db ===
fixed workflow : gateway: status=502 detail=upstream_error: auth-svc | auth-svc: rotate_cert had no effect | gateway: status=502 detail=upstream_error: auth-svc
agent step 1: probe(gateway) -> gateway: status=502 detail=upstream_error: auth-svc
agent step 2: probe(auth-svc) -> auth-svc: status=503 detail=db_unreachable
agent step 3: probe(db-primary) -> db-primary: status=0 detail=process_stopped
agent step 4: restart(db-primary) -> db-primary: restarted
agent step 5: probe(gateway) -> gateway: status=200 detail=healthy
agent result   : COMPLETED, 'The gateway is healthy again.', 5 tool calls
```

Read the code in the order it matters. `make_world` and `build_tools` are the environment: the dictionary `world` is hidden from the policy, and the tool functions are the only way to read or change it. Each tool entry is `{"fn", "schema", "description"}`, the registry shape used in every lesson of this track, and Lesson 04 explains the schema part. `run_agent` is the loop: it asks the policy for a decision, returns when the decision is final, checks the repeat guard, executes the tool in the host, and appends two messages in the OpenAI chat shape, an `assistant` message with a `tool_calls` entry and a `tool` message with the matching `tool_call_id` and the observation. `Step` records the thought, the action, its arguments and the observation, so the trace can be printed afterwards.

The output shows the point of the worked example. On the certificate fault the workflow and the agent both succeed, the workflow in 3 calls and the agent in 4. On the database fault the workflow runs the same three steps and ends with the gateway still at 502; the agent takes a different path (probe the gateway, probe `auth-svc`, probe `db-primary`, restart it, verify) and finishes in 5 calls.

One honesty note is necessary. The scripted policy is a set of `if` statements on the text of the last observation. By the definition above, **a policy with hand-written branches is a workflow in disguise**. It is a stand-in, and it is here because the loop, the registry and the message format around it are exactly what a model-backed agent uses. When a model replaces `policy`, nothing else in the program changes, and the branches are no longer yours: they are chosen from the whole history, for situations you did not list. That is both the benefit (it can handle fault C) and the risk (it can also do something you did not intend), and it is why the guards in the next program belong to the host.

### Program 3: guards against a loop that does not end

```python
# Guards. The world has a cache: after a successful restart the read tool still returns the OLD status for 4 more reads.
# The scripted policy is deliberately naive ("status is not 200, so restart"). Restart is a side effect we count.
import json

def run(max_steps, max_repeats):
    cache_age, restarts = {"left": 0}, []
    def read_status():
        if cache_age["left"] > 0:
            cache_age["left"] -= 1; return "status=503 (cached)"
        return "status=200" if restarts else "status=503"
    def restart():
        restarts.append(1); cache_age["left"] = 4; return "restarted"
    tools = {"read_status": read_status, "restart": restart}
    seen, history = {}, []
    for n in range(1, max_steps + 1):
        action = "read_status" if not history or history[-1][0] == "restart" else ("restart" if "503" in history[-1][1] else None)
        if action is None:
            return n - 1, len(restarts), "COMPLETED"
        sig = json.dumps(action); seen[sig] = seen.get(sig, 0) + 1
        if max_repeats is not None and seen[sig] > max_repeats:
            return n - 1, len(restarts), "ABORT_CYCLE"
        history.append((action, tools[action]()))
    return max_steps, len(restarts), "ABORT_MAX_STEPS"

for label, ms, mr in [("no repeat guard, max_steps=30", 30, None), ("no repeat guard, max_steps=8", 8, None), ("repeat guard 2, max_steps=8", 8, 2)]:
    steps, restarts, status = run(ms, mr)
    print(f"{label:<32} -> {status:<15} steps={steps:>2} restarts={restarts}")
```

**Output:**

```text
no repeat guard, max_steps=30    -> ABORT_MAX_STEPS steps=30 restarts=15
no repeat guard, max_steps=8     -> ABORT_MAX_STEPS steps= 8 restarts=4
repeat guard 2, max_steps=8      -> ABORT_CYCLE     steps= 4 restarts=2
```

The world in this program has a cache: after the restart the status read keeps returning the old 503 for four more reads, and then returns 200. The policy is naive on purpose ("if the status is not 200, restart"), which is a plausible thing for a model to conclude from a stale observation. With no repeat guard and a limit of 30 steps the run restarts the service 15 times, and it hits the step limit before the cache ever clears. With a step limit of 8 and no repeat guard it restarts 4 times. With a repeat guard of 2 it stops at step 4 with 2 restarts and a named status, `ABORT_CYCLE`. Two things deserve attention. The step limit alone bounds the damage but does not prevent it: 4 restarts is still 4 side effects. And the repeat guard here is crude, since it counts identical (action, arguments) pairs and a legitimate poll ("is the deployment finished?") repeats on purpose. A better guard counts repeats of the same action *and* the same observation, which Lesson 07 builds. What the program cannot show is the right fix, which is in the tool: a read after a write should read from the primary, not from a cache.

---

## 5. Practical CLI Workflows: Measuring a Real Prompt and a Real Model

These runs were made on this machine on 2026-12-27 with Python 3.13, `torch` 2.16.0 (CPU build) and `transformers` 5.27.1. The tokenizer and chat template are those of `Qwen/Qwen2.5-0.5B-Instruct`. The model has 0.5 billion parameters and is far weaker than a hosted model; treat what it does as an example of a small model and not of models in general. The programs import Program 2 as `p2.py`, so save that file first. They need `torch` and `transformers`, so they are plain blocks.

### Step 1: the real size of every prompt in the loop

Program 1 used an assumed 1,200 tokens and an assumed 450 per step. The loop of Program 2 can be measured instead. The program below records the messages the policy was shown at each turn, renders them with the model's chat template together with the three tool schemas, counts the tokens, and times one forward pass over each prompt (the model reading the prompt, with no generation), best of three.

```python
# Count the REAL prompt tokens of each model call of the loop in Program 2 (saved as p2.py), with Qwen2.5's tokenizer and chat template,
# and time one forward pass over each prompt with Qwen2.5-0.5B-Instruct on this machine's CPU.
import json, time, torch
from transformers import AutoTokenizer, AutoModelForCausalLM
from p2 import make_world, build_tools, run_agent, policy

NAME = "Qwen/Qwen2.5-0.5B-Instruct"
tok = AutoTokenizer.from_pretrained(NAME)
lm = AutoModelForCausalLM.from_pretrained(NAME, dtype=torch.float32).eval()
world = make_world("db"); tools = build_tools(world)
schemas = [{"type": "function", "function": {"name": n, "description": t["description"], "parameters": t["schema"]}} for n, t in tools.items()]

# Record the messages the policy was shown at every turn (the policy is called once per turn).
seen_prompts = []
def spy(messages):
    seen_prompts.append(json.loads(json.dumps(messages)))     # deep copy
    return policy(messages)
status, answer, steps = run_agent("The gateway returns 502. Fix it.", spy, tools)

def as_template_messages(msgs):                                 # the Qwen template wants tool-call arguments as a dict
    out = []
    for m in msgs:
        m = dict(m)
        if "tool_calls" in m:
            m["tool_calls"] = [{**c, "function": {**c["function"], "arguments": json.loads(c["function"]["arguments"])}} for c in m["tool_calls"]]
        out.append(m)
    return out

print(f"{'turn':>4} {'messages':>8} {'prompt tokens':>13} {'added':>6} {'prefill s':>9}")
prev = 0
for i, msgs in enumerate(seen_prompts, 1):
    ids = tok.apply_chat_template(as_template_messages(msgs), tools=schemas, add_generation_prompt=True, return_tensors="pt", return_dict=True)
    n = ids["input_ids"].shape[1]
    best = 1e9
    for _ in range(3):
        t = time.time()
        with torch.no_grad(): lm(**ids)
        best = min(best, time.time() - t)
    print(f"{i:>4} {len(msgs):>8} {n:>13} {n - prev:>6} {best:>9.3f}")
    prev = n
print("transformers", __import__("transformers").__version__, "torch", torch.__version__)
```

**Output (measured on this machine, one run):**

```text
turn messages prompt tokens  added prefill s
   1        2           272    272     0.645
   2        4           332     60     0.759
   3        6           394     62     0.897
   4        8           454     60     1.161
   5       10           502     48     1.737
   6       12           558     56     2.023
transformers 5.27.1 torch 2.16.0+cpu
```

The first call is 272 tokens, almost all of it the system text and the three tool descriptions. Each later step adds between 48 and 62 tokens (a thought, a tool call and a short observation), and by the sixth call the prompt is 558 tokens. The sum over the six calls is 2,512 tokens against 6 times 272, which is 1,632, for a ratio of 1.54. The shape is the one Program 1 predicted, with much smaller numbers because these tool results are one line long. The seconds column is a second kind of cost: reading a prompt takes time that grows with its length. Here it rose from 0.65 s at 272 tokens to 2.02 s at 558 tokens, about 3.1 times the time for 2.05 times the tokens. That is more than proportional, but read it with care: it is one run on a laptop CPU that also runs other work, the best of three, and a quiet machine would give different figures. The direction (a longer prompt delays every later step) is the finding, and you should measure your own model before quoting a latency.

### Step 2: what the model is actually sent

The chat template turns the message list into one string. Printing it is the quickest way to see what the loop really does at the wire level.

```python
# What the model is actually sent at turn 3: the chat template of Qwen2.5 renders the messages and the tool list into one string.
import json
from transformers import AutoTokenizer
from p2 import make_world, build_tools, run_agent, policy
tok = AutoTokenizer.from_pretrained("Qwen/Qwen2.5-0.5B-Instruct")
tools = build_tools(make_world("db"))
schemas = [{"type": "function", "function": {"name": n, "description": t["description"], "parameters": t["schema"]}} for n, t in tools.items()]
shown = []
def spy(messages):
    shown.append(json.loads(json.dumps(messages))); return policy(messages)
run_agent("The gateway returns 502. Fix it.", spy, tools)
msgs = shown[2]                                   # the prompt of the third model call
for m in msgs:
    if "tool_calls" in m:
        m["tool_calls"] = [{**c, "function": {**c["function"], "arguments": json.loads(c["function"]["arguments"])}} for c in m["tool_calls"]]
text = tok.apply_chat_template(msgs, tools=schemas, tokenize=False, add_generation_prompt=True)
lines = text.splitlines()
print(f"{len(lines)} lines, {len(text)} characters, {len(tok(text)['input_ids'])} tokens")
print("\n".join(lines[:6]) + "\n   ...")
print("\n".join(lines[-14:]))
```

**Output:**

```text
39 lines, 1636 characters, 394 tokens
<|im_start|>system
You fix services. Use tools.

# Tools

You may call one or more functions to assist with the user query.
   ...
<|im_start|>user
<tool_response>
gateway: status=502 detail=upstream_error: auth-svc
</tool_response><|im_end|>
<|im_start|>assistant
The gateway blames auth-svc; look there.
<tool_call>
{"name": "probe", "arguments": {"service": "auth-svc"}}
</tool_call><|im_end|>
<|im_start|>user
<tool_response>
auth-svc: status=503 detail=db_unreachable
</tool_response><|im_end|>
<|im_start|>assistant
```

The prompt of the third call is 39 lines and 394 tokens, matching the table above. Three things are worth noticing in the tail. The tool result is delivered to this model inside a `<tool_response>` block in a turn labelled `user`, which is how the Qwen2.5 template represents the `tool` role: a provider's wire format and a model's prompt format are different things, and a loop that works with one message shape on its side lets the template (or the provider) do the translation. The assistant's earlier thought and its call are both in the text, so the model sees its own history. And the call is rendered as JSON inside `<tool_call>` tags, which is the text the model learned to produce when it wants a tool; the library, or the provider, parses that text into the `tool_calls` field that your loop receives. Lesson 05 returns to that boundary.

### Step 3: answering without looking

Now the open-loop case with a real model. The program asks the 0.5B model, in one call and with no tools, why the gateway returns 502, and then asks the same thing with the three observations from the database fault pasted in, which is the information the loop collected in Program 2. Greedy decoding, at most 70 new tokens, system message "Answer in one sentence."

```python
# One model call, no tools: what does Qwen2.5-0.5B-Instruct say when asked about a system it cannot see?
# Then the same question with the real observations pasted in (what a loop would have collected).
import torch
from transformers import AutoTokenizer, AutoModelForCausalLM
NAME = "Qwen/Qwen2.5-0.5B-Instruct"
tok = AutoTokenizer.from_pretrained(NAME); lm = AutoModelForCausalLM.from_pretrained(NAME, dtype=torch.float32).eval()
def ask(user, max_new=70):
    ids = tok.apply_chat_template([{"role": "system", "content": "Answer in one sentence."}, {"role": "user", "content": user}],
                                  add_generation_prompt=True, return_tensors="pt", return_dict=True)
    with torch.no_grad(): out = lm.generate(**ids, max_new_tokens=max_new, do_sample=False)
    return tok.decode(out[0, ids["input_ids"].shape[1]:], skip_special_tokens=True).strip().replace("\n", " ")
Q = "The gateway of our payments system returns 502. What is the cause and which service must I fix?"
print("no observations:", ask(Q))
obs = "Observations: gateway: status=502 detail=upstream_error: auth-svc | auth-svc: status=503 detail=db_unreachable | db-primary: status=0 detail=process_stopped"
print("with observations:", ask(Q + "\n" + obs))
```

**Output (a real run of Qwen2.5-0.5B-Instruct; the second answer is cut off by the 70-token limit):**

```text
no observations: The error code 502 typically indicates a server issue, such as a misconfigured database or network problem. To resolve this, you should check your payment gateway's documentation for any known issues related to 502 errors and ensure that your database settings are correctly configured.
with observations: The error code 502 indicates a connection issue with the upstream server, while 503 specifically means that the resource is unreachable due to an internal server error. To resolve this issue, you should check if there are any network connectivity issues or if the database is experiencing a problem. If it's a network issue, ensure that your internet
```

Without observations the model answers fluently and generically ("a misconfigured database or network problem") and tells the user to read the documentation of their own payment gateway. It does not say that it cannot know. With the observations pasted in, it still does not name the stopped database process as the cause: it lists a connection problem, an unreachable upstream, a 503 and a possible database problem, and the sentence is cut before it commits to anything. A larger model would probably do better with the same text, and that is a statement about size that this run does not measure. What the run does show is the reason for sensing: the text that contains the answer is in the second prompt and not in the first, and only a tool call can put it there. It also shows the limit of sensing. Putting the right observation in front of a weak model does not guarantee a right reading of it.

---

## 6. Going Deeper: Definitions, Evidence and Costs

**The definition used here.** The track follows the split in Anthropic's *Building effective agents* (published 19 December 2024, read on 2026-12-27). Its building block is the "augmented LLM", a model "enhanced with augmentations such as retrieval, tools, and memory". Systems built from that block are either workflows, where paths are "predefined code paths", or agents, where the model "dynamically" directs "its own processes and tool usage". The article lists five workflow patterns (prompt chaining, routing, parallelization, orchestrator-workers, evaluator-optimizer), which Lesson 01 compares with agents, and it states the trade plainly: agentic systems "often trade latency and cost for better task performance", and autonomy means "higher costs, and the potential for compounding errors". It recommends "stopping conditions (such as a maximum number of iterations)", testing "in sandboxed environments" and, where it fits, checkpoints at which a person can give feedback. Notice that the stopping condition is in the list of recommendations of the people who sell the models: a limit is part of the design.

**Where the loop came from in the literature.** *ReAct: Synergizing Reasoning and Acting in Language Models* (Yao, Zhao, Yu, Du, Shafran, Narasimhan, Cao; arXiv 2210.03629, first submitted October 2022) is the paper behind most agent loops. It has the model write a free-text thought, then an action from a small list, then reads an observation from the environment, and repeats. Two results from its own tables show why sensing matters, and both are for PaLM-540B and for the paper's setup, not for any model you will use. On HotpotQA question answering, standard prompting scored 28.7 exact match and chain-of-thought 29.4, and ReAct 27.4: acting did not beat reasoning alone there. On the FEVER fact-checking task ReAct scored 60.9 accuracy against 56.3 for chain-of-thought. The authors explain the difference by saying that on FEVER, where claims differ by a small amount, "acting to retrieve accurate and up-to-date knowledge is vital". On the interactive ALFWorld benchmark the best ReAct trial reached an average success rate of 71% against 45% for the best Act-only trial, and on WebShop ReAct reached a 40.0% success rate against 30.1% for Act. Lesson 02 reads the paper in full.

**The failure analysis is the best part for engineers.** The paper manually labelled 50 successful and 50 failed trajectories for each of ReAct and chain-of-thought on HotpotQA (Table 2). For chain-of-thought, hallucination was 56% of the failures. For ReAct it was 0%, which the authors attribute to the facts coming from the search results. But ReAct had its own failure modes: 47% of its failures were reasoning errors, which the authors say include "failing to recover from repetitive steps", and 23% were search results that were empty or not useful. The paper names one frequent ReAct-specific error: "the model repetitively generates the previous thoughts and actions" and fails to leave the loop. That is the repeat guard of Program 3 seen from the research side, in 2022, before there was a vocabulary for it.

**Why the cost grows faster than the steps.** Program 1 assumed a stateless API, where each call carries the full history. Two features of real services soften the arithmetic without removing it. Prompt caching, which some providers offer, can make the unchanged prefix of a prompt cheaper on later calls. The history of an agent loop is an append-only prefix, which is the shape such a cache is meant for; but whether it exists, what it saves and how long it lasts differ by provider and change over time, and no provider's page was opened for this lesson, so no ratio is quoted. Read the provider's pricing page on the day you budget. Second, the attention cost of a longer prompt is paid on every call, which is what the seconds column of Step 1 shows on one machine. Neither feature removes the effect of the squared term in the table, which is why the techniques of Lessons 10 and 16 (trimming, summarizing, offloading observations to files) are not optional extras for long runs.

**What this lesson leaves out.** It does not teach tool schemas (Lesson 04), the wire format of providers (Lesson 05), error handling inside tools (Lesson 06), or the full set of stop rules (Lesson 07). It does not use a model as the policy in a loop; Lesson 03 does, and shows what the 0.5B model does when it must produce the action itself. It also says nothing about safety of the actions themselves, which is a design question that Lesson 13 on human approval and Lesson 15 on failure modes treat.

---

## 7. Hands-On Lab: Break the Loop on Purpose

**Goal.** By the end you will have changed the cost model, added a new fault, and watched a guard stop a loop that the policy alone would not stop.

**Setup.** Steps 1 to 3 use only the standard library (the programs of Section 4). Step 4 reuses `c1.py` and needs `torch` and `transformers`.

### Step 1: change the shape of the cost

In Program 1 set `DELTA = 100` and keep everything else. Read the ratio column for k = 10 and k = 20, and compare it with the 2.7 and 4.6 that you saw with 450. Predict first. With `DELTA = 100` the ratios are 1.375 at 10 steps and 1.79 at 20 (the program prints them): the squared term is small when a step adds little, which is why an agent whose observations are short stays cheap for longer.

### Step 2: a third fault

In Program 2 add a fault `"quota"`: the gateway says `upstream_error: auth-svc`, `auth-svc` says `quota_exceeded`, and no tool can fix it. The policy does not have a branch for it, so it falls through to its last line, which probes the gateway again. Run it and read the status.

### Step 3: guards in the right order

In Program 3 call `run(8, mr)` for `mr` equal to 1, 2, 3 and 5, and record the steps, the restarts and the status of each. Predict the restarts before you look. (The run for 2 is the third line of the printed output.)

### Step 4: measure your own loop

Run `c1.py` after making `fault` in `make_world("db")` equal to `"cert"`. The loop is one step shorter. Predict which column changes and by how much, then check.

### Change one thing and predict

In Program 2 the repeat guard allows each (action, arguments) pair `max_repeats=2` times. With the `"quota"` fault from Step 2, **predict** the status that `run_agent` returns, the number of tool calls, and which tool call repeats.

<details>
<summary>Answer</summary>

The policy probes the gateway (call 1), probes `auth-svc` (call 2) and then, because it finds no branch for `quota_exceeded`, falls through to the last line and probes the gateway again (call 3), which is the same (action, arguments) pair as call 1, so this is its second use and is allowed. It reads the same observation, takes the same branch to probe `auth-svc` for the second time (call 4), and falls through to probe the gateway a third time. That third use of `probe(gateway)` exceeds `max_repeats=2`, so `run_agent` returns `ABORT_CYCLE` before executing it, with 4 tool calls made. The point: without a repeat guard the run would continue until `max_steps` (8 calls), and the guard saves 4 calls and, in a real run, the tokens of 4 more model calls with a growing prompt. Also notice that the agent did not fail because it was stupid. It failed because no tool could fix the fault, and the right behaviour is to stop and report, which a real agent needs an explicit way to do (Lesson 07).
</details>

### Stretch

Make the repeat guard smarter: count a repeat only when both the action and the observation it produced are identical to an earlier pair, so that a legitimate poll that eventually succeeds is not blocked. Then write a policy that polls a status 5 times before it turns green and check that the guard lets it finish. No solution is given.

### What you should have noticed

The workflow was cheaper and exactly right for the fault it was written for, and wrong without telling anyone for the fault it was not written for. The loop paid one extra call for generality. Input tokens grew faster than the step count, and the growth was set by the size of each step more than by the size of the system prompt. The runtime, not the policy, is where limits, names and records live, which is why the same runtime serves a scripted policy and a model. And a guard that stops a run is not a fix: it limits the damage and tells you which fix is missing.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report; each is a design question you will face.

<details>
<summary><b>Checkpoint 1: Is this an agent or a workflow?</b></summary>

**Situation.** A backend service embeds a user's question, fetches five chunks from a vector index, calls a model once with a `get_weather` tool schema, runs the tool if the model asks for it, and returns the final text.

**Question.** What do you call it, and what do you check?

**Answer.** It is an augmented call, a fixed workflow, not an agent in this track's sense, because the host decides the order (retrieve, call, optionally one tool, answer) and the model never chooses the next step from a series of observations. The check is a question about the code: **is there a loop whose exit depends on what the model returned?** If the code has no such loop it is a workflow, and it should be tested like one: with fixed inputs, with a fake model, and with a time limit. Calling it an agent changes nothing about its behaviour, but it changes what your team expects of it.
</details>

<details>
<summary><b>Checkpoint 2: The bill of one run is four times what the single-call estimate said.</b></summary>

**Situation.** A 15-step run has a 1,500-token fixed prompt and adds about 600 tokens per step. The estimate was made as 15 independent calls.

**Question.** What do you compute, and which of the two numbers is right?

**Answer.** Compute the sum with the lesson's formula: 15 times 1,500 plus 15 times 14 divided by 2 times 600, which is 22,500 plus 63,000, 85,500 input tokens, against 22,500 for 15 independent calls: a ratio of 3.8. The estimate treated the calls as independent, but each call re-sends the history. To confirm on a real run, log the prompt token count of each call (the provider returns it in the response's usage field, or you count it with the tokenizer as in Step 1) and plot it against the step number: a straight line with slope near the per-step size confirms the quadratic sum. Then decide whether to shorten the steps, trim old observations, or stop earlier.
</details>

<details>
<summary><b>Checkpoint 3: The agent keeps calling the same tool and gets the same error.</b></summary>

**Situation.** In a test, a `fetch_customer` call returns `{"error": "NOT_FOUND"}`, and the model calls it again with the same argument until the run times out.

**Question.** What guard do you add, and where does it live?

**Answer.** A repeat check in the host loop, keyed on the tool name and the canonical form of the arguments (sorted keys, so that two orders of the same arguments count as one), with a small limit, and a named stop status. It lives in code because a sentence in the system prompt such as "do not repeat yourself" is a request to the model and not a limit. The check to run is a test with a scripted policy that always returns the same action: the run must end at the limit with the stop status, and the test must fail if someone removes the guard. Whether to feed the repeated failure back to the model as a hint ("this call already failed twice") before stopping is a design choice that Lesson 07 discusses.
</details>

---

## Key takeaways

- **What is an agent?** A host-run loop around a model in which the model chooses the next action from what it has observed, until it finishes or a guard stops the run; in a workflow the path is fixed in code.
- **Who owns what in the loop?** The model proposes the next action. The host validates it, executes it, records the real result, enforces the limits and ends the run.
- **What are the five parts?** State (the message list), sensing (real tool results), an action list (a registry of named tools), a policy (the model) and guards (step, token and repeat limits).
- **What does a loop cost in input tokens?** With a fixed prompt P0 and an added delta per step, k steps cost k times P0 plus k(k-1)/2 times delta, which is 109,500 against 24,000 for k of 20 with the lesson's 1,200 and 450.
- **How fast does reliability fall?** As the per-step success probability to the power k when steps are independent: 0.95 gives 59.9% at 10 steps and 35.8% at 20, and a 90% run of 20 steps needs 99.47% per step.
- **Why have a repeat guard when there is a step limit?** The step limit bounds the damage; a repeat guard stops it earlier. In Program 3 the step limit alone allowed 4 restarts, the repeat guard stopped at 2.
- **Does a scripted policy prove the agent works?** No: it proves the loop, registry and guards work; with hand-written branches it is a workflow, and only a model makes the branches the model's.
- **What did the real measurement show?** With Qwen2.5-0.5B's tokenizer the loop's prompt grew from 272 to 558 tokens in six calls (2,512 tokens in all against 1,632 for six single calls), and the 0.5B model could not give a specific cause for a 502 without observations and did not commit to one with them.

## Glossary: terms in one line

- **agent**: a program in which a model chooses the next action from observations, run in a host loop until it finishes or a guard stops it.
- **workflow**: a program that calls a model but whose sequence of steps is fixed in code.
- **augmented LLM**: a model call extended with retrieval, tools or memory, the building block of both.
- **policy**: whatever picks the next action from the state; the model in a real agent, a plain function in these lessons.
- **observation**: the real result of an executed tool, returned by code and appended to the history.
- **tool registry**: a mapping from tool names to a function, a schema and a description.
- **guard**: host code that limits a run (steps, tokens, repeats, time) and ends it with a named status.
- **trajectory**: the sequence of thoughts, actions and observations of one run.
- **prefill**: the model reading the prompt before it writes the first new token; its cost grows with prompt length.

---

## Further Reading & Sources

All of these were opened for this lesson on 2026-12-27.

- [Building effective agents (Anthropic Engineering, 19 December 2024)](https://www.anthropic.com/engineering/building-effective-agents) - the workflow and agent definitions, the five workflow patterns, the advice on simplicity, stopping conditions and sandboxed testing.
- [ReAct: Synergizing Reasoning and Acting in Language Models (Yao et al., 2022)](https://arxiv.org/abs/2210.03629) - Table 1 (HotpotQA, FEVER), Tables 3 and 4 (ALFWorld, WebShop) and Table 2 (success and failure modes) of the full text.
- [OpenAI function calling guide](https://developers.openai.com/api/docs/guides/function-calling) - the request and response flow for tools, the step of sending results back by id, and the advice to set limits on the number of calls for a task (this page is the new address of platform.openai.com/docs/guides/function-calling).
- [Qwen/Qwen2.5-0.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct) - the model, tokenizer and chat template used in Section 5.
- Related lesson: [Track 06, Module 06: Function Calling Basics](../../06-openai-and-the-model-landscape/06-function-calling-basics/README.md).

---

## Next

Continue to **[01-agents-vs-chatbots-vs-workflows](../01-agents-vs-chatbots-vs-workflows/README.md)** to compare the three on the same task and learn how to decide which one to build.
