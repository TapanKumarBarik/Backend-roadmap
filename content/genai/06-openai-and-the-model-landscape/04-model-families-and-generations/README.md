# Model Families and Generations

> **Difficulty**: Intermediate | **Estimated Time**: 65m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Model Names:**
> **A model name is a pointer with a lifetime, not a fact.** A plain name can be repointed by the provider, a dated name stays put but is retired on a published schedule, and every number you may have learned about a model (context size, price, "best for") belongs to a page that changes. Build the habit, not the table: pin a dated snapshot, keep your own small evaluation, read the retirement date from the machine-readable source, and compare models by cost per solved task, not by the price list.

---

After this lesson you can take apart a model name into its parts, tell a moving alias from a dated snapshot, read the provider's retirement schedule and turn it into a check that fails a CI job, detect that an alias moved under your application, and compare two models on the cost of a *solved* task instead of the price of a call. As in the earlier lessons of this track **no key and no paid call are used**. The facts about the provider come from pages opened on 2026-12-26 (cited at the end) and from the `openai` Python SDK 3.76.1, whose type files are generated from the API description. The "models" in the programs are made-up stand-ins, the prices and pass rates are invented round numbers, and nothing here says which model is best. This lesson deliberately contains **no table of models with prices**: such a table is out of date soon after it is written, and the old version of this lesson showed how soon (see the end of Section 3).

## 1. The question this lesson answers

An application has the string `"gpt-4o"` in a config file. Six months later someone asks three questions: is that the same model it was tested with, will it still exist next quarter, and was it the right model for the job at all? A model name answers none of these by itself. What does a name encode, what does the provider promise about it, how do you find out when it goes away, and how do you choose between two candidates without trusting a marketing page or a benchmark that is not yours?

---

## 2. Visual Mental Models: Names, Lifecycles, Drift, and the Selection Loop

### What is inside a name

```mermaid
flowchart TD
    N["gpt-5.4-mini-2026-03-17"] -- "family and generation" --> F["gpt-5.4"]
    N -- "size or purpose word" --> S["mini"]
    N -- "snapshot date" --> D["2026-03-17"]
```

There is no standard grammar, only habits that Section 4 counts in the real list the SDK ships: a family and generation stem (`gpt-4o`, `o3`, `gpt-5.4`), optional words for size or purpose (`mini`, `nano`, `pro`, `codex`, `audio`, `search`, `chat`), optional status words (`preview`, `latest`), and sometimes a date. The date is the part that matters most for operations, because of what the provider says about snapshots: the model page quotes "Snapshots let you lock in a specific version of the model so that performance and behavior remain consistent", and the text-generation guide lists "Pinning your production applications to specific model snapshots" among the ways to get consistent behaviour. A name without a date is therefore a name for "whatever the provider currently maps this to", and the page for each model lists its snapshots and aliases (the page opened for this lesson lists a default snapshot among the model details).

### The lifecycle of a name

```mermaid
flowchart TD
    A["Active: no retirement announced"] -- "notice date: email and docs" --> B["Deprecated: usable until the shutdown date"]
    B -- "shutdown date passes" --> C["Shutdown: no longer accepts standard API requests"]
```

These three states are the ones the provider's deprecations page defines. The page adds the rules that make it usable as a process: customers actively using a model are notified by email and in the documentation; a retirement notice that covers only a consumer product "doesn't set an API shutdown date"; the minimum notice is stated per class of model (the page names at least six months for generally available models, at least three for specialised variants and image models, and as little as about two weeks for previews); fine-tuned models follow the shutdown schedule of their base model; and before moving production traffic you should compare the replacement's quality, latency and cost per successful task against your baseline.

### Silent drift

```mermaid
flowchart TD
    W1["Week 1: alias points to snapshot A"] -- "provider repoints the alias" --> W2["Week 2: same name, snapshot B"]
    W2 -- "your code did not change" --> X["Output format or behaviour differs"]
    X -- "only an eval or a log of the served name shows it" --> Y["You find out from users"]
```

The drift in the diagram is a pattern, not a report of any event. Section 4 reproduces it with a made-up provider in a dozen lines, because the way to believe in it is to see a test go from five passes to zero while the code is untouched. The provider's text guide gives the reason to expect differences even when you do pin: "Even different snapshots of models within the same family could produce different results." The same page, and the evaluation guide ("Run the same evals before and after you change a prompt", "Models sometimes produce different output from the same input"), say that the protection is your own evaluation suite.

### The selection loop

```mermaid
flowchart TD
    T["Your task and your fixtures"] -- "run each candidate" --> R["Pass rate, latency, tokens per candidate"]
    R -- "price per solved task" --> C["Choose and pin a dated snapshot"]
    C -- "check shutdown_date in CI, rerun the eval on every change" --> T
```

The model selection guide describes the starting point the same way in its own words: treat its guidance "as a starting point", "experiment using the same inputs to compare results", and "keep the lightest setting that meets your quality bar". It also says "Whenever a new model comes out, try revisiting your previous settings", which is the loop closing.

---

## 3. Worked Example: Price per Call Is the Wrong Unit

> [!NOTE]
> **A constructed scenario, not a real incident.** Two imaginary tiers, `small-demo` and `large-demo`, with invented prices (dollars per million tokens), invented pass rates on an invented evaluation, and an invented cost for a person to fix one failed task. Only the arithmetic is real. Use your own numbers.

**Setup.** A task sends 800 input tokens and gets 200 output tokens back, on either tier. The small tier is ten times cheaper per token and passes 70 percent of the evaluation tasks; the large tier passes 95 percent. When a task fails, a person fixes it, and that costs far more than a call. Which tier is cheaper *per task*, and how does the answer depend on the cost of a fix?

