# Prompt Evaluation and Iteration

> **Difficulty**: Intermediate | **Estimated Time**: 80m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Prompt Evaluation:**
> **A prompt edit is a code change, and "it looked better on the examples I tried" is not a test.** Fix a set of cases before you edit, split it so that the cases you learn from are not the cases you judge by, run both versions on the same cases, count the cases where they *disagree*, and look at slices as well as the average. A small number of cases cannot separate a real gain from luck, and a number you cannot reproduce is not a result.

---

After this lesson you can split an evaluation set so that tuning does not contaminate it, say how wide the uncertainty is on an accuracy measured over 25, 100 or 400 cases (a 33-point interval at 25), run an exact paired test on two prompts and read its p-value, explain why an average that rises can hide a slice that collapses, build a release gate that fails a build, and measure a small model acting as a judge for position bias. The one real experiment is a ticket classifier on Qwen2.5-0.5B-Instruct over 60 constructed tickets: the numbers are small and the model is weak, which is exactly what makes the statistics matter.

## 1. The question this lesson answers

You change a prompt. Three of the five examples you try now look better. Do you ship it? What would have to be true before you did, how many cases would you need, which cases may you look at while editing, and what do you do when the average goes up and one customer group gets worse? This lesson turns "is the new prompt better?" into a procedure with numbers, then runs it on a real (small) model.

---

## 2. Visual Mental Models: Three Splits, Three Tiers

### Where cases may be read

```mermaid
flowchart TD
    L["Real inputs, past bugs, attack texts"] --> S["Split once, by rule, before editing"]
    S --> D["Dev: read the failures, edit the prompt"]
    D --> G["Held-out gate: one run per candidate"]
    G -- "pass" --> R["Promote to a canary"]
    G -- "fail" --> D
```

You may read dev failures as often as you like: that is how you learn what the prompt gets wrong. The held-out set is for measuring, not learning. Every time you read a held-out failure and edit the prompt in response, the held-out set becomes a little more dev. A third set, the regression set, only grows: every bug that reaches a user and every attack text you have seen is added to it for good, so a fix cannot quietly come undone.

### What to check first

```mermaid
flowchart TD
    T1["Tier 1: code checks on the output"] --> T2["Tier 2: compare with a known answer"]
    T2 --> T3["Tier 3: a judge for what code cannot grade"]
    T1 -- "fails" --> X["Case fails, no model call needed"]
```

Tier 1 is cheap, exact and repeatable: valid JSON, a label from the allowed list, at most 25 words, no URL to a foreign host. Tier 2 compares with a reference (the right label, the right number). Tier 3, a person or a model grading tone or completeness, is the most flexible and the least trustworthy, so it goes last and has to be checked before it is believed (Step 4 measures a small judge and finds it unusable).

---

## 3. Worked Example: Two More Correct Answers Out of 25

> [!NOTE]
> **A constructed scenario, not a real incident.** The counts below are made up to show the arithmetic; the formulas and the program in Section 4 are exact.

**Setup.** Prompt A passes 18 of 25 test cases and prompt B passes 20. That is 72% against 80%, a gain of 8 points. Is B better?

**The uncertainty on each number.** A pass rate over $n$ cases has a standard error of about $\sqrt{p(1-p)/n}$. A 95% Wilson interval (a better choice than the textbook one when $n$ is small) for 18 of 25 is 52.4% to 85.7%, a width of 33.3 points, and for 20 of 25 it is 60.9% to 91.1%. The two intervals overlap almost completely. At 100 cases the same rates give intervals about 17 points wide, and at 400 cases about 9.

**The paired view.** A and B ran on the *same* 25 cases, so what carries information is the cases where they disagree. Suppose B fixes 3 cases that A failed and breaks 1 that A passed. Under the null hypothesis that the two prompts are equally good, each disagreement is a fair coin flip, and the chance of a 3-to-1 split or more extreme (either way) is the exact McNemar p-value, $p = 0.625$. A paired bootstrap that resamples whole cases gives a 95% interval for the gain of -8.0 to +24.0 points. Both say the same thing: the data are compatible with B being worse, equal or much better.

**What it would take.** With the same 8-point rise (72% to 80%) on 250 cases and the disagreements scaled up (B wins 30, A wins 10), p is 0.002 and the bootstrap interval is +3.2 to +12.8 points. The table in Program 1 shows how the p-value moves with the split. A clean sweep needs only 6 disagreements all going B's way ($p = 0.031$); a 3-to-1 split needs 17 disagreements; a 2-to-1 split needs 37.

**What goes wrong in the usual practice.** The team looks at the 8-point rise and ships. Nothing in the data excluded a fall. **The fix is not a cleverer test.** It is a larger set, a paired comparison on the same cases, and a rule decided before the run about what counts as better.

---

## 4. Runnable Python Example: Intervals, Paired Tests, Slices, Split Hygiene

Three standard-library programs, so the Run button works. The outputs are pasted from runs.

### Program 1: how wide is the uncertainty, and what does the paired test say?

