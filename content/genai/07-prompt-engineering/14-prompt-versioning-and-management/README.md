# Prompt Versioning and Management

> **Difficulty**: Intermediate | **Estimated Time**: 75m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Prompt Management:**
> **A prompt is not a string. It is a template plus the model it runs on, the decoding parameters, and the format the code expects back, and any of them can change the output.** Version the whole bundle, identify it by a hash of its canonical bytes, never edit a released bundle in place, move traffic by changing a pointer rather than the content, and write the bundle's digest on every inference record so that "what produced this?" and "go back to the last good one" are lookups, not archaeology.

---

After this lesson you can list what belongs in a prompt bundle, compute its content hash so that key order and spelling do not matter, show that a hash of the template text alone misses 5 of 8 real edits, decide whether an edit is a MAJOR, MINOR or PATCH change to the contract with the application, route a fixed share of sessions to a candidate so that a session never flips between versions (0 of 20,000 sessions mixed against 40.5% with a coin flip per turn), say how many canary requests an alarm needs before a 1% failure rate is noticed (913), roll back with git, and read an inference log that ties every output to the exact bundle that made it. The model runs use Qwen2.5-0.5B-Instruct on this machine and the git runs use a throwaway repository.

## 1. The question this lesson answers

Last Tuesday the summaries were fine. Today some are twice as long and a parser downstream throws errors. What changed: the wording, a token limit, the model, a variable name? Which version produced the bad output? How do you go back, how fast, and how do you make sure the next change is tried on a few users before all of them? Prompt management is the set of habits that make those questions answerable in a minute.

---

## 2. Visual Mental Models: The Bundle and the Release

### What a prompt version is

```mermaid
flowchart TD
    T["Template text and variables"] --> B["Bundle"]
    M["Model id and revision"] --> B
    P["Decoding parameters"] --> B
    S["Input and output schemas"] --> B
    B -- "canonical JSON, then SHA-256" --> H["Digest: the version's identity"]
```

Change any box and the digest changes. That is the point: the template alone does not determine behaviour. A larger `max_new_tokens`, a different sampling temperature, a model that was updated underneath an alias, or an output field the code no longer parses can all alter what users see while the template is byte-for-byte the same.

### How a change reaches users

```mermaid
flowchart TD
    G["Git: review, tests, evaluation gate"] --> R["Registry: immutable bundles by digest"]
    R --> A["Alias moves: canary share, then all"]
    A --> L["Every inference log line carries the digest"]
    L -- "alarm on parse errors" --> A
```

The registry stores bundles and never edits them. What moves is an **alias** (a name like `production`) that points at a digest. Promotion moves the pointer for a small share of sessions first; rollback moves it back. Because the old bundle is still there, unchanged, rollback is as fast as the pointer write, and the log tells you which sessions saw which bundle.

---

## 3. Worked Example: How Long Until a 1% Failure Shows Up?

> [!NOTE]
> **A constructed scenario, not a real incident.** The traffic is made up. The arithmetic is exact: it is the binomial distribution.

**Setup.** A service handles 2,000 requests an hour. A new bundle goes to 5% of sessions, 100 requests an hour. The alarm rule is: roll back when 5 canary requests fail to parse. The new bundle has a real defect that makes 1% of its outputs unparseable.

**The numbers.** To be 95% sure that at least 5 failures have been seen, the canary needs 913 requests, which is 9.1 hours at 5% of traffic. At 25% of traffic it is 1.8 hours. For a 5% failure rate the figure is 181 requests (1.8 hours at the 5% canary), for 20% it is 44 requests (0.4 hours) and for 50% it is 16 (0.2 hours). The chance that a 1% defect stays completely silent through the first hour at 5% canary (it needs 5 failures in 100 requests to alarm) is 99.7%.

**What goes wrong.** The team believes that "we canaried it" means "we would have caught it". A rare defect is invisible at small canary shares, and the share cannot be raised without exposing more users. **The fix is to match the check to the failure:** a deterministic validator on every output (the code checks of Lesson 15) catches a parse failure per request, not per statistically large sample; offline evaluation on a fixed set catches the quality drop before any traffic; and the canary is the last line, sized for the failure rate you cannot afford to miss. Program 4 prints the table.

---

## 4. Runnable Python Example: Digests, Contracts, Routing, Alarms

Four standard-library programs, so the Run button works. Outputs are pasted from runs.

### Program 1: the bundle digest

The program writes a canonical form (sorted keys, no spaces, UTF-8, no ASCII escapes), hashes it, and compares eight edits, including a hash of the template text alone as a baseline.