```python
# All numbers below are invented round numbers to show the method. They are not prices or
# pass rates of any real model.
TIERS = {
    #            $ per 1M input, $ per 1M output, share of the eval tasks passed
    "small-demo": (0.20, 0.80, 0.70),
    "large-demo": (2.00, 8.00, 0.95),
}
TOKENS_IN, TOKENS_OUT = 800, 200      # per call, the same for both
HUMAN_FIX = 0.50                      # invented cost of a person fixing one failed task, in dollars

def call_cost(p_in, p_out):
    return (TOKENS_IN * p_in + TOKENS_OUT * p_out) / 1_000_000

print(f"{'tier':11s} {'$ per call':>11s} {'pass':>5s} {'$ per pass':>11s} {'$ per task incl. fixes':>23s}")
rows = {}
for name, (p_in, p_out, ok) in TIERS.items():
    c = call_cost(p_in, p_out)
    per_pass = c / ok                      # assumes a failed call is retried and fails independently
    per_task = c + (1 - ok) * HUMAN_FIX    # one call, then a person fixes the failures
    rows[name] = (c, ok, per_task)
    print(f"{name:11s} {c:11.6f} {ok:5.2f} {per_pass:11.6f} {per_task:23.6f}")

(cs, ps, _), (cl, pl, _) = rows["small-demo"], rows["large-demo"]
# the human-fix cost h at which both tiers cost the same per task:  cs + (1-ps) h = cl + (1-pl) h
h = (cl - cs) / ((1 - ps) - (1 - pl))
print(f"\nbreak-even cost of fixing one failed task: ${h:.5f}")
for fix in (0.005, 0.01152, 0.05, 0.5):
    s = cs + (1 - ps) * fix
    l = cl + (1 - pl) * fix
    print(f"  fix cost ${fix:<7} small ${s:.6f}  large ${l:.6f}  cheaper: {'small' if s < l else 'large' if l < s else 'equal'}")
n = 1_000_000
print(f"\nat {n:,} tasks a month and a fix cost of ${HUMAN_FIX}:")
for name, (c, ok, per_task) in rows.items():
    print(f"  {name:11s} ${per_task * n:>12,.2f}   (calls alone: ${c * n:,.2f})")
```

**Output:**

```text
tier         $ per call  pass  $ per pass  $ per task incl. fixes
small-demo     0.000320  0.70    0.000457                0.150320
large-demo     0.003200  0.95    0.003368                0.028200

break-even cost of fixing one failed task: $0.01152
  fix cost $0.005   small $0.001820  large $0.003450  cheaper: small
  fix cost $0.01152 small $0.003776  large $0.003776  cheaper: equal
  fix cost $0.05    small $0.015320  large $0.005700  cheaper: large
  fix cost $0.5     small $0.150320  large $0.028200  cheaper: large

at 1,000,000 tasks a month and a fix cost of $0.5:
  small-demo  $  150,320.00   (calls alone: $320.00)
  large-demo  $   28,200.00   (calls alone: $3,200.00)
```

**Reading the table.** The small tier costs $0.00032 per call against $0.0032 for the large one: ten times cheaper per call, and still about 7 times cheaper per *passed* call (0.000457 against 0.003368), if you assume that a failed call can simply be retried and fails independently. That assumption is often false: many failures repeat on the same input, or are noticed only by a person. With a person fixing each failure at $0.50 the picture reverses: $0.1503 per task for the small tier against $0.0282 for the large one, 5.3 times more expensive, and at one million tasks a month that is $150,320 against $28,200 while the calls alone are $320 against $3,200.

**Reading the break-even.** The two tiers cost the same when a fix costs $0.01152: below that the cheap tier wins, above it the expensive one does. The point of the exercise is not the numbers but the shape: the answer flips at a particular fix cost, and that fix cost, the pass rate, and the tokens per call are all things you can measure on your own tasks and nobody else can measure for you. A price list gives you one of the four inputs.

**What the old version of this lesson did instead.** It carried a table of five "tiers" with prices per million tokens, context sizes, latency figures and example workloads, and a registry of three pinned snapshots in three languages. Opened on 2026-12-26, the provider's deprecations page shows that two of the three have a date (see Section 4): `gpt-4o-2024-08-06` is deprecated with a shutdown date of January 14, 2027, and `o3-mini-2025-01-31` was shut down on October 23, 2026. A lesson that teaches by listing names is wrong within a year. A lesson that teaches the method (and the CI check that reads the date) is not.

---

## 4. Runnable Python Example: Reading Names, Reading Dates, Catching Drift

All four programs are standard-library Python (the Run button works). Each one prints what it computed; the outputs below are pasted from real runs on 2026-12-26.

### 4.1 Take 93 real names apart

The list below is the `ChatModel` literal of the `openai` 3.76.1 package, copied in as data. It is **the SDK's list of names its type hints accept**, not a list of available models: the same file carries notes on deprecations (Section 5 reads them). The program classifies each name by the shape of its suffix, using regular expressions, and finds out which plain names have a dated twin.

