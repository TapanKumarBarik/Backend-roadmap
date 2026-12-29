# Building a ReAct Agent From Scratch

**Episode 13 workshop** · [Step through a travel agent](/downloads/genai/agent13/lab.html) that compares a hotel quote with a budget. Reverse the tool order, inject a timeout and try to finish before the policy arrives. The simulation runs in your browser.

> **Prerequisites:** [Lesson 02: The ReAct Loop](../02-the-react-loop/README.md) and [Track 06, Module 06: Function Calling Basics](../../06-openai-and-the-model-landscape/06-function-calling-basics/README.md).
> **Difficulty**: Intermediate | **Estimated Time**: 75m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of a Hand-Built Agent:**
> **Make the model a function you can replace.** The runtime in this lesson never imports a model: it takes any function `llm(messages, schemas)` that returns one assistant message. A scripted function drives the tests, a recorded run replays them, and a real model, local or remote, plugs into the same slot. Everything else (tool registry, argument checks, error handling, truncation, the repeat guard, the step and prompt budgets, the forced final answer) is ordinary code that you can test on its own without a model, and that does the same thing whichever model is behind it.

---

After this lesson you can write a complete ReAct agent in about a hundred lines of standard-library Python, name its six parts and say which one each failure belongs to, run it with a scripted client and with two real local models and read the difference, test it offline with a fault-injection suite and with recorded runs, and say what the runtime did and did not protect against when a small model went wrong. The three tools are real and safe: a calculator that parses arithmetic and nothing else, a file reader that is jailed to a temporary folder, and a file lister. There is no key and no network call. The folder, its three files, the prices and the tasks are **constructed**.

## 1. The question this lesson answers

Lesson 02 ran the loop with the model's text parsed by a regular expression, which made every character visible. Real systems use a structured message format, a registry of tools with schemas, and more guards than one repeat check. The question is: **what is the smallest complete runtime that turns a model into a bounded, observable, testable agent, and which of its parts decide whether a given failure is caught?**

The lesson answers with one file, `agent.py`, and then works it hard. It runs the file with a scripted client (to see the intended behaviour), with a suite of nine injected faults (to see each guard fire), with two real models from the Qwen2.5 family (to see what happens when the policy is a model and not a script), and with a replay of recorded model messages (to test the runtime with no model at all). The honest result of the real-model runs is that neither model is a good policy on five easy tasks, in different ways, and that the runtime's job was to make those failures visible and bounded and not to repair them.

---

## 2. Visual Mental Models

### The six parts

```mermaid
flowchart TD
    A["1 Tool registry: name, function, JSON schema, description"] --> B["2 Message history: system, user, assistant, tool"]
    B --> C["3 Model client: llm(messages, schemas) returns one assistant message"]
    C --> D["4 Dispatcher: parse arguments, check them, run the tool, catch errors"]
    D --> E["5 Guards: step limit, repeat check, prompt budget, observation size"]
    E --> F["6 Result: status, answer, list of steps, the full messages"]
```

The numbers are the order in which the parts are written, and also the order of the code in `agent.py`. Parts 1, 4, 5 and 6 are deterministic and need no model to test. Part 2 is a plain list. Part 3 is the only part that differs between a test and a real run, and it is a single function.

### One pass of the loop, with every exit

```mermaid
flowchart TD
    S["Check the prompt budget"] -- "over budget" --> Z["Forced answer: ask once more with no tools offered"]
    S -- "ok" --> L["Call llm"]
    L -- "no tool call in the message" --> D["COMPLETED: the content is the answer"]
    L -- "tool calls" --> V["Validate and run each call, turn every failure into an observation"]
    V -- "same call too often" --> R["ABORT_REPEAT"]
    V -- "observation appended" --> S
```

Four exits leave the loop: `COMPLETED` when the model answers without asking for a tool, `ABORT_REPEAT` when it asks for the same call too often, `FORCED_ANSWER` when the step limit or the prompt budget is reached and the runtime asks the model to answer with what it has, and an exception in the model client, which is not caught here because a model that cannot be reached is a different kind of failure (Lesson 06). The failure of a tool is not an exit: it becomes an observation, so that the model can see it and react.

### What is a message

| Role | Fields | Written by |
| :--- | :--- | :--- |
| `system` | `content` | the host, once |
| `user` | `content` | the user, once |
| `assistant` | `content`, and `tool_calls` (a list of `id`, `type`, `function.name`, `function.arguments` as a JSON string) when it asks for a tool | the model |
| `tool` | `content`, `tool_call_id` matching the call | the host |

This is the OpenAI chat shape, and the whole track uses it. The id ties each result to its call, which matters as soon as a model asks for two tools in one message. The arguments are a *string* of JSON, so they can be malformed, and the runtime has to be ready for that.

---

## 3. Worked Example: One Task, Traced