```python
import hashlib, json

def canonical(bundle):
    """One byte string per meaning: sorted keys, no spaces, UTF-8, no ASCII escaping."""
    return json.dumps(bundle, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode("utf-8")

def digest(bundle):
    return "sha256:" + hashlib.sha256(canonical(bundle)).hexdigest()

bundle = {
    "name": "review-summary",
    "semver": "1.0.0",
    "template": "Summarize this review in one short sentence:\n\n{review}",
    "system": "You summarize customer reviews.",
    "model": {"id": "Qwen/Qwen2.5-0.5B-Instruct", "revision": "7ae557604adf67be50417f59c2c2f167def9a775"},
    "params": {"temperature": 0.0, "max_new_tokens": 40},
    "input_schema": {"review": "string"},
    "output_schema": {"type": "string", "max_words": 30},
}
print("canonical form is", len(canonical(bundle)), "bytes")
base = digest(bundle)
print("base digest:", base)

def template_only(b):
    return hashlib.sha256(b["template"].encode("utf-8")).hexdigest()

EDITS = [
    ("same keys, other order",   lambda b: b.update(dict(reversed(list(b.items()))))),
    ("temperature 0.0 -> 0.3",   lambda b: b["params"].update(temperature=0.3)),
    ("max_new_tokens 40 -> 80",  lambda b: b["params"].update(max_new_tokens=80)),
    ("template: trailing space", lambda b: b.update(template=b["template"] + " ")),
    ("template: drop 'short'",   lambda b: b.update(template=b["template"].replace("short ", ""))),
    ("model revision changed",   lambda b: b["model"].update(revision="0" * 40)),
    ("output max_words 30 -> 25", lambda b: b["output_schema"].update(max_words=25)),
    ("semver 1.0.0 -> 1.0.1",    lambda b: b.update(semver="1.0.1")),
]
print(f"\n{'edit':<28}{'bundle hash':>13}{'template-only hash':>20}")
missed = 0
for label, change in EDITS:
    b = json.loads(json.dumps(bundle)); change(b)
    full = "changed" if digest(b) != base else "same"
    tmpl = "changed" if template_only(b) != template_only(bundle) else "same"
    missed += full == "changed" and tmpl == "same"
    print(f"{label:<28}{full:>13}{tmpl:>20}")
print(f"\nedits that change the bundle but are invisible to a hash of the template alone: {missed} of {len(EDITS)}")
```
```text
canonical form is 386 bytes
base digest: sha256:a3307ec687ef7ef38aa07a86f2ce8496b06e9b3a612c876c292862225d8ebe19

edit                          bundle hash  template-only hash
same keys, other order               same                same
temperature 0.0 -> 0.3            changed                same
max_new_tokens 40 -> 80           changed                same
template: trailing space          changed             changed
template: drop 'short'            changed             changed
model revision changed            changed                same
output max_words 30 -> 25         changed                same
semver 1.0.0 -> 1.0.1             changed                same

edits that change the bundle but are invisible to a hash of the template alone: 5 of 8
```

Key order changes nothing, which is what canonicalisation is for. Every semantic edit changes the digest. The last column is the cautionary one: a hash of the template alone sees only the two edits that touch the text, and misses 5 of the 8 (temperature, token limit, model revision, output schema, version label). A registry that stores prompts by their text and keeps the parameters in a separate settings file will report "the prompt did not change" on a day that behaviour did. The model revision shown is the real one of the cached Qwen weights on this machine.

### Program 2: does the new bundle fit the running code, and what version bump is honest?

The application declares the variables it supplies and the output fields it parses, and a deployment only accepts bundles of its MAJOR version. A second function proposes the smallest honest bump from the difference between two bundles.

```python
import re

def variables(template):
    return set(re.findall(r"\{(\w+)\}", template))

# What the application code supplies and parses (the contract the code was written against)
APP = {"supplies": {"review"}, "parses": {"sentiment", "summary"}, "major": 1}

def check(bundle):
    """Return a list of problems that would break the running application. Empty list = compatible."""
    problems = []
    need = variables(bundle["template"])
    if need - APP["supplies"]:
        problems.append(f"template needs {sorted(need - APP['supplies'])} but the code never supplies it")
    if APP["parses"] - set(bundle["output_fields"]):
        problems.append(f"output no longer has {sorted(APP['parses'] - set(bundle['output_fields']))}, which the code parses")
    if int(bundle["semver"].split(".")[0]) != APP["major"]:
        problems.append(f"MAJOR {bundle['semver'].split('.')[0]} but this deployment runs MAJOR {APP['major']}")
    return problems

def bump(old, new):
    """The smallest SemVer step that is honest about the CONTRACT (not about behaviour)."""
    if variables(new["template"]) - variables(old["template"]) or set(old["output_fields"]) - set(new["output_fields"]):
        return "MAJOR"
    if set(new["output_fields"]) - set(old["output_fields"]):
        return "MINOR"
    return "PATCH"

v1 = {"semver": "1.0.0", "template": "Summarize and rate:\n{review}", "output_fields": ["sentiment", "summary"]}
candidates = {
    "reword the instruction":        {**v1, "template": "Rate the review, then summarize it:\n{review}"},
    "add an optional 'topics' field": {**v1, "output_fields": ["sentiment", "summary", "topics"]},
    "new variable {customer_tier}":   {**v1, "template": "Tier {customer_tier}. Summarize and rate:\n{review}"},
    "drop the 'sentiment' field":     {**v1, "output_fields": ["summary"]},
}
print(f"{'edit':<34}{'bump':>7}   deploy check against the running code")
for label, c in candidates.items():
    step = bump(v1, c)
    new_major = int(v1["semver"].split(".")[0]) + (step == "MAJOR")
    c = {**c, "semver": f"{new_major}.0.0" if step == "MAJOR" else v1["semver"]}   # what an honest author would label it
    problems = check(c)
    print(f"{label:<34}{step:>7}   {'OK' if not problems else '; '.join(problems)}")
```
```text
edit                                 bump   deploy check against the running code
reword the instruction              PATCH   OK
add an optional 'topics' field      MINOR   OK
new variable {customer_tier}        MAJOR   template needs ['customer_tier'] but the code never supplies it; MAJOR 2 but this deployment runs MAJOR 1
drop the 'sentiment' field          MAJOR   output no longer has ['sentiment'], which the code parses; MAJOR 2 but this deployment runs MAJOR 1
```