```python
import re
from collections import Counter

NAMES = [
    "gpt-6-astra", "gpt-6.2-astra", "gpt-6.3-astra", "gpt-6.1-sol",
    "gpt-6.2-sol", "gpt-6.1-terra", "gpt-6-sol", "gpt-6-luna", "gpt-5.6-sol",
    "gpt-5.6-terra", "gpt-5.6-luna", "gpt-5.5", "gpt-5.5-2026-04-23",
    "gpt-5.4", "gpt-5.4-mini", "gpt-5.4-nano", "gpt-5.4-mini-2026-03-17",
    "gpt-5.4-nano-2026-03-17", "gpt-5.3-chat-latest", "gpt-5.2",
    "gpt-5.2-2025-12-11", "gpt-5.2-chat-latest", "gpt-5.2-pro",
    "gpt-5.2-pro-2025-12-11", "gpt-5.1", "gpt-5.1-2025-11-13",
    "gpt-5.1-codex", "gpt-5.1-mini", "gpt-5.1-chat-latest", "gpt-5",
    "gpt-5-mini", "gpt-5-nano", "gpt-5-2025-08-07", "gpt-5-mini-2025-08-07",
    "gpt-5-nano-2025-08-07", "gpt-5-chat-latest", "gpt-4.1", "gpt-4.1-mini",
    "gpt-4.1-nano", "gpt-4.1-2025-04-14", "gpt-4.1-mini-2025-04-14",
    "gpt-4.1-nano-2025-04-14", "o4-mini", "o4-mini-2025-04-16", "o3",
    "o3-2025-04-16", "o3-mini", "o3-mini-2025-01-31", "o1", "o1-2024-12-17",
    "o1-preview", "o1-preview-2024-09-12", "o1-mini", "o1-mini-2024-09-12",
    "gpt-4o", "gpt-4o-2024-11-20", "gpt-4o-2024-08-06", "gpt-4o-2024-05-13",
    "gpt-audio-mini", "gpt-audio-mini-2025-12-15", "gpt-4o-audio-preview",
    "gpt-4o-audio-preview-2024-10-01", "gpt-4o-audio-preview-2024-12-17",
    "gpt-4o-audio-preview-2025-06-03", "gpt-4o-mini-audio-preview",
    "gpt-4o-mini-audio-preview-2024-12-17", "gpt-4o-search-preview",
    "gpt-4o-mini-search-preview", "gpt-4o-search-preview-2025-03-11",
    "gpt-4o-mini-search-preview-2025-03-11", "chatgpt-4o-latest",
    "codex-mini-latest", "gpt-4o-mini", "gpt-4o-mini-2024-07-18",
    "gpt-4-turbo", "gpt-4-turbo-2024-04-09", "gpt-4-0125-preview",
    "gpt-4-turbo-preview", "gpt-4-1106-preview", "gpt-4-vision-preview",
    "gpt-4", "gpt-4-0314", "gpt-4-0613", "gpt-4-32k", "gpt-4-32k-0314",
    "gpt-4-32k-0613", "gpt-3.5-turbo", "gpt-3.5-turbo-16k",
    "gpt-3.5-turbo-0301", "gpt-3.5-turbo-0613", "gpt-3.5-turbo-1106",
    "gpt-3.5-turbo-0125", "gpt-3.5-turbo-16k-0613",
]

ISO = re.compile(r"-(\d{4})-(\d{2})-(\d{2})$")   # a dated snapshot: name-YYYY-MM-DD
SHORT = re.compile(r"-(\d{4})(-preview)?$")       # the older style: gpt-4-0613, gpt-4-1106-preview

def kind(name):
    if ISO.search(name):
        return "dated snapshot (YYYY-MM-DD)"
    if name.endswith("-latest"):
        return "moving alias (-latest)"
    if SHORT.search(name) and not name.startswith("gpt-5"):
        return "older dated style (MMDD)"
    if "preview" in name:
        return "preview name"
    return "plain name"

by_kind = Counter(kind(n) for n in NAMES)
print(len(NAMES), "names in the list")
for k, c in by_kind.most_common():
    print(f"  {c:3d}  {k}")

# which plain names also have a dated twin in the same list?
dated = {ISO.sub("", n): n for n in NAMES if ISO.search(n)}
twins = [n for n in NAMES if n in dated]
print("\nplain names that have a dated twin in the list:", len(twins))
print("dated names whose plain name is NOT in the list:",
      [d for base, d in dated.items() if base not in NAMES])

# what a plain name hides: the same family name can have several snapshots
fam = {}
for n in NAMES:
    m = ISO.search(n)
    if m:
        fam.setdefault(ISO.sub("", n), []).append("-".join(m.groups()))
print("\nfamilies with more than one dated snapshot:")
for base, ds in sorted(fam.items()):
    if len(ds) > 1:
        print(f"  {base:28s} {sorted(ds)}")

# size and purpose words that appear as separate pieces of a name
words = Counter()
for n in NAMES:
    for w in re.split(r"[-.]", ISO.sub("", n)):
        if w in {"mini", "nano", "pro", "codex", "audio", "search", "chat", "preview", "turbo", "latest", "vision"}:
            words[w] += 1
print("\nwords that carry meaning in a name:", dict(words.most_common()))

# the date inside a dated snapshot, ordered
dates = sorted((ISO.search(n).group(0)[1:], n) for n in NAMES if ISO.search(n))
print("\nearliest dated snapshot:", dates[0], "\nlatest dated snapshot  :", dates[-1])
```

**Output:**

```text
93 names in the list
   39  plain name
   30  dated snapshot (YYYY-MM-DD)
   11  older dated style (MMDD)
    7  preview name
    6  moving alias (-latest)

plain names that have a dated twin in the list: 26
dated names whose plain name is NOT in the list: []

families with more than one dated snapshot:
  gpt-4o                       ['2024-05-13', '2024-08-06', '2024-11-20']
  gpt-4o-audio-preview         ['2024-10-01', '2024-12-17', '2025-06-03']

words that carry meaning in a name: {'mini': 22, 'preview': 16, 'turbo': 10, 'audio': 8, 'nano': 6, 'latest': 6, 'chat': 4, 'search': 4, 'pro': 2, 'codex': 2, 'vision': 1}

earliest dated snapshot: ('2024-04-09', 'gpt-4-turbo-2024-04-09') 
latest dated snapshot  : ('2026-04-23', 'gpt-5.5-2026-04-23')
```

