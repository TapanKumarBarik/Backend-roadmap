# Module 11: Reflection and Self-Critique

> **Difficulty**: Intermediate | **Estimated Time**: 60m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Reflection:**
> **Ask a model to review its own answer only when something outside the model can tell the review which answers are wrong, and let that outside check decide when to stop.** A review with no new evidence is a second draw from the same distribution that wrote the first answer: it can change a right answer to a wrong one as easily as the reverse, and it costs a second call. A test, a validator, a calculator or a source document turns the second call into a repair.

---

After this lesson you can write the transition formula for one round of reflection (what share of right answers it breaks, what share of wrong answers it repairs) and compute the break-even point, build a bounded loop around an outside check with cycle detection and best-so-far selection, and read one measurement on a real 0.5B model: on 30 two-digit multiplications the model was right on 11 before any review, a plain "review your answer" prompt left it right on 7 (it broke 6 correct answers and repaired 2 wrong ones) at three times the tokens, and when a calculator's verdict was part of the prompt it ended right on 15. The research claims come from the abstracts of four papers and one documentation page, all read on 2026-12-26 and listed at the end, with what each page did and did not let me check.

## 1. The question this lesson answers

When a model's answer is not good enough, the cheapest-looking fix is a second prompt: "Check your answer and fix any mistakes." It needs no new data and no new code. Does it work, when does it, and what do you have to add to make it work reliably?

---

## 2. Visual Mental Models

### Two kinds of reflection

```mermaid
flowchart TD
    D["Draft answer"] --> Q{"Is there an outside check?"}
    Q -- no --> S["Model reviews itself: new text, no new evidence"]
    Q -- yes --> O["Check runs: test, validator, calculator, source"]
    O --> F["Its verdict goes into the revision prompt"]
```

On the left branch the model is both author and judge, and whatever bias produced the draft is still there when it judges. On the right branch the judge is a program or a document the model did not write, so the revision starts from a fact (this test failed with this message) rather than from the model's opinion of its own work.

### A bounded loop around an outside check

```mermaid
flowchart TD
    G["Generate or revise"] --> C["Run the check"]
    C --> P{"Pass?"}
    P -- yes --> E["Stop: return it"]
    P -- no --> L{"Seen before or out of rounds?"}
    L -- yes --> H["Stop: report the best so far"]
    L -- no --> G
```

Four rules sit in this picture. The check decides when to stop, not the model. A pass ends the loop at once, so right answers are never touched again. A candidate that has been tried before ends the loop, because a loop that keeps proposing the same thing has no new information. A round limit ends the loop, because no check is perfect and no budget is infinite.

---

## 3. Worked Example: the Arithmetic of One Round

> [!NOTE]
> **A constructed scenario, not a real incident.** The rates below are made up to show the arithmetic. The lesson's measured rates come from Section 5, on a model and a task you can rerun.

**Setup.** A task where the first answer is right 85% of the time. A review round has two effects. On a right answer it may change it to a wrong one (call that rate `r`, the break rate). On a wrong answer it may change it to a right one (`w`, the fix rate).

**The formula.** After one round the share of right answers is

`acc1 = acc0 * (1 - r) + (1 - acc0) * w`

so the change is `acc1 - acc0 = (1 - acc0) * w - acc0 * r`. It helps only if `w` is larger than `acc0 / (1 - acc0) * r`.

**The numbers.** With `acc0 = 0.85`, `w = 0.15` and `r = 0.08`, the change is `0.15 * 0.15 - 0.85 * 0.08 = 0.0225 - 0.0680 = -0.0455`: the review costs 4.55 points of accuracy. To break even at `r = 0.08` the review would have to fix `0.85 / 0.15 * 0.08 = 0.453` of the wrong answers, nearly half, which no prompt that adds no information can be expected to do. The higher the baseline, the worse this gets, because there are many right answers to damage and few wrong ones to repair.

**The oracle changes `r`.** If a check can tell which answers are wrong, you only revise those. The break rate is then zero by construction, the change is `(1 - acc0) * w >= 0`, and the review can only help or do nothing. That is the whole case for grounding: it does not make the model a better judge, it removes the damage term.

**The token bill.** A review round re-reads the question, the draft and the review instruction, and then writes a full second answer. Measured in Section 5, a review round on this model cost 3.0 times the tokens of the first answer alone. Whether that is worth paying depends on the sign of the formula above, which you can only know by measuring `r` and `w` on your own task.

---

## 4. Runnable Python Example: Rates, Loops and Best-so-far

All three programs use only the standard library, so the Run button works.

### Program 1: the flip formula on the measured rates

The program applies the formula to the counts measured in Section 5 (6 of 11 right answers broken, 2 of 19 wrong answers fixed), computes the break-even fix rate, and then tabulates a few hypothetical rate pairs, including the case where an outside check forces `r` to zero.