Rewording the instruction is PATCH, an extra optional output field is MINOR, and a new template variable or a dropped output field is MAJOR, which the running MAJOR 1 deployment refuses, as it should. **SemVer here describes the contract with the code, not the behaviour:** a PATCH reword can still change what the model says, which is why behaviour is tested by evaluation (Lesson 15) and not by the version number. The full rule in the SemVer specification is MAJOR for incompatible changes, MINOR for backward-compatible additions and PATCH for backward-compatible fixes.

### Program 3: canary routing that does not flicker

Sessions are bucketed by a hash, `bucket = SHA-256(salt:session_id) mod 100`, and routed to the candidate when the bucket is below the canary percentage.

```python
import hashlib, random

def bucket(session_id, salt="review-summary@2.0.0"):
    """0..99, the same for the same session and salt, spread evenly across sessions."""
    h = hashlib.sha256(f"{salt}:{session_id}".encode()).digest()
    return int.from_bytes(h[:4], "big") % 100

def route(session_id, canary_pct):
    return "green (candidate)" if bucket(session_id) < canary_pct else "blue (current)"

sessions = [f"user-{i}" for i in range(100_000)]
print("share of 100,000 sessions that land on the candidate")
for pct in (1, 5, 25, 50):
    share = sum(bucket(s) < pct for s in sessions) / len(sessions)
    print(f"  canary_pct={pct:>2}  ->  {share:.3%}")

# Property 1: widening the canary never moves a session back to blue
at5 = {s for s in sessions if bucket(s) < 5}; at25 = {s for s in sessions if bucket(s) < 25}
print(f"\nsessions on green at 5% also on green at 25%: {len(at5 & at25)} of {len(at5)}")

# Property 2: stickiness. Ten turns per session, 5% canary: how many sessions see BOTH versions?
rng = random.Random(0)
sample = sessions[:20_000]
mixed_hash = sum(len({route(s, 5) for _ in range(10)}) == 2 for s in sample)
mixed_coin = sum(len({("g" if rng.random() < 0.05 else "b") for _ in range(10)}) == 2 for s in sample)
print(f"sessions that see both prompts in 10 turns, hash routing:        {mixed_hash} of {len(sample):,}")
print(f"sessions that see both prompts in 10 turns, coin flip per turn:  {mixed_coin} of {len(sample):,} ({mixed_coin / len(sample):.1%})")

# Property 3: a different salt reshuffles who is in the canary, so one unlucky group is not always the guinea pig
other = {s for s in sessions if bucket(s, "review-summary@2.1.0") < 5}
print(f"overlap of the 5% groups under two salts: {len(at5 & other)} of {len(at5)} (independent groups would overlap about {len(at5) * 0.05:.0f})")
```
```text
share of 100,000 sessions that land on the candidate
  canary_pct= 1  ->  0.989%
  canary_pct= 5  ->  4.951%
  canary_pct=25  ->  24.911%
  canary_pct=50  ->  49.753%

sessions on green at 5% also on green at 25%: 4951 of 4951
sessions that see both prompts in 10 turns, hash routing:        0 of 20,000
sessions that see both prompts in 10 turns, coin flip per turn:  8092 of 20,000 (40.5%)
overlap of the 5% groups under two salts: 259 of 4951 (independent groups would overlap about 248)
```

Across 100,000 sessions the shares are 0.989%, 4.951%, 24.911% and 49.753% for settings of 1, 5, 25 and 50, close to the targets and not exactly on them (a hash is a pseudo-random draw, not a quota). **Widening is monotone:** all 4,951 sessions that were in the 5% group are still in the 25% group, so nobody is moved back to the old version while the canary grows. **Sessions are sticky:** over ten turns with a 5% canary, 0 of 20,000 sessions saw both versions with hash routing, against 8,092 of 20,000 (40.5%) with an independent coin flip per turn, which is $1 - 0.95^{10} - 0.05^{10}$. A user whose assistant changes personality between two messages is a bug report. Changing the salt reshuffles who is in the canary: the overlap of the two 5% groups was 259 of 4,951, about what independent groups would give (248).

### Program 4: how long until the alarm fires

```python
from math import comb

def p_alarm(n, q, k):
    """Chance that at least k of n canary requests fail when each fails with probability q."""
    return 1 - sum(comb(n, i) * q**i * (1 - q) ** (n - i) for i in range(k))

def requests_needed(q, k, confidence=0.95):
    n = k
    while p_alarm(n, q, k) < confidence:
        n += 1
    return n

TRAFFIC, CANARY = 2000, 0.05      # constructed: 2,000 requests an hour, 5% of them on the candidate
per_hour = TRAFFIC * CANARY
print(f"canary traffic: {per_hour:.0f} requests an hour. Alarm rule: roll back at 5 parse failures.")
print(f"{'true failure rate':>18}{'requests for 95% alarm':>24}{'hours at 5% canary':>20}{'hours at 25% canary':>21}")
for q in (0.50, 0.20, 0.05, 0.01):
    n = requests_needed(q, 5)
    print(f"{q:>18.0%}{n:>24}{n / per_hour:>20.1f}{n / (TRAFFIC * 0.25):>21.1f}")
print(f"\nchance a 1% failure rate stays silent for a whole hour at 5% canary: {1 - p_alarm(int(per_hour), 0.01, 5):.1%}")
```
```text
canary traffic: 100 requests an hour. Alarm rule: roll back at 5 parse failures.
 true failure rate  requests for 95% alarm  hours at 5% canary  hours at 25% canary
               50%                      16                 0.2                  0.0
               20%                      44                 0.4                  0.1
                5%                     181                 1.8                  0.4
                1%                     913                 9.1                  1.8

chance a 1% failure rate stays silent for a whole hour at 5% canary: 99.7%
```