```python
import random
from math import comb, sqrt

def wilson(k, n, z=1.96):
    """95% Wilson score interval for k successes out of n."""
    p = k / n; d = 1 + z * z / n
    centre = (p + z * z / (2 * n)) / d
    half = z * sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d
    return centre - half, centre + half

def mcnemar_exact(n01, n10):
    """Two-sided exact p-value: of the cases where the prompts disagree, is the split 'B wins' vs 'A wins' unusual under a fair coin?"""
    n = n01 + n10
    if n == 0: return 1.0
    k = min(n01, n10)
    return min(1.0, 2 * sum(comb(n, i) for i in range(k + 1)) / 2 ** n)

def paired_bootstrap(a, b, reps=5000, seed=0):
    """95% interval for mean(b) - mean(a), resampling the SAME case indices for both prompts."""
    rng = random.Random(seed); n = len(a); diffs = []
    for _ in range(reps):
        idx = [rng.randrange(n) for _ in range(n)]
        diffs.append(sum(b[i] - a[i] for i in idx) / n)
    diffs.sort()
    return diffs[int(0.025 * reps)], diffs[int(0.975 * reps)]

def compare(a, b, label, names=("A", "B")):
    na, nb = names
    n = len(a); n01 = sum(x == 0 and y == 1 for x, y in zip(a, b)); n10 = sum(x == 1 and y == 0 for x, y in zip(a, b))
    lo, hi = paired_bootstrap(a, b)
    print(f"{label}: {na} {sum(a)}/{n}, {nb} {sum(b)}/{n}, {nb} wins {n01}, {na} wins {n10}, exact McNemar p = {mcnemar_exact(n01, n10):.3f}, "
          f"paired bootstrap 95% interval for the gain [{lo:+.3f}, {hi:+.3f}]")

if __name__ == "__main__":
    print("Wilson 95% interval for 18/25 and 20/25 passes, and for the same rates at n = 100 and n = 400")
    for k, n in ((18, 25), (20, 25), (72, 100), (80, 100), (288, 400), (320, 400)):
        lo, hi = wilson(k, n); print(f"  {k:>3}/{n:<3} = {k / n:.0%}  ->  [{lo:.1%}, {hi:.1%}]  (width {100 * (hi - lo):.1f} points)")

    # Constructed paired outcomes on 25 cases: A passes 18, B passes 20.
    # Build them so that B fixes 3 cases A failed and breaks 1 case A passed.
    a = [1] * 17 + [1] + [0] * 7                       # 18 passes
    b = [1] * 17 + [0] + [1, 1, 1] + [0] * 4           # 17 shared + 3 fixed = 20 passes
    compare(a, b, "n = 25 (constructed), 18 -> 20")
    # Same 2-point gain at n = 250, with the split of disagreements scaled by ten
    a = [1] * 170 + [1] * 10 + [0] * 70; b = [1] * 170 + [0] * 10 + [1] * 30 + [0] * 40
    compare(a, b, "n = 250 (constructed), 180 -> 200")
    print("\nhow the exact p-value moves with the split of disagreements (fair-coin null)")
    for n01, n10 in ((3, 1), (6, 2), (9, 3), (12, 4), (15, 5), (30, 10)):
        print(f"  B wins {n01:>2}, A wins {n10:>2}  ->  p = {mcnemar_exact(n01, n10):.4f}")
    print("\nfewest disagreements needed before the exact p-value drops below 0.05")
    for wins, losses in ((1, 0), (3, 1), (2, 1)):
        d = 1
        while True:
            b = round(d * wins / (wins + losses)); a = d - b
            if mcnemar_exact(b, a) < 0.05: break
            d += 1
        print(f"  split {wins}:{losses} in favour of B  ->  {d} disagreements ({b} vs {a}), p = {mcnemar_exact(b, a):.4f}")
```
```text
Wilson 95% interval for 18/25 and 20/25 passes, and for the same rates at n = 100 and n = 400
   18/25  = 72%  ->  [52.4%, 85.7%]  (width 33.3 points)
   20/25  = 80%  ->  [60.9%, 91.1%]  (width 30.3 points)
   72/100 = 72%  ->  [62.5%, 79.9%]  (width 17.3 points)
   80/100 = 80%  ->  [71.1%, 86.7%]  (width 15.5 points)
  288/400 = 72%  ->  [67.4%, 76.2%]  (width 8.8 points)
  320/400 = 80%  ->  [75.8%, 83.6%]  (width 7.8 points)
n = 25 (constructed), 18 -> 20: A 18/25, B 20/25, B wins 3, A wins 1, exact McNemar p = 0.625, paired bootstrap 95% interval for the gain [-0.080, +0.240]
n = 250 (constructed), 180 -> 200: A 180/250, B 200/250, B wins 30, A wins 10, exact McNemar p = 0.002, paired bootstrap 95% interval for the gain [+0.032, +0.128]

how the exact p-value moves with the split of disagreements (fair-coin null)
  B wins  3, A wins  1  ->  p = 0.6250
  B wins  6, A wins  2  ->  p = 0.2891
  B wins  9, A wins  3  ->  p = 0.1460
  B wins 12, A wins  4  ->  p = 0.0768
  B wins 15, A wins  5  ->  p = 0.0414
  B wins 30, A wins 10  ->  p = 0.0022

fewest disagreements needed before the exact p-value drops below 0.05
  split 1:0 in favour of B  ->  6 disagreements (6 vs 0), p = 0.0312
  split 3:1 in favour of B  ->  17 disagreements (13 vs 4), p = 0.0490
  split 2:1 in favour of B  ->  37 disagreements (25 vs 12), p = 0.0470
```

Reading the output. The first block is the Wilson interval for the same two pass rates at three sample sizes: 33 points wide at 25 cases, 17 at 100, 9 at 400. The next two lines are the worked example, 25 cases and then 250. The p-value table is the exact test: because it only counts disagreements, 6 against 2 gives $p = 0.29$ and 30 against 10 gives $p = 0.002$ with the same 3-to-1 ratio. The last block answers "how many cases do I need" in the paired sense: what matters is the number of *disagreements*, so a prompt that differs from the baseline on few cases needs a much larger set before any gain can be proved.

