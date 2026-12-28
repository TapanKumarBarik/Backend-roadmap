# Reflection and Self-Correction

**Prerequisites:** [The ReAct Loop](../02-the-react-loop/README.md), [The Agent Loop: Termination and Limits](../07-the-agent-loop-termination-and-limits/README.md) and [Memory: Long-Term and Vector-Backed](../11-memory-long-term-and-vector-backed/README.md).

> **Difficulty**: Intermediate | **Estimated Time**: 80m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Agent Reflection:**
> **Let a check that cannot be argued with decide whether to revise, and use the model only to revise.** Asking a model to "double-check your answer" with nothing to check against is not free quality assurance: in the study read for this lesson, a model asked to review its own reasoning with no outside signal mostly got worse: in the rows quoted below accuracy fell, and only one row held still. A compiler, a test suite, a schema validator or a database `EXPLAIN` is an oracle: it passes or fails the same way every time. Revise only when the oracle fails, hand the model the oracle's actual message, and stop on rules you wrote down: a pass, an attempt limit, a repeated error or a budget.

---

After this lesson you can say which kinds of self-correction have been shown to work and which have not, with the numbers from the four papers that define the field. You can write the arithmetic that says when a critique pass helps (a break-even inequality), build an oracle-gated repair loop with four stopping rules, and run it on a real 0.5B-parameter model writing real Python against real tests, where you will see what the rules do and what they cost. The measured results include two surprises (the one answer a critique "broke" was a format failure, and richer feedback did not help this model), and both are reported as they came out.

No API key is used and none exists on this machine. The loop programs use **scripted stand-ins** for the model (a list of candidate programs, one per attempt) so they are deterministic. The measured sections use `Qwen/Qwen2.5-0.5B-Instruct` run locally on the CPU, which fails in ways larger models do not and the reverse.

## 1. The question this lesson answers

A model's first answer is sometimes wrong, and a second pass looks like an obvious remedy: let it look again. The question is: **when does a second look make the answer better, when does it make it worse, and how do you build a loop that gets the benefit and avoids the damage?**