The numbers of the worked example. The second column is the exact binomial tail: the smallest number of canary requests for which 5 or more failures are seen with probability at least 95%. A 50% failure rate is noticed after 16 requests, a 1% rate after 913.

---

## 5. Practical CLI Workflows: Git as the Registry, a Real Inference Log

These ran on this machine on 2026-12-26 with Python 3.13, git, `torch` 2.16.0 (CPU) and `transformers` 5.27.1.

### Step 1: a prompt in git, an edit, a diff, a blame

A throwaway repository (`prompts-repo`) with one bundle file, two commits with fixed dates so the hashes repeat, and two tags. The second commit is a plausible "small" edit: friendlier wording and a longer token budget.

```bash
set -e
export GIT_AUTHOR_NAME=dev GIT_AUTHOR_EMAIL=dev@example.com GIT_COMMITTER_NAME=dev GIT_COMMITTER_EMAIL=dev@example.com
export GIT_AUTHOR_DATE="2026-12-01T10:00:00" GIT_COMMITTER_DATE="2026-12-01T10:00:00"
rm -rf prompts-repo && mkdir prompts-repo && cd prompts-repo && git init -q -b main && git config core.autocrlf false

cat > review-summary.json <<'JSON'
{
  "semver": "1.0.0",
  "template": "Summarize this review in one short sentence:\n\n{review}",
  "model": "Qwen/Qwen2.5-0.5B-Instruct",
  "params": {"temperature": 0.0, "max_new_tokens": 40}
}
JSON
git add review-summary.json && git commit -q -m "review-summary 1.0.0" && git tag v1.0.0
echo "v1.0.0 file digest: sha256:$(sha256sum review-summary.json | cut -c1-16)..."

# an edit that looks harmless: friendlier wording and a longer answer budget
sed -i 's/Summarize this review in one short sentence/Please summarize this review warmly in one sentence/; s/"max_new_tokens": 40/"max_new_tokens": 80/; s/"1.0.0"/"1.0.1"/' review-summary.json
export GIT_AUTHOR_DATE="2026-12-02T10:00:00" GIT_COMMITTER_DATE="2026-12-02T10:00:00"
git commit -q -am "review-summary 1.0.1: friendlier wording" && git tag v1.0.1

echo; echo "--- git log"; git log --oneline --decorate
echo; echo "--- what changed between the two tags"; git diff v1.0.0 v1.0.1 --stat | tail -1
git diff v1.0.0 v1.0.1 -U0 | grep '^[+-] '
echo; echo "--- roll back by pointing at the old tag (no rebuild, the old bytes are still there)"
git show v1.0.0:review-summary.json | python -c "import json,sys; d=json.load(sys.stdin); print(d['semver'], d['params'])"
echo; echo "--- who changed the line that sets max_new_tokens, and when"
n=$(grep -n max_new_tokens review-summary.json | cut -d: -f1)
git blame -L $n,$n --date=short review-summary.json | cut -c1-70
```
```text
v1.0.0 file digest: sha256:6a3bf27433e863e8...

--- git log
d38045d (HEAD -> main, tag: v1.0.1) review-summary 1.0.1: friendlier wording
2da1136 (tag: v1.0.0) review-summary 1.0.0

--- what changed between the two tags
 1 file changed, 3 insertions(+), 3 deletions(-)
-  "semver": "1.0.0",
-  "template": "Summarize this review in one short sentence:\n\n{review}",
+  "semver": "1.0.1",
+  "template": "Please summarize this review warmly in one sentence:\n\n{review}",
-  "params": {"temperature": 0.0, "max_new_tokens": 40}
+  "params": {"temperature": 0.0, "max_new_tokens": 80}

--- roll back by pointing at the old tag (no rebuild, the old bytes are still there)
1.0.0 {'temperature': 0.0, 'max_new_tokens': 40}

--- who changed the line that sets max_new_tokens, and when
d38045d9 (dev 2026-12-02 5)   "params": {"temperature": 0.0, "max_new_
```

The diff is the review artefact. It shows three lines changed in one commit: the wording, the version label and `max_new_tokens` from 40 to 80. A reviewer who only reads prose would approve the wording and miss the budget; the bundle digest changes either way, and `git blame` answers who changed the line that sets the budget and when. Tags are the aliases of this registry: `v1.0.0` still resolves to the same bytes.

### Step 2: roll back, and check you got the same bytes

```bash
set -e
cd prompts-repo
export GIT_AUTHOR_NAME=dev GIT_AUTHOR_EMAIL=dev@example.com GIT_COMMITTER_NAME=dev GIT_COMMITTER_EMAIL=dev@example.com
export GIT_AUTHOR_DATE="2026-12-03T10:00:00" GIT_COMMITTER_DATE="2026-12-03T10:00:00"
echo "digest of v1.0.0 as first released : $(git show v1.0.0:review-summary.json | sha256sum | cut -c1-16)"
git revert --no-edit -n HEAD >/dev/null && git commit -q -m "review-summary: roll back 1.0.1" && git tag v1.0.2
echo "digest of the file after the revert: $(sha256sum review-summary.json | cut -c1-16)"
echo; git log --oneline --decorate
echo; echo "prompt text now live:"; python -c "import json; print(json.load(open('review-summary.json'))['template'].splitlines()[0])"
echo "semver field now:"; python -c "import json; print(json.load(open('review-summary.json'))['semver'])"
```
```text
digest of v1.0.0 as first released : 6a3bf27433e863e8
digest of the file after the revert: 6a3bf27433e863e8

70baa59 (HEAD -> main, tag: v1.0.2) review-summary: roll back 1.0.1
d38045d (tag: v1.0.1) review-summary 1.0.1: friendlier wording
2da1136 (tag: v1.0.0) review-summary 1.0.0

prompt text now live:
Summarize this review in one short sentence:
semver field now:
1.0.0
```