**What it says.** Of 93 names, 39 are plain, 30 end in an ISO date (`-2026-03-17`), 11 use the older four-digit style (`gpt-4-0613`, `gpt-4-1106-preview`, month and day only), 7 call themselves previews and 6 end in `-latest`. Twenty-six plain names have a dated twin, and every dated name has its plain name in the list, so a plain name is *probably* an alias for one of its dated twins (the SDK does not say which, and the provider's model page lists a default snapshot per model). Only two families have more than one dated snapshot in the list, which tells you nothing about how many exist, only about what this file lists. The words that carry meaning are `mini` (22 times), `nano`, `audio`, `search`, `pro`, `codex`, `chat`, `turbo`, `preview` and `latest`; the newest generation names in the list (`gpt-6.3-astra`, `gpt-6-luna` and the like) have no size word at all, so for those the name alone tells you nothing about size or purpose and you must read the model page. The one rule that works on all of them: **a name without a date is a name the provider can move.** The rule has exceptions in both directions, so also check what the model page lists as snapshots and aliases of that model.

### 4.2 Turn the retirement page into days

The rows below were copied by hand from the provider's deprecations page, opened 2026-12-26. The program answers the question of the opening: for each model id in a registry, what is its state, and how much time is left? The registry is the one from the old version of this lesson, kept as a test case, plus `gpt-5.4`, which is not among the copied rows.

```python
from datetime import date

# Rows copied by hand from the provider's deprecations page, opened 2026-12-26.
# (shutdown date, affected model ids, recommended replacement, notice date)
ROWS = [
    (date(2027, 1, 14), ["gpt-4o", "gpt-4o-2024-08-06", "gpt-4o-2024-11-20"],      "gpt-6-luna",   date(2026, 10, 14)),
    (date(2027, 1, 14), ["gpt-4o-mini", "gpt-4o-mini-2024-07-18"],                 "gpt-6-luna",   date(2026, 10, 14)),
    (date(2027, 1, 14), ["gpt-4.1", "gpt-4.1-2025-04-14"],                         "gpt-6-luna",   date(2026, 10, 14)),
    (date(2026, 10, 23), ["o3-mini-2025-01-31", "o3-mini"],                        "gpt-5.6-sol",  date(2026, 4, 22)),
    (date(2026, 10, 23), ["o1-2024-12-17", "o1"],                                  "gpt-5.6-sol",  date(2026, 4, 22)),
    (date(2026, 12, 11), ["gpt-5", "gpt-5-2025-08-07"],                            "gpt-6.2-sol",  date(2026, 6, 11)),
    (date(2026, 12, 11), ["o3", "o3-2025-04-16"],                                  "gpt-6.2-sol",  date(2026, 6, 11)),
]
INDEX = {m: row for row in ROWS for m in row[1]}

def status(model, today):
    row = INDEX.get(model)
    if row is None:
        return "not in the copied rows", None, None
    shutdown, _, repl, notice = row
    left = (shutdown - today).days
    if left < 0:
        return f"shut down {-left} days ago", repl, left
    return f"shuts down in {left} days", repl, left

def report(registry, today, warn_days=60):
    print(f"as of {today}:")
    problems = 0
    for model in registry:
        text, repl, left = status(model, today)
        flag = ""
        if left is not None and left <= warn_days:
            flag = "  <-- ACT"
            problems += 1
        print(f"  {model:26s} {text:26s} replacement: {repl}{flag}")
    return problems

# the registry of the old version of this lesson, kept here as a test case
registry = ["gpt-4o-2024-08-06", "gpt-4o-mini-2024-07-18", "o3-mini-2025-01-31", "gpt-5.4"]
n = report(registry, date(2026, 12, 26))
print("models that need action within 60 days:", n)
print()

print("notice given before shutdown, from the page's own dates:")
seen = set()
for shutdown, models, repl, notice in ROWS:
    if models[0] in seen:
        continue
    seen.add(models[0])
    print(f"  {models[0]:12s} notice {notice}  shutdown {shutdown}  {(shutdown - notice).days} days")

print()
report(registry, date(2027, 1, 10))
```

**Output:**

```text
as of 2026-12-26:
  gpt-4o-2024-08-06          shuts down in 19 days      replacement: gpt-6-luna  <-- ACT
  gpt-4o-mini-2024-07-18     shuts down in 19 days      replacement: gpt-6-luna  <-- ACT
  o3-mini-2025-01-31         shut down 64 days ago      replacement: gpt-5.6-sol  <-- ACT
  gpt-5.4                    not in the copied rows     replacement: None
models that need action within 60 days: 3

notice given before shutdown, from the page's own dates:
  gpt-4o       notice 2026-10-14  shutdown 2027-01-14  92 days
  gpt-4o-mini  notice 2026-10-14  shutdown 2027-01-14  92 days
  gpt-4.1      notice 2026-10-14  shutdown 2027-01-14  92 days
  o3-mini-2025-01-31 notice 2026-04-22  shutdown 2026-10-23  184 days
  o1-2024-12-17 notice 2026-04-22  shutdown 2026-10-23  184 days
  gpt-5        notice 2026-06-11  shutdown 2026-12-11  183 days
  o3           notice 2026-06-11  shutdown 2026-12-11  183 days

as of 2027-01-10:
  gpt-4o-2024-08-06          shuts down in 4 days       replacement: gpt-6-luna  <-- ACT
  gpt-4o-mini-2024-07-18     shuts down in 4 days       replacement: gpt-6-luna  <-- ACT
  o3-mini-2025-01-31         shut down 79 days ago      replacement: gpt-5.6-sol  <-- ACT
  gpt-5.4                    not in the copied rows     replacement: None
```

**What it says.** Two of the old registry's snapshots are 19 days from shutdown on 2026-12-26 and one was shut down 64 days earlier; the fourth is not in the rows I copied (that does not mean it is safe: it only means this table has no row for it, and the SDK's own notes in Section 5 list no date for it either). The second block shows that the same registry has only four days left on 2027-01-10: the `today` parameter is how you test a gate on a date that has not happened. The middle block uses nothing but the page's own dates: the notice gap is 184 days for the `o3-mini` row, 183 for the `gpt-5` row and 92 for the three `gpt-4o`, `gpt-4o-mini` and `gpt-4.1` rows. The page's text quoted in Section 2 names at least six months for generally available models; the page does not say which class each row belongs to, so the 92-day rows are an observation to check against the page, not a conclusion. The lesson for a client is the same either way: **do not plan with the minimum notice; plan with the date in the row for the id you use**, and look at it often.

### 4.3 Watch an alias move

A made-up provider with two snapshots (the second wraps its JSON in a markdown fence, a change of exactly the kind that breaks a strict parser), an alias the provider can repoint, and a response that reports which snapshot served it. A five-task suite with a strict parser is the regression test. A `guard` function compares the served name with a baseline.

```python
import json, re

# A pretend provider. Everything here is made up: two snapshots of one family,
# an alias that the provider can repoint, and a response that names the model that served it.
SNAPSHOTS = {
    "demo-model-2026-01-01": lambda q: json.dumps({"total": q["a"] + q["b"]}),
    "demo-model-2026-03-01": lambda q: "```json\n" + json.dumps({"total": q["a"] + q["b"]}) + "\n```",
}
ALIASES = {"demo-model": "demo-model-2026-01-01"}

def provider(model, query):
    served = ALIASES.get(model, model)
    if served not in SNAPSHOTS:
        return {"error": {"code": "model_not_found", "message": f"no model {model}"}}
    return {"model": served, "text": SNAPSHOTS[served](query)}

FIXTURES = [{"a": a, "b": b} for a, b in [(1, 2), (10, 5), (7, 7), (100, 1), (0, 0)]]

def run_suite(model):
    """Strict client: the answer must be bare JSON with the right total."""
    ok, served = 0, set()
    for q in FIXTURES:
        r = provider(model, q)
        served.add(r["model"])
        try:
            ok += json.loads(r["text"])["total"] == q["a"] + q["b"]
        except (json.JSONDecodeError, KeyError):
            pass
    return ok, len(FIXTURES), sorted(served)

PINNED = re.compile(r"-\d{4}-\d{2}-\d{2}$")
def is_pinned(name):
    return bool(PINNED.search(name))

print("week 1")
for m in ["demo-model", "demo-model-2026-01-01"]:
    print(f"  {m:24s} pinned={is_pinned(m)!s:5s} suite={run_suite(m)}")

ALIASES["demo-model"] = "demo-model-2026-03-01"          # the provider repoints the alias
print("week 2: the provider repoints the alias, our code did not change")
for m in ["demo-model", "demo-model-2026-01-01"]:
    print(f"  {m:24s} pinned={is_pinned(m)!s:5s} suite={run_suite(m)}")

# a guard that logs the served name next to the requested one and compares with a baseline
BASELINE = {"demo-model": "demo-model-2026-01-01"}
def guard(requested):
    served = provider(requested, FIXTURES[0])["model"]
    base = BASELINE.get(requested, requested)
    return "same model as the baseline" if served == base else f"DRIFT: asked {requested}, baseline {base}, served {served}"
print()
for m in ["demo-model", "demo-model-2026-01-01"]:
    print(" ", guard(m))
print("  unknown name ->", provider("demo-model-2025-12-01", FIXTURES[0]))
```