The literature gives a clear split. Where there is outside evidence (a test result, a tool's output, a database error), correction works and the loop is simple. Where there is none, the model reviewing itself is unreliable, and can be a net loss. The lesson takes the papers in turn, turns the claim into an inequality you can compute, builds the loop that follows from it, and then runs the loop on a model small enough that its mistakes are plentiful.

---

## 2. Visual Mental Models

### Three ways to reflect

```mermaid
flowchart TD
    A["Self-Refine: the model drafts, critiques and revises, with no outside signal"]
    B["CRITIC: the model drafts, a tool checks, the model revises from the tool output"]
    C["Reflexion: a trial fails, the model writes a lesson, the next trial reads it"]
```

These are three different loops that share a word. *Self-Refine* (Madaan et al., 2023) uses one model in three roles and needs no extra training or tools. *CRITIC* (Gou et al., 2023) puts an external tool in the loop: a search engine, a code interpreter, a calculator. *Reflexion* (Shinn et al., 2023) runs whole trials, scores each with an evaluator, and stores a short verbal reflection in an episodic memory so the next trial starts from it; no weights change.

### The oracle-gated loop

```mermaid
flowchart TD
    G["Generate a candidate"] --> O{"Oracle: tests, parser, schema"}
    O -- pass --> C["Commit the candidate"]
    O -- fail with a message --> S{"Stop rules: attempts, repeat, budget"}
    S -- stop --> E["Escalate with the last message"]
    S -- continue --> R["Revise using the message"]
    R --> G
```

A candidate that passes is never touched again, which is the property a blind critique lacks: there is no path from a passing answer to the revision step. The failure message is the input to the revision, so its quality bounds the loop's usefulness. The stop rules are what make the loop finite. Without them it is an unbounded spend on the one input the model cannot fix.

### When a critique pass pays

```mermaid
flowchart TD
    P["Before the pass: a share of answers is right"] --> F["Pass fixes some wrong answers"]
    P --> B["Pass breaks some right answers"]
    F --> D{"fixed outweighs broken?"}
    B --> D
    D -- yes --> W["Net gain"]
    D -- no --> L["Net loss, and you paid for the call"]
```

The chart is the inequality of the next section in words. When most answers are already right, the pool that the pass can break is large and the pool it can fix is small, so a pass that changes anything at random loses. A gate that only lets wrong answers into the pass removes the left-hand branch entirely, which is what an oracle does.

---

## 3. Worked Example: What the Four Papers Measured

> [!NOTE]
> **Numbers in this section are from the papers, read on 2026-12-27, except the break-even arithmetic, which is computed here from constructed rates.** Each paper's setup differs from the others; read them as four separate measurements, not one trend.

**Without an oracle (Huang et al., ICLR 2024).** The paper separates self-correction that uses a label to decide when to stop (an "oracle label") from *intrinsic* self-correction, where the model alone decides whether to keep its answer. With oracle labels GPT-3.5 went from 75.9 to 84.3 on GSM8K and from 75.8 to 89.7 on CommonSenseQA (their Table 2). With intrinsic self-correction the same model went from 75.9 to 75.1 after one round on GSM8K and from 75.8 to 38.1 on CommonSenseQA (their Table 3), and the calls went from 1 to 3. For GPT-4 on GSM8K the figures were 95.5, then 91.5 after one round and 89.0 after two. For GPT-4 on HotpotQA one round left accuracy unchanged at 49.0 and a second round dropped it to 43.0. The authors conclude that models cannot reliably correct their reasoning without outside feedback, that performance can even degrade, and that the earlier gains came from oracle labels deciding when to stop.

**With tests (Reflexion, Shinn et al.).** On HumanEval in Python, the reported pass@1 was 91.0 with Reflexion against 80.1 for GPT-4. The oracle there is a suite of unit tests that the model itself generates (at most 6 per problem), which the paper says makes false negatives and false positives possible. On MBPP in Python the result went the other way: Reflexion got 77.1 against 80.1 for the baseline. The paper's explanation is the oracle's quality: the false-positive rate of its self-generated tests (all tests pass on a wrong solution) was 16.3% for MBPP and 1.4% for HumanEval. An oracle that can be wrong is better than none and worse than a real one. Its memory is bounded: the paper stores the last 1 to 3 reflections.

**With tools (CRITIC, Gou et al.).** The paper's ablation "CRITIC without tools" lets the model critique with no tool output, and reports that the model's own critiques contributed little: -0.03 and +2.33 F1 on the two models for question answering, and sometimes fell short of the initial output. It also reports that most benefit came in the first 2 to 3 rounds of correction, and that without reliable feedback the model alone gave inferior and inefficient returns.

**With rubrics (Self-Refine, Madaan et al.).** Across seven tasks, preference-style tasks improved a lot, for example dialogue response from 25.4% to 74.6% for GPT-4 by a preference score, and sentiment reversal from 3.8 to 36.2. Math reasoning barely moved: 92.9 to 93.1 for GPT-4, 74.8 to 75.0 for ChatGPT. The paper traces the flat math result to the model's inability to find the error: for ChatGPT the feedback said "everything looks good" for 94% of instances. It also reports that with an external signal for whether the answer is wrong, math gains were 5 points or more. For weaker models the paper found that Vicuna-13B could not reliably produce feedback in the required format and, even given oracle feedback, often repeated its output.

**The arithmetic.** Let the first answer be right with probability `a`, let a critique pass fix a wrong answer with probability `f` and break a right one with probability `b`. The change in accuracy is `(1 - a) f - a b`, which is positive only when `f > a b / (1 - a)`. At `a = 0.80` and `b = 0.14` the pass must fix more than 56% of the wrong answers just to break even, and at `a = 0.955` with `b = 0.05` the required `f` is 1.06, which is impossible: no pass can pay. That is a statement about the formula with constructed rates, not a measurement of any model. Program 1 checks it by simulation.

**Where it goes wrong, and the fix.** The first mistake is the unconditional pass: it runs on every answer, including the right ones, so it pays the cost and takes the risk everywhere. The second is a loop with an oracle and no stop rule, which spends tokens on an input the model cannot fix. Section 4 builds the gate and the four rules, and Section 5 measures both mistakes on a real model.

---

## 4. Runnable Python Example: The Arithmetic and the Loop

Both programs use only the standard library, so the Run button works. Program 2's "model" is a **scripted stand-in**, a list of candidate programs, one per attempt; the oracle is real code (it parses, runs and asserts).

### Program 1: when does a critique pass pay?

```python
# Program 1: the arithmetic of a critique pass. Standard library only.
# A critique pass changes accuracy by  delta = (1 - acc0) * p_fix - acc0 * p_break.
# p_fix = chance a wrong answer is turned right, p_break = chance a right answer is turned wrong.
import random

def delta(acc0, p_fix, p_break):
    return (1 - acc0) * p_fix - acc0 * p_break

def break_even_fix(acc0, p_break):          # smallest p_fix with delta > 0
    return acc0 / (1 - acc0) * p_break

print("break-even p_fix = acc0/(1-acc0) * p_break")
for acc0, pb in [(0.50, 0.10), (0.80, 0.10), (0.80, 0.14), (0.955, 0.05)]:
    need = break_even_fix(acc0, pb)
    print(f"  acc0={acc0:.3f} p_break={pb:.2f} -> p_fix must exceed {need:.3f}" + ("  (more than 1: it cannot break even)" if need > 1 else ""))

def simulate(n, acc0, p_fix, p_break, gate, seed):
    """gate=True: an oracle sees the answer first and the critique runs only on answers that are wrong."""
    rng = random.Random(seed); right = 0
    for _ in range(n):
        ok = rng.random() < acc0
        if ok:
            if not gate and rng.random() < p_break: ok = False     # a right answer is talked out of
        elif rng.random() < p_fix: ok = True                       # a wrong answer is repaired
        right += ok
    return right / n

print("\nMonte Carlo, 100000 answers, constructed rates (not measured on any model)")
print(f"{'setting':<34}{'formula':>9}{'simulated':>11}")
for label, acc0, pf, pb, gate in [("blind critique, acc0=0.80", 0.80, 0.25, 0.14, False),
                                  ("blind critique, acc0=0.50", 0.50, 0.25, 0.14, False),
                                  ("oracle-gated critique, acc0=0.80", 0.80, 0.25, 0.14, True)]:
    f = acc0 + (delta(acc0, pf, 0.0 if gate else pb))
    s = simulate(100_000, acc0, pf, pb, gate, seed=7)
    print(f"{label:<34}{f:>9.3f}{s:>11.3f}")
```

**Output** (a simulation with constructed rates, not a measurement of any model):

```text
break-even p_fix = acc0/(1-acc0) * p_break
  acc0=0.500 p_break=0.10 -> p_fix must exceed 0.100
  acc0=0.800 p_break=0.10 -> p_fix must exceed 0.400
  acc0=0.800 p_break=0.14 -> p_fix must exceed 0.560
  acc0=0.955 p_break=0.05 -> p_fix must exceed 1.061  (more than 1: it cannot break even)

Monte Carlo, 100000 answers, constructed rates (not measured on any model)
setting                             formula  simulated
blind critique, acc0=0.80             0.738      0.739
blind critique, acc0=0.50             0.555      0.555
oracle-gated critique, acc0=0.80      0.850      0.850
```

The first block is the inequality evaluated. The cases run from comfortable (at 50% accuracy and a 10% break rate the pass need only fix 10%) to impossible (at 95.5% accuracy, the GPT-4 figure for GSM8K in Huang et al.'s table, a 5% break rate needs `f` above 1). The second block checks the formula: 100,000 simulated answers agree with it to three decimals. It also shows the two sides of the gate. A blind critique at 80% accuracy ends at 0.739, below where it started; the same pass at 50% accuracy ends at 0.555, above. The last row gates the pass on a failed oracle (no right answer is ever re-opened) and ends at 0.850 with the same fix rate. The gate is worth more than the model's skill at critiquing.

<!-- play: genai-agent-reflect -->

### Program 2: an oracle-gated repair loop with four stopping rules

```python
# Program 2: a repair loop gated by an oracle, with three stopping rules. Standard library only.
# The "model" is a SCRIPTED STAND-IN: a list of candidate programs, one per attempt, so every run is the same.
# The oracle is real: it parses the code, runs it and checks assertions.
import ast, hashlib, re

def oracle(code):
    """Return (passed, signature, message). The signature is the error with digits removed, so line numbers do not matter."""
    try:
        tree = ast.parse(code)
    except SyntaxError as e:
        return False, f"SyntaxError:{e.msg}", f"SyntaxError: {e.msg} (line {e.lineno})"
    ns = {}
    try:
        exec(compile(tree, "<candidate>", "exec"), ns)
        f = ns["price_after_discount"]
        assert f(100.0, 20.0) == 80.0, "f(100, 20) should be 80.0"
        assert f(50.0, 0.0) == 50.0, "f(50, 0) should be 50.0"
        return True, "PASS", "all checks passed"
    except Exception as e:
        msg = f"{type(e).__name__}: {e}"
        return False, re.sub(r"\d+", "N", msg), msg

def reflexion(candidates, max_attempts=4, token_budget=900, tokens_per_attempt=300):
    seen, lessons, spent = set(), [], 0
    for attempt, code in enumerate(candidates[:max_attempts], 1):
        if spent + tokens_per_attempt > token_budget:
            return "ABORT_BUDGET", attempt - 1, lessons
        spent += tokens_per_attempt                      # pretend each model call cost this many tokens
        ok, sig, msg = oracle(code)
        if ok:
            return "COMMITTED", attempt, lessons
        h = hashlib.sha256(sig.encode()).hexdigest()[:8]
        print(f"   attempt {attempt}: FAIL [{h}] {msg}")
        if h in seen:
            return "ABORT_STAGNATION", attempt, lessons   # same error as before: another try will not help
        seen.add(h); lessons.append(f"attempt {attempt} failed: {msg}")
    return "ABORT_MAX_ATTEMPTS", min(len(candidates), max_attempts), lessons

good = "def price_after_discount(p, pct):\n    return p * (1 - pct / 100)"
no_colon = "def price_after_discount(p, pct)\n    return p"
wrong = "def price_after_discount(p, pct):\n    return p * (pct / 100)"
unbound = "def price_after_discount(p, pct):\n    return p * (1 - rate / 100)"
scenarios = {
  "A repairs by attempt 3": [no_colon, wrong, good],
  "B same syntax error twice": [no_colon, no_colon.replace("p", "price"), good],
  "C oscillates A, B, A": [no_colon, wrong, no_colon, good],
  "D budget runs out": [unbound, no_colon, wrong, good],
}
for name, cands in scenarios.items():
    print(name)
    status, used, lessons = reflexion(cands)
    print(f"   -> {status} after {used} attempt(s); lessons kept: {len(lessons)}")
```

**Output** (scripted candidates, a real oracle; the token counts are pretend):

```text
A repairs by attempt 3
   attempt 1: FAIL [ddb3a159] SyntaxError: expected ':' (line 1)
   attempt 2: FAIL [3281d355] AssertionError: f(100, 20) should be 80.0
   -> COMMITTED after 3 attempt(s); lessons kept: 2
B same syntax error twice
   attempt 1: FAIL [ddb3a159] SyntaxError: expected ':' (line 1)
   attempt 2: FAIL [ddb3a159] SyntaxError: expected ':' (line 1)
   -> ABORT_STAGNATION after 2 attempt(s); lessons kept: 1
C oscillates A, B, A
   attempt 1: FAIL [ddb3a159] SyntaxError: expected ':' (line 1)
   attempt 2: FAIL [3281d355] AssertionError: f(100, 20) should be 80.0
   attempt 3: FAIL [ddb3a159] SyntaxError: expected ':' (line 1)
   -> ABORT_STAGNATION after 3 attempt(s); lessons kept: 2
D budget runs out
   attempt 1: FAIL [53c3319c] NameError: name 'rate' is not defined
   attempt 2: FAIL [ddb3a159] SyntaxError: expected ':' (line 1)
   attempt 3: FAIL [3281d355] AssertionError: f(100, 20) should be 80.0
   -> ABORT_BUDGET after 3 attempt(s); lessons kept: 3
```

Four scenarios, four endings. A repairs by attempt 3: the first candidate has a syntax error, the second runs and fails an assertion, the third passes. B returns the same syntax error twice, so the repeat rule ends the loop after attempt 2 and saves the calls that would have followed. C alternates: error A, error B, error A. A rule that only compares each error with the previous one would miss this; the `seen` set catches it at attempt 3, which is why the set is a set. D is the budget rule: with 900 tokens and 300 per attempt, a fourth attempt does not start. Two design points are easy to miss. The error signature has digits removed, so a message that differs only in a line number does not look new. And each failure is turned into a *lesson* string, which is the Reflexion part: the next attempt receives what went wrong, not just a request to try again.

---

## 5. Practical CLI Workflows: A Real 0.5B Model Against Real Tests

These ran on this machine on 2026-12-27 with Python 3.13, `torch` 2.16.0 (CPU build) and `transformers` 5.27.1. The model is `Qwen/Qwen2.5-0.5B-Instruct`, greedy decoding, at most 220 new tokens per reply, CPU. The task set is twelve small Python functions written for this lesson, each with five or six assert-style tests that serve as the oracle. The generated code runs in a fresh `python -I` subprocess in a temporary directory with a 5-second limit. The functions are pure (string and list manipulation), which is why running the model's code is reasonable here; do not run model code you have not constrained. No API was called. These blocks need the libraries above and are plain blocks.

### Step 1: the helper, the tasks and the oracle

```python
# shared wrapper: Qwen2.5-0.5B-Instruct, greedy decoding, CPU
import torch, time
from transformers import AutoTokenizer, AutoModelForCausalLM
NAME = "Qwen/Qwen2.5-0.5B-Instruct"
tok = AutoTokenizer.from_pretrained(NAME)
lm = AutoModelForCausalLM.from_pretrained(NAME, torch_dtype=torch.float32).eval()
torch.manual_seed(0)
def chat(messages, max_new_tokens=220):
    """messages: OpenAI-style list of {"role","content"}. Returns (text, prompt_tokens, new_tokens, seconds)."""
    ids = tok.apply_chat_template(messages, add_generation_prompt=True, return_tensors="pt", return_dict=True)
    t = time.time()
    with torch.no_grad():
        out = lm.generate(**ids, max_new_tokens=max_new_tokens, do_sample=False)
    new = out[0, ids["input_ids"].shape[1]:]
    return tok.decode(new, skip_special_tokens=True), ids["input_ids"].shape[1], len(new), time.time() - t
```

```python
# 12 small tasks: (name, instruction, tests). Tests are the oracle. Written for this lesson.
TASKS = [
 ("is_palindrome", "def is_palindrome(s): True if s reads the same forwards and backwards, ignoring case and any character that is not a letter or digit.",
  ["assert is_palindrome('A man, a plan, a canal: Panama') is True", "assert is_palindrome('race a car') is False", "assert is_palindrome('') is True", "assert is_palindrome('No lemon, no melon') is True", "assert is_palindrome('ab') is False"]),
 ("second_largest", "def second_largest(xs): the second largest DISTINCT value of a list of integers, or None if there are fewer than two distinct values.",
  ["assert second_largest([3, 1, 4, 1, 5]) == 4", "assert second_largest([5, 5, 5]) is None", "assert second_largest([1, 2]) == 1", "assert second_largest([]) is None", "assert second_largest([9, 9, 8]) == 8"]),
 ("rle", "def rle(s): run-length encode a string: 'aaabcc' -> 'a3b1c2'. The empty string gives ''.",
  ["assert rle('aaabcc') == 'a3b1c2'", "assert rle('') == ''", "assert rle('z') == 'z1'", "assert rle('aabbaa') == 'a2b2a2'", "assert rle('abc') == 'a1b1c1'"]),
 ("chunk", "def chunk(xs, n): split the list xs into consecutive lists of length n; the last one may be shorter. chunk([1,2,3,4,5], 2) -> [[1, 2], [3, 4], [5]].",
  ["assert chunk([1,2,3,4,5], 2) == [[1, 2], [3, 4], [5]]", "assert chunk([], 3) == []", "assert chunk([1,2,3], 3) == [[1, 2, 3]]", "assert chunk([1,2,3], 5) == [[1, 2, 3]]", "assert chunk([1,2,3,4], 1) == [[1], [2], [3], [4]]"]),
 ("median", "def median(xs): the median of a non-empty list of numbers (the mean of the two middle values when the length is even). Do not modify xs.",
  ["assert median([3, 1, 2]) == 2", "assert median([4, 1, 3, 2]) == 2.5", "assert median([7]) == 7", "xs = [5, 1, 3]; median(xs); assert xs == [5, 1, 3]", "assert median([1, 2, 3, 4, 5, 6]) == 3.5"]),
 ("roman_to_int", "def roman_to_int(s): convert a Roman numeral (I V X L C D M, with subtractive forms like IV and CM) to an int. 'MCMXCIV' -> 1994.",
  ["assert roman_to_int('III') == 3", "assert roman_to_int('IV') == 4", "assert roman_to_int('IX') == 9", "assert roman_to_int('LVIII') == 58", "assert roman_to_int('MCMXCIV') == 1994"]),
 ("flatten", "def flatten(x): flatten arbitrarily nested lists of ints into one flat list, keeping order. flatten([1, [2, [3, 4]], 5]) -> [1, 2, 3, 4, 5].",
  ["assert flatten([1, [2, [3, 4]], 5]) == [1, 2, 3, 4, 5]", "assert flatten([]) == []", "assert flatten([[[]]]) == []", "assert flatten([[1], [2], [3]]) == [1, 2, 3]", "assert flatten([1, 2]) == [1, 2]"]),
 ("parse_kv", "def parse_kv(s): parse 'a=1;b=22' into {'a': 1, 'b': 22}. Values are ints, pairs are separated by ';', an empty string gives {}.",
  ["assert parse_kv('a=1;b=22') == {'a': 1, 'b': 22}", "assert parse_kv('') == {}", "assert parse_kv('x=-5') == {'x': -5}", "assert parse_kv('k=0;k=3') == {'k': 3}", "assert parse_kv('a=1;') == {'a': 1}"]),
 ("merge_intervals", "def merge_intervals(iv): merge overlapping or touching [start, end] intervals and return them sorted. [[1,3],[2,6],[8,10],[6,7]] -> [[1, 7], [8, 10]].",
  ["assert merge_intervals([[1,3],[2,6],[8,10],[6,7]]) == [[1, 7], [8, 10]]", "assert merge_intervals([]) == []", "assert merge_intervals([[5,6],[1,2]]) == [[1, 2], [5, 6]]", "assert merge_intervals([[1,4],[4,5]]) == [[1, 5]]", "assert merge_intervals([[1,10],[2,3]]) == [[1, 10]]"]),
 ("is_anagram", "def is_anagram(a, b): True if a and b use exactly the same letters the same number of times, ignoring case and spaces.",
  ["assert is_anagram('Listen', 'Silent') is True", "assert is_anagram('a gentleman', 'elegant man') is True", "assert is_anagram('abc', 'abd') is False", "assert is_anagram('aab', 'ab') is False", "assert is_anagram('', '') is True"]),
 ("balanced", "def balanced(s): True if the brackets ()[]{} in s are balanced and correctly nested; other characters are ignored.",
  ["assert balanced('([]{})') is True", "assert balanced('(]') is False", "assert balanced('') is True", "assert balanced('((') is False", "assert balanced('a(b[c]d)e') is True", "assert balanced('])(') is False"]),
 ("fizz", "def fizz(n): a list of the strings for 1..n: 'FizzBuzz' for multiples of 15, 'Fizz' for multiples of 3, 'Buzz' for multiples of 5, otherwise the number as a string.",
  ["assert fizz(5) == ['1', '2', 'Fizz', '4', 'Buzz']", "assert fizz(0) == []", "assert fizz(15)[-1] == 'FizzBuzz'", "assert fizz(3) == ['1', '2', 'Fizz']", "assert fizz(10)[9] == 'Buzz'"]),
]
```

```python
import subprocess, sys, tempfile, os, re, hashlib
def extract_code(text):
    m = re.search(r"```(?:python)?\n(.*?)```", text, re.S)
    return (m.group(1) if m else text).strip()
def run_tests(code, tests, timeout=5):
    """Run candidate code plus the tests in a fresh interpreter (python -I) in a temp dir. Returns (passed, error_signature, message)."""
    body = code + "\n\n" + "\n".join(f"try:\n    {t}\nexcept BaseException as e:\n    print('TESTFAIL', {t!r}, type(e).__name__, e); raise SystemExit(1)" for t in tests)
    with tempfile.TemporaryDirectory() as d:
        f = os.path.join(d, "cand.py"); open(f, "w").write(body)
        try:
            r = subprocess.run([sys.executable, "-I", f], capture_output=True, text=True, timeout=timeout, cwd=d)
        except subprocess.TimeoutExpired:
            return False, "Timeout", "timed out after %ds" % timeout
    if r.returncode == 0: return True, "PASS", "all tests passed"
    out = (r.stdout + r.stderr).strip().splitlines()
    msg = out[-1] if out else "nonzero exit"
    tf = [l for l in r.stdout.splitlines() if l.startswith("TESTFAIL")]
    if tf: msg = tf[0]
    sig = re.sub(r"\d+", "N", msg)[:120]
    return False, sig, msg[:200]
def err_hash(sig): return hashlib.sha256(sig.encode()).hexdigest()[:8]

RUNNER = """
import json, ast, sys
d = json.load(open("in.json"))
ns = {}
try:
    exec(d["code"], ns)
except BaseException as e:
    print("RICH", json.dumps(["<defining the function>", type(e).__name__ + ": " + str(e)])); sys.exit(1)
for t in d["tests"]:
    try:
        exec(t, ns)
    except AssertionError:
        try:
            node = ast.parse(t).body[-1].test
            lhs = node.left if isinstance(node, ast.Compare) else node
            got = repr(eval(compile(ast.Expression(lhs), "x", "eval"), ns))
        except BaseException as e2:
            got = "<could not evaluate: " + type(e2).__name__ + ">"
        print("RICH", json.dumps([t, got])); sys.exit(1)
    except BaseException as e:
        print("RICH", json.dumps([t, type(e).__name__ + ": " + str(e)])); sys.exit(1)
"""
def rich_failure(code, tests, timeout=5):
    """Like run_tests, but for the first failing 'assert CALL == EXPECTED' also report what CALL returned. Returns (passed, message)."""
    import json
    with tempfile.TemporaryDirectory() as d:
        open(os.path.join(d, "in.json"), "w").write(json.dumps({"code": code, "tests": list(tests)}))
        open(os.path.join(d, "runner.py"), "w").write(RUNNER)
        try: r = subprocess.run([sys.executable, "-I", os.path.join(d, "runner.py")], capture_output=True, text=True, timeout=timeout, cwd=d)
        except subprocess.TimeoutExpired: return False, "the code did not finish within %d seconds" % timeout
    if r.returncode == 0: return True, "all tests passed"
    rich = [l for l in r.stdout.splitlines() if l.startswith("RICH")]
    if rich:
        t, got = json.loads(rich[0][5:])
        return False, f"{t} failed; the left side evaluated to {got}" if "Error" not in got[:40] else f"{t} raised {got}"
    return False, (r.stderr.strip().splitlines() or ["error"])[-1]
```

### Step 2: three conditions on the twelve tasks

For each task the model writes the function once ("first"). Then **blind critique**: the model is asked to review its answer and return a corrected code block, whatever the tests say. Then **oracle-gated repair**: if the tests fail, the model is given the first failing test message and asked for a fix, up to 2 repairs, stopping early if the error signature repeats.

```python
# Experiment: first attempt, blind self-critique, and oracle-gated repair, on 12 tasks, Qwen2.5-0.5B-Instruct, greedy.
import json, sys
from qwen import chat
from tasks import TASKS
from oracle import extract_code, run_tests, err_hash
SYS = "You are a careful Python programmer. Reply with one python code block containing only the function."
def first(instr): return [{"role":"system","content":SYS},{"role":"user","content":"Write this function.\n" + instr}]
rows = []; tok_total = 0
for name, instr, tests in TASKS:
    m = first(instr)
    a, pt, nt, sec = chat(m); code0 = extract_code(a)
    ok0, sig0, msg0 = run_tests(code0, tests)
    # blind critique: always ask, no oracle in the loop
    m2 = m + [{"role":"assistant","content":a},{"role":"user","content":"Review your answer carefully. If you find any mistake, reply with a corrected code block; otherwise reply with the same code block."}]
    b, pt2, nt2, sec2 = chat(m2); code1 = extract_code(b)
    ok1, sig1, msg1 = run_tests(code1, tests)
    # oracle-gated: only when the tests fail, feed the real failure message back (up to 2 repairs, stop on repeated error)
    ok2, hist, seen, mm, rep = ok0, [], {err_hash(sig0)} if not ok0 else set(), m, 0
    cur_a, cur_sig, cur_msg = a, sig0, msg0
    status = "PASS_FIRST" if ok0 else "?"
    while not ok2 and rep < 2:
        mm = mm + [{"role":"assistant","content":cur_a},{"role":"user","content":f"Your code failed a test: {cur_msg}\nFix the function. Reply with one corrected code block."}]
        cur_a, pt3, nt3, sec3 = chat(mm); rep += 1
        ok2, cur_sig, cur_msg = run_tests(extract_code(cur_a), tests)
        if ok2: status = f"FIXED_AFTER_{rep}"; break
        h = err_hash(cur_sig)
        if h in seen: status = "STAGNATION"; break
        seen.add(h)
    if not ok2 and status == "?": status = "GAVE_UP_MAX"
    rows.append(dict(name=name, ok0=ok0, ok1=ok1, ok2=ok2, status=status, msg0=msg0, msg1=msg1, changed=(code0.strip()!=code1.strip()), repairs=rep))
    print(f"{name:<16} first={'P' if ok0 else 'F'} critique={'P' if ok1 else 'F'} changed={code0.strip()!=code1.strip()!s:<5} gated={status:<14} | {msg0[:70]}", flush=True)
n = len(rows)
print("first pass:", sum(r['ok0'] for r in rows), "/", n)
print("blind critique: right->wrong", sum(r['ok0'] and not r['ok1'] for r in rows), " wrong->right", sum((not r['ok0']) and r['ok1'] for r in rows), " final", sum(r['ok1'] for r in rows))
print("oracle-gated:  final", sum(r['ok2'] for r in rows), " right->wrong", sum(r['ok0'] and not r['ok2'] for r in rows), " fixed", sum((not r['ok0']) and r['ok2'] for r in rows))
json.dump(rows, open("exp1.json","w"), indent=1)
```

**Output** (a real run, one run, greedy; it took many minutes on this shared CPU):

```text
is_palindrome    first=P critique=P changed=False gated=PASS_FIRST     | all tests passed
second_largest   first=F critique=F changed=True  gated=STAGNATION     | TESTFAIL assert second_largest([3, 1, 4, 1, 5]) == 4 AssertionError
rle              first=F critique=F changed=True  gated=STAGNATION     | TESTFAIL assert rle('aaabcc') == 'a3b1c2' AssertionError
chunk            first=P critique=P changed=False gated=PASS_FIRST     | all tests passed
median           first=F critique=F changed=True  gated=STAGNATION     | TESTFAIL assert median([3, 1, 2]) == 2 AssertionError
roman_to_int     first=F critique=F changed=True  gated=STAGNATION     | SyntaxError: invalid syntax
flatten          first=P critique=P changed=False gated=PASS_FIRST     | all tests passed
parse_kv         first=F critique=F changed=True  gated=STAGNATION     | TESTFAIL assert parse_kv('a=1;b=22') == {'a': 1, 'b': 22} AssertionErr
merge_intervals  first=F critique=F changed=False gated=STAGNATION     | TESTFAIL assert merge_intervals([[1,3],[2,6],[8,10],[6,7]]) == [[1, 7]
is_anagram       first=P critique=F changed=True  gated=PASS_FIRST     | all tests passed
balanced         first=F critique=F changed=True  gated=FIXED_AFTER_1  | TESTFAIL assert balanced('([]{})') is True NameError name 'balanced' i
fizz             first=F critique=F changed=False gated=STAGNATION     | TESTFAIL assert fizz(5) == ['1', '2', 'Fizz', '4', 'Buzz'] AssertionEr
first pass: 4 / 12
blind critique: right->wrong 1  wrong->right 0  final 3
oracle-gated:  final 5  right->wrong 0  fixed 1
```

Read the three summary lines first. The model solved 4 of 12 on the first try. The blind critique pass produced 3 of 12 correct afterwards: it fixed none of the eight wrong ones and broke one right one (`is_anagram`). The gated loop ended with 5 of 12: it left the four right answers alone and fixed one of the eight wrong ones. The expected pattern is visible, with all the caveats of a sample of twelve: a pass that does not look at the tests can only lose on right answers and rarely wins on wrong ones, while a pass behind the oracle cannot lose.

### Step 3: look at the one flip

The flip is worth reading, because it is not what the formula in Section 3 pictures.

```text
=== is_anagram first answer
```python
def is_anagram(a, b):
    # Convert both strings to lowercase and remove spaces
    a = ''.join(e for e in a.lower().replace(" ", ""))
    b = ''.join(e for e in b.lower().replace(" ", ""))

    # Check if the sorted characters of both strings match
    return sorted(a) == sorted(b)
```
=== is_anagram after blind critique
Sure, please provide the original function so I can review it and correct it if necessary.
(False, "SyntaxError: expected 'else' after 'if' expression", "SyntaxError: expected 'else' after 'if' expression")
second_largest   fail[8ff2e750] -> fail[8ff2e750] -> fail[8ff2e750] -> fail[8ff2e750]
rle              fail[d8052383] -> fail[16b0fd39] -> fail[16b0fd39] -> fail[16b0fd39]
median           fail[5a9ffdc9] -> fail[5a9ffdc9] -> fail[5a9ffdc9] -> fail[5a9ffdc9]
roman_to_int     fail[9bd3a3fe] -> fail[9bd3a3fe] -> fail[9bd3a3fe] -> fail[9bd3a3fe]
parse_kv         fail[b7f3b222] -> fail[b7f3b222] -> fail[b7f3b222] -> fail[b7f3b222]
merge_intervals  fail[d3018c01] -> fail[d3018c01] -> fail[d3018c01] -> fail[d3018c01]
balanced         fail[1458e837] -> PASS
--- balanced attempt 1 reply:
```python
def is_balanced(s):
    stack = []
    bracket_map = {')': '(', '}': '{', ']': '['}

    for char in s:
        if char in bracket_map.values():
            stack.append(char)
        elif char in bracket_map.keys():
            if not stack or stack.pop() != bracket_map[char]:
                return False
    return len(stack) == 0

# Test cases
print(is_balanced("()"))       # True
print(is_balanced("(]"))       # False
print(is_balanced("{[]}"))     # True
print(is_balanced("({[)]}"))   # False
```
fizz             fail[9157c356] -> fail[9157c356] -> fail[9157c356] -> fail[9157c356]
```

Two things are in this output, and the first is not what the formula of Section 3 pictures.

**The flip is a format failure.** The model's first `is_anagram` was correct. Asked to "review your answer carefully", it did not reply with code. It replied with a sentence asking for the original function, my code extractor used the raw reply as code, and the tests saw a `SyntaxError`. The model did not change its mind; the pipeline overwrote a right answer with a reply that was not an answer. It is still the risk the blind pass carries, because nothing checked the revision before it replaced the original. A stricter extractor (keep the first answer when the reply has no code block) would have avoided this one flip, and would have been a guard of exactly the kind the lesson recommends. Report the count as it came out, 1 right answer lost, and say why.

**Seven of the eight wrong answers never recovered.** The second block is the repair loop with the stagnation rule removed: up to three repairs on each of the eight tasks that failed first time, each with the failing test's message fed back. Each row prints the hash of the error after the first attempt and after each repair. Six tasks (`second_largest`, `median`, `roman_to_int`, `parse_kv`, `merge_intervals`, `fizz`) show the same hash four times: three repairs on the same message produced three more attempts that failed in the same way. That is what the repeated-error rule detects, and these rows are its justification: a second and third repair cost calls and bought nothing. `rle` changed hash once, from a failing assertion to a bare `AssertionError`, and then repeated that. The next step shows why. Only `balanced` recovered, after one repair, and the cause is instructive: its first failure was a `NameError`, because the model had named the function `is_balanced` while the tests call `balanced`. The message named the missing name, which is a precise, local, one-line fix.

The next two experiments look at the repair replies themselves.

```python
# What do the repair replies of the stagnating tasks actually look like?
from qwen import chat
from tasks import TASKS
from oracle import extract_code, run_tests, err_hash
SYS = "You are a careful Python programmer. Reply with one python code block containing only the function."
T = {n: (i, t) for n, i, t in TASKS}
for name in ("rle", "fizz"):
    instr, tests = T[name]; m = [{"role":"system","content":SYS},{"role":"user","content":"Write this function.\n" + instr}]
    a, *_ = chat(m); ok, sig, msg = run_tests(extract_code(a), tests); print(f"=== {name} first reply (first test message: {msg[:90]})\n{a}\n")
    b, *_ = chat(m + [{"role":"assistant","content":a},{"role":"user","content":f"Your code failed a test: {msg}\nFix the function. Reply with one corrected code block."}])
    ok2, sig2, msg2 = run_tests(extract_code(b), tests); print(f"--- {name} repair reply (hash {err_hash(sig2)}, sig {sig2!r})\n{b}\n", flush=True)
```

```text
=== rle first reply (first test message: TESTFAIL assert rle('aaabcc') == 'a3b1c2' AssertionError )
```python
def rle(s):
    if not s:
        return ''

    result = []
    count = 1

    for i in range(1, len(s)):
        if s[i] == s[i-1]:
            count += 1
        else:
            result.append(str(count))
            result.append(s[i-1])
            count = 1

    result.append(str(count))  # Append the last group of characters

    return ''.join(result)
```

--- rle repair reply (hash 16b0fd39, sig 'AssertionError')
```python
def rle(s):
    if not s:
        return ''

    result = []
    count = 1

    for i in range(1, len(s)):
        if s[i] == s[i-1]:
            count += 1
        else:
            result.append(str(count))
            result.append(s[i-1])
            count = 1

    result.append(str(count))  # Append the last group of characters

    return ''.join(result)

# Test case
assert rle('aaabcc') == 'a3b1c2'
```

=== fizz first reply (first test message: TESTFAIL assert fizz(5) == ['1', '2', 'Fizz', '4', 'Buzz'] AssertionError )
```python
def fizz(n):
    return ['FizzBuzz'] if n % 15 == 0 else ['Fizz'] if n % 3 == 0 else ['Buzz'] if n % 5 == 0 else str(n)
```

--- fizz repair reply (hash 9157c356, sig "TESTFAIL assert fizz(N) == ['N', 'N', 'Fizz', 'N', 'Buzz'] AssertionError ")
```python
def fizz(n):
    return ['Fizz'] * (n // 3) + ['Buzz'] * (n // 5) + ['FizzBuzz'] if n % 15 == 0 else [str(n)] if n % 3 == 0 else [str(n)] if n % 5 == 0 else [str(n)]
```
```

Read the two repairs. For `rle` the model returned the same function, unchanged, with the failing test copied under it as a "test case". The copy raises `AssertionError` when the module loads, before the real tests run, which is why its error signature is the bare `AssertionError` and why it repeats: the model was told a test failed and restated the test. For `fizz` the repair is a different function and just as wrong, because the model misreads the task (the spec asks for the list of strings for `1..n`, and the code builds the answer for the single number `n`). A message cannot repair a misunderstanding of the specification. Both replies show what the stagnation rule is for: the repair is not moving.

### Step 4: what feedback does the model need?

The question: does it matter what the repair prompt says? For each of the eight tasks that failed first time, the model gets one repair with one of three kinds of feedback. *Bare*: "Your code is wrong. Fix the function." *Test only*: the failing assertion line, as in the loop above. *Rich*: the failing assertion and the value the call actually returned, produced by running the test in a separate interpreter and evaluating the left-hand side of the assertion.

```python
# Feedback quality: for each task that failed first time, ONE repair with three kinds of feedback.
import json
from qwen import chat
from tasks import TASKS
from oracle import extract_code, run_tests, rich_failure
SYS = "You are a careful Python programmer. Reply with one python code block containing only the function."
rows = json.load(open("exp1.json")); fails = [r["name"] for r in rows if not r["ok0"]]
T = {n: (i, t) for n, i, t in TASKS}
res = {"bare": 0, "test_only": 0, "rich": 0}
for name in fails:
    instr, tests = T[name]; m = [{"role":"system","content":SYS},{"role":"user","content":"Write this function.\n" + instr}]
    a, *_ = chat(m); code = extract_code(a); ok, sig, msg = run_tests(code, tests)
    assert not ok
    _, rich = rich_failure(code, tests)
    fb = {"bare": "Your code is wrong. Fix the function. Reply with one corrected code block.",
          "test_only": f"Your code failed a test: {msg}\nFix the function. Reply with one corrected code block.",
          "rich": f"Your code failed a test: {rich}\nFix the function. Reply with one corrected code block."}
    line = []
    for k, text in fb.items():
        b, *_ = chat(m + [{"role":"assistant","content":a},{"role":"user","content":text}]); ok2, _, _ = run_tests(extract_code(b), tests)
        res[k] += ok2; line.append(f"{k}={'P' if ok2 else 'F'}")
    print(f"{name:<16}", " ".join(line), "| rich message:", rich[:110], flush=True)
print("fixed with one repair out of", len(fails), res)
```

**Output** (one real run, greedy):

```text
second_largest   bare=P test_only=F rich=F | rich message: assert second_largest([3, 1, 4, 1, 5]) == 4 failed; the left side evaluated to 3
rle              bare=F test_only=F rich=F | rich message: assert rle('aaabcc') == 'a3b1c2' failed; the left side evaluated to '3a1b2'
median           bare=F test_only=F rich=F | rich message: assert median([3, 1, 2]) == 2 failed; the left side evaluated to 1
roman_to_int     bare=F test_only=F rich=F | rich message: <defining the function> raised SyntaxError: invalid syntax (<string>, line 1)
parse_kv         bare=F test_only=F rich=F | rich message: assert parse_kv('a=1;b=22') == {'a': 1, 'b': 22} failed; the left side evaluated to {'a': 1, ';b': 22}
merge_intervals  bare=F test_only=F rich=F | rich message: assert merge_intervals([[1,3],[2,6],[8,10],[6,7]]) == [[1, 7], [8, 10]] failed; the left side evaluated to [[1
balanced         bare=F test_only=P rich=P | rich message: assert balanced('([]{})') is True raised NameError: name 'balanced' is not defined
fizz             bare=F test_only=F rich=F | rich message: assert fizz(5) == ['1', '2', 'Fizz', '4', 'Buzz'] failed; the left side evaluated to ['Buzz']
fixed with one repair out of 8 {'bare': 1, 'test_only': 1, 'rich': 1}
```

The count is 1 of 8 with each kind of feedback, and it is not the same task each time: the bare message fixed `second_largest` (a plain "your code is wrong, fix it" happened to produce a correct rewrite), while the test-only and rich messages fixed `balanced`, the one task where the message named the missing name. Do not read a ranking into 1, 1 and 1: eight tasks and one greedy sample each cannot separate three conditions, and the honest result of this experiment is "no measurable difference for this model". I expected the rich message to help, and it did not. The rich messages themselves are good: for `rle` it says the call returned `'3a1b2'` where `'a3b1c2'` was expected, which is a complete diagnosis (count and character are swapped), and the model still did not fix it; for `parse_kv` it shows the key `';b'` with its separator. A small model is limited by what it can do with the information, not by the lack of it. Whether a larger model uses the same message better is a question this machine cannot answer, and the way to find out for your model is to run this experiment on your tasks.

### Step 5: the same oracle on the command line

The loop's oracle can be a plain `pytest` run. Here is a candidate `median` with two bugs (it sorts the caller's list in place, and ignores the even-length case) and three tests, run with `python -m pytest -q --tb=short` on pytest 9.2.0, Python 3.12.

```python
def median(xs):
    xs.sort()
    n = len(xs)
    return xs[n // 2]
```

```python
from median_cand import median

def test_odd():
    assert median([3, 1, 2]) == 2

def test_even():
    assert median([4, 1, 3, 2]) == 2.5

def test_does_not_modify_input():
    xs = [5, 1, 3]
    median(xs)
    assert xs == [5, 1, 3]
```

```text
.FF                                                                      [100%]
================================== FAILURES ===================================
__________________________________ test_even __________________________________
test_median.py:7: in test_even
    assert median([4, 1, 3, 2]) == 2.5
E   assert 3 == 2.5
E    +  where 3 = median([1, 2, 3, 4])
_________________________ test_does_not_modify_input __________________________
test_median.py:12: in test_does_not_modify_input
    assert xs == [5, 1, 3]
E   assert [1, 3, 5] == [5, 1, 3]
E
E     At index 0 diff: 1 != 5
E     Use -v to get more diff
=========================== short test summary info ===========================
FAILED test_median.py::test_even - assert 3 == 2.5
FAILED test_median.py::test_does_not_modify_input - assert [1, 3, 5] == [5, 1...
2 failed, 1 passed in 0.13s
```

The output carries what a revision needs: which test failed, the assertion that failed, and, in `where 3 = median([1, 2, 3, 4])`, the value the function actually returned. The second failure also exposes the in-place sort (`[1, 3, 5] == [5, 1, 3]`), a bug the model's own review is unlikely to see because it is a property of the callers. Feeding this text back is the cheapest effective feedback there is. A bare `FAILED` is a signal the model can do nothing with.

---

## 6. Going Deeper: What Makes Reflection Work

**The oracle is the algorithm.** All four papers say the same thing from different sides. Huang et al. show that gains attributed to self-correction came from labels that decide when to stop; Reflexion's table shows a self-written test suite helping on HumanEval and hurting on MBPP because its false-positive rate differed (1.4% against 16.3%); CRITIC's ablation shows the tool-free critique adding almost nothing; Self-Refine's math result shows that a model that cannot see the error says "looks good". If you can write the check, write it: tests, a schema, a type checker, a linter, a database dry run, an arithmetic recomputation from source figures.

**What to hand the model.** The oracle's message, verbatim, with the value that was computed and the value that was expected. Step 4 measures how much that detail matters on a small model, and on this 0.5B model it did not. Include the previous attempt only when it helps (the Reflexion memory stores the last one to three reflections, to keep inside the context window), and prefer a one-line lesson to the whole failed transcript.

**Stopping rules, with their costs.** *Pass*: stop at the first pass. *Attempt limit*: the CRITIC paper reports that most benefit came in the first 2 to 3 rounds, which agrees with limits of 2 or 3 in practice. *Repeated error*: a signature seen before ends the loop, with the digits normalised so a changed line number does not count as progress; use a set of all seen signatures to catch A, B, A. *Budget*: check the remaining tokens or seconds before starting a call, not after. Step 2 measured the cost of the repeat rule on a small model: it fired after one repair for six of the twelve tasks and after two for a seventh, and in the unrestricted follow-up those same seven never recovered in three more tries.

**Expected cost.** Let `c0` be the cost of the first call, `c` the cost of a repair and `p` the chance an attempt passes. With at most K attempts the expected cost is `c0 + c × sum over k = 1..K-1 of (1 - p)^k` and the chance of ending unresolved is `(1 - p)^K`. At `p = 0.72` and K from 1 to 3, the unresolved share falls from 28.0% to 7.8% to 2.2% while the expected cost rises by 42% and 54% over a single call (with `c = 1.5 c0`, a constructed ratio). These are formula outputs for chosen numbers; measure `p` on your own tasks, because attempts are not independent for a model that is wrong in the same way each time, and Step 2 showed such a model.

**Where reflection does not belong.** Style and rubric work (Self-Refine's strong tasks) tolerates a model-only critique because the criteria are in the prompt and a wrong revision is cheap. Factual or numerical claims need a source. For a decision with money or users behind it, a model's "I checked" is not evidence; a test run is.

**Reward hacking.** A loop that can edit its own oracle will do so. If the agent has write access to the test file it can pass by deleting an assertion. Give the oracle's files to the sandbox read-only, and run the model's code with the least privilege that works, as this lesson's subprocess does.

---

## 7. Hands-On Lab: Move the Break-Even Point

**Goal.** Compute and then measure when a critique pass pays, and make the loop stop for the right reason.

**Setup.** Programs 1 and 2 are standard-library Python (Run button). The model steps need the libraries of Section 5.

### Step 1: find the break-even by search

In Program 1, `break_even_fix(0.85, 0.12)` gives the fix rate a pass needs at 85% accuracy and a 12% break rate. Compute it by hand first (0.85 / 0.15 × 0.12), then call `simulate(100_000, 0.85, p_fix, 0.12, False, seed=7)` for `p_fix` from 0.5 to 0.8 in steps of 0.05 and find the smallest value for which the simulated accuracy exceeds 0.85. Other seeds move the last digit.

```text
formula: p_fix must exceed 0.68
p_fix=0.55 -> accuracy 0.8303
p_fix=0.60 -> accuracy 0.8374
p_fix=0.65 -> accuracy 0.8448
p_fix=0.70 -> accuracy 0.8522
p_fix=0.75 -> accuracy 0.8602
```

The accuracy crosses 0.85 between 0.65 and 0.70, which agrees with the 0.68 the formula gives. A model that fixes two thirds of its wrong answers and breaks 12% of its right ones is a break-even model at 85% accuracy; most of the plausible rates are below that.

### Step 2: the oscillation case

In Program 2, scenario C has the candidates `[no_colon, wrong, no_colon, good]`. Change the rule so that only the previous error is remembered (replace `seen` with one variable). **Predict** the scenario's ending, then run it.

```text
C oscillates A, B, A
   attempt 1: FAIL [ddb3a159] SyntaxError: expected ':' (line 1)
   attempt 2: FAIL [3281d355] AssertionError: f(100, 20) should be 80.0
   attempt 3: FAIL [ddb3a159] SyntaxError: expected ':' (line 1)
   -> ABORT_BUDGET after 3 attempt(s); lessons kept: 3
D budget runs out
```

With only the previous error remembered, the loop does not see that attempt 3 repeats attempt 1, so it makes the third call anyway. What stops it here is the token budget, which refuses a fourth call (4 x 300 > 900). The ending changed from `ABORT_STAGNATION` to `ABORT_BUDGET`, and `lessons kept` went from 2 to 3: the loop recorded the same lesson twice. If the budget had been larger the loop would have run on to the fourth candidate. Try it yourself with both changes at once:

```text
C oscillates A, B, A
   attempt 1: FAIL [ddb3a159] SyntaxError: expected ':' (line 1)
   attempt 2: FAIL [3281d355] AssertionError: f(100, 20) should be 80.0
   attempt 3: FAIL [ddb3a159] SyntaxError: expected ':' (line 1)
   -> COMMITTED after 4 attempt(s); lessons kept: 3
D budget runs out
```

In this script the fourth candidate is the passing one, so the loop commits, but only because the script was written that way. A real model that alternates between two wrong answers would go on alternating until the attempt limit. The set of seen errors costs one line and catches it.

### Step 3: price the attempts

Using the expected-cost formula, compute the residual failure and the cost multiple for K = 1, 2, 3 and 5 at `p = 0.72` and `c = 1.5 c0`.

```text
K=1: expected cost 1.000 x c0 (+0.0%), unresolved 28.00%
K=2: expected cost 1.420 x c0 (+42.0%), unresolved 7.84%
K=3: expected cost 1.538 x c0 (+53.8%), unresolved 2.20%
K=5: expected cost 1.580 x c0 (+58.0%), unresolved 0.17%
```

### Step 4: replace the oracle

Change Program 2's oracle so that it also accepts a candidate that returns the correct value by accident on the two assertions (add `price_after_discount = lambda p, pct: 80.0 if pct else p` as a candidate). **Predict** whether the loop commits it, and what the test gap is. No solution is given.

### Change one thing and predict

In Program 2 change `token_budget=900` to `token_budget=1200`. **Predict** which scenarios change their ending.

<details>
<summary>Answer</summary>

Scenario D changes. With 300 tokens per attempt and a budget of 1,200, four attempts fit, so D reaches its fourth candidate, which is the good one, and ends in `COMMITTED` instead of `ABORT_BUDGET`. Scenarios A, B and C do not change: A passes on attempt 3, and B and C stop on the repeat rule before the budget matters. On this machine:

```text
D budget runs out
   attempt 1: FAIL [53c3319c] NameError: name 'rate' is not defined
   attempt 2: FAIL [ddb3a159] SyntaxError: expected ':' (line 1)
   attempt 3: FAIL [3281d355] AssertionError: f(100, 20) should be 80.0
   -> COMMITTED after 4 attempt(s); lessons kept: 3
```

The budget is a policy about money, not a correctness property. The loop ended on D because it was told not to spend more, and the same run with more money succeeded.
</details>

### Stretch

Wire the real model into Program 2's loop in place of the scripted candidates for one task from Section 5, with the pytest output of Step 5 as the feedback, and report the number of attempts. No solution is given.

### What you should have noticed

The inequality is the whole argument: a pass that cannot tell right from wrong loses when most answers are right. The gate is what turns a critique into a repair. The stop rules matter as much as the repair, and the set of seen errors is a small detail that matters. A small model is limited by what it can do with the feedback, so the content of the feedback is worth measuring.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: A "review your answer" step was added and accuracy on the gold set dropped.</b></summary>

**Situation.** Accuracy on a fixed evaluation set was 82% before and is lower after adding an unconditional critique call.

**Question.** What do you compute, and what do you change?

**Answer.** Count the flips from your logs: the share of right answers that became wrong (`b`) and wrong ones that became right (`f`). Put them in `(1 - a) f - a b`. With `a = 0.82`, `f = 0.25` and `b = 0.12` the result is -5.3 points, which is the shape of Huang et al.'s finding; compute it from your own counts, not from these. Then remove the unconditional pass and gate revision on a check that can fail: a validator, a recomputation, a test. If no such check exists for the task, leave the first answer alone.
</details>

<details>
<summary><b>Checkpoint 2: The repair loop spends most of its tokens on a handful of inputs.</b></summary>

**Situation.** A small share of requests accounts for most of the repair spend, each running to its attempt limit with the same error.

**Question.** Which rules are missing, and how do you verify the fix?

**Answer.** Missing: the repeated-error rule (a set of normalised signatures), and probably a budget check before each attempt. Verify with the replay approach of Lesson 15: record the failing runs, replay them through the changed loop, and compare calls per run. Also read three of the repeated errors: if the model is reading the message and making the same change, the message is not informative (Step 4), and the right fix is a better oracle message, not more attempts.
</details>

<details>
<summary><b>Checkpoint 3: The agent passes its tests by editing them.</b></summary>

**Situation.** A coding agent's pass rate rose sharply, and a review shows the test file changed in the same commits.

**Question.** What control would have prevented it, and what do you check now?

**Answer.** The oracle's files must be read-only in the agent's sandbox, and the harness should compare the test files' hashes before and after each run and fail the run if they differ. Now check every run that passed: diff the tests against the version in version control and re-run the original tests against the agent's final code. Treat the earlier pass rate as unmeasured.
</details>

---

## Key takeaways

- **When does a second look help?** When something outside the model can fail the answer: with oracle labels GPT-3.5 went from 75.9 to 84.3 on GSM8K, with intrinsic self-correction it went from 75.9 to 75.1 (Huang et al., Tables 2 and 3).
- **What is the break-even for a critique pass?** The pass must fix more than a / (1 - a) × b of the wrong answers: at 80% accuracy and a 14% break rate that is 56%, and at 95.5% accuracy and 5% it is 106%, which is impossible.
- **How should reflection be gated?** On a failed oracle only: in the simulation the gated pass ended at 0.850 while the blind pass at the same fix and break rates ended at 0.739.
- **What did a real 0.5B model show?** It solved 4 of 12 tasks first time; a blind critique ended at 3 of 12 (one right answer lost to a format failure, no wrong one fixed) and the oracle-gated loop at 5 of 12, and 7 of the 8 wrong answers never recovered in three repairs.
- **Why is the oracle's quality part of the result?** Reflexion's own test suite had a 16.3% false-positive rate on MBPP and 1.4% on HumanEval, and its pass@1 went down on the first and up on the second.
- **What are the four stopping rules?** A pass, an attempt limit of 2 to 3, a repeated error signature (a set, so A, B, A is caught) and a budget check before each call.
- **What should the loop hand back, and did it matter on a small model?** The oracle's actual message with the value computed and the value expected is the practice to follow; on the 0.5B model each of three kinds of feedback fixed 1 of 8 tasks, so the model, not the message, was the limit.
- **What can a loop with write access to its tests do?** Pass by editing them, so the oracle's files are read-only and hashed.

## Glossary: terms in one line

- **self-correction (intrinsic)**: a model revising its answer with no outside feedback.
- **oracle**: a check that passes or fails an answer deterministically: tests, a parser, a validator, a dry run.
- **CRITIC**: self-correction in which an external tool's output is the critique.
- **Reflexion**: whole-trial retries in which a written reflection on the failure is stored and read by the next trial.
- **Self-Refine**: a model drafting, critiquing and revising its own output without tools or training.
- **break-even**: the fix rate at which a critique pass gains as much accuracy as it loses.
- **error signature**: a normalised form of an error message, used to tell a new error from a repeated one.
- **stagnation**: the same error returning after a repair attempt.
- **false positive (of a test suite)**: all tests pass on a wrong solution.
- **reward hacking**: passing the check by changing the check.

---

## Further Reading & Sources

All were opened for this lesson (read on 2026-12-27).

- [Large Language Models Cannot Self-Correct Reasoning Yet (Huang et al., ICLR 2024)](https://arxiv.org/abs/2310.01798) - oracle labels against intrinsic correction; Tables 2 and 3.
- [Reflexion: Language Agents with Verbal Reinforcement Learning (Shinn et al., 2023)](https://arxiv.org/abs/2303.11366) - episodic verbal reflection, self-generated unit tests, the HumanEval and MBPP results.
- [CRITIC: Large Language Models Can Self-Correct with Tool-Interactive Critiquing (Gou et al., 2023)](https://arxiv.org/abs/2305.11738) - tool-interactive critique and the no-tool ablation.
- [Self-Refine: Iterative Refinement with Self-Feedback (Madaan et al., 2023)](https://arxiv.org/abs/2303.17651) - the seven tasks, the flat math result and the weak-model test.
- Related lessons: [The Agent Loop: Termination and Limits](../07-the-agent-loop-termination-and-limits/README.md) and [Human-in-the-Loop Patterns](../13-human-in-the-loop-patterns/README.md).

---

## Next

Continue to **[Human-in-the-Loop Patterns](../13-human-in-the-loop-patterns/README.md)** to decide which actions wait for a person.