The file after the revert has exactly the digest of the file as first released (`6a3bf27433e863e8` both times), so rollback restored the old bundle, not an approximation of it. Note what the revert also did: it put the version label back to `1.0.0`, so now `v1.0.0` and `v1.0.2` point at identical contents. Whether that is acceptable is a policy decision. The alternative, used by registries with aliases, is not to commit a revert at all and move the `production` alias back to the old digest, which keeps history append-only.

### Step 3: the model is part of the version

The weights used in these lessons are cached with the revision they were downloaded at. The revision is a git commit hash on the Hugging Face hub and it goes into the bundle.

```bash
cd ~/.cache/huggingface/hub/models--Qwen--Qwen2.5-0.5B-Instruct
echo "refs/main        : $(cat refs/main)"
echo "snapshot folders : $(ls snapshots)"
echo "files in it      :"; ls snapshots/* | head -8
python -c "import json,glob; c=json.load(open(glob.glob('snapshots/*/config.json')[0])); print('config.json      :', c['model_type'], c['num_hidden_layers'], 'layers, hidden', c['hidden_size'])"
```
```text
refs/main        : 7ae557604adf67be50417f59c2c2f167def9a775
snapshot folders : 7ae557604adf67be50417f59c2c2f167def9a775
files in it      :
config.json
generation_config.json
merges.txt
model.safetensors
tokenizer.json
tokenizer_config.json
vocab.json
config.json      : qwen2 24 layers, hidden 896
```

### Step 4: an inference log that names the bundle

The program builds three bundles from the same Qwen weights: V1 (the template of Step 1), V2 (the reworded template with a larger token budget), and V1 with the token budget cut to 8. It runs each on 12 constructed reviews, writes one JSON line per inference with the bundle digest, and then queries the log. V1 is run twice to test reproducibility.

```python
import hashlib, json, time, torch, transformers
from transformers import AutoTokenizer, AutoModelForCausalLM

MODEL = "Qwen/Qwen2.5-0.5B-Instruct"
torch.set_num_threads(8)
tok = AutoTokenizer.from_pretrained(MODEL)
model = AutoModelForCausalLM.from_pretrained(MODEL, dtype=torch.float32).eval()
from huggingface_hub import hf_hub_download
import pathlib
REVISION = pathlib.Path(hf_hub_download(MODEL, 'config.json')).parent.name     # the cache folder is named by the commit
print("torch", torch.__version__, "| transformers", transformers.__version__, "| revision", REVISION[:12])

def digest(b): return "sha256:" + hashlib.sha256(json.dumps(b, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode()).hexdigest()
def bundle(semver, template, max_new):
    return {"name": "review-summary", "semver": semver, "template": template, "system": "You summarize customer reviews.",
            "model": {"id": MODEL, "revision": REVISION}, "params": {"max_new_tokens": max_new, "do_sample": False}}
V1 = bundle("1.0.0", "Summarize this review in one short sentence:\n\n{review}", 40)
V2 = bundle("1.0.1", "Please summarize this review warmly in one sentence:\n\n{review}", 80)
V1_SHORT = bundle("1.0.0", V1["template"], 8)          # same template, one config value changed

REVIEWS = ["The blender arrived on time and works well, though it is louder than I expected.",
    "These running shoes fit true to size, but the laces came loose twice on my first run.",
    "The hotel room was clean and quiet, and the staff helped us find a late dinner.",
    "My phone case cracked after one week, and the seller took ten days to answer.",
    "The novel starts slowly but the last third is hard to put down.",
    "The headphones sound great, and the battery lasted a full week of commuting.",
    "The desk is sturdy and easy to assemble, but one of the screws was missing.",
    "Delivery was two days late, though the pasta itself was fresh and tasty.",
    "The app is simple to use, but it logs me out every few hours.",
    "The tent kept us dry in a night of heavy rain and packs down small.",
    "The coffee grinder is quick, but the grounds are uneven and it jams on oily beans.",
    "The online course explains the ideas well, but the exercises are too easy."]

def run(b, review):
    msgs = [{"role": "system", "content": b["system"]}, {"role": "user", "content": b["template"].format(review=review)}]
    ids = tok(tok.apply_chat_template(msgs, tokenize=False, add_generation_prompt=True), return_tensors="pt", add_special_tokens=False)
    with torch.no_grad():
        out = model.generate(**ids, max_new_tokens=b["params"]["max_new_tokens"], do_sample=False, pad_token_id=tok.eos_token_id)
    return tok.decode(out[0, ids["input_ids"].shape[1]:], skip_special_tokens=True).strip()

# One JSON line per inference "span": which exact bundle produced which output
with open("spans.jsonl", "w", encoding="utf-8") as f:
    for b in (V1, V2, V1_SHORT, V1):                    # V1 twice: the second pass is the reproducibility check
        d = digest(b)
        for i, r in enumerate(REVIEWS):
            f.write(json.dumps({"bundle": d, "semver": b["semver"], "max_new": b["params"]["max_new_tokens"], "case": i, "output": run(b, r)}) + "\n")
spans = [json.loads(l) for l in open("spans.jsonl", encoding="utf-8")]
print(len(spans), "spans written;", len({s["bundle"] for s in spans}), "distinct bundle digests among 4 passes (V1 appears twice)")
for name, b in (("V1 1.0.0", V1), ("V2 1.0.1", V2), ("V1 with max_new_tokens=8", V1_SHORT)):
    print(f"  {name:<26}{digest(b)[:23]}")

def outs(b): return [s["output"] for s in spans if s["bundle"] == digest(b)][:12]
a, a2 = outs(V1), [s["output"] for s in spans[36:48]]
print(f"\nV1 run twice, identical outputs: {sum(x == y for x, y in zip(a, a2))} of 12")
words = lambda xs: sum(len(x.split()) for x in xs) / len(xs)
def ok(x): return len(x.split()) <= 25 and x.endswith(".")
print(f"{'':<26}{'mean words':>11}{'one sentence <= 25 words, ends in a full stop':>47}")
for name, b in (("V1 1.0.0", V1), ("V2 1.0.1", V2), ("V1 with max_new_tokens=8", V1_SHORT)):
    o = outs(b); print(f"{name:<26}{words(o):>11.1f}{sum(map(ok, o)):>47}/12")
print("\nsame review (case 3), three bundles:")
for name, b in (("V1", V1), ("V2", V2), ("V1, 8 tokens", V1_SHORT)): print(f"  {name:<13}{outs(b)[3]!r}")

# The log is the answer to "which bundle produced the bad outputs?": group the failing spans by digest.
print("\nfailing spans (more than 25 words or no full stop), by bundle digest:")
from collections import defaultdict
bad = defaultdict(list)
for s in spans[:36]:                                    # the three distinct bundles, first passes only
    if not ok(s["output"]): bad[s["bundle"][:23]].append(s["case"])
for d, cases in bad.items(): print(f"  {d}  {len(cases):>2} spans  cases {cases}")
```
```text
torch 2.16.0+cpu | transformers 5.27.1 | revision 7ae557604adf
48 spans written; 3 distinct bundle digests among 4 passes (V1 appears twice)
  V1 1.0.0                  sha256:f526f2982bcc4b3e
  V2 1.0.1                  sha256:b3d7df6df56ded11
  V1 with max_new_tokens=8  sha256:e6516767c4d966a1

V1 run twice, identical outputs: 12 of 12
                           mean words  one sentence <= 25 words, ends in a full stop
V1 1.0.0                         12.6                                             11/12
V2 1.0.1                         14.2                                              9/12
V1 with max_new_tokens=8          7.2                                              0/12

same review (case 3), three bundles:
  V1           'The phone case broke within a week of purchase, and the seller took 10 days to respond.'
  V2           "The seller's response was slow and frustrating."
  V1, 8 tokens 'The phone case broke within a week of'

failing spans (more than 25 words or no full stop), by bundle digest:
  sha256:f526f2982bcc4b3e   1 spans  cases [5]
  sha256:b3d7df6df56ded11   3 spans  cases [4, 6, 9]
  sha256:e6516767c4d966a1  12 spans  cases [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
```