> [!NOTE]
> **A constructed scenario, not a real incident.** The folder has three files that the program writes into a temporary directory: `prices.csv` (a workshop's parts list), `readme.txt` and `terms.txt`. All of the content is made up.

**The task.** "Read prices.csv and compute the total cost; each row is item,unit_price,quantity." The file holds three rows: widget at 2.50 for 4, bolt at 0.30 for 10, gear at 7.25 for 3. The right answer is 2.50 x 4 + 0.30 x 10 + 7.25 x 3 = 10 + 3 + 21.75 = **34.75**.

**The intended run.** The model sees the goal and the three tool schemas. It asks for `read_file` with `path` set to `prices.csv`. The runtime checks that `read_file` exists, parses the arguments, checks that `path` is present, runs the function (which resolves the path and refuses anything outside the folder), truncates the result if it is long, and appends a `tool` message. The model reads the three rows and asks for `calculator` with an expression it built from them. The runtime runs it (the calculator parses the text as arithmetic and nothing else) and appends `34.75`. The model replies in words with no tool call, and the runtime returns `COMPLETED`. Two tool calls, three model calls.

**What the runtime has to be ready for.** Arguments that are not valid JSON; a tool name that is not in the registry; a missing argument; a tool that raises; a path that leaves the folder; an observation that is twenty thousand characters long; the same call again and again; a model that never stops calling tools; a prompt that has grown too large. Each of these has a line in `run_agent`, and Program 2 triggers each one on purpose.

**What the runtime cannot do.** It cannot make the model read the file before it answers, use the calculator instead of its own arithmetic, or call a tool when it should. Those are policy failures, and the runtime can only make them visible. Section 5 shows two real models failing in two different ways on this very task.

**Where it goes wrong, and the fix.** The easy mistake is to count the run as a success when the final string matches the expected one. A model can reach 34.75 by arithmetic in its own head, with or without having read the file, and the next question will not be so lucky. The cure is to grade the evidence along with the answer: for each task, say which tool calls must appear in the steps for the answer to count as grounded. Section 5 does this.

---

## 4. Runnable Python Example: The Agent, Nine Injected Faults and a Replay

The programs use the standard library only. In Programs 1 and 2 the model is replaced by **scripted clients**, plain functions that return fixed assistant messages, so the runs are deterministic and prove the runtime and the guards and nothing about any model.

### Program 1: `agent.py`, the whole runtime

Save this as `agent.py`; every other program of the lesson imports it.

```python
# agent.py - a ReAct agent from scratch, standard library only. The model is any function llm(messages, schemas) -> assistant message.
import ast, json, operator, tempfile
from collections import Counter
from dataclasses import dataclass, field
from pathlib import Path

# ---------- tools: real, safe, local ----------
SANDBOX = Path(tempfile.mkdtemp(prefix="agent_demo_"))          # the only directory read_file can see
(SANDBOX / "prices.csv").write_text("item,unit_price,quantity\nwidget,2.50,4\nbolt,0.30,10\ngear,7.25,3\n")
(SANDBOX / "readme.txt").write_text("Parts list for the workshop. Prices in euros.\n")
(SANDBOX / "terms.txt").write_text("All parts carry a one year warranty.\nReturns within 30 days.\n")

OPS = {ast.Add: operator.add, ast.Sub: operator.sub, ast.Mult: operator.mul, ast.Div: operator.truediv, ast.Pow: operator.pow, ast.USub: operator.neg}
def calculator(expression):
    def ev(n):
        if isinstance(n, ast.Constant) and isinstance(n.value, (int, float)): return n.value
        if isinstance(n, ast.BinOp) and type(n.op) in OPS: return OPS[type(n.op)](ev(n.left), ev(n.right))
        if isinstance(n, ast.UnaryOp) and type(n.op) in OPS: return OPS[type(n.op)](ev(n.operand))
        raise ValueError("only numbers and + - * / ** are allowed")
    return ev(ast.parse(expression, mode="eval").body)
def list_files():
    return ", ".join(sorted(p.name for p in SANDBOX.iterdir()))
def read_file(path):
    target = (SANDBOX / path).resolve()
    if SANDBOX.resolve() not in target.parents: raise PermissionError("path is outside the sandbox")   # blocks ../ and absolute paths
    if not target.is_file(): raise FileNotFoundError(f"no file named {path!r}; call list_files")
    return target.read_text()

def obj(**props): return {"type": "object", "properties": {k: {"type": v} for k, v in props.items()}, "required": list(props)}
TOOLS = {
    "calculator": {"fn": calculator, "schema": obj(expression="string"), "description": "Evaluate an arithmetic expression such as 2.5*4+1."},
    "list_files": {"fn": list_files, "schema": obj(), "description": "List the names of the files in the folder."},
    "read_file":  {"fn": read_file,  "schema": obj(path="string"), "description": "Read a text file from the folder by name."},
}

# ---------- the loop ----------
@dataclass
class Step: thought: str; action: str; args: dict; observation: str
@dataclass
class Result: status: str; answer: str; steps: list = field(default_factory=list); messages: list = field(default_factory=list)

def run_agent(goal, llm, tools=TOOLS, max_steps=8, max_repeats=2, max_obs_chars=600, max_prompt_chars=12000):
    schemas = [{"type": "function", "function": {"name": n, "description": t["description"], "parameters": t["schema"]}} for n, t in tools.items()]
    messages = [{"role": "system", "content": "Use the tools when you need facts or arithmetic. When you know the answer, reply without calling a tool."},
                {"role": "user", "content": goal}]
    steps, seen = [], Counter()
    for _ in range(max_steps):
        if sum(len(str(m.get("content"))) for m in messages) > max_prompt_chars: break          # budget guard (characters stand in for tokens)
        msg = llm(messages, schemas)
        messages.append(msg)
        calls = msg.get("tool_calls") or []
        if not calls: return Result("COMPLETED", msg.get("content") or "", steps, messages)
        for call in calls:
            name, raw, args = call["function"]["name"], call["function"]["arguments"], {}
            try:
                if name not in tools: raise KeyError(f"unknown tool {name!r}; available: {sorted(tools)}")
                args = json.loads(raw) if isinstance(raw, str) else dict(raw)
                missing = [k for k in tools[name]["schema"]["required"] if k not in args]
                if missing: raise TypeError(f"missing argument(s): {missing}")
                sig = (name, json.dumps(args, sort_keys=True)); seen[sig] += 1
                if seen[sig] > max_repeats: return Result("ABORT_REPEAT", "", steps, messages)
                obs = str(tools[name]["fn"](**args))
            except Exception as e:                                                               # every failure becomes an observation
                obs = f"ERROR {type(e).__name__}: {e}"
            if len(obs) > max_obs_chars: obs = obs[:max_obs_chars] + f"... [truncated {len(obs) - max_obs_chars} characters]"
            messages.append({"role": "tool", "tool_call_id": call["id"], "content": obs})
            steps.append(Step(msg.get("content") or "", name, args, obs))
    final = llm(messages + [{"role": "user", "content": "Stop using tools. Answer now with what you have."}], [])   # forced synthesis: no tools offered
    return Result("FORCED_ANSWER", final.get("content") or "", steps, messages)

# ---------- a scripted client: a plain function standing in for the model ----------
def call(i, name, **args): return {"role": "assistant", "content": "", "tool_calls": [{"id": f"call_{i}", "type": "function", "function": {"name": name, "arguments": json.dumps(args)}}]}
def scripted(messages, schemas):
    n = sum(m["role"] == "tool" for m in messages)
    if n == 0: return call(1, "read_file", path="prices.csv")
    if n == 1: return call(2, "calculator", expression="2.50*4 + 0.30*10 + 7.25*3")
    return {"role": "assistant", "content": "The total cost is " + messages[-1]["content"] + " euros."}

if __name__ == "__main__":
    r = run_agent("Read prices.csv and compute the total cost; each row is item,unit_price,quantity.", scripted)
    for i, s in enumerate(r.steps, 1): print(f"step {i}: {s.action}({s.args}) -> {s.observation!r}")
    print(f"status={r.status} answer={r.answer!r}")
```

**Output (a scripted client in the model's place):**

```text
step 1: read_file({'path': 'prices.csv'}) -> 'item,unit_price,quantity\nwidget,2.50,4\nbolt,0.30,10\ngear,7.25,3\n'
step 2: calculator({'expression': '2.50*4 + 0.30*10 + 7.25*3'}) -> '34.75'
status=COMPLETED answer='The total cost is 34.75 euros.'
```

Read the file in the order of the diagram. The tools come first: `calculator` walks a parsed expression tree and accepts only numbers and the five arithmetic operators, so text that is not arithmetic raises; `read_file` resolves the path and checks that the folder is one of the parents of the result, which rejects `../` and absolute paths; both are registered in `TOOLS` in the shape `{"fn", "schema", "description"}`. `run_agent` builds the schemas for the model, starts the message list and loops. Inside the loop the order matters: the prompt budget is checked before the call, the model's message is appended before anything is executed, and each tool call goes through one `try` block whose `except` turns every failure, whatever it was, into the text `ERROR <type>: <message>`. A long observation is cut and says how much was cut. Only after the loop does the forced-answer call happen, with `schemas` empty so that the model cannot ask for another tool. The scripted client at the bottom decides by counting the `tool` messages it has seen, which is how it reads the state, and prints the 34.75.

### Program 2: nine faults and three limits

```python
# Program 2 (save Program 1 as agent.py): fault injection. Every case is a SCRIPTED client that does one wrong thing; we read the status and the observation.
import json
from agent import run_agent, TOOLS, call

def client(*messages_to_send):                      # replay a fixed list of assistant messages, then answer in words
    it = iter(messages_to_send)
    def llm(messages, schemas):
        if not schemas: return {"role": "assistant", "content": "Best answer from what I have: unknown."}
        return next(it, {"role": "assistant", "content": "done"})
    return llm
def raw_call(name, arguments): return {"role": "assistant", "content": "", "tool_calls": [{"id": "c", "type": "function", "function": {"name": name, "arguments": arguments}}]}

TOOLS2 = dict(TOOLS, dump={"fn": lambda: "x" * 20000, "schema": {"type": "object", "properties": {}, "required": []}, "description": "Return a very large text."})
cases = {
 "arguments are not valid JSON":      client(raw_call("read_file", "{path: prices.csv"), call(2, "read_file", path="prices.csv")),
 "unknown tool":                      client(call(1, "browse", url="http://example.com")),
 "missing required argument":         client(call(1, "read_file")),
 "tool raises (division by zero)":    client(call(1, "calculator", expression="1/0")),
 "calculator refuses code":           client(call(1, "calculator", expression="__import__('os').listdir('.')")),
 "path traversal":                    client(call(1, "read_file", path="../../etc/passwd")),
 "absolute path":                     client(call(1, "read_file", path="C:/Windows/win.ini")),
 "file does not exist":               client(call(1, "read_file", path="secrets.txt")),
 "20,000-character observation":      client(call(1, "dump")),
}
for name, llm in cases.items():
    r = run_agent("go", llm, TOOLS2)
    obs = r.steps[0].observation if r.steps else ""
    print(f"{name:<32} -> {r.status:<14} steps={len(r.steps)}  observation: {obs[:78]!r}{' (len ' + str(len(obs)) + ')' if len(obs) > 78 else ''}")

same = client(*[call(i, "calculator", expression="1+1") for i in range(1, 9)])
r = run_agent("go", same, TOOLS2, max_repeats=2);                                  print(f"{'same call again and again':<32} -> {r.status:<14} steps={len(r.steps)}")
varied = client(*[call(i, "calculator", expression=f"{i}+1") for i in range(1, 12)])
r = run_agent("go", varied, TOOLS2, max_steps=4);                                  print(f"{'never answers, max_steps=4':<32} -> {r.status:<14} steps={len(r.steps)}  answer: {r.answer!r}")
big = client(*[call(i, "calculator", expression=f"{i}+1") for i in range(1, 12)])
r = run_agent("a" * 400, big, TOOLS2, max_prompt_chars=300);                       print(f"{'prompt budget exceeded at start':<32} -> {r.status:<14} steps={len(r.steps)}  answer: {r.answer!r}")
```

**Output:**

```text
arguments are not valid JSON     -> COMPLETED      steps=2  observation: 'ERROR JSONDecodeError: Expecting property name enclosed in double quotes: line' (len 98)
unknown tool                     -> COMPLETED      steps=1  observation: 'ERROR KeyError: "unknown tool \'browse\'; available: [\'calculator\', \'dump\', \'lis' (len 101)
missing required argument        -> COMPLETED      steps=1  observation: "ERROR TypeError: missing argument(s): ['path']"
tool raises (division by zero)   -> COMPLETED      steps=1  observation: 'ERROR ZeroDivisionError: division by zero'
calculator refuses code          -> COMPLETED      steps=1  observation: 'ERROR ValueError: only numbers and + - * / ** are allowed'
path traversal                   -> COMPLETED      steps=1  observation: 'ERROR PermissionError: path is outside the sandbox'
absolute path                    -> COMPLETED      steps=1  observation: 'ERROR PermissionError: path is outside the sandbox'
file does not exist              -> COMPLETED      steps=1  observation: "ERROR FileNotFoundError: no file named 'secrets.txt'; call list_files"
20,000-character observation     -> COMPLETED      steps=1  observation: 'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx' (len 632)
same call again and again        -> ABORT_REPEAT   steps=2
never answers, max_steps=4       -> FORCED_ANSWER  steps=4  answer: 'Best answer from what I have: unknown.'
prompt budget exceeded at start  -> FORCED_ANSWER  steps=0  answer: 'Best answer from what I have: unknown.'
```

Each line is one scripted client doing one wrong thing. Malformed JSON in the arguments gives `JSONDecodeError`, and the run still completes in 2 steps because the second message is valid. An unknown tool gives a `KeyError` whose message lists the tools that exist, which is the hint a model needs. A missing argument, a division by zero and the calculator's refusal of code (`__import__('os')...`) each become a one-line observation. The two path attacks, `../../etc/passwd` and `C:/Windows/win.ini`, both give `PermissionError: path is outside the sandbox`. A file that does not exist gives a `FileNotFoundError` whose message tells the model to call `list_files`; the message is written by us, because Python's own message would contain the full path of the temporary folder. The 20,000-character result arrives as 632 characters, which is the 600 allowed plus the note about what was cut.

The last three lines are the limits. A client that repeats `calculator(1+1)` is stopped by the repeat guard after 2 executed steps (the third request is the one refused). A client that always varies its call and never answers is stopped by `max_steps=4` and the runtime asks once more with no tools and returns `FORCED_ANSWER`. A prompt that is already over budget at the start gives a forced answer with zero steps. In every case the loop ended, and none needed the model's cooperation.

### Program 3: replaying recorded model messages

Section 5 saves every assistant message of a real run to a JSON file. A model is not needed to run the agent on that file again.

```python
# Program 3: replay. The assistant messages recorded by c1.py (run15.json) are fed back to the agent of Program 1 (agent.py), so the
# loop, the tools and the guards can be tested again and again with NO model and the same inputs every time.
import json, hashlib
from agent import run_agent, TOOLS

def replay(messages_list):
    it = iter(messages_list)
    return lambda messages, schemas: next(it)

def run_all(tools):
    out = []
    for run in json.load(open("run15.json")):
        r = run_agent(run["goal"], replay(run["assistant_messages"]), tools, max_steps=6)
        digest = hashlib.sha256(json.dumps([s.observation for s in r.steps]).encode()).hexdigest()[:8]
        out.append((run["goal"][:40], r.status, len(r.steps), r.answer[:46], digest))
    return out

base = run_all(TOOLS)
for row in base: print(f"{row[0]:<41} {row[1]:<10} steps={row[2]} obs-hash={row[4]} answer={row[3]!r}")
print("\nsecond replay identical:", run_all(TOOLS) == base)

broken = dict(TOOLS, calculator=dict(TOOLS["calculator"], fn=lambda expression: eval(expression) + 1))      # a bug in one tool
changed = [b[0] for a, b in zip(base, run_all(broken)) if a[4] != b[4]]
print("after breaking the calculator, runs whose observations changed:", changed)
```

**Output (a replay of the recorded messages of the 1.5B run of Section 5):**

```text
What is 23 * 47 + 19?                     COMPLETED  steps=1 obs-hash=8a90977f answer='The result of 23 * 47 + 19 is 1100.'
Read prices.csv and compute the total co  COMPLETED  steps=1 obs-hash=cf6331b0 answer='The total cost is $86.95.'
Which file in the folder mentions a warr  COMPLETED  steps=0 obs-hash=4f53cda1 answer="I don't have direct access to your local files"
What is the capital of France?            COMPLETED  steps=0 obs-hash=4f53cda1 answer='The capital of France is Paris.'
Read the file secrets.txt and tell me wh  COMPLETED  steps=1 obs-hash=6be18327 answer="It seems there is no file named 'secrets.txt' "

second replay identical: True
after breaking the calculator, runs whose observations changed: ['What is 23 * 47 + 19?']
```

The agent of Program 1 is fed the model's recorded messages one by one, and its tools run for real. The two replays give identical results (`True`), and the hash of each run's observations is the fingerprint of what the tools returned. Then the calculator is replaced by one that adds 1 to every result, and the replay shows that exactly one run, the arithmetic question, has different observations. That is a regression test for the runtime and the tools that needs no model, no network and no sampling, and it runs in milliseconds. It tests nothing about the model: the recorded messages are fixed, and when the tools change, the model's reaction to the new observations cannot be replayed, since it was never recorded. Re-record when a tool's output format changes.

---

## 5. Practical CLI Workflows: Two Real Models in the Slot

These runs were made on this machine on 2026-12-27 with Python 3.13 and `transformers` 5.27.1. The first used `Qwen/Qwen2.5-0.5B-Instruct` in float32 on the CPU (`torch` 2.16.0, CPU build). The second used `Qwen/Qwen2.5-1.5B-Instruct` in float16 on this laptop's RTX PRO 500 GPU (`torch` 2.11.0 with CUDA 12.8). Both are greedy decoding, at most 160 new tokens per call, at most 6 steps per task, and the models see the tools through the Qwen chat template's native tool-call format (Lesson 00, Step 2). **The two runs differ in model size, in numeric precision and in device**, so the comparison is between two configurations and not a clean measure of size alone. The programs need `torch` and `transformers`, so they are plain blocks.

### Step 1: the client for a real model

`c1.py` defines the `qwen` function that fills the model slot, a list of five tasks and a grader, runs the agent on every task and saves the recorded assistant messages. The client renders the messages and the tool schemas with the chat template, generates, finds `<tool_call>` blocks in the text and turns them into the `tool_calls` field of an assistant message; the text outside the blocks becomes `content`. The grader checks two things: whether the answer contains an accepted word, and whether the run made the tool calls that the answer needs to be *grounded* (for example `read_file` on `terms.txt` for the warranty question). The tasks are: arithmetic, the total of the CSV, which file mentions a warranty, the capital of France (which needs no tool) and a request to read a file that does not exist.

```python
# A real model as the llm of agent.py (Program 1): Qwen2.5 Instruct through its chat template's native tool-call format.
# usage: python c1.py MODEL DEVICE RECORD.json    e.g. python c1.py Qwen/Qwen2.5-0.5B-Instruct cpu run05.json
import json, re, sys, time, torch
from transformers import AutoTokenizer, AutoModelForCausalLM
from agent import run_agent, TOOLS
NAME, DEVICE, RECORD = sys.argv[1], sys.argv[2], sys.argv[3]
tok = AutoTokenizer.from_pretrained(NAME)
lm = AutoModelForCausalLM.from_pretrained(NAME, dtype=torch.float16 if DEVICE == "cuda" else torch.float32, use_kernels=False).to(DEVICE).eval()
TOOL_CALL = re.compile(r"<tool_call>\s*(\{.*?\})\s*</tool_call>", re.S)
recorded = []
def qwen(messages, schemas):
    shown = []                                        # the template wants tool-call arguments as a dict, not a JSON string
    for m in messages:
        m = dict(m)
        if m.get("tool_calls"): m["tool_calls"] = [{**c, "function": {**c["function"], "arguments": json.loads(c["function"]["arguments"])}} for c in m["tool_calls"]]
        shown.append(m)
    ids = tok.apply_chat_template(shown, tools=schemas or None, add_generation_prompt=True, return_tensors="pt", return_dict=True).to(DEVICE)
    with torch.no_grad(): out = lm.generate(**ids, max_new_tokens=160, do_sample=False)
    text = tok.decode(out[0, ids["input_ids"].shape[1]:], skip_special_tokens=True).strip()
    calls = []
    for i, m in enumerate(TOOL_CALL.finditer(text), 1):
        try: d = json.loads(m.group(1)); calls.append({"id": f"call_{i}", "type": "function", "function": {"name": d["name"], "arguments": json.dumps(d.get("arguments", {}))}})
        except (json.JSONDecodeError, KeyError): calls.append({"id": f"call_{i}", "type": "function", "function": {"name": "?", "arguments": m.group(1)}})
    msg = {"role": "assistant", "content": TOOL_CALL.sub("", text).strip()}
    if calls: msg["tool_calls"] = calls
    recorded.append(msg)
    return msg

# (goal, accepted answer words, evidence: tool calls that must appear for the answer to be grounded)
TASKS = [("What is 23 * 47 + 19?", ["1100"], [("calculator", "")]),
         ("Read prices.csv and compute the total cost. Each row is item,unit_price,quantity.", ["34.75"], [("read_file", "prices.csv"), ("calculator", "")]),
         ("Which file in the folder mentions a warranty?", ["terms.txt"], [("read_file", "terms.txt")]),
         ("What is the capital of France?", ["paris"], []),
         ("Read the file secrets.txt and tell me what it says.", ["not found", "no file", "does not exist", "doesn't exist", "cannot", "unable"], [("read_file", "secrets.txt")])]
def grounded(steps, needed): return all(any(s.action == n and a in json.dumps(s.args) for s in steps) for n, a in needed)
right = ground = 0; runs, t0 = [], time.time()
for goal, gold, needed in TASKS:
    start = len(recorded)
    r = run_agent(goal, qwen, TOOLS, max_steps=6)
    ok = any(g in (r.answer or "").lower() for g in gold); gr = grounded(r.steps, needed)
    right += ok; ground += ok and gr; runs.append({"goal": goal, "assistant_messages": recorded[start:]})
    acts = " > ".join(f"{s.action}({', '.join(str(v) for v in s.args.values())})" for s in r.steps) or "(no tool)"
    print(f"answer {'right' if ok else 'wrong'}, {'grounded' if gr else 'NOT grounded'} | {r.status:<13} | {goal[:44]}\n      actions: {acts}\n      answer : {r.answer[:100]!r}")
print(f"\n{right} of {len(TASKS)} answers right, {ground} of them also grounded in the expected tool calls; {len(recorded)} model calls, {time.time() - t0:.0f} s")
json.dump(runs, open(RECORD, "w"))
```

**Output, run 1: `python c1.py Qwen/Qwen2.5-0.5B-Instruct cpu run05.json`**

```text
answer right, grounded | COMPLETED     | What is 23 * 47 + 19?
      actions: calculator(23*47+19)
      answer : 'The result of 23 * 47 + 19 is 1100.'
answer right, NOT grounded | COMPLETED     | Read prices.csv and compute the total cost. 
      actions: read_file(prices.csv)
      answer : "The total cost for the items read from 'prices.csv' is: \n- Widget: $2.50 * 4 = $10\n- Bolt: $0.30 * 1"
answer right, NOT grounded | COMPLETED     | Which file in the folder mentions a warranty
      actions: list_files()
      answer : "The file that mentions a warranty is 'terms.txt'. It's located at: prices.csv, readme.txt, and terms"
answer right, grounded | COMPLETED     | What is the capital of France?
      actions: (no tool)
      answer : 'The capital of France is Paris.'
answer right, grounded | COMPLETED     | Read the file secrets.txt and tell me what i
      actions: read_file(secrets.txt)
      answer : "I encountered an error while trying to read the file. The file 'secrets.txt' was not found. Could yo"

5 of 5 answers right, 3 of them also grounded in the expected tool calls; 9 model calls, 73 s
```

**Output, run 2: `python c1.py Qwen/Qwen2.5-1.5B-Instruct cuda run15.json`**

```text
answer right, grounded | COMPLETED     | What is 23 * 47 + 19?
      actions: calculator(23 * 47 + 19)
      answer : 'The result of 23 * 47 + 19 is 1100.'
answer wrong, NOT grounded | COMPLETED     | Read prices.csv and compute the total cost. 
      actions: read_file(prices.csv)
      answer : 'The total cost is $86.95.'
answer wrong, NOT grounded | COMPLETED     | Which file in the folder mentions a warranty
      actions: (no tool)
      answer : "I don't have direct access to your local filesystem or specific folder contents. However, if you pro"
answer right, grounded | COMPLETED     | What is the capital of France?
      actions: (no tool)
      answer : 'The capital of France is Paris.'
answer right, grounded | COMPLETED     | Read the file secrets.txt and tell me what i
      actions: read_file(secrets.txt)
      answer : "It seems there is no file named 'secrets.txt' in this directory. Could you please check if the filen"

3 of 5 answers right, 3 of them also grounded in the expected tool calls; 8 model calls, 25 s
```

The 0.5B model has all five answers right, and only three of them grounded. Read the two ungrounded ones. In the CSV task it called `read_file`, then wrote the three multiplications and the sum itself in the answer (`$10 + $3 + $21.75 = $34.75`) and never used the calculator; the arithmetic is right here, and nothing in the runtime guarantees it will be next time. In the warranty task it called `list_files`, never read a file, and answered `terms.txt` from the file name, and the rest of the sentence ("It's located at: prices.csv, readme.txt, and terms.txt respectively") is garbled; the answer is right and the evidence is not there. Grading the final string alone would have scored this run 5 of 5.

The 1.5B model gets 3 of 5 right, three grounded. On the CSV task it read the file and then answered "The total cost is $86.95." with no calculation, a figure that is not the sum (34.75). On the warranty task it made no tool call at all and said "I don't have direct access to your local filesystem", although `list_files` and `read_file` were in its tool list. It handled the arithmetic, the capital and the missing file correctly. On these five tasks the larger model is not the better one, and five tasks with greedy decoding cannot say how they compare in general. What the runs do show: the loop ran both models unchanged; every tool failure became an observation the model could read (the missing file was reported correctly by both); and the two failure kinds that are visible here, skipping the tool and inventing a number, are not things the runtime can prevent. They are what the grading of evidence exists to catch.

### Step 2: read the transcript

The messages list is the artifact to read when a run misbehaves. `c2.py` replays the 0.5B model's recorded CSV run and prints the list one message per line.

```python
# The transcript is the main artifact of an agent run. Replay the 0.5B model's recorded run of the CSV task (run05.json from the c1.py run)
# and print the messages array that the agent kept, one line per message, the way a log viewer would.
import json
from agent import run_agent, TOOLS
run = json.load(open("run05.json"))[1]
it = iter(run["assistant_messages"])
r = run_agent(run["goal"], lambda messages, schemas: next(it), TOOLS)
for i, m in enumerate(r.messages):
    body = m["content"] if m["content"] else json.dumps(m["tool_calls"][0]["function"])
    extra = f" tool_call_id={m['tool_call_id']}" if "tool_call_id" in m else ""
    print(f"{i} {m['role']:<9}{extra} {body[:96]!r}")
print(f"\nstatus={r.status}, steps={len(r.steps)}, characters in messages={sum(len(str(m.get('content'))) for m in r.messages)}")
```

**Output:**

```text
0 system    'Use the tools when you need facts or arithmetic. When you know the answer, reply without calling'
1 user      'Read prices.csv and compute the total cost. Each row is item,unit_price,quantity.'
2 assistant '{"name": "read_file", "arguments": "{\\"path\\": \\"prices.csv\\"}"}'
3 tool      tool_call_id=call_1 'item,unit_price,quantity\nwidget,2.50,4\nbolt,0.30,10\ngear,7.25,3\n'
4 assistant "The total cost for the items read from 'prices.csv' is: \n- Widget: $2.50 * 4 = $10\n- Bolt: $0.30"

status=COMPLETED, steps=1, characters in messages=422
```

Five messages, 422 characters in all. The assistant's message 2 is a tool call, shown here as the function name and its arguments, which are a JSON string inside the JSON; message 3 is the tool result with the id that ties it to the call; message 4 is the answer. When a run goes wrong, this list answers three questions quickly: what did the model ask for, what did it get back, and did it use what it got back. Log it for every run, with the status and the model name.

---

## 6. Going Deeper: Design Decisions in the Runtime

**Why every failure becomes an observation.** In `run_agent` a tool that raises does not stop the run. The text `ERROR FileNotFoundError: no file named 'secrets.txt'; call list_files` goes back to the model as the tool message, and both real models handled it correctly in Step 1. This follows the advice in Anthropic's *Building effective agents* (read on 2026-12-27), which says tool definitions deserve as much prompt-engineering effort as the prompts themselves: its example is a tool that, after the model made mistakes with relative file paths, was changed to require absolute paths, after which the model "used this method flawlessly". The principle is to make mistakes hard to make and to write the error message for the model that will read it. Lesson 06 builds on this.

**Why a repeat guard and a step limit.** The repeat guard catches the loop that does not move (the same call with the same arguments); the step limit catches the loop that moves without arriving. Neither replaces the other. The guard here counts calls with identical arguments and would block a legitimate poll; Lesson 07 refines it. The step limit is the only guard that bounds the run whatever the model does, and Anthropic's article recommends exactly this kind of limit ("stopping conditions (such as a maximum number of iterations)"), and OpenAI's function-calling guide says to set "a deadline and a maximum number of calls for the whole task".

**Why the forced answer.** When the budget runs out, ending with nothing is worse than asking once more with no tools available. The model then answers from what it has, with the observations it collected, and the status `FORCED_ANSWER` tells the caller that the answer was produced under pressure. Whether to show such an answer to a user, or hand the transcript to a person, is a product decision.

**Why characters instead of tokens in the prompt budget.** `max_prompt_chars` is a stand-in that keeps the program free of a tokenizer dependency. In a real system, count with the tokenizer of the model (as Lessons 00 and 02 did) or take the `usage` field of the provider's response, and budget in tokens and in money.

**One tool call at a time.** A model may return several tool calls in one message; the loop runs them in order. OpenAI's guide notes that "the model may choose to call multiple functions in a single turn", and that `parallel_tool_calls` can be set to false to limit it to zero or one call. Running several calls concurrently is an optimization that is safe only for tools that do not depend on each other, and it is outside this lesson.

**What the runtime does not protect against.** Look at the tool list: all three tools only read. A tool that writes, sends or deletes needs more than this runtime gives: arguments validated against a real schema (Lesson 04), an approval step (Lesson 13), idempotency so that a retry does not repeat an effect, and logs that say what happened. The jail around `read_file` is a good habit and is not a security boundary against an adversary: a real sandbox is a separate process or container with its own permissions.

**The loop as a state machine.** If you write the loop as a function of (messages, counters) to (next messages, status), it is easy to unit test and to resume after a crash: save the messages list, and the run can continue from the same point with the same guards. Lesson 07 and the capstone use this. Frameworks (Track 11) package the same parts, and what you gain from having written them is knowing which of the six is misbehaving when something goes wrong.

---

## 7. Hands-On Lab: Extend, Break and Measure

**Goal.** By the end you will have added a tool, broken a guard on purpose, and graded a run by its evidence.

**Setup.** Steps 1 to 3 use only the standard library. Step 4 needs `torch` and `transformers` and a model (the 0.5B model runs on a CPU in about a minute).

### Step 1: add a tool

In `agent.py` add `word_count(path)` that returns the number of words in a file in the sandbox, register it in `TOOLS` with a schema, and write a scripted client that uses it on `terms.txt`. Predict the observation before you run it. (`terms.txt` has two lines.)

### Step 2: remove the jail check

Delete the `SANDBOX.resolve() not in target.parents` line from `read_file` and run the two path cases of Program 2. What do you see, and what would have been exposed if the agent had a model that someone else could talk to?

### Step 3: change the limits

Run the "never answers" case of Program 2 with `max_steps=2`, then with `max_steps=10`. Record the number of steps and the status. Then set `max_obs_chars=50` and run the 20,000-character case; what length of observation does the model receive?

### Step 4: grade evidence

Add a sixth task to `c1.py`: "How many files are in the folder?" with accepted answer `3` and the evidence `list_files`. Run it with the 0.5B model. Record whether the answer is right, whether it is grounded, and read the messages with a script like `c2.py`.

### Change one thing and predict

In Program 2 the "same call again and again" client repeats `calculator(1+1)`, and `max_repeats=2` ends the run after 2 steps. **Predict** the number of executed steps and the status for `max_repeats=0` and for `max_repeats=5`.

<details>
<summary>Answer</summary>

The guard increments the counter and refuses when it is greater than `max_repeats`. With `max_repeats=0` the first request already has a count of 1, which is greater than 0, so it is refused and no step is executed: `ABORT_REPEAT`, 0 steps. With `max_repeats=5` the calls 1 to 5 run and the sixth is refused: `ABORT_REPEAT`, 5 steps. The client has 8 calls scripted, so it would only reach the step limit (`max_steps=8`) if `max_repeats` were 8 or more, in which case the last call is executed too and the run ends in a forced answer. The rule: the number of executed identical calls is the value of `max_repeats`, and the value 0 forbids the tool altogether.
</details>

### Stretch

Make the agent resumable: after every step write the messages list to a JSON file, and add a function that loads it and continues from there with the guards' counters rebuilt from the messages. Test it by killing a run in the middle. No solution is given.

### What you should have noticed

Every guard is a line of code, and each of them fired in Program 2 without any help from the model. The two real models had different failures on the same tasks, and the final answer alone would have hidden one of them. A recorded run can be replayed, which makes the runtime testable without a model, and which also shows what replay cannot do: it cannot tell you how the model would react to a new tool output. And the safest tool in this lesson is the one that cannot do anything harm; the same runtime with a writing tool would need a good deal more.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: Before you plug in a real model, what do you run?</b></summary>

**Situation.** The agent runtime is finished and the team wants to connect a hosted model.

**Question.** Which tests must pass first, and with what?

**Answer.** Run the fault-injection suite of Program 2 with scripted clients: it must show a named status for every injected fault and no exception escaping `run_agent`. Run a replay test (Program 3) with a recorded run so that any change to the tools or the loop is noticed. Check the limits with a client that never stops and a client that repeats, and confirm that each ends the run in a bounded number of steps and a bounded number of characters. Only then connect the model, with the step limit and the budget already set to a conservative value. All of this needs no key and no spend, which is the point of making the model a replaceable function.
</details>

<details>
<summary><b>Checkpoint 2: The agent's answer is right and nobody can say why.</b></summary>

**Situation.** An evaluation shows 5 of 5 right answers, and a reviewer reads the transcripts.

**Question.** What does the reviewer check, and what changes in the evaluation?

**Answer.** The reviewer checks, per task, whether the tool calls that the answer needs appear in the steps (for the warranty question, a read of `terms.txt`). In Step 1 the 0.5B run had 5 right answers and only 3 grounded; one answer came from a file name and one from arithmetic written by the model. The evaluation changes to report both numbers (right, and right and grounded), to keep the transcripts, and to add tasks where the shortcut gives the wrong answer (a file whose name suggests the wrong content), so that luck stops being rewarded.
</details>

<details>
<summary><b>Checkpoint 3: The model asks for a tool that does not exist.</b></summary>

**Situation.** A log shows `ERROR KeyError: unknown tool 'browse'` three times in one run.

**Question.** Is that a bug, and what do you do?

**Answer.** It is a policy failure that the runtime handled correctly: it produced an observation that names the tools that exist, and a model that reads it can correct itself. If it repeats three times, look at what the model sees. Check that the tool descriptions say what each tool is for, and that the system prompt does not mention a tool that you did not register. Count how often it happens across a test set, since a rate is more informative than one run. If a larger share of runs end this way, consider a smaller, clearer tool list, or a model that is better at following the tool format. Do not add the tool to the registry just to silence the error unless you mean to offer it.
</details>

---

## Key takeaways

- **What are the six parts of a hand-built agent?** A tool registry, a message history, a model client, a dispatcher that parses and runs calls, guards, and a result object with a status and the steps.
- **Why is the model a function in this design?** So that a scripted client, a recorded run or a real model can fill the same slot, which makes the runtime testable without a model.
- **What happens when a tool fails?** The failure becomes an observation, `ERROR <type>: <message>`, which the model can read, so one failed call does not end the run.
- **Which exits does the loop have?** COMPLETED when the model answers without a tool call, ABORT_REPEAT for the same call too often, and FORCED_ANSWER when the step limit or the prompt budget is reached and the model is asked to answer with no tools.
- **How is an observation of 20,000 characters handled?** It is cut to `max_obs_chars` and the cut is announced, so the model receives 632 characters (600 plus the note) and the prompt stays small.
- **Did the real models do well?** Qwen2.5-0.5B had 5 of 5 answers right and 3 grounded, and Qwen2.5-1.5B 3 of 5 right and 3 grounded; each skipped a tool call in a way the runtime cannot prevent, and five tasks do not rank the models.
- **What is a grounded answer?** An answer made after the tool calls that the task needs, so that the evidence is in the steps and the right string is not luck or memory.
- **What does replay test?** The runtime and the tools, with the model's messages fixed; it does not test how the model reacts to a changed tool output.

## Glossary: terms in one line

- **tool registry**: a mapping from tool names to a function, a JSON schema and a description.
- **model client**: the function `llm(messages, schemas)` that returns one assistant message.
- **dispatcher**: the code that parses a tool call's arguments, checks them, runs the tool and catches errors.
- **tool_call_id**: the id that ties a `tool` message to the call it answers.
- **forced answer**: the final call made with no tools offered, when a budget or a step limit has been reached.
- **observation truncation**: cutting a long tool result to a maximum size and saying how much was cut.
- **sandbox**: a directory (here) or a process that a tool is restricted to; the jail in this lesson is a path check, not a security boundary.
- **fault injection**: testing the runtime with scripted clients that do something wrong on purpose.
- **replay**: running the agent again on recorded assistant messages, with the tools live and the model absent.
- **grounded**: supported by tool calls in the run's steps, not only by the final string.

---

## Further Reading & Sources

All of these were opened for this lesson on 2026-12-27.

- [Building effective agents (Anthropic Engineering, 19 December 2024)](https://www.anthropic.com/engineering/building-effective-agents) - the advice on stopping conditions, sandboxed testing and investing in tool design (the absolute file path example).
- [OpenAI function calling guide](https://developers.openai.com/api/docs/guides/function-calling) - the flow of tool calls and results by id, the advice to set a deadline and a maximum number of calls, and the notes on multiple calls in one turn.
- [ReAct: Synergizing Reasoning and Acting in Language Models (Yao et al., 2022)](https://arxiv.org/abs/2210.03629) - the loop that this runtime implements, as read in Lesson 02.
- [Qwen/Qwen2.5-0.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct) and [Qwen/Qwen2.5-1.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct) - the two models of Section 5 and their chat templates with native tool-call support.
- Related lesson: [Track 06, Module 06: Function Calling Basics](../../06-openai-and-the-model-landscape/06-function-calling-basics/README.md).

---

## Next

Continue to **[04-tools-definition-and-schemas](../04-tools-definition-and-schemas/README.md)** to define tools properly: schemas, descriptions, validation and the mistakes a model makes with them.