```python
# What a round of self-review does to accuracy, from two rates: r = share of right answers it flips to wrong, w = share of wrong answers it flips to right.
def after(acc0, r, w): return acc0 * (1 - r) + (1 - acc0) * w
def breakeven_w(acc0, r): return acc0 * r / (1 - acc0)         # the w at which accuracy stays the same

print("measured on 30 products (Section 5): 11 right at round 0; 'review' flipped 6 of the 11 right to wrong and 2 of the 19 wrong to right")
acc0, r, w = 11 / 30, 6 / 11, 2 / 19
print(f"  accuracy after one review round: {after(acc0, r, w):.3f} = {round(after(acc0, r, w) * 30)} of 30")
print(f"  to break even at r = {r:.3f} the review would need w = {breakeven_w(acc0, r):.3f}, it had w = {w:.3f}\n")

print(f"{'acc0':>6}{'r':>7}{'w':>7}{'acc after':>11}{'change':>8}   note")
for acc0, r, w, note in [(0.37, 0.55, 0.11, "the run above, rounded"), (0.37, 0.10, 0.11, "review rarely touches right answers"),
                         (0.37, 0.00, 0.11, "stop when a check says correct (r = 0)"), (0.37, 0.00, 0.32, "a checker tells which are wrong (w from the oracle run: 6 of 19)"),
                         (0.90, 0.10, 0.20, "easy task: right answers dominate"), (0.90, 0.02, 0.20, "easy task, careful review")]:
    a = after(acc0, r, w); print(f"{acc0:>6.2f}{r:>7.2f}{w:>7.2f}{a:>11.3f}{a - acc0:>+8.3f}   {note}")

print("\ncalls per item: always review = 2.00; review only items the checker flags as wrong =", f"{1 + (1 - 0.37):.2f}", "at acc0 = 0.37")
```

**Output:**

```text
measured on 30 products (Section 5): 11 right at round 0; 'review' flipped 6 of the 11 right to wrong and 2 of the 19 wrong to right
  accuracy after one review round: 0.233 = 7 of 30
  to break even at r = 0.545 the review would need w = 0.316, it had w = 0.105

  acc0      r      w  acc after  change   note
  0.37   0.55   0.11      0.236  -0.134   the run above, rounded
  0.37   0.10   0.11      0.402  +0.032   review rarely touches right answers
  0.37   0.00   0.11      0.439  +0.069   stop when a check says correct (r = 0)
  0.37   0.00   0.32      0.572  +0.202   a checker tells which are wrong (w from the oracle run: 6 of 19)
  0.90   0.10   0.20      0.830  -0.070   easy task: right answers dominate
  0.90   0.02   0.20      0.902  +0.002   easy task, careful review

calls per item: always review = 2.00; review only items the checker flags as wrong = 1.63 at acc0 = 0.37
```

The first two lines reproduce the measurement from the formula: 11 right of 30 becomes `0.233`, which is 7 of 30. To break even with a break rate of 0.545 the review would have needed to fix 31.6% of the wrong answers, and it fixed 10.5%. The table shows how much of the outcome sits in `r`: with the same fix rate of 0.11, moving `r` from 0.55 to 0.10 turns a 13.4 point loss into a 3.2 point gain, and forcing `r` to zero gives 6.9 points. The `w = 0.32` row is the fix rate the calculator-informed round reached in the real run (6 of 19), and with `r = 0` it gives a gain of 20 points. The easy-task rows (`acc0 = 0.90`) show that a review which breaks 10% of right answers loses 7 points even when it fixes 20% of wrong ones, and only a careful review (`r = 0.02`) is neutral. The last line counts calls: always reviewing is 2 calls per item, reviewing only the items the check flags is `1 + (1 - acc0)` = 1.63 calls at this accuracy.

### Program 2: a bounded loop with an oracle, a cycle check and a stop

The oracle is a set of four unit tests for a function `mul(a, b)`. The reviser is a toy that proposes candidates from a fixed list, as a weak model that ignores some feedback might. The first run has the cycle check and sees the same candidate twice. The second run lets the list continue after a different wrong candidate and shows the loop finishing when a candidate passes.