Read it from the top. The model revision is the commit of the cached weights, `7ae557604adf`, the same one Step 3 printed, and it is inside every digest. The three bundles have three digests and the 48 spans (12 cases, four passes) carry them. **V1 run twice gave identical text on 12 of 12 cases**, which is what greedy decoding on one machine promises and says nothing about another machine. The table is the reason to log the digest. V1 passes a simple output check (at most 25 words and a full stop at the end) on 11 of 12, V2 on 9 of 12, and V1 with the token budget cut to 8 on none of 12, because a reply cut at 8 tokens stops in the middle of a sentence. The last block is the query the log exists for: group the failing spans by digest, and the question "which bundle made the bad outputs?" has an answer in a few lines (12 spans for the 8-token bundle, 3 for V2, 1 for V1).

Three cautions go with these numbers. First, the check is crude: the failures of V1 and V2 are all about the end of the reply (a final `!`, or a closing quotation mark), not about its length, and a parser that wants a full stop is a plausible downstream parser but not a universal one. Second, mean length hardly moved (12.6 words for V1, 14.2 for V2): a larger `max_new_tokens` is a ceiling, not a target, so "outputs got longer" can come from the wording and not from the budget, and the digest cannot tell you which edit did it, only that the bundle changed. Third, the one reply printed for case 3 shows a change a length check would never see: V2 dropped the phone case and kept only the seller's slowness. A case in the log also contains a reply that is worse than it looks: for the desk review, V2 wrote that "a few minor issues were resolved", although the review said a screw was missing. That is one reply from a 0.5-billion-parameter model, not a measurement of "warm" prompts, but it is the kind of difference only an evaluation set (Lesson 15) can count.

---

## 6. Going Deeper: What Registries Do, and What They Cannot