**Output:**

```text
week 1
  demo-model               pinned=False suite=(5, 5, ['demo-model-2026-01-01'])
  demo-model-2026-01-01    pinned=True  suite=(5, 5, ['demo-model-2026-01-01'])
week 2: the provider repoints the alias, our code did not change
  demo-model               pinned=False suite=(0, 5, ['demo-model-2026-03-01'])
  demo-model-2026-01-01    pinned=True  suite=(5, 5, ['demo-model-2026-01-01'])

  DRIFT: asked demo-model, baseline demo-model-2026-01-01, served demo-model-2026-03-01
  same model as the baseline
  unknown name -> {'error': {'code': 'model_not_found', 'message': 'no model demo-model-2025-12-01'}}
```

**What it says.** In week 1 the alias and the pinned name behave the same: five of five. After the provider repoints the alias, the code did not change, the pinned name still passes five of five, and the alias passes **zero of five** because every answer now arrives in a fence. The two protections are visible in the last lines: the pinned name does not move, and a guard that records the served model next to the requested one notices the move on the first call. The response object of Chat Completions has a `model` field described in the SDK as "The model used for the chat completion"; whether a given provider fills it with the dated snapshot when you ask with an alias is something to test on the real service with your own key (this lesson cannot), and it is worth logging either way. The last line shows the error object the stand-in returns for an unknown name, with the code `model_not_found` (the code appears on the provider's deprecations page, whose caution is quoted in Section 6).

---

## 5. Practical CLI Workflows: The Models Endpoint, the SDK, and a CI Gate

These ran on 2026-12-26 against local stand-ins, using Python 3.12.14 and `openai` 3.76.1. The provider's reference page for listing models (opened the same day) gives the response: an object with `object` set to `"list"`, a `data` array, and the fields `first_id`, `has_more` and `last_id`; each model object has `id` ("The model identifier, which can be referenced in the API endpoints"), `created` (an integer Unix timestamp in seconds), `object` (always `"model"`), `owned_by`, and an optional `shutdown_date` ("The date when the model will shut down, or null if not announced"). The SDK's `Model` type has exactly these five fields. Note that `shutdown_date` is typed as a **string**, not an integer timestamp as the old version of this lesson claimed, and that the page gives no format; the CI script below therefore parses it defensively.

### Step 1: a stand-in for the models endpoint

```python
"""A stand-in for GET /v1/models and GET /v1/models/{id}. The data is invented
except for the shutdown dates, which are copied from the deprecations page opened 2026-12-26."""
import json, sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

MODELS = [
    # id, created (Unix seconds, invented), shutdown_date (None = not announced)
    ("demo-model",                  1_760_000_000, None),
    ("demo-model-2026-01-01",       1_767_225_600, None),
    ("gpt-4o",                      1_715_000_000, "2027-01-14"),
    ("gpt-4o-2024-08-06",           1_722_900_000, "2027-01-14"),
    ("gpt-4o-mini-2024-07-18",      1_721_260_000, "2027-01-14"),
    ("o3-mini-2025-01-31",          1_738_300_000, "2026-10-23"),
]

def body_for(path):
    items = [{"id": i, "object": "model", "created": c, "owned_by": "stand-in", "shutdown_date": s}
             for i, c, s in MODELS]
    if path == "/v1/models":
        return 200, {"object": "list", "data": items, "first_id": items[0]["id"],
                     "has_more": False, "last_id": items[-1]["id"]}
    if path.startswith("/v1/models/"):
        mid = path[len("/v1/models/"):]
        for it in items:
            if it["id"] == mid:
                return 200, it
        return 404, {"error": {"message": f"The model '{mid}' does not exist", "type": "invalid_request_error",
                               "param": None, "code": "model_not_found"}}
    return 404, {"error": {"message": "unknown route", "type": "invalid_request_error", "param": None, "code": None}}

class H(BaseHTTPRequestHandler):
    def do_GET(self):
        status, obj = body_for(self.path.split("?")[0])
        data = json.dumps(obj).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)
    def log_message(self, *a):
        pass

if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8795
    ThreadingHTTPServer(("127.0.0.1", port), H).serve_forever()
```

The data is invented, except that the four `gpt-4o` and `o3-mini` shutdown dates are those of the provider's page. `demo-model` and `demo-model-2026-01-01` are the pretend alias and snapshot of Section 4.3. The 404 body copies the shape of an error from the earlier lessons of this track; its exact content for a real unknown model was not read for this lesson.

### Step 2: a CI gate that reads the endpoint

```python
"""CI gate: every model id the application uses must be listed and not close to shutdown.
usage: python check_models.py --today 2026-12-26 gpt-4o-2024-08-06 demo-model-2026-01-01 ..."""
import argparse, os, sys
from datetime import date
from openai import OpenAI

ap = argparse.ArgumentParser()
ap.add_argument("--today", default=str(date.today()))
ap.add_argument("--warn-days", type=int, default=60)
ap.add_argument("models", nargs="+")
args = ap.parse_args()
today = date.fromisoformat(args.today)

client = OpenAI(base_url=os.environ["BASE_URL"], api_key="not-a-real-key")   # the stand-in ignores the key
listed = {m.id: m for m in client.models.list()}

worst = 0
for mid in args.models:
    m = listed.get(mid)
    if m is None:
        print(f"{mid:26s} NOT LISTED: retired, renamed, or not available to this project; check the deprecations page")
        worst = 1
        continue
    if m.shutdown_date is None:
        print(f"{mid:26s} ok, no shutdown date announced" + ("" if mid.count("-20") else "  (not a dated snapshot: the name can move)"))
        continue
    try:
        left = (date.fromisoformat(m.shutdown_date) - today).days
    except ValueError:
        print(f"{mid:26s} shutdown_date {m.shutdown_date!r} is not an ISO date: read it by hand")
        worst = 1
        continue
    state = "SHUT DOWN" if left < 0 else ("ACT" if left <= args.warn_days else "ok")
    print(f"{mid:26s} {state:9s} shutdown {m.shutdown_date} ({left} days)")
    worst = max(worst, 1 if state != "ok" else 0)
sys.exit(worst)
```

It lists models through the official SDK (pointed at the stand-in with `BASE_URL`), then checks each id the application uses against three failure cases: not listed, already shut down, shutdown within 60 days. The exit code is the gate. `--today` makes it testable.

```bash
export BASE_URL=http://127.0.0.1:8795/v1
python models_server.py 8795 &
python check_models.py --today 2026-12-26 gpt-4o-2024-08-06 gpt-4o-mini-2024-07-18 o3-mini-2025-01-31 demo-model demo-model-2026-01-01 gpt-5.4; echo "exit code $?"
python check_models.py --today 2026-12-26 demo-model-2026-01-01; echo "exit code $?"
```

```text
gpt-4o-2024-08-06          ACT       shutdown 2027-01-14 (19 days)
gpt-4o-mini-2024-07-18     ACT       shutdown 2027-01-14 (19 days)
o3-mini-2025-01-31         SHUT DOWN shutdown 2026-10-23 (-64 days)
demo-model                 ok, no shutdown date announced  (not a dated snapshot: the name can move)
demo-model-2026-01-01      ok, no shutdown date announced
gpt-5.4                    NOT LISTED: retired, renamed, or not available to this project; check the deprecations page
exit code 1
```

```text
demo-model-2026-01-01      ok, no shutdown date announced
exit code 0
```

The first run fails (exit 1) for three reasons at once: two ids are 19 days from shutdown, one is already shut down, one is not listed. The warning on `demo-model` says what Section 4.1 said: it has no date and so it can move. The second run, with a dated and not-announced snapshot, passes. "Not listed" is deliberately a failure with a hedged message, because a listing depends on your project and the deprecations page cautions that a `model_not_found` error alone "doesn't confirm retirement" (check availability first).

### Step 3: the same data through the SDK and through curl

```python
import os
from openai import OpenAI, NotFoundError
c = OpenAI(base_url=os.environ["BASE_URL"], api_key="not-a-real-key")
page = c.models.list()
print(type(page).__name__, [m.id for m in page])
m = c.models.retrieve("gpt-4o-2024-08-06")
print(type(m).__name__, m.id, m.owned_by, m.shutdown_date)
try:
    c.models.retrieve("gpt-4o-2024-01-01")
except NotFoundError as e:
    print("NotFoundError", e.status_code, e.code, "-", e.message)
```

```text
SyncPage[Model] ['demo-model', 'demo-model-2026-01-01', 'gpt-4o', 'gpt-4o-2024-08-06', 'gpt-4o-mini-2024-07-18', 'o3-mini-2025-01-31']
Model gpt-4o-2024-08-06 stand-in 2027-01-14
NotFoundError 404 model_not_found - Error code: 404 - The model 'gpt-4o-2024-01-01' does not exist
```

```bash
curl -s http://127.0.0.1:8795/v1/models/o3-mini-2025-01-31
curl -s -w "\nHTTP %{http_code}\n" http://127.0.0.1:8795/v1/models/gpt-4o-2024-01-01
```

```text
{"id": "o3-mini-2025-01-31", "object": "model", "created": 1738300000, "owned_by": "stand-in", "shutdown_date": "2026-10-23"}
```

```text
{"error": {"message": "The model 'gpt-4o-2024-01-01' does not exist", "type": "invalid_request_error", "param": null, "code": "model_not_found"}}
HTTP 404
```

`client.models.list()` returns a page object that iterates over `Model` objects with the five fields; `retrieve` fetches one; an unknown id becomes `NotFoundError` with `status_code` 404 and the `code` field of the error body.

### Step 4: what the SDK itself says about its names

```python
# what the installed SDK knows about model names, read from its own files
import re, typing, inspect
from datetime import date
from openai.types.shared.chat_model import ChatModel
from openai.types import Model
import openai.types.shared.chat_model as cm

names = typing.get_args(ChatModel)
print("openai", __import__("openai").__version__, "lists", len(names), "chat model names")
print("Model object fields:", list(Model.model_fields))
src = open(cm.__file__, encoding="utf-8").read()
block = src.split('"""Deprecated values:')[1]
groups = re.findall(r'- ((?:"[^"]+",?\s*)+?):\s*(?:Announced shutdown\s+date:\s*(\d{4}-\d{2}-\d{2})|Not a supported)', block)
today = date(2026, 12, 26)
seen = {}
for ids, d in groups:
    for n in re.findall(r'"([^"]+)"', ids):
        seen[n] = d or None
dated = {n: d for n, d in seen.items() if d}
past = sum(date.fromisoformat(d) < today for d in dated.values())
print(f"names with an announced shutdown date in the SDK's own notes: {len(dated)} (distinct) in {len(groups)} groups")
print(f"  shutdown date before {today}: {past};  on or after: {len(dated) - past};  no date in the notes: {len(names) - len(dated)}")
print("  of the names in the list that are not in the notes at all:", sorted(set(names) - set(seen))[:6], "...")
for d in sorted(set(dated.values())):
    k = [n for n, x in dated.items() if x == d]
    print(f"  {d}: {len(k):2d} names, e.g. {k[0]}")
```

```text
openai 3.76.1 lists 93 chat model names
Model object fields: ['id', 'created', 'object', 'owned_by', 'shutdown_date']
names with an announced shutdown date in the SDK's own notes: 72 (distinct) in 19 groups
  shutdown date before 2026-12-26: 57;  on or after: 15;  no date in the notes: 21
  of the names in the list that are not in the notes at all: ['gpt-5.2', 'gpt-5.2-2025-12-11', 'gpt-5.2-pro', 'gpt-5.2-pro-2025-12-11', 'gpt-5.4', 'gpt-5.4-mini'] ...
  2024-09-13:  4 names, e.g. gpt-3.5-turbo-16k
  2024-12-06:  1 names, e.g. gpt-4-vision-preview
  2025-06-06:  3 names, e.g. gpt-4-32k
  2025-07-28:  2 names, e.g. o1-preview
  2025-10-10:  1 names, e.g. gpt-4o-audio-preview-2024-10-01
  2025-10-27:  2 names, e.g. o1-mini
  2026-02-12:  1 names, e.g. codex-mini-latest
  2026-02-17:  1 names, e.g. chatgpt-4o-latest
  2026-03-26:  3 names, e.g. gpt-4-0125-preview
  2026-05-07:  5 names, e.g. gpt-4o-audio-preview
  2026-07-23:  7 names, e.g. gpt-5.1-codex
  2026-08-10:  2 names, e.g. gpt-5.3-chat-latest
  2026-09-28:  1 names, e.g. gpt-3.5-turbo-1106
  2026-10-23: 16 names, e.g. gpt-4.1-nano
  2026-12-11:  8 names, e.g. gpt-5
  2027-01-14:  9 names, e.g. gpt-4.1
  2027-01-20:  2 names, e.g. gpt-audio-mini
  2027-04-01:  4 names, e.g. gpt-5.4-nano
```

The SDK's type file for `ChatModel` ends with a note, "Deprecated values", which groups names by announced shutdown date and points to the deprecations page. The program reads it: 72 of the 93 names have an announced date in those notes, and **57 of them were before 2026-12-26 at the time of this run**, the oldest in September 2024. The remaining 21 names have no date in the notes: they include names the notes do not mention at all (for example `gpt-5.2` and `gpt-5.4`) and one name the notes call "not a supported model ID, retained for SDK compatibility". Two lessons: a name in an SDK's type list is not a promise that the model exists, and the retirement dates in the notes agree with the page rows copied in Section 4.2 for the three groups checked (`gpt-5` and `o3` on 2026-12-11, `gpt-4.1` on 2027-01-14, `o3-mini` among the 2026-10-23 names). The notes are a convenience, not a source: the page is the source.

---

## 6. Going Deeper: What to Compare, What to Distrust, What the Name Does Not Say

**Compare on the model page, not on the name.** The page of a model (the one opened for this lesson, for `o1`, has sections) lists context window, maximum output, knowledge cutoff, modalities, a default snapshot and whether reasoning tokens are supported, followed by a table of endpoints (Chat Completions, Responses, Assistants, Batch and others) with a support status for each, a list of supported features (streaming, structured outputs, function calling, file search, image input), pricing, supported tools, a quick comparison, snapshots and rate limits. Two practical consequences: **a model that works on one endpoint may not work on another**, and a feature you rely on (structured outputs, streaming, an image input) is a property of the model and endpoint pair, to be checked on the page and then in a test, not assumed from the family.

**Two reasoning settings of the same model are two candidates.** The model selection guide suggests trying "the same model at two reasoning settings on a few tasks you do often". That puts reasoning effort, which the next lesson explains, in the same loop: a candidate is a pair of a model and a setting, and the comparison is again pass rate, latency and cost per solved task.

**Measure the checking time too.** The same guide advises measuring "the time you spend checking and editing output, not just the time to generate it". In the worked example that is the cost of a fix. It is the input people most often leave out, and the one that flipped the answer.

**Retirement is announced, drift is not.** Retirements come with a notice date and a shutdown date on a page and, per the page, an email to active users. Behaviour changes inside an alias do not, by design: the alias is the provider's right to move it. If you must use an alias (a prototype, a notebook), make it cheap to notice: log the requested and the served name, and run a small suite on a schedule.

**Fine-tuned models inherit the base model's schedule.** The page says "For fine-tuned models, use the base model ID" for lookups and that fine-tuned versions follow the same shutdown schedule as their base. The clock on a fine-tune is the clock of its base, and the cost of re-doing the tuning belongs in the plan.

**Pinning is necessary, not sufficient.** The provider says a snapshot locks in a version "so that performance and behavior remain consistent", and also that outputs of one model for one input can differ between runs. Pinning removes one source of change (a repointed name). Nondeterminism, the platform around the model and your own prompt remain, which is why the evaluation suite stays.

**Other providers and open-weight models.** This lesson opened only the OpenAI pages; it does not compare providers and it says nothing about the models of others. The same method applies to any API with names: find out whether a name is pinned, read the retirement policy, keep your own fixtures. Lesson 10 of this track does the Anthropic API.

**What not to put in code.** A hard-coded model id in twenty files turns a retirement into a twenty-file change. Keep the id (and the fallback id) in one configuration place, record the date you last verified it and the evaluation that selected it, and make the CI gate of Section 5 read from that place.

---

## 7. Hands-On Lab: Audit a Registry

**Goal.** By the end you will have a registry check that fails when it should, and you will have seen how a name moves.

**Setup.** Steps 1 and 2 are standard library Python (Run button). Steps 3 and 4 need `pip install openai` and the files of Section 5.

### Step 1: run the lifecycle report on your own list

In Section 4.2 replace the registry with the model ids of an application you know (or any five from Section 4.1), and run it. Which ones are "not in the copied rows"? Open the deprecations page and add rows for them. Notice how long this takes by hand and how much the CI gate in Step 3 saves.

### Change one thing and predict

In Section 4.2 change the date of the second report from 2027-01-10 to 2027-01-15. **Predict** the three lines for the old registry before you run it.

<details>
<summary>Answer</summary>

On 2027-01-15 the two `gpt-4o` rows have shut down one day earlier: `gpt-4o-2024-08-06` and `gpt-4o-mini-2024-07-18` print "shut down 1 days ago" and the replacement `gpt-6-luna`, still flagged `ACT`, because a negative number of days is below the warning limit. `o3-mini-2025-01-31` prints "shut down 84 days ago" (64 days on 2026-12-26 plus 20 more days to reach 2027-01-15, since 2026-12-26 plus 20 days is 2027-01-15) with replacement `gpt-5.6-sol`. `gpt-5.4` still prints "not in the copied rows". The flag has no way to tell "act now" from "you are already late", which is a reasonable thing to improve in the stretch.
</details>

### Step 2: break the pin check on purpose

In Section 4.3 write a name that passes `is_pinned` but is not a snapshot (hint: the regular expression only looks at the end of the string). Then write a name that is a real snapshot but fails the check (hint: Section 4.1 found an older style of dated name). What does that tell you about regular expressions as a policy for names?

### Step 3: make the CI gate fail for the right reason

Start the stand-in server of Section 5, run `check_models.py` for `gpt-4o-2024-08-06` with `--today 2026-10-01` and then with `--today 2026-12-26`. At which date does the exit code change, given a warning window of 60 days? Compute it before you run it, then rerun with `--warn-days 120`.

<details>
<summary>Answer</summary>

The shutdown date is 2027-01-14 and the window is 60 days, so the gate flips on 2026-11-15 (exactly 60 days left): on 2026-11-14 it printed `ok` with 61 days and exit code 0, on 2026-11-15 it printed `ACT` with 60 days and exit code 1. On 2026-10-01 (105 days left) it passes, and with `--warn-days 120` the same date fails with exit code 1.
</details>

### Step 4: cost per solved task on your numbers

In Section 3 set the pass rate of the small tier to 0.90 and the fix cost to $0.50. **Predict** which tier wins, then run it. At what pass rate of the small tier do the two tiers cost the same per task for a fix cost of $0.50? (Solve the equation of the break-even for the pass rate instead of the fix cost.)

<details>
<summary>Answer</summary>

At 0.90 the small tier costs $0.05032 per task against $0.0282 for the large one, so the large tier still wins. Setting 0.00032 + (1 - p) x 0.50 equal to 0.0032 + 0.05 x 0.50 gives p = 0.944: only above a pass rate of about 94 percent does the small tier become the cheaper one at this fix cost, so the small tier must come within about 0.6 points of the large tier's 95 percent before its ten-fold lower price wins at that fix cost.
</details>

### Stretch

Make `report()` distinguish "shuts down soon" from "already shut down" (two different flags and two different exit codes) and add a `--fail-on-unpinned` option that rejects any id without a date in a production configuration. No solution is given.

### What you should have noticed

A name is cheap to write and expensive to verify, so verification must be automatic. The same few lines of arithmetic that say "the cheap model is ten times cheaper" say "the cheap model is five times dearer" when you add the cost of its failures. And the protection against a moved alias is not a clever tool but a log line and a five-task test.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, each with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: The parser started failing on Monday and nobody deployed anything.</b></summary>

**Situation.** An extraction job that has run for months begins to produce unparseable answers. The code, the prompt and the model string are unchanged. The model string has no date.

**Question.** What do you check, in order?

**Answer.** First, the requested and the served model name in your logs, if you log them (and start logging them if you do not: the `model` field of the response). Second, whether the name is a dated snapshot; if not, it is an alias and the provider may have repointed it. Third, run your fixture suite against the dated snapshots that the model page lists and find the one that passes; pin it, ship, and then plan the move to the new default behind an evaluation. A pass is: the suite fails against the alias, passes against the pinned snapshot, and the log shows the served name changed on a date.
</details>

<details>
<summary><b>Checkpoint 2: A model id in production has a shutdown date next month.</b></summary>

**Situation.** The deprecations page lists a model your service uses, with a shutdown date 19 days away and a recommended replacement.

**Question.** What is the plan and what is the trap?

**Answer.** Do not switch on the date: run your evaluation against the recommended replacement and one other candidate, compare pass rate, latency and cost per solved task with the baseline (the page asks for exactly that), change the id in the one configuration place, and canary it. The trap is to treat the page's minimum notice as your schedule, and a second trap is to read a `model_not_found` error as proof of retirement: the page cautions that it alone does not confirm it, so check availability and permissions too. A pass is a CI gate (Section 5) that has been warning for weeks, a recorded evaluation, and a change that was reviewed before the date.
</details>

<details>
<summary><b>Checkpoint 3: The cheaper model made the monthly bill larger.</b></summary>

**Situation.** The team moved a task to a model that costs a tenth per token. The invoice for calls fell, but total operating cost rose.

**Question.** Where do you look?

**Answer.** At the failures: the pass rate on your own fixtures, the number of retries, and the time people spend fixing or reviewing answers. Compute cost per solved task as in Section 3 with measured numbers, find the break-even fix cost, and see which side of it you are on. A pass is a table with the four measured inputs (tokens per call, price, pass rate, cost of a failure) and a decision that follows from it, rather than from the price list.
</details>

---

## Key takeaways

- **What does a model name tell you?** Family and generation, often a size or purpose word, sometimes a date; no standard grammar. Of 93 names in the SDK's list, 30 ended in an ISO date, 11 in an older date style, 6 in `-latest`.
- **Which kind of name is safe to depend on?** A dated snapshot, because the provider says snapshots lock in a version so that behaviour stays consistent. A name without a date can be repointed.
- **Is pinning enough?** No: the provider also says different snapshots of one family can give different results and the same model can differ between runs, so keep your own evaluation and rerun it on every change.
- **How do names end?** Active, deprecated (with a notice date and a shutdown date), then shut down. The row for your id on the deprecations page is the source; in the lesson, two ids of an old registry were 19 days from shutdown and one was already shut down.
- **Where do you read the date by machine?** The models endpoint has an optional `shutdown_date` string per model, null when none is announced; parse it defensively and make a CI gate fail on it.
- **Does a missing model mean it is retired?** Not by itself: the page cautions that a `model_not_found` error alone does not confirm retirement, so check availability and project access first.
- **How do you compare two models?** On cost per solved task, with your own pass rate, tokens and cost of a failure. In the constructed example a model ten times cheaper per call cost 5.3 times more per task once failures were fixed by hand.
- **How do you notice an alias moving?** Log the requested and the served model name and run a small suite on a schedule; in the lesson's stand-in the alias went from five of five to zero of five while the pinned name stayed at five.

## Glossary: terms in one line

- **alias**: a model name that the provider can point at a different underlying snapshot.
- **snapshot**: a fixed version of a model, usually named with a date, whose behaviour is meant to stay consistent.
- **pinning**: using a dated snapshot id in your configuration so that the model does not change under you.
- **family**: a group of related models that share a stem such as `gpt-4o` or `o3`.
- **deprecation**: the announcement that a model will be shut down on a date.
- **shutdown date**: the date after which a model no longer accepts standard API requests.
- **replacement**: the model the provider recommends instead of a deprecated one.
- **regression suite**: a small set of fixed tasks with checks that you rerun on every change of model or prompt.
- **cost per solved task**: the total cost of calls, retries and fixes divided by the number of tasks that ended up correct.
- **served model**: the model name the response says produced it, which can differ from the name you asked for.

---

## Further Reading & Sources

Opened on 2026-12-26 for this lesson unless noted.

- [OpenAI models page](https://developers.openai.com/api/docs/models) - the flagship and specialised groups, model ids and display names (no aliases or snapshots described on this page).
- [OpenAI model page for o1](https://developers.openai.com/api/docs/models/o1) - the structure of a model page: details, endpoints, features, snapshots, rate limits, and the sentence "Snapshots let you lock in a specific version of the model so that performance and behavior remain consistent."
- [OpenAI deprecations](https://developers.openai.com/api/docs/deprecations) - lifecycle states, upcoming and past tables, notice rules, the caution about `model_not_found`, and the rows used in Section 4.2.
- [OpenAI API reference: list models](https://developers.openai.com/api/reference/resources/models/methods/list) - the response and the `Model` fields, including `shutdown_date`.
- [OpenAI guide: model selection](https://developers.openai.com/api/docs/guides/model-selection) - treat the guidance as a starting point, compare on your own inputs, revisit settings when a new model arrives.
- [OpenAI guide: text generation](https://developers.openai.com/api/docs/guides/text) - pinning to snapshots, differing results between snapshots, tests and evaluation suites.
- [OpenAI guide: evaluation best practices](https://developers.openai.com/api/docs/guides/evaluation-best-practices) - nondeterminism, rerunning the same evals before and after a change.
- The `openai` 3.76.1 Python package: `types/shared/chat_model.py` (the name list and the notes on deprecated values), `types/model.py` (the `Model` fields), `types/chat/chat_completion.py` (the `model` field), read from the installed package.

---

## Next

Continue to **[05-reasoning-models-and-test-time-compute](../05-reasoning-models-and-test-time-compute/README.md)** to see what a reasoning model does differently, what its hidden tokens cost, and when the extra compute is worth paying for.