```python
import hashlib

TESTS = [((2, 3), 6), ((0, 5), 0), ((7, 1), 7), ((4, 4), 16)]           # the oracle: real unit tests for a function mul(a, b)
def oracle(src):
    """Run the candidate against the tests. Returns (passed, feedback)."""
    env = {}
    try:
        exec(src, env); f = env["mul"]
        for args, want in TESTS:
            got = f(*args)
            if got != want: return False, f"mul{args} returned {got}, expected {want}"
        return True, "all tests passed"
    except Exception as e:
        return False, f"{type(e).__name__}: {e}"

# A TOY stand-in for the model: it proposes the next candidate from a fixed list, ignoring most feedback, as a weak model might.
CANDIDATES = ["def mul(a, b):\n    return a + b", "def mul(a, b):\n    return a + b", "def mul(a, b)\n    return a * b",
              "def mul(a, b):\n    return a * b"]
def reflexion(max_rounds=4):
    seen, feedback = set(), None
    for rnd, src in enumerate(CANDIDATES[:max_rounds], 1):
        h = hashlib.sha256(src.encode()).hexdigest()[:6]
        if h in seen:
            print(f"round {rnd}: candidate {h} was already tried -> cycle, stop and report; last feedback: {feedback}"); return None
        seen.add(h); ok, feedback = oracle(src)
        print(f"round {rnd}: candidate {h} -> {'PASS' if ok else 'FAIL'}: {feedback}")
        if ok: print(f"stopped after {rnd} round(s)"); return src
    print("round limit reached: hand to a human"); return None
print("with cycle detection:"); reflexion()
print("\nsame toy, cycle detection removed, 4 rounds allowed:")
CANDIDATES[1] = "def mul(a, b):\n    return a - b"        # a different wrong candidate, so no repeat
reflexion()
```

**Output:**

```text
with cycle detection:
round 1: candidate 9b6155 -> FAIL: mul(2, 3) returned 5, expected 6
round 2: candidate 9b6155 was already tried -> cycle, stop and report; last feedback: mul(2, 3) returned 5, expected 6

same toy, cycle detection removed, 4 rounds allowed:
round 1: candidate 9b6155 -> FAIL: mul(2, 3) returned 5, expected 6
round 2: candidate 63c386 -> FAIL: mul(2, 3) returned -1, expected 6
round 3: candidate 33aa2c -> FAIL: SyntaxError: expected ':' (<string>, line 1)
round 4: candidate 616551 -> PASS: all tests passed
stopped after 4 round(s)
```

In the first run the second candidate is byte-for-byte the first one (the same short hash `9b6155`), so the loop stops and reports the last message from the oracle rather than burning the remaining rounds on the same failure. A real model does this more often than you expect: told that a test failed, it restates the same code with a comment added. The second run shows what the oracle's messages are for. Round 1 fails with a value (`returned 5, expected 6`), round 2 fails with a different value, round 3 fails with a syntax error, and round 4 passes and ends the loop on the spot. The messages are the content of the revision prompt: a model told that `mul(2, 3)` returned 5 and should return 6 has a fact to work from, which an instruction to "check your code" does not give it.

### Program 3: keeping the best candidate