**Registries in practice.** Langfuse's prompt management documentation describes new versions created under the same prompt name, labels such as `production` that pick the version the application fetches, and SDKs that cache prompts client-side so that the application keeps serving the cached prompt if the service is unavailable. MLflow's Prompt Registry describes immutable versions (a version's template cannot be edited, a change is a new version), mutable aliases such as `production` that support rollbacks and A/B tests, and model configuration (model name, temperature, maximum tokens) stored with the prompt. The MLflow page adds the detail that matters for this lesson: that configuration can be updated after the version is created, unlike the template. A registry that lets the parameters change under a fixed version number recreates the problem Program 1 shows, so either hash the configuration into the identity (as the bundle does) or treat configuration changes as new versions.

**Aliases and pinned models.** Providers publish model identifiers that are either dated snapshots or aliases that move. Anthropic's model overview says that every current Claude model ID is a pinned snapshot, including the dateless IDs of the 4.6 generation onwards, and that for older models the alias is a convenience pointer that resolves to a dated ID. Whichever provider you use, record exactly which identifier the request used, check in its documentation whether it can move, and put its retirement date on your calendar: pinning protects you from silent change, and it makes a migration an event you plan, not one that happens to you.

**Git or a runtime registry.** Prompts in the application repository change with the code that parses them, are reviewed in the same pull request and need no extra service, but a wording fix waits for a deploy. A runtime registry lets product people change text in seconds and shares prompts between services, at the price of schema skew (the prompt starts to need a variable or emit a field before the code is ready) and one more dependency. A workable middle: author in git, publish immutable bundles to the registry through CI, let runtime aliases move only among bundles with the same MAJOR version as the running code (Program 2's check), and cache locally.

**Canonical form.** A digest is only as stable as its byte string. `json.dumps` defaults, spacing, key order, the spelling of numbers (`1` and `1.0`), Unicode escapes and Unicode normalisation forms all change the bytes of a bundle that means the same thing. The lab below shows each of them.

**Secrets and personal data.** A prompt file is read by many people and logged by many tools. Keep secrets and personal data out of templates and out of logs of rendered prompts, or log the digest and the variables separately with their own retention rules.

**What a digest does not give you.** Same digest, same bundle, but not necessarily the same output: sampling above temperature zero, a different inference library or hardware, or a provider-side change behind a stable identifier can change outputs. A digest identifies the *request specification*. Reproducibility of outputs needs deterministic decoding, which step 4 uses, and still holds only on the same stack.

---

## 7. Hands-On Lab: Break the Hash, Roll Back, Choose the Bump

**Goal.** By the end you will have seen which spellings change a digest, restored an old bundle from git byte-for-byte, and chosen version bumps for edits you design.

**Setup.** Standard library and git only.

### Step 1: why canonical form matters

One bundle serialised four ways, then a second construction of the same meaning compared with the first.

```python
import hashlib, json

bundle = {"template": "Résumé du texte :\n{text}", "params": {"temperature": 0.0, "top_p": 1}, "stop": ["\n\n"]}

def h(raw: bytes): return hashlib.sha256(raw).hexdigest()[:12]
ways = {
    "json.dumps defaults":                      json.dumps(bundle).encode(),
    "json.dumps, keys sorted":                  json.dumps(bundle, sort_keys=True).encode(),
    "sorted, compact separators":               json.dumps(bundle, sort_keys=True, separators=(",", ":")).encode(),
    "sorted, compact, ensure_ascii=False":      json.dumps(bundle, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode("utf-8"),
}
for name, raw in ways.items(): print(f"{name:<40}{len(raw):>4} bytes   {h(raw)}")

# Two programs that mean the same bundle but build it in different ways
b2 = {"stop": ["\n\n"], "params": {"top_p": 1.0, "temperature": 0}, "template": "Re\u0301sume\u0301 du texte :\n{text}"}
print()
canon = lambda b: json.dumps(b, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
print("same meaning, other construction (1.0 vs 1, 0 vs 0.0, e + combining accent):", h(canon(bundle)), "vs", h(canon(b2)))
import unicodedata
b2["template"] = unicodedata.normalize("NFC", b2["template"])
print("after NFC normalisation of the text only:                                  ", h(canon(bundle)), "vs", h(canon(b2)))
b2["params"] = {"top_p": 1, "temperature": 0.0}
print("after also writing the numbers one way (top_p 1, temperature 0.0):         ", h(canon(bundle)), "vs", h(canon(b2)))
```
```text
json.dumps defaults                      113 bytes   e9f771783801
json.dumps, keys sorted                  113 bytes   b48dbee52ce7
sorted, compact separators               105 bytes   e7b11920cf79
sorted, compact, ensure_ascii=False       97 bytes   83cff0e26719

same meaning, other construction (1.0 vs 1, 0 vs 0.0, e + combining accent): 83cff0e26719 vs c48ffead4eac
after NFC normalisation of the text only:                                   83cff0e26719 vs bc4199126e11
after also writing the numbers one way (top_p 1, temperature 0.0):          83cff0e26719 vs 83cff0e26719
```

Four ways of serialising the same dictionary give four digests (and 97 to 113 bytes). In the second half, the "other construction" differs from the first in three ways at once: `top_p` written 1.0 against 1 and `temperature` 0 against 0.0, and an accented letter written as a base letter plus a combining accent against one precomposed character. Normalising the text alone leaves the digests different; normalising the number spelling as well makes them equal.

### Change one thing and predict

Before you read the last two lines of the output, **predict** which of the two normalisations (the Unicode form of the text, or the number spelling) is enough on its own to make the digests equal.

<details>
<summary>Answer</summary>

Neither alone. After NFC normalisation of the text the digests still differ (`83cff0e26719` against `bc4199126e11`), because the numbers are still spelled differently, and only when the numbers are written the same way do the two bundles hash equally. Canonicalisation has to cover every difference of spelling in the bundle. A common design is to canonicalise explicitly (parse numbers into one type, normalise text to NFC) before hashing, and to test it with a pair like this one.
</details>

### Step 2: roll back

Run `git_registry.sh` and then `lab_rollback.sh` from Section 5 in an empty folder. Then undo the rollback on paper: which tag would you move, and what would the log say? Try an alias file (`production` containing a digest) in place of the revert and compare what the history looks like.

### Step 3: choose the bump

For each edit below, say which bump Program 2 would give and whether the running code (MAJOR 1) would accept it: (a) change `Summarize` to `Briefly summarize`; (b) add an optional output field `language`; (c) rename the template variable `{review}` to `{text}`; (d) change the output field `summary` to `abstract`. Write each as a bundle in `contract.py` and run it.

### Stretch

Design an alias scheme with `staging`, `canary` and `production` that guarantees an alias can only move to a bundle that passed the evaluation gate of Lesson 15 and has the running MAJOR version. Write the check as a function and the three tests that would fail if someone bypassed it. No solution is given.

### What you should have noticed

The identity of a prompt version is a property of bytes you chose to canonicalise, not of the words. Spelling differences are cheap to introduce and expensive to find. A rollback is only as good as the immutability of what you roll back to.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: Outputs got longer and a parser downstream fails.</b></summary>

**Situation.** Nobody remembers changing the model. The prompt text in the dashboard looks the same as last week.

**Question.** What do you check?

**Answer.** Look up the digest on the failing inference records and on records from last week. If they differ, diff the two bundles (Step 1's `git diff` is the model): parameters and schema count as much as text. If the digest is the same, the change is below the bundle: the model behind the identifier, the library, or the input data. Compare the recorded model revision, replay a stored input at temperature 0 against the pinned bundle (Step 4 shows what an identical replay looks like) and see whether the output matches the logged one.
</details>

<details>
<summary><b>Checkpoint 2: The provider announces a model retirement.</b></summary>

**Situation.** The model identifier in your bundle will stop working on a date six months out.

**Question.** What does the bundle process give you, and what do you still have to do?

**Answer.** You know every bundle that names the identifier (a query over the registry), and you can create candidate bundles with the new model and run them through the same evaluation gate and canary as any prompt change. You still have to evaluate: a new model can change behaviour on the same text, so the candidate must beat or match the old one on your held-out set and per slice (Lesson 15). Schedule it before the date, not on it.
</details>

<details>
<summary><b>Checkpoint 3: The canary shows no errors for two days.</b></summary>

**Situation.** A candidate bundle has served 5% of traffic for two days with no alarm and the team wants to promote it.

**Question.** Does a quiet canary prove it is safe?

**Answer.** Only against failures the alarm can see and the traffic size can reveal. Program 4: a 1% failure rate needs about 913 canary requests to reach 5 failures with 95% probability, so a low-traffic canary can miss it entirely, and a quality drop that is not a parse error never trips a parse alarm. Check the number of canary requests actually served, run the offline evaluation on the candidate's digest, and compare per-slice results before widening.
</details>

---

## Key takeaways

- **What belongs in a prompt version?** The template, the model identifier and revision, the decoding parameters and the input and output schemas, because each can change behaviour on its own.
- **How do I identify a version?** By the SHA-256 of the canonical JSON of the whole bundle: sorted keys, compact separators, UTF-8. Key order does not change it, and 7 of the 8 edits tried did (the eighth was key order).
- **Why not hash the template text only?** It misses 5 of 8 edits: temperature, token limit, model revision, output schema and version label.
- **What does SemVer mean for a prompt?** MAJOR for a change the running code cannot accept (a new variable, a dropped output field), MINOR for a backward-compatible addition, PATCH for a reword; it describes the contract, not behaviour, so it never replaces evaluation.
- **How should traffic be split?** By hashing the session id: 0 of 20,000 sessions saw both versions in ten turns, against 40.5% with a coin flip per turn, and widening from 5% to 25% kept all 4,951 sessions of the first group.
- **How big must a canary be?** To see 5 failures with 95% probability, 913 requests for a 1% failure rate, 181 for 5%, 44 for 20% and 16 for 50%; a 1% defect stays silent through an hour at 100 canary requests with 99.7% probability.
- **How do I roll back?** Move the alias to the old digest, or revert in git; a revert restored the file with the same digest as the original release, and the old bundle must never have been edited in place.
- **What goes in the log?** The digest on every inference record, so that outputs, failures and rollbacks can be tied to the exact bundle.

## Glossary: terms in one line

- **bundle**: template, model, parameters and schemas that together define one prompt version.
- **content-addressed**: identified by a hash of its content, so the same name always means the same bytes.
- **canonical JSON**: a fixed serialisation (sorted keys, compact separators, one number spelling) that gives one byte string per meaning.
- **alias**: a movable name such as `production` that points at an immutable version.
- **SemVer**: MAJOR.MINOR.PATCH numbering whose parts signal compatibility.
- **canary**: sending a small, fixed share of sessions to a candidate before everyone.
- **sticky routing**: choosing the version from a hash of the session so one session always sees the same one.
- **schema skew**: the prompt and the code that parses its output evolving out of step.
- **pinned model**: a model identifier that always means one snapshot.
- **span**: one logged inference with its inputs, outputs and the bundle digest.

---

## Further Reading & Sources

All of these were opened for this lesson (on 2026-12-26).

- [Semantic Versioning 2.0.0](https://semver.org/) - the MAJOR, MINOR and PATCH rule.
- [Langfuse: prompt management](https://langfuse.com/docs/prompt-management/get-started) - versions, labels, client-side caching.
- [MLflow Prompt Registry](https://mlflow.org/docs/latest/genai/prompt-registry/) - immutable versions, aliases and stored model configuration.
- [Models overview (Anthropic documentation)](https://platform.claude.com/docs/en/about-claude/models/overview) - pinned snapshots and aliases, retirement dates.
- Model used: [Qwen/Qwen2.5-0.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct).

---

## Next

Continue to **[15-prompt-evaluation-and-iteration](../15-prompt-evaluation-and-iteration/README.md)** to decide, with numbers, whether a new bundle deserves a canary at all.