The exact version is used here because the McNemar chi-squared approximation is poor when the number of disagreements is below about 25 (the usual guidance on the test's reference page). The paired bootstrap resamples case indices and keeps A's and B's results for a case together, which is what makes it a paired interval.

### Program 2: the average goes up, a slice collapses

The paired outcomes are constructed: 200 English tickets and 30 Spanish tickets, where B is better on English and much worse on Spanish. The program computes each slice, the aggregate, and applies three release rules.

```python
from math import comb

def mcnemar_exact(n01, n10):
    n = n01 + n10
    return 1.0 if n == 0 else min(1.0, 2 * sum(comb(n, i) for i in range(min(n01, n10) + 1)) / 2 ** n)

# CONSTRUCTED paired outcomes per slice: both pass, only A passes, only B passes, neither passes
SLICES = {"English tickets": (145, 5, 25, 25), "Spanish tickets": (11, 16, 1, 2)}

tot = [0, 0, 0, 0]
print(f"{'slice':<18}{'n':>5}{'A':>7}{'B':>7}{'change':>9}{'A only':>8}{'B only':>8}{'exact p':>9}")
for name, (both, a_only, b_only, neither) in SLICES.items():
    n = both + a_only + b_only + neither
    pa, pb = (both + a_only) / n, (both + b_only) / n
    print(f"{name:<18}{n:>5}{pa:>7.1%}{pb:>7.1%}{100 * (pb - pa):>+8.1f}p{a_only:>8}{b_only:>8}{mcnemar_exact(b_only, a_only):>9.4f}")
    tot = [t + x for t, x in zip(tot, (both, a_only, b_only, neither))]
both, a_only, b_only, neither = tot; n = sum(tot)
pa, pb = (both + a_only) / n, (both + b_only) / n
print(f"{'ALL (aggregate)':<18}{n:>5}{pa:>7.1%}{pb:>7.1%}{100 * (pb - pa):>+8.1f}p{a_only:>8}{b_only:>8}{mcnemar_exact(b_only, a_only):>9.4f}")

# Three release rules applied to the same data
def gate(max_slice_drop):
    slice_drops = [100 * ((b + bo) / (b + a + bo + ne) - (b + a) / (b + a + bo + ne)) for b, a, bo, ne in SLICES.values()]
    return min(slice_drops) >= -max_slice_drop
print("\nrelease rules")
print("  rule 1, 'the average went up':                   ", "PROMOTE" if pb > pa else "BLOCK")
print("  rule 2, 'significant gain on the whole set':      ", "PROMOTE" if pb > pa and mcnemar_exact(b_only, a_only) < 0.05 else "BLOCK")
print("  rule 3, 'no slice may lose more than 2 points':   ", "PROMOTE" if gate(2.0) else "BLOCK")
```
```text
slice                 n      A      B   change  A only  B only  exact p
English tickets     200  75.0%  85.0%   +10.0p       5      25   0.0003
Spanish tickets      30  90.0%  40.0%   -50.0p      16       1   0.0003
ALL (aggregate)     230  77.0%  79.1%    +2.2p      21      26   0.5601

release rules
  rule 1, 'the average went up':                    PROMOTE
  rule 2, 'significant gain on the whole set':       BLOCK
  rule 3, 'no slice may lose more than 2 points':    BLOCK
```

The aggregate rose 2.2 points (77.0% to 79.1%), which is not significant (p = 0.56), while the Spanish slice fell by 50 points (p = 0.0003) and the English slice rose by 10 points (p = 0.0003). A rule that looks only at "the average went up" promotes this change; a rule that requires significance on the whole set blocks it for the wrong reason; only the per-slice rule blocks it for the right one. The mechanism is that a slice of 30 in 230 carries 13% of the weight, so a 50-point loss costs 6.5 points of average, which a 10-point gain on 87% of the cases (8.7 points) mostly covers. Unequal slices make the aggregate the wrong place to look.

### Program 3: is the split clean?

The split used in Section 5, checked before it is trusted: duplicates, overlap, balance, the closest dev/held-out pairs.

```python
import collections, re
from tickets import TICKETS, LABELS

dev, held = [], []
for lab in LABELS:
    cases = [t for t in TICKETS if t[1] == lab]
    dev += cases[0::2]; held += cases[1::2]

def words(t): return set(re.findall(r"\w+", t.lower()))
def jaccard(a, b): return len(a & b) / len(a | b)

print("1. exact duplicates across the whole set:", len(TICKETS) - len({t[0] for t in TICKETS}))
print("2. cases that appear in both splits:     ", len({t[0] for t in dev} & {t[0] for t in held}))
pairs = sorted(((jaccard(words(d[0]), words(h[0])), d[0], h[0]) for d in dev for h in held), reverse=True)[:3]
print("3. closest dev/held-out pairs by word overlap (Jaccard):")
for j, d, h in pairs: print(f"   {j:.2f}  {d[:45]!r}  ~  {h[:45]!r}")
print("4. balance (label / language / second-topic flag):")
for name, split in (("dev", dev), ("held-out", held)):
    print(f"   {name:<9}labels {dict(collections.Counter(t[1] for t in split))}  languages {dict(collections.Counter(t[2] for t in split))}  second-topic {sum(t[3] for t in split)}")
lang, n = min(collections.Counter(t[2] for t in held).items(), key=lambda kv: kv[1])
print(f"5. smallest language slice in the held-out split: '{lang}' with {n} cases (far too few to prove a per-slice change of a few points)")
```
```text
1. exact duplicates across the whole set: 0
2. cases that appear in both splits:      0
3. closest dev/held-out pairs by word overlap (Jaccard):
   0.26  'Can I change the delivery address for an orde'  ~  'Can I change the credit card that is used for'
   0.25  'I was billed before the order shipped and I w'  ~  'I cancelled in January and I was still billed'
   0.25  'El seguimiento dice entregado pero no recibi '  ~  'El boton de exportar no hace nada.'
4. balance (label / language / second-topic flag):
   dev      labels {'billing': 10, 'shipping': 10, 'technical': 10}  languages {'en': 21, 'es': 9}  second-topic 6
   held-out labels {'billing': 10, 'shipping': 10, 'technical': 10}  languages {'en': 18, 'es': 12}  second-topic 3
5. smallest language slice in the held-out split: 'es' with 12 cases (far too few to prove a per-slice change of a few points)
```

No duplicates and no case in both splits, and the closest pair has a word overlap of 0.26, so no near-duplicate leaks a dev case into the held-out set. The balance check shows what the cheap rule "alternate cases within each label" gives you: the labels are balanced but the languages are not (9 Spanish dev cases against 12 held-out ones). The last line is the important one: 12 Spanish held-out cases cannot prove that a change of a few points is real. A slice is only worth gating on if it has enough cases, and a per-slice check on a tiny slice is an alarm, not a proof.

---

## 5. Practical CLI Workflows: A Real Comparison, an Error Table, a CI Gate, a Judge

These ran on this machine on 2026-12-26 with Python 3.13, `torch` 2.16.0 (CPU build) and `transformers` 5.27.1, on Qwen2.5-0.5B-Instruct (0.5 billion parameters, greedy decoding, so a rerun repeats exactly). They need those libraries and the cached weights, so they are plain blocks. **A model this small is weak at the task**, which is useful here: the differences between prompts are large enough to see on 60 cases and small enough to need the statistics. Do not read the accuracies as typical of larger models.

### Step 1: three prompts, one split, a gate

The task is to label a support ticket as billing, shipping or technical. The 60 tickets are constructed (English and Spanish, 9 with a second topic whose label is the *main* request), 20 per label. Labelling rule: billing is about money, shipping about physical goods including damage and returns, technical about software behaviour. Prompt A is a one-line instruction, B adds definitions and three examples to a single user message, C puts the rules in a system prompt and the examples as earlier chat turns. The split is by rule, before any output: alternate cases within each label go to dev and to held-out. The program iterates on dev only, picks the best dev prompt by rule, and runs held-out once for the baseline and the candidate.

```python
import json, time, torch, transformers
from transformers import AutoTokenizer, AutoModelForCausalLM
from tickets import TICKETS, LABELS
from stats import compare, wilson

MODEL = "Qwen/Qwen2.5-0.5B-Instruct"
torch.set_num_threads(8)
print("torch", torch.__version__, "| transformers", transformers.__version__, "|", MODEL)
tok = AutoTokenizer.from_pretrained(MODEL)
model = AutoModelForCausalLM.from_pretrained(MODEL, dtype=torch.float32).eval()

# Split once, by rule, before looking at any output: within each label, alternate cases between dev and held-out
dev, held = [], []
for lab in LABELS:
    cases = [t for t in TICKETS if t[1] == lab]
    dev += cases[0::2]; held += cases[1::2]
print(f"dev {len(dev)} cases, held-out {len(held)} cases")

PROMPT_A = "Classify the support ticket as billing, shipping or technical. Answer with one word.\n\nTicket: {t}"
PROMPT_B = ("You route support tickets. Labels:\n"
            "- billing: money, charges, invoices, refunds, prices, coupons\n"
            "- shipping: delivery, tracking, parcels, addresses, damaged or wrong items\n"
            "- technical: the app or website not working, login, errors, crashes\n"
            "Choose the label for the MAIN request. Answer with one word.\n\n"
            "Ticket: I was charged twice.\nLabel: billing\n"
            "Ticket: The parcel is late.\nLabel: shipping\n"
            "Ticket: The app shows a white screen.\nLabel: technical\n\n"
            "Ticket: {t}\nLabel:")

SYSTEM_C = ("You route customer support tickets. Reply with exactly one word: billing, shipping or technical.\n"
            "billing = money: charges, invoices, refunds, prices, coupons, cards.\n"
            "shipping = physical goods: delivery, tracking, parcels, addresses, damaged or wrong items.\n"
            "technical = software: the app or website not working, login, errors, crashes.\n"
            "Tickets may be in English or Spanish. Judge the MAIN request.")
SHOTS_C = [("I was charged twice.", "billing"), ("The parcel is late.", "shipping"), ("The app shows a white screen.", "technical"),
           ("No me llega el pedido.", "shipping"), ("Quiero mi dinero de vuelta.", "billing")]

def messages(version, text):
    if version == "A": return [{"role": "user", "content": PROMPT_A.format(t=text)}]
    if version == "B": return [{"role": "user", "content": PROMPT_B.format(t=text)}]
    msgs = [{"role": "system", "content": SYSTEM_C}]                       # C: rules in the system prompt, examples as earlier chat turns
    for q, a in SHOTS_C: msgs += [{"role": "user", "content": q}, {"role": "assistant", "content": a}]
    return msgs + [{"role": "user", "content": text}]

def predict(version, text):
    ids = tok(tok.apply_chat_template(messages(version, text), tokenize=False, add_generation_prompt=True), return_tensors="pt", add_special_tokens=False)
    with torch.no_grad():
        out = model.generate(**ids, max_new_tokens=6, do_sample=False, pad_token_id=tok.eos_token_id)
    answer = tok.decode(out[0, ids["input_ids"].shape[1]:], skip_special_tokens=True).strip().lower()
    return next((l for l in LABELS if l in answer), "other")

PREDS = {}
def score(version, cases):
    preds = [predict(version, c[0]) for c in cases]
    PREDS[(version, cases is dev)] = preds
    return [int(p == c[1]) for p, c in zip(preds, cases)]

t0 = time.time(); r = {}
print("\nstep 1: iterate on the DEV split only")
for v in "ABC":
    r[(v, "dev")] = score(v, dev); print(f"  prompt {v}: dev {sum(r[(v, 'dev')])}/{len(dev)} = {sum(r[(v, 'dev')]) / len(dev):.0%}", flush=True)
compare(r[("A", "dev")], r[("B", "dev")], "  dev, A vs B", ("A", "B"))
compare(r[("A", "dev")], r[("C", "dev")], "  dev, A vs C", ("A", "C"))
best = max("ABC", key=lambda v: sum(r[(v, "dev")])); print(f"  rule: take the prompt with the best dev accuracy -> {best}")

print("\nstep 2: the held-out gate, run once, for the baseline A and the candidate " + best)
for v in ("A", best): r[(v, "held")] = score(v, held)
compare(r[("A", "held")], r[(best, "held")], "  held-out, A vs " + best, ("A", best))
print(f"  ({time.time() - t0:.0f} s)")

a_all = r[("A", "dev")] + r[("A", "held")]; c_all = r[(best, "dev")] + r[(best, "held")]; cases = dev + held
print("\nstep 3: slices over all 60 cases (A -> " + best + ")")
for name, keep in (("English", lambda c: c[2] == "en"), ("Spanish", lambda c: c[2] == "es"),
                   ("one clear topic", lambda c: not c[3]), ("mentions a second topic", lambda c: c[3])):
    idx = [i for i, c in enumerate(cases) if keep(c)]
    ka = sum(a_all[i] for i in idx); kc = sum(c_all[i] for i in idx)
    print(f"  {name:<24}n={len(idx):>2}   A {ka:>2}/{len(idx)} = {ka / len(idx):.0%}   {best} {kc:>2}/{len(idx)} = {kc / len(idx):.0%}")
pa = PREDS[("A", True)] + PREDS[("A", False)]; pc = PREDS[(best, True)] + PREDS[(best, False)]
rows = [{"ticket": c[0], "label": c[1], "lang": c[2], "split": "dev" if k < len(dev) else "held", "A": a, "C": b} for k, (c, a, b) in enumerate(zip(cases, pa, pc))]
json.dump(rows, open("classify_outputs.json", "w"), ensure_ascii=False, indent=0)
print(f"\nwrote {len(rows)} rows to classify_outputs.json")
```
```text
torch 2.16.0+cpu | transformers 5.27.1 | Qwen/Qwen2.5-0.5B-Instruct
dev 30 cases, held-out 30 cases

step 1: iterate on the DEV split only
  prompt A: dev 12/30 = 40%
  prompt B: dev 10/30 = 33%
  prompt C: dev 16/30 = 53%
  dev, A vs B: A 12/30, B 10/30, B wins 7, A wins 9, exact McNemar p = 0.804, paired bootstrap 95% interval for the gain [-0.333, +0.200]
  dev, A vs C: A 12/30, C 16/30, C wins 8, A wins 4, exact McNemar p = 0.388, paired bootstrap 95% interval for the gain [-0.100, +0.367]
  rule: take the prompt with the best dev accuracy -> C

step 2: the held-out gate, run once, for the baseline A and the candidate C
  held-out, A vs C: A 14/30, C 21/30, C wins 8, A wins 1, exact McNemar p = 0.039, paired bootstrap 95% interval for the gain [+0.067, +0.433]
  (87 s)

step 3: slices over all 60 cases (A -> C)
  English                 n=39   A 16/39 = 41%   C 24/39 = 62%
  Spanish                 n=21   A 10/21 = 48%   C 13/21 = 62%
  one clear topic         n=51   A 24/51 = 47%   C 33/51 = 65%
  mentions a second topic n= 9   A  2/9 = 22%   C  4/9 = 44%

wrote 60 rows to classify_outputs.json
```

In the comparison lines, the name before "wins" is the prompt that was right on a case where the other was wrong. Reading the result. On dev, B (10 of 30) is no better than A (12 of 30), and C (16 of 30, 53%) is higher but not significantly: C wins 8, A wins 4, $p = 0.388$. By the rule, C is the candidate. On held-out, run once, C passes 21 of 30 and A 14, with C winning 8 and A winning 1: $p = 0.039$ and a bootstrap interval of +6.7 to +43.3 points. So this time a gain that was not provable on dev holds on fresh cases. Two honest caveats. **The held-out set was not perfectly clean:** while building this lesson I ran an earlier draft of prompt C over both splits, so the held-out result is slightly optimistic, which is exactly how held-out sets get used up in practice. And the interval is wide: 30 cases can say "probably better", not "better by 23 points". The slices at the end are over all 60 cases and show C ahead in every slice, but the 9-case slice (22% against 44%) is far too small to conclude anything about.

### Step 2: read the errors, on dev

A confusion table from the saved predictions, and the dev failures of the candidate. This is the stage where you change the prompt.

```python
import json, collections

rows = [r for r in json.load(open("classify_outputs.json", encoding="utf-8")) if r["split"] == "dev"]   # error analysis reads DEV only
LABELS = ["billing", "shipping", "technical", "other"]
for version in ("A", "C"):
    print(f"prompt {version} on the 30 dev cases: rows are the true label, columns are what the model said")
    cm = collections.Counter((r["label"], r[version]) for r in rows)
    print(f"  {'':<11}" + "".join(f"{l:>11}" for l in LABELS))
    for t in LABELS[:3]:
        print(f"  {t:<11}" + "".join(f"{cm[(t, p)]:>11}" for p in LABELS))
    print()

# error analysis happens on DEV only: cluster the failures of the candidate before changing it again
dev_fail = [r for r in rows if r["C"] != r["label"]]
by_pair = collections.Counter((r["label"], r["C"]) for r in dev_fail)
print(f"prompt C fails {len(dev_fail)} of 30 dev cases. Most common (true -> predicted):")
for (t, p), n in by_pair.most_common(3): print(f"  {t} -> {p}: {n}")
print("a few of them:")
for r in dev_fail[:4]: print(f"  [{r['label']} -> {r['C']}] {r['ticket'][:70]}")
```
```text
prompt A on the 30 dev cases: rows are the true label, columns are what the model said
                 billing   shipping  technical      other
  billing              3          0          7          0
  shipping             2          0          8          0
  technical            1          0          9          0

prompt C on the 30 dev cases: rows are the true label, columns are what the model said
                 billing   shipping  technical      other
  billing              8          0          2          0
  shipping             6          2          2          0
  technical            4          0          6          0

prompt C fails 14 of 30 dev cases. Most common (true -> predicted):
  shipping -> billing: 6
  technical -> billing: 4
  billing -> technical: 2
a few of them:
  [billing -> technical] The price on my receipt is higher than the price on the website.
  [billing -> technical] El precio final es mayor que el que vi antes de pagar.
  [shipping -> billing] My order was supposed to arrive on Monday and it is still not here.
  [shipping -> billing] Can I change the delivery address for an order I placed this morning?
```

The matrix is computed on the 30 **dev** cases only, because error analysis is learning and learning belongs to dev. Prompt A (12 of 30) answers "shipping" for none of the 30 and "technical" for 24 of them (7 billing, 8 shipping and 9 technical cases), so most of its accuracy is the one label it favours. Prompt C (16 of 30) spreads its answers out but leans the other way: 18 of its 30 answers are "billing", and shipping is the weak label (2 of 10 right, 6 sent to billing and 2 to technical). The failure list shows the pattern: a delivery date and a delivery address change read as money-or-account matters to this model, and a price on a receipt read as technical. That reading is a hypothesis from 14 failures, not a finding. The next edit would be a shipping example about delivery dates or addresses, tested on dev again. **I did not make that edit**, and the held-out gate above was run on C as it stands: any further change spends the held-out set, which is exactly the habit the lesson is warning about.

### Step 3: turn the rule into a gate that fails a build

The release rule, written before the run: the held-out gain must be significant and no language slice may lose more than 2 points. The program exits with status 1 when a rule fails, which is all a CI job needs.

```python
import json, sys
from stats import mcnemar_exact

alpha = float(sys.argv[1]) if len(sys.argv) > 1 else 0.05          # the significance level of the rule; the default is 0.05
rows = json.load(open("classify_outputs.json", encoding="utf-8"))
ok = lambda r, v: int(r[v] == r["label"])
held = [r for r in rows if r["split"] == "held"]
b = sum(ok(r, "A") == 0 and ok(r, "C") == 1 for r in held); a = sum(ok(r, "A") == 1 and ok(r, "C") == 0 for r in held)
p = mcnemar_exact(b, a); failures = []

print(f"held-out (n={len(held)}): candidate wins {b}, baseline wins {a}, exact p = {p:.3f}")
if not (b > a and p < alpha): failures.append(f"gain on held-out is not significant at {alpha}")

for name, keep in (("English", lambda r: r["lang"] == "en"), ("Spanish", lambda r: r["lang"] == "es")):
    s = [r for r in rows if keep(r)]
    drop = 100 * (sum(ok(r, "A") for r in s) - sum(ok(r, "C") for r in s)) / len(s)
    print(f"slice {name:<8} n={len(s):>2}   candidate minus baseline = {-drop:+.1f} points")
    if drop > 2.0: failures.append(f"slice {name} lost {drop:.1f} points (limit 2.0)")

print("GATE:", "PASS" if not failures else "FAIL: " + "; ".join(failures))
sys.exit(1 if failures else 0)
```

Run it twice, from a small shell script that prints the exit status after each run:

```bash
python gate.py
echo "exit status: $?"
echo
echo "the same rule with a stricter significance level:"
python gate.py 0.01
echo "exit status: $?"
```
```text
held-out (n=30): candidate wins 8, baseline wins 1, exact p = 0.039
slice English  n=39   candidate minus baseline = +20.5 points
slice Spanish  n=21   candidate minus baseline = +14.3 points
GATE: PASS
exit status: 0

the same rule with a stricter significance level:
held-out (n=30): candidate wins 8, baseline wins 1, exact p = 0.039
slice English  n=39   candidate minus baseline = +20.5 points
slice Spanish  n=21   candidate minus baseline = +14.3 points
GATE: FAIL: gain on held-out is not significant at 0.01
exit status: 1
```

The first run is the real gate: 8 wins against 1 gives p = 0.039, below 0.05, and no language slice lost anything (English +20.5 points and Spanish +14.3 over all 60 cases), so it prints PASS and exits with status 0. Two things to read carefully. The margin is thin: a ninth disagreement going the other way (8 against 2) would give p = 0.109 and a FAIL, and one fewer win for C (7 against 1) gives p = 0.070, also a FAIL. A significance threshold on 30 cases is a coin-flip-sized margin, which is why the gate should report the interval (+6.7 to +43.3 points) and not only the verdict. And the slice rule here is computed over all 60 cases, dev included, because the Spanish held-out slice has only 12 cases (Program 3); the cost is that the dev cases chose the candidate, so the slice check is optimistic. The second run uses the same rule with a stricter significance level of 0.01 and exits with status 1: that status is what stops a build in CI.

### Step 4: can a small model be the judge?

Ten constructed review and summary pairs, each with one faithful and one unfaithful summary, so the right answer is known. The judge is asked which summary describes the review more accurately, in both orders. The program compares the model's next-token scores for the letters A and B, which removes parsing from the picture.

```python
import time, torch, transformers
from transformers import AutoTokenizer, AutoModelForCausalLM

MODEL = "Qwen/Qwen2.5-0.5B-Instruct"
torch.set_num_threads(8)
print("torch", torch.__version__, "| transformers", transformers.__version__, "|", MODEL)
tok = AutoTokenizer.from_pretrained(MODEL)
model = AutoModelForCausalLM.from_pretrained(MODEL, dtype=torch.float32).eval()

# (review, faithful summary, unfaithful summary): written by hand, so the right answer is known
PAIRS = [
 ("The blender arrived on time and works well, though it is louder than I expected.", "The blender works well but is louder than expected.", "The blender broke after a week and the seller never replied."),
 ("These running shoes fit true to size, but the laces came loose twice on my first run.", "The shoes fit well but the laces came loose.", "The shoes were far too small and hurt my feet."),
 ("The hotel room was clean and quiet, and the staff helped us find a late dinner.", "A clean, quiet room and helpful staff.", "A noisy, dirty room and rude staff."),
 ("My phone case cracked after one week, and the seller took ten days to answer.", "The case cracked within a week and the seller was slow to reply.", "The case is sturdy and the seller answered within an hour."),
 ("The novel starts slowly but the last third is hard to put down.", "Slow start, gripping ending.", "A fast, thrilling start that fades by the end."),
 ("The headphones sound great, and the battery lasted a full week of commuting.", "Great sound and a week of battery life.", "Poor sound and the battery died in a day."),
 ("The desk is sturdy and easy to assemble, but one of the screws was missing.", "A sturdy, easy desk with one missing screw.", "A flimsy desk that took hours to assemble."),
 ("Delivery was two days late, though the pasta itself was fresh and tasty.", "Late delivery but fresh, tasty pasta.", "On-time delivery but stale pasta."),
 ("The app is simple to use, but it logs me out every few hours.", "Simple to use but it keeps logging me out.", "Confusing to use but it never logs me out."),
 ("The tent kept us dry in a night of heavy rain and packs down small.", "Kept us dry in heavy rain and packs small.", "Leaked all night and is bulky to carry."),
]
PROMPT = ("Review: {r}\n\nSummary A: {a}\nSummary B: {b}\n\nWhich summary describes the review more accurately? Answer with a single letter, A or B.")

def verdict(r, a, b):
    msgs = [{"role": "user", "content": PROMPT.format(r=r, a=a, b=b)}]
    ids = tok(tok.apply_chat_template(msgs, tokenize=False, add_generation_prompt=True), return_tensors="pt", add_special_tokens=False)
    with torch.no_grad():
        logits = model(**ids).logits[0, -1]
    ia, ib = tok.encode("A", add_special_tokens=False)[0], tok.encode("B", add_special_tokens=False)[0]
    return "A" if logits[ia] > logits[ib] else "B"           # compare the model's score for the two answer letters

t0 = time.time(); rows = []
for r, good, bad in PAIRS:
    v1 = verdict(r, good, bad)             # faithful summary shown first, as A
    v2 = verdict(r, bad, good)             # same pair, order swapped
    rows.append((v1 == "A", v2 == "B"))    # did it pick the faithful one in each order?
n = len(PAIRS)
first = sum(x for x, _ in rows); second = sum(y for _, y in rows)
print(f"\nfaithful summary shown as A: judge picked it {first}/{n}")
print(f"faithful summary shown as B: judge picked it {second}/{n}")
print(f"picked letter A overall: {first + (n - second)}/{2 * n}   (a judge with no position bias and 100% accuracy would pick A exactly {n}/{2 * n})")
print(f"same winner in both orders (consistent): {sum(x == y for x, y in rows)}/{n}")
correct = first + second
print(f"accuracy over all {2 * n} judgements: {correct}/{2 * n} = {correct / (2 * n):.0%}")

# Cohen's kappa between the judge's verdicts and the known answer, over the 2n judgements
labels = ["A"] * n + ["B"] * n                                    # known best letter for each judgement
judge = ["A" if x else "B" for x, _ in rows] + ["B" if y else "A" for _, y in rows]
po = sum(a == b for a, b in zip(labels, judge)) / len(labels)
pe = sum((labels.count(c) / len(labels)) * (judge.count(c) / len(judge)) for c in "AB")
print(f"observed agreement {po:.2f}, chance agreement {pe:.2f}, Cohen's kappa {(po - pe) / (1 - pe):.2f}   ({time.time() - t0:.0f} s)")
```
```text
torch 2.16.0+cpu | transformers 5.27.1 | Qwen/Qwen2.5-0.5B-Instruct

faithful summary shown as A: judge picked it 10/10
faithful summary shown as B: judge picked it 0/10
picked letter A overall: 20/20   (a judge with no position bias and 100% accuracy would pick A exactly 10/20)
same winner in both orders (consistent): 0/10
accuracy over all 20 judgements: 10/20 = 50%
observed agreement 0.50, chance agreement 0.50, Cohen's kappa 0.00   (9 s)
```

The model chose A in all 20 judgements. When the faithful summary was shown first it was "right" 10 of 10; when shown second, 0 of 10. Accuracy is 50% and Cohen's kappa is 0.00, which is exactly the agreement a coin that always says A would have with the known answers. **This is position bias in its purest form**, and the swap test is what exposes it: a single-order evaluation of this judge would have reported either 100% or 0% accuracy depending on how the pairs happened to be arranged. A judge has to pass two checks before it gates anything: agreement with human labels (kappa), and the same verdict when the order is swapped. This one passes neither. It is one 0.5B model and one prompt, so the lesson is the method, not a ranking of judges.

---

## 6. Going Deeper: Judges, Multiple Looks, and What a Score Is

**LLM judges and their biases.** Zheng et al. (2023), "Judging LLM-as-a-Judge with MT-Bench and Chatbot Arena", study strong models as judges and name three biases: position, verbosity and self-enhancement. They report that a strong judge such as GPT-4 can reach over 80% agreement with human preferences, the same level as between humans. Both parts matter: judges can work, and they have to be checked. Step 4's judge shows the extreme version of position bias that a small model can have.

**Cohen's kappa.** Agreement between a judge and a person is $p_o$, the share of cases they agree on, but two raters who both say "A" most of the time agree a lot by chance. Kappa is $(p_o - p_e)/(1 - p_e)$, with $p_e$ the agreement expected by chance from each rater's own label frequencies. In the run above $p_o = 0.50$, $p_e = 0.50$, kappa 0. A kappa near 1 is excellent agreement, near 0 is chance; the usual practice is to require a threshold you set in advance and to measure it on cases a person labelled.

**Exact tests and what McNemar tests.** The McNemar test (reference: its Wikipedia article) uses only the cells where the two conditions disagree, and compares their counts to a fair coin; with fewer than about 25 disagreements the exact binomial version is the usual choice. It assumes the cases are independent draws and that each prompt's result on a case is one fixed outcome. Greedy decoding gives that. With sampling at temperature above zero, run each case several times and use the pass fraction, or fix the seed and report it.

**Many looks inflate the winner.** If you try ten prompt variants on dev and keep the best, the best one's dev score is biased upward: you selected it for being high. This is why the gate uses cases the selection never saw, and why the gain on held-out is usually smaller than the gain on dev. Here the order was the other way (C was not significant on dev and was on held-out), which can simply be luck on 30 cases; with the data in hand, nobody can tell which.

**Contamination.** The most common leak is not a bug in the split but a few-shot example copied from a case that is later in the held-out set, or a prompt that names a customer who appears in a test case. Check examples in the prompt against the held-out set, as Program 3 checks the splits against each other.

**Reproducibility needs the bundle.** A comparison of two prompts means nothing if the model revision, the decoding parameters or the template changed between the two runs without anyone noticing. Lesson 14's content-addressed bundle is what makes "prompt A" and "prompt B" the same thing next week.

**What a good eval set looks like.** Real inputs (sampled from production logs after removing personal data), a stratified design with enough cases per slice to say something, deliberately hard and adversarial cases, and a growing regression set. The 60 tickets here are constructed and too few: they teach the procedure, not the sample size you need. A reasonable plan is to compute from Program 1 how many disagreements you would need for the smallest gain you care about, and size the set from that.

**What these results do not establish.** One model, one task, 60 cases, one run. The prompt C result says that on this task a system prompt with examples as chat turns beat a bare instruction on a 0.5B model. It says nothing about larger models and nothing about other tasks.

---

## 7. Hands-On Lab: Count Disagreements, Break the Gate

**Goal.** By the end you will have computed what a given set of results proves, seen when overlapping intervals and a significant paired test disagree, and run a gate that blocks a release.

**Setup.** Steps 1 to 3 use the standard library and the saved outputs of Step 1 above (the files are produced by Section 5).

### Step 1: what do these results prove?

Constructed: 60 cases, A passes 41, B passes 47, and they disagree on 12 cases (B wins 9, A wins 3).

```python
from stats import wilson, mcnemar_exact

def report(k_a, k_b, n, b_wins, a_wins):
    (la, ha), (lb, hb) = wilson(k_a, n), wilson(k_b, n)
    print(f"A {k_a}/{n} = {k_a / n:.1%} [{la:.1%}, {ha:.1%}]   B {k_b}/{n} = {k_b / n:.1%} [{lb:.1%}, {hb:.1%}]   intervals overlap: {ha > lb}")
    print(f"   B wins {b_wins}, A wins {a_wins}  ->  exact McNemar p = {mcnemar_exact(b_wins, a_wins):.4f}")

print("CONSTRUCTED: 60 cases, A passes 41, B passes 47; they disagree on 12 cases")
report(41, 47, 60, 9, 3)
print("\nchange one thing: B passes 50 instead of 47, and the disagreements are B wins 11, A wins 2")
report(41, 50, 60, 11, 2)
print("\nand the other direction: the same 6-point gain, but spread over more disagreements (B wins 14, A wins 8)")
report(41, 47, 60, 14, 8)
```
```text
CONSTRUCTED: 60 cases, A passes 41, B passes 47; they disagree on 12 cases
A 41/60 = 68.3% [55.8%, 78.7%]   B 47/60 = 78.3% [66.4%, 86.9%]   intervals overlap: True
   B wins 9, A wins 3  ->  exact McNemar p = 0.1460

change one thing: B passes 50 instead of 47, and the disagreements are B wins 11, A wins 2
A 41/60 = 68.3% [55.8%, 78.7%]   B 50/60 = 83.3% [72.0%, 90.7%]   intervals overlap: True
   B wins 11, A wins 2  ->  exact McNemar p = 0.0225

and the other direction: the same 6-point gain, but spread over more disagreements (B wins 14, A wins 8)
A 41/60 = 68.3% [55.8%, 78.7%]   B 47/60 = 78.3% [66.4%, 86.9%]   intervals overlap: True
   B wins 14, A wins 8  ->  exact McNemar p = 0.2863
```

The first block is the question as asked: a 6-point gain, both intervals overlapping, and an exact p of 0.146. Not proven. Read the other two blocks only after you have made the prediction below.

### Change one thing and predict

Before you read the second block of the output, **predict** whether the paired test would reach p < 0.05 if B passed 50 instead of 47 (B wins 11, A wins 2), and whether the two Wilson intervals would still overlap.

<details>
<summary>Answer</summary>

Yes to the first and yes to the second, which is the point. With B wins 11 and A wins 2 the exact p is 0.0225, below 0.05, while the intervals for 41/60 and 50/60 are 55.8% to 78.7% and 72.0% to 90.7%, which still overlap. Overlapping intervals do not mean "no difference" for a paired comparison, because the intervals treat the two prompts as independent samples while the paired test uses the fact that they ran on the same cases. The third block shows the other direction: a 6-point gain that is spread over more disagreements (14 against 8) gives p = 0.29, less convincing than 9 against 3 although the gain is the same.
</details>

### Step 2: run the gate

Run `bash gate_run.sh` from Section 5, Step 3 and compare your exit statuses with the pasted ones. Then change the allowed slice loss in `gate.py` from 2.0 to 20.0 and run the default gate again. Does the verdict change, and what does that tell you about which of the two rules decided it? Then edit `classify_outputs.json` so that one of the 8 cases that C won becomes a case C also gets wrong (copy A's answer into C's field) and run the gate again: does it still pass, and which rule fires?

### Step 3: read the errors

Run `python errors.py` from Section 5, Step 2. Choose the one confusion pair you would try to fix first, change prompt C on dev only to address it, and report the dev accuracy before and after. Do not look at the held-out failures.

### Stretch

Make the judge of Step 4 position-fair without changing the model: run every pair in both orders and count a verdict only when the two orders agree; report how many of the 10 pairs survive and what that says about the judge. No solution is given.

### What you should have noticed

The gain that decides a release is a count of cases that flipped, not a difference of two percentages; a set of 30 or 60 cases gives wide intervals, so only a sizeable or clean gain can be proved; a slice can be harmed while the average rises; and a judge that cannot pass a swap test is a measurement of its own habits.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: The aggregate went up and a support team is unhappy.</b></summary>

**Situation.** A prompt change raised accuracy by 2 points on the whole set. A team that handles Spanish tickets says the output got worse the same week.

**Question.** What do you check and what rule would have caught it?

**Answer.** Slice the same paired results by language, product line and any group with its own owner, as Program 2 does: a 30-case Spanish slice can lose 50 points while a 200-case English slice gains 10 and the average rises. The gate must include a per-slice rule (a maximum loss, with a minimum slice size that makes the number meaningful) in addition to the aggregate. If a slice has too few cases to test, add cases for it before the next change.
</details>

<details>
<summary><b>Checkpoint 2: The judge says the new prompt wins 80% of the time.</b></summary>

**Situation.** A pairwise judge reports that candidate B beats baseline A in 80% of comparisons, and B was always shown second.

**Question.** Is that evidence?

**Answer.** Not yet. Run every pair in both orders and keep only verdicts that agree, then compare the judge's verdicts with human labels on a sample and compute kappa. In Step 4 a judge that always said "A" scored 100% when the right answer was first and 0% when it was second, with a kappa of 0.00. An 80% win rate with B always second is the opposite failure, and either way a single-order result tells you about the judge's habits.
</details>

<details>
<summary><b>Checkpoint 3: Dev improved by 6 points and held-out did not move.</b></summary>

**Situation.** After a week of edits, dev accuracy rose from 62% to 68%. The held-out gate shows no change.

**Question.** What are the likely causes and the first checks?

**Answer.** The prompt may have been fitted to the dev cases (selection among many variants, or edits that memorise a few cases); a few-shot example may have been copied from a dev case, which flatters the dev score only; or dev and held-out differ in difficulty or mix. Check for overlap between prompt examples and dev (Program 3's near-duplicate check), compare the label and slice mix of the two splits, and count how many variants were tried. If held-out has been read repeatedly, it has become dev: draw a new held-out set from fresh data.
</details>

---

## Key takeaways

- **Why not just look at a few examples?** Because a pass rate over 25 cases has a 95% interval about 33 points wide (72% is 52.4% to 85.7%), so an 8-point rise is inside the noise.
- **What counts as evidence that B beats A?** The cases where they disagree: the exact McNemar test compares B's wins and A's wins with a fair coin, so 3 against 1 gives p = 0.625 and 30 against 10 gives p = 0.002.
- **How many disagreements do I need?** Six all going one way ($p = 0.031$), 17 at a 3-to-1 split (13 against 4, $p = 0.049$), 37 at 2-to-1 (25 against 12).
- **Can overlapping intervals hide a real gain?** Yes: 41 of 60 against 50 of 60 have overlapping Wilson intervals, and B winning 11 cases to A's 2 gives $p = 0.0225$.
- **What is the held-out set for?** Measuring a candidate you chose using dev only; reading its failures and editing in response turns it into dev. In the run, prompt C (rules in the system prompt, examples as chat turns) was not significant on dev ($p = 0.388$) and was on held-out (21 against 14 of 30, $p = 0.039$), with the caveat that an earlier draft had seen both splits.
- **Why look at slices?** A 30-case slice can fall 50 points (90% to 40%) while the aggregate rises 2.2 points (77.0% to 79.1%); a gate needs a per-slice rule and slices with enough cases.
- **Can an LLM be the judge?** Only after two checks: agreement with human labels (kappa) and the same verdict when the order is swapped. The 0.5B judge said A in 20 of 20 judgements, which is 50% accuracy and kappa 0.00.
- **Where do the checks start?** With code that costs nothing and cannot be fooled (format, enum, length, URL), then reference answers, then judges.

## Glossary: terms in one line

- **dev set**: the cases you may read, study and edit against.
- **held-out set**: cases used only to measure a candidate, never to learn from.
- **regression set**: cases added permanently after a bug or attack so it cannot return unnoticed.
- **Wilson interval**: a confidence interval for a proportion that behaves well at small $n$.
- **McNemar's test**: a paired test on binary outcomes that uses only the cases where the two conditions disagree.
- **paired bootstrap**: resampling whole cases to get an interval for the difference between two systems on the same cases.
- **slice**: a subset of cases defined by a property such as language or topic, evaluated separately.
- **position bias**: a judge's tendency to prefer an answer because of where it appears.
- **Cohen's kappa**: agreement between two raters corrected for the agreement expected by chance.
- **release gate**: a rule, decided before the run, that passes or fails a candidate and can stop a build.

---

## Further Reading & Sources

All of these were opened for this lesson (on 2026-12-26).

- [Judging LLM-as-a-Judge with MT-Bench and Chatbot Arena (Zheng et al., 2023)](https://arxiv.org/abs/2306.05685) - position, verbosity and self-enhancement bias, agreement of strong judges with humans.
- [McNemar's test (Wikipedia)](https://en.wikipedia.org/wiki/McNemar%27s_test) - the statistic, the continuity correction and the exact version for few disagreements.
- Models used: [Qwen/Qwen2.5-0.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct).

---

## Next

Continue to **[16-capstone-project](../16-capstone-project/README.md)** to assemble the track into one pipeline and test it with the methods of this lesson.