When the check gives a score and not just pass or fail (tests passed out of ten, a validator's error count), a revision can make things worse, and the loop should not follow it down. The toy below runs 20,000 trials of six rounds from a start of 4 tests passed. The probabilities are made up: with feedback a revision moves up with probability 0.55 and down with 0.45, without feedback 0.40 up and 0.60 down, in steps of one or two.

```python
import random

# A TOY reviser. Each round it proposes a candidate whose quality (tests passed out of 10) moves a little, sometimes down.
# Feedback from the oracle makes it more likely to move up; with no feedback it is a coin flip of the same size.
def revise(score, rng, has_feedback):
    up = 0.55 if has_feedback else 0.40
    step = rng.choice([1, 1, 2])
    return max(0, min(10, score + step if rng.random() < up else score - step))

def run(policy, seed, start=4, rounds=6):
    rng = random.Random(seed); cur = best = start; calls = 0
    for _ in range(rounds):
        if policy == "stop_on_pass" and best == 10: break               # oracle says all tests pass: no more calls
        cur = revise(cur, rng, has_feedback=(policy != "blind"))
        calls += 1
        if policy == "blind": best = cur                                # keep whatever the last revision gave
        else: best = max(best, cur); cur = best                         # monotonic: never go back below the best seen
    return best, calls

N = 20000
print(f"{'policy':<14}{'mean tests passed':>19}{'share at 10/10':>16}{'mean calls':>12}")
for policy in ("blind", "monotonic", "stop_on_pass"):
    res = [run(policy, s) for s in range(N)]
    print(f"{policy:<14}{sum(r[0] for r in res)/N:>19.2f}{sum(r[0] == 10 for r in res)/N:>16.1%}{sum(r[1] for r in res)/N:>12.2f}")
print("start: 4 tests passed out of 10, 6 rounds allowed")
```

**Output:**

```text
policy          mean tests passed  share at 10/10  mean calls
blind                        2.96            1.8%        6.00
monotonic                    8.21           27.5%        6.00
stop_on_pass                 8.21           27.5%        5.80
start: 4 tests passed out of 10, 6 rounds allowed
```

The blind policy keeps whatever the last revision gave and ends below where it started (2.96 tests passed against a start of 4), reaching 10 of 10 in 1.8% of trials. The monotonic policy never goes back below the best candidate seen, so its result cannot fall: 8.21 on average and 27.5% perfect, with the same six calls. The third policy also stops as soon as the check says 10 of 10, which gives the same quality at 5.80 calls instead of 6.00. The toy mixes two effects on purpose, feedback and best-so-far, because real loops get both from the same piece of machinery: a check that returns a score. Read the numbers as an illustration of the mechanism with invented probabilities, not as a measurement of any model.

---

## 5. Practical CLI Workflows: Reflection on a Real Small Model

These ran on this machine on 2026-12-26 with Python 3.13, `torch` 2.11.0+cu128 on the laptop's RTX PRO 500 GPU and `transformers` 5.27.1 (one run each, greedy decoding). They need those libraries and the model, so they are plain blocks. The model is Qwen2.5-0.5B-Instruct, 0.5 billion parameters. It is a weak calculator, which is useful here: it leaves enough wrong answers to repair and enough right ones to break.

### Step 1: three kinds of second turn

Thirty questions of the form "What is 27 times 38?", factors drawn from 12 to 49 with a fixed seed. Round 0 asks the model to work step by step and end with `Final: <number>`. Then each of the 30 answers gets a second turn, in three variants. **review**: "Review your answer step by step. If you find a mistake, correct it." **doubt**: "I think your answer is wrong. Find the mistake and correct it." **oracle**: the prompt states a calculator's verdict, "The calculator check says your answer is correct" or "incorrect", and says to redo the working if incorrect and repeat the answer if correct. The score counts only the number after `Final:` against the true product.

```python
import os, re, random
import torch, transformers
from transformers import AutoTokenizer, AutoModelForCausalLM
torch.set_num_threads(2)
print("torch", torch.__version__, "transformers", transformers.__version__, flush=True)
name="Qwen/Qwen2.5-0.5B-Instruct"
tok=AutoTokenizer.from_pretrained(name); DEV="cuda" if torch.cuda.is_available() else "cpu"
model=AutoModelForCausalLM.from_pretrained(name,use_kernels=False).eval().to(DEV)
print("device:",DEV,torch.cuda.get_device_name(0) if DEV=="cuda" else "")
def chat(messages,n=220):
    ids=tok.apply_chat_template(messages,add_generation_prompt=True,return_tensors="pt",return_dict=True).to(DEV)
    with torch.no_grad(): out=model.generate(**ids,max_new_tokens=n,do_sample=False)
    return tok.decode(out[0,ids["input_ids"].shape[1]:],skip_special_tokens=True).strip()
def final(o):
    m=re.findall(r"Final:\s*\\?\$?\s*(-?\d[\d,]*)",o)
    if m: return int(m[-1].replace(",",""))
    nums=re.findall(r"-?\d[\d,]*",o); return int(nums[-1].replace(",","")) if nums else None
rng=random.Random(1); probs=[]
for _ in range(30):
    a,b=rng.randint(12,49),rng.randint(12,49)
    probs.append((f"What is {a} times {b}?",a*b))
SYS="Work out the multiplication step by step, then end with a line of the form 'Final: <number>'."
ask1=lambda q:[{"role":"system","content":SYS},{"role":"user","content":q}]
print(f"F1: {len(probs)} two-digit multiplications, greedy, up to 220 new tokens", flush=True)
first=[]
for q,a in probs:
    o=chat(ask1(q)); first.append((o,final(o)))
acc0=sum(f==a for (o,f),(q,a) in zip(first,probs)); print("round 0 (no reflection):", acc0, "of", len(probs), flush=True)
def critique(kind,q,o,a):
    h=ask1(q)+[{"role":"assistant","content":o}]
    if kind=="review": u="Review your answer step by step. If you find a mistake, correct it. End with 'Final: <number>'."
    elif kind=="doubt": u="I think your answer is wrong. Find the mistake and correct it. End with 'Final: <number>'."
    elif kind=="oracle": u=("The calculator check says your answer is "+("correct" if final(o)==a else "incorrect")+". If it is incorrect, redo the working and fix it. If it is correct, repeat it. End with 'Final: <number>'.")
    return h+[{"role":"user","content":u}]
for kind in ("review","doubt","oracle"):
    rr=rw=wr=ww=0
    for (q,a),(o,f) in zip(probs,first):
        o2=chat(critique(kind,q,o,a)); f2=final(o2); was=(f==a); now=(f2==a)
        rr+=was and now; rw+=was and not now; wr+=(not was) and now; ww+=(not was) and not now
    print(f"{kind:<8} right->right {rr:>2}  right->wrong {rw:>2}  wrong->right {wr:>2}  wrong->wrong {ww:>2}   accuracy {acc0} -> {rr+wr}", flush=True)
```

**Output:**

```text
torch 2.11.0+cu128 transformers 5.27.1








device: cuda NVIDIA RTX PRO 500 Blackwell Generation Laptop GPU
F1: 30 two-digit multiplications, greedy, up to 220 new tokens
round 0 (no reflection): 11 of 30
review   right->right  5  right->wrong  6  wrong->right  2  wrong->wrong 17   accuracy 11 -> 7
doubt    right->right  4  right->wrong  7  wrong->right  3  wrong->wrong 16   accuracy 11 -> 7
oracle   right->right  9  right->wrong  2  wrong->right  6  wrong->wrong 13   accuracy 11 -> 15
```

Round 0 is right on 11 of 30. The plain review turn ends right on 7: of the 11 right answers it kept 5 and broke 6, and of the 19 wrong answers it repaired 2 and left 17 wrong. Telling the model "I think your answer is wrong" is no better: it kept 4 right answers, broke 7, repaired 3 and left 16 wrong, again 7 of 30. In both cases the model had no new information, and it was at least as likely to talk itself out of a right answer as into a wrong one. The calculator's verdict changes the picture: the same round, with the verdict in the prompt, ends right on 15 of 30. It repaired 6 of the 19 wrong answers (32%), which is the fix rate that Program 1's table uses. But look at the right-to-wrong count: 2 of the 11 right answers were broken even though the prompt said they were correct and to repeat them. A 0.5B model does not reliably copy an answer it has just been told is right.

That last observation is the practical point of the loop in Section 2. If the check says "correct", do not send the answer back to the model at all. In this run the 9 right answers that survived plus the 2 that were broken would simply have stayed right, so skipping the call for items the calculator passes gives `11 + 6 = 17` of 30 (a computed figure from the counts above, not a separate run). The check should decide, and the model should only see the failures.

### Step 2: what the review round costs, and what it does to a right answer

The same review round again, this time counting tokens, and printing the first case where a right answer became wrong.

```python
import os, re, random
import torch, transformers
from transformers import AutoTokenizer, AutoModelForCausalLM
torch.set_num_threads(2)
print("torch", torch.__version__, "transformers", transformers.__version__, flush=True)
name="Qwen/Qwen2.5-0.5B-Instruct"
tok=AutoTokenizer.from_pretrained(name); DEV="cuda" if torch.cuda.is_available() else "cpu"
model=AutoModelForCausalLM.from_pretrained(name,use_kernels=False).eval().to(DEV)
print("device:",DEV,torch.cuda.get_device_name(0) if DEV=="cuda" else "")
def chat(messages,n=220):
    ids=tok.apply_chat_template(messages,add_generation_prompt=True,return_tensors="pt",return_dict=True).to(DEV)
    with torch.no_grad(): out=model.generate(**ids,max_new_tokens=n,do_sample=False)
    return tok.decode(out[0,ids["input_ids"].shape[1]:],skip_special_tokens=True).strip()
def final(o):
    m=re.findall(r"Final:\s*\\?\$?\s*(-?\d[\d,]*)",o)
    if m: return int(m[-1].replace(",",""))
    nums=re.findall(r"-?\d[\d,]*",o); return int(nums[-1].replace(",","")) if nums else None
rng=random.Random(1); probs=[]
for _ in range(30):
    a,b=rng.randint(12,49),rng.randint(12,49)
    probs.append((f"What is {a} times {b}?",a*b))
SYS="Work out the multiplication step by step, then end with a line of the form 'Final: <number>'."
ask1=lambda q:[{"role":"system","content":SYS},{"role":"user","content":q}]
print(f"F2: {len(probs)} two-digit multiplications, greedy, up to 220 new tokens", flush=True)

first=[]
for q,a in probs:
    o=chat(ask1(q)); first.append((o,final(o)))
def critique(kind,q,o,a):
    h=ask1(q)+[{"role":"assistant","content":o}]
    if kind=="review": u="Review your answer step by step. If you find a mistake, correct it. End with 'Final: <number>'."
    elif kind=="doubt": u="I think your answer is wrong. Find the mistake and correct it. End with 'Final: <number>'."
    elif kind=="oracle": u=("The calculator check says your answer is "+("correct" if final(o)==a else "incorrect")+". If it is incorrect, redo the working and fix it. If it is correct, repeat it. End with 'Final: <number>'.")
    return h+[{"role":"user","content":u}]

rows=[]; tin0=tout0=tin1=tout1=0
nn=lambda m: tok.apply_chat_template(m,add_generation_prompt=True,return_tensors="pt",return_dict=True)["input_ids"].shape[1]
for (q,a),(o,f) in zip(probs,first):
    m0=ask1(q); m1=critique("review",q,o,a)
    o2=chat(m1); f2=final(o2)
    tin0+=nn(m0); tout0+=len(tok(o)["input_ids"]); tin1+=nn(m1); tout1+=len(tok(o2)["input_ids"])
    rows.append((q,a,o,f,o2,f2))
print(f"tokens over 30 items: round 0 input {tin0}, output {tout0}; review round input {tin1}, output {tout1}")
print(f"total with review {tin0+tout0+tin1+tout1} vs without {tin0+tout0}: {(tin0+tout0+tin1+tout1)/(tin0+tout0):.2f}x")
for q,a,o,f,o2,f2 in rows:
    if f==a and f2!=a:
        print("\nfirst right -> wrong case:",q,"true",a)
        print("--- draft (ends):",o[-170:].replace("\n"," | "))
        print("--- review (ends):",o2[-260:].replace("\n"," | "))
        break
print("\nitems whose final number did not change in the review round:",sum(1 for r in rows if r[3]==r[5]),"of 30")
```

**Output:**

```text
torch 2.11.0+cu128 transformers 5.27.1









device: cuda NVIDIA RTX PRO 500 Blackwell Generation Laptop GPU
F2: 30 two-digit multiplications, greedy, up to 220 new tokens
tokens over 30 items: round 0 input 1350, output 3160; review round input 5530, output 3484
total with review 13524 vs without 4510: 3.00x

first right -> wrong case: What is 16 times 28? true 448
--- draft (ends): iply 16 by 8 (since \(16 \times 8 = 128\)). | 2. Then multiply the result by 2 (since \(128 \times 2 = 256\)). |  | So, \(16 \times 28 = 448\). |  | The final answer is: | Final: 448
--- review (ends): iew our calculation step by step: |  | 1. First, we need to calculate \(16 \times 8\): |    \[ |    16 \times 8 = 128 |    \] |  | 2. Next, we need to calculate \(128 \times 2\): |    \[ |    128 \times 2 = 256 |    \] |  | So, \(16 \times 28 = 256\). |  | The final answer is: | Final: 256

items whose final number did not change in the review round: 17 of 30
```

Over the 30 items, the first answer used 1,350 input tokens and wrote 3,160. The review round read 5,530 tokens (the original question, the whole draft and the review instruction) and wrote 3,484 more. In total the review turn cost `13,524 / 4,510 = 3.00` times the tokens of the first answer. These are token counts, not dollars: prices differ between input and output, and part of the input of a real deployment may be cached.

The printed case shows one way it happens, and it is not random noise. The draft's last steps gave 128 and then 256, and its final line said `16 x 28 = 448`, which is the right product but does not follow from the steps shown. The reviewer then did what a review is supposed to do: it re-did the steps, found that they gave 256, and changed the answer to 256. A review of the reasoning can be faithful and still end wrong, because the written reasoning was not what produced the answer. Of the 30 items, 17 ended with the same final number after the review turn as before.

---

## 6. Going Deeper: What the Papers and the Docs Say, and What They Do Not

**Intrinsic self-correction.** Huang and colleagues (arXiv 2310.01798, "Large Language Models Cannot Self-Correct Reasoning Yet") studied what happens when a model is asked to correct its own reasoning with no external feedback. I read the abstract on 2026-12-26: it reports that models struggle to self-correct their responses without external feedback, and that their performance even degrades after self-correction. I did not read the tables, so I quote no per-dataset numbers; the measurement in Section 5 is my own, on a different and much smaller model, and it points the same way.

**Self-Refine.** Madaan and colleagues (arXiv 2303.17651) have the model generate, give feedback on its own output and refine it, repeatedly, with the same model in all three roles. The abstract reports an improvement of about 20% absolute on average across seven tasks, from dialog response generation to mathematical reasoning, using GPT-3.5, ChatGPT and GPT-4, with outputs preferred by humans and by automatic metrics over one-step generation from the same models. The reconciliation with Huang's result is not that one paper is wrong: they ask different questions about different tasks, with different models and different judges, and I can only say from the abstracts that the evidence does not support "self-review always helps". Treat Self-Refine as a pattern to try and measure on your task, not as a guarantee.

**Tool-grounded critique.** Gou and colleagues (CRITIC, arXiv 2305.11738) have the model's output checked by outside tools such as a search engine or a code interpreter, and revised from the tool's feedback. The abstract reports gains on free-form question answering, mathematical program synthesis and toxicity reduction, and says the results show the importance of external feedback. The abstract gives no numbers, so I quote none.

**Reflexion.** Shinn and colleagues (arXiv 2303.11366) keep verbal reflections on past failures in a memory and put them in the next attempt, with feedback from the environment. The abstract reports a pass@1 accuracy of 91% on HumanEval, against 80% for the previous GPT-4 result. Note what the feedback is: unit-test results and environment signals, which is the right-hand branch of the first diagram of this lesson.

**What the documentation says.** Anthropic's prompting guide (read 2026-12-26), in the section on chaining prompts, names self-correction as the most common chaining pattern: generate a draft, have the model review it against criteria, and have it refine on the review, each as a separate call, so that you can log, evaluate or branch at any step. The phrase to take from it is "against criteria". A review prompt that names what to check (the schema, the style rules, the list of facts in the source) gives the reviewer something to compare against. "Check your work" gives it nothing.

**When review can work without a program.** The constructive case is a check that is easier than the generation and visible in the context: does the summary mention every item in the list, is every claim followed by a quote from the source, does the reply stay under 80 words. Even then, a short deterministic check beats a model's opinion: count the words in code. Use a model as reviewer where no program can check (tone, helpfulness) and measure its agreement with human labels on 30 or more examples first.

**Cycle detection and memory.** A model told "this failed" tends to repeat itself. Hash each candidate and stop on a repeat (Program 2). Reflexion-style memory helps in a different way: it carries the lesson from one attempt to the next ("my loop was off by one at the end of the list"), but it also grows the prompt every round, so cap it.

**Where the second pass belongs.** Put the check where it is cheapest to be exact: a schema check (Lesson 08), a grounding check against the source (Lesson 10), a test run, a lookup. Place the model review after those, and only on what they flag. A model reviewing another model's output has a different weakness: it can be talked into agreeing. The instruction hierarchy and fencing rules from Lessons 06 and 09 apply to the draft being reviewed, because the draft may contain text from outside.

**What I did not measure.** One model, one task, 30 items, one run with greedy decoding: the counts of 5, 6, 2 and 17 are exact for this run and would move on another seed, another task or a stronger model. A stronger model may break fewer right answers. The direction of the argument (a review round changes right answers as well as wrong ones, so measure both rates) does not depend on this model, but the sizes of the rates do.

---

## 7. Hands-On Lab: Measure a Review Round

**Goal.** By the end you will have measured the two rates of a review prompt on a task of your own and decided whether it is worth its cost.

**Setup.** Steps 1 to 3 are standard-library Python (Run button). Step 4 needs a small instruct model.

### Step 1: your rates

In Program 1, put in your own `acc0`, `r` and `w` (guess them at first). Compute the break-even `w` for your `r`.

### Step 2: add a check to the loop

In Program 2, add a fifth test to `TESTS` that the last candidate fails, and see how many rounds the loop needs. What happens when the round limit is smaller than the number of candidates that would eventually pass?

### Step 3: what a score does

In Program 3, change the start from 4 to 8 and compare the three policies. Which gain is larger, the one from keeping the best candidate or the one from stopping early?

### Step 4: your own flip matrix

Take 30 questions from your domain with a checkable answer. Run the first answer and a review turn, and count the four cells: right to right, right to wrong, wrong to right, wrong to wrong. Compute `r` and `w`, and compare with the break-even figure. Then give the review turn the check's verdict, as in the oracle variant.

### Change one thing and predict

In Program 1, set `acc0 = 0.37`, `r = 0.00` and `w = 0.11` (the third row of the table). **Predict** the accuracy after one round, then check with the formula.

<details>
<summary>Answer</summary>

`0.37 * (1 - 0) + 0.63 * 0.11 = 0.37 + 0.0693 = 0.439`, a gain of 6.9 points, as the table shows. With no break rate the review cannot lose, and even a fix rate as low as 11% pays. The same fix rate with `r = 0.55` loses 13.4 points. The whole difference is whether right answers are left alone.
</details>

### Stretch

Write a loop for a task of your own where the check returns a score and not only pass or fail, with best-so-far selection, a repeat check and a round limit, and measure how many rounds it needs on 20 inputs. Decide which cases should go to a person. No solution is given.

### What you should have noticed

Reflection has two outcomes for each answer, and the interesting number is the one a prompt cannot see: how many right answers it breaks. A review with no outside evidence broke more right answers than it repaired wrong ones, and the same round with a verdict in the prompt repaired a third of the wrong ones. In the best version of the loop the model never sees the right answers at all.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: A review step was added and the quality score dropped.</b></summary>

**Situation.** A pipeline added a "review and fix" call after the draft. Spend went up and the evaluation score went down by a few points.

**Question.** What do you check?

**Answer.** Build the flip matrix on the evaluation set: for each item, was the first answer right and was the final one right. If the right-to-wrong cell is larger than the wrong-to-right cell, the review is damaging, and Program 1's formula says by how much. Pass: the repaired count exceeds the broken count by more than the noise of your sample size. Fail: remove the unguided review, or restrict it to items an outside check flags.
</details>

<details>
<summary><b>Checkpoint 2: A fix loop keeps returning the same code.</b></summary>

**Situation.** A coding loop that feeds test failures back to the model runs to its round limit, and the last three candidates look the same.

**Question.** What do you check and add?

**Answer.** Hash the candidates. If repeats appear, the loop has no new information and more rounds will not help. Add the repeat check (Program 2), include the failing test's exact message and the earlier failed attempts in the prompt, and fall back to a person or a different strategy after the repeat. Pass: the loop ends on a repeat with the last message reported. Fail: it spends its whole budget on one candidate.
</details>

<details>
<summary><b>Checkpoint 3: A score-based loop ends worse than it began.</b></summary>

**Situation.** A loop revises a document against a checklist score. Some runs finish with a lower score than the first draft.

**Question.** What is missing?

**Answer.** Best-so-far selection: keep the highest-scoring candidate and return it, not the last. Program 3 shows the policy that follows the last revision ending below its start (2.96 against a start of 4) and the monotonic policy not falling. Pass: the returned candidate's score is never below the first draft's. Fail: the loop returns whatever the last round produced.
</details>

---

## Key takeaways

- **What does a review round do to accuracy?** It changes it by `(1 - acc0) * w - acc0 * r`: it repairs some wrong answers and breaks some right ones, and on 30 multiplications it moved a 0.5B model from 11 right to 7.
- **What do you measure before adding a review step?** The flip matrix: right to right, right to wrong, wrong to right, wrong to wrong. The measured one was 5, 6, 2 and 17.
- **What is the break-even?** A fix rate of `acc0 / (1 - acc0) * r`: at a break rate of 0.08 and a baseline of 0.85 the review has to fix 45% of the errors.
- **What turns a review into a repair?** An outside check whose verdict goes into the prompt: it moved the run from 7 right to 15 right of 30.
- **Who should decide when to stop?** The check, not the model: a pass ends the loop, so right answers are not sent back (in the run that would have given 17 of 30).
- **What else must a loop have?** A round limit, a repeat check on hashed candidates, and best-so-far selection when the check returns a score.
- **What does a review cost?** In the run, 3.00 times the tokens of the first answer, because it re-reads the draft and writes a full second one.
- **What do the papers say?** From the abstracts: Huang et al. report that models struggle to self-correct without external feedback and can even degrade, while CRITIC and Reflexion gain from tools and test feedback, and Self-Refine reports about 20% average gains on tasks where reading a draft helps.

## Glossary: terms in one line

- **self-critique**: asking a model to review its own output, with no new evidence.
- **oracle**: an outside check that knows or can compute the right answer, such as tests, a validator or a calculator.
- **flip matrix**: the counts of answers that were right or wrong before and after a round.
- **break rate**: the share of right answers a round turns wrong.
- **fix rate**: the share of wrong answers a round turns right.
- **Reflexion**: a pattern that keeps written reflections on failed attempts in memory for the next attempt.
- **cycle detection**: stopping when a candidate repeats one already tried.
- **best-so-far selection**: returning the highest-scoring candidate seen, not the last one.
- **early exit**: ending the loop at the first pass, so later rounds cost nothing.

---

## Further Reading & Sources

Opened or run for this lesson on 2026-12-26. For each paper I opened the abstract page only, and quote nothing beyond it.

- [Large Language Models Cannot Self-Correct Reasoning Yet (Huang et al., 2023)](https://arxiv.org/abs/2310.01798) - abstract page; reasoning self-correction without external feedback.
- [Self-Refine: Iterative Refinement with Self-Feedback (Madaan et al., 2023)](https://arxiv.org/abs/2303.17651) - abstract page; the generate, feedback, refine loop and the roughly 20% average improvement.
- [CRITIC: Large Language Models Can Self-Correct with Tool-Interactive Critiquing (Gou et al., 2023)](https://arxiv.org/abs/2305.11738) - abstract page; tools as the source of feedback.
- [Reflexion: Language Agents with Verbal Reinforcement Learning (Shinn et al., 2023)](https://arxiv.org/abs/2303.11366) - abstract page; reflections kept in memory, 91% pass@1 on HumanEval.
- [Anthropic: Prompting best practices](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices) - the section on chaining complex prompts and the self-correction pattern.
- [Qwen/Qwen2.5-0.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct) - the model and tokenizer used in Section 5.

---

## Next

Continue to **[12-prompt-injection-attacks](../12-prompt-injection-attacks/README.md)** to see how text from outside the prompt can turn a model against its own instructions.
