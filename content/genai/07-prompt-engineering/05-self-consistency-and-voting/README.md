# Self-Consistency and Voting

> **Difficulty**: Intermediate | **Estimated Time**: 80m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Self-Consistency:**
> **Sample several chains of thought at a temperature above zero, reduce each to a canonical answer, and take the answer with the most votes; it buys accuracy only when the single chain is right more often than any one wrong answer, it costs the tokens of every chain, and its numbers depend on three things you set yourself: the temperature, the rule for completions that were cut off, and how answers are made comparable.** On the 40 problems of Lesson 04, a 0.5-billion-parameter model that scored 29 of 40 with one greedy chain scored about 0.83 (33 of 40) when 20 chains sampled at temperature 0.7 voted, at 20 times the tokens, and a rule that stops when the leader is four votes ahead reached the same score with 9.0 chains on average. At temperature 0.3 the same vote gained almost nothing, and at 1.3 most chains were cut off.

---

After this lesson you can say why a vote over sampled chains can beat a single chain and when it cannot, compute how the accuracy of a vote depends on the number of chains and on how the wrong answers are spread, sample N chains with a chosen temperature and score a plurality vote at several N, show why greedy copies add nothing, canonicalise answers so equivalent strings vote together, decide what a cut-off chain does to the vote, price the vote in cost per right answer, and stop sampling early when the votes agree. The model is Qwen2.5-0.5B-Instruct on this machine's laptop GPU, on the 40 constructed problems of Lesson 04. It is small, so the effects are large; the numbers describe this model and these problems.

## 1. The question this lesson answers

Lesson 04 showed that one written chain of thought turns 0 right of 40 into 35 right of 40 on three-step problems, and that a single chain is also fragile: a change of a decoding setting moved it by six problems. If one chain is right more often than not, several independent chains should be right together more often than one. Self-consistency (Wang et al.) is that idea: draw several chains, read each final answer, and let the answers vote. The questions to carry through the lesson:

1. When does a vote over chains beat one chain, and when does it make things worse?
2. How many chains are enough, and what does each extra chain cost?
3. What must the sampling settings be, and what happens at the wrong ones?
4. How do you make two answers that mean the same thing count as one vote?
5. Can the vote be told to stop early when the chains already agree?

---

## 2. Visual Mental Models

### The voting pipeline

```mermaid
flowchart TD
    Q["One question"] --> S["Sample N chains at temperature above zero"]
    S --> R["Read one answer from each chain"]
    R --> C["Canonicalise so equal answers match"]
    C --> V["Count votes and take the most voted"]
```

Every arrow is a place where the vote can be wrong without any chain being wrong. The sampling step needs a temperature above zero, because greedy chains are identical and a vote over identical copies is the original answer. The reading step needs a rule for chains that were cut off. The canonical step decides whether "343" and "343.0" are one answer or two. Only the last box is the vote itself.

### When a vote helps and when it does not

```mermaid
flowchart TD
    P["Chain right more than half the time"] --> H["Votes pile up on the right answer"]
    W["Chain right less than half the time"] --> D["Wrong answers split the votes"]
    D --> L["Right answer can still lead"]
    D --> X["Or one wrong answer repeats and wins"]
```

If the chain is right more often than any one wrong answer, the right answer collects the most votes as the number of chains grows. If the chain is mostly wrong, there are two cases. When the wrong answers are scattered over many values, the right answer can still lead with less than half the votes. When the same wrong answer keeps coming back, the vote makes the model more sure of the wrong result. Which case you are in is a property of the model and the task. Section 3 computes both cases, and Section 5 measures how the 40 problems fell.

---

## 3. Worked Example: How Many Chains, and How Do Wrong Answers Spread?

> [!NOTE]
> **A constructed scenario with computed numbers.** The tables below are computed by the program in this section (exact sums for the first table, a seeded simulation for the second). The scenario around them, a team deciding how many chains to draw, is made up, and the votes are assumed independent, which real chains of one problem are not (Section 5 measures the difference).

**Setup.** A team's model answers a question correctly in a single chain with probability p. They can draw n chains and take the answer with the most votes. What accuracy should they expect, as a function of p and n?

**Two answers only.** If every chain says either the right answer or one fixed wrong answer, the vote is a majority vote, and the chance that the right answer wins is a binomial sum. With p = 0.55 it is 0.550 for one chain, 0.575 for three, 0.593 for five, 0.633 for 11 and 0.679 for 21: a small edge, repeated. With p = 0.70 it climbs from 0.700 to 0.837 at five and 0.974 at 21. With p = 0.45 the vote makes things worse, 0.450 down to 0.321 at 21, and with p = 0.30 it falls to 0.026. Below one half, more chains drive the vote toward the wrong answer.

**Wrong answers spread out.** If a wrong chain lands on one of ten different wrong values with equal chance, the right answer needs only to beat the most common wrong value, not to reach half the votes. With p = 0.30 the right answer wins 0.299 of the time with one chain and 0.849 with 21; with p = 0.20 it climbs from 0.201 to 0.525. Only at p = 0.10 (about the same as any one wrong value, each of which has 0.09) does the vote do nothing: 0.099 to 0.119. This is why voting can rescue a chain that is mostly wrong, as long as its mistakes are different from one another.

```python
import random
from math import comb

def majority_two_way(p, n):
    """Chance that the right answer gets more than half of n votes, when every vote is right with probability p (n odd)."""
    return sum(comb(n, k) * p**k * (1 - p)**(n - k) for k in range(n // 2 + 1, n + 1))

def plurality(p, n, spread, trials=20000, seed=0):
    """Each vote is right with probability p; a wrong vote lands on one of `spread` wrong values with equal chance.
    The most voted value wins and ties are broken at random. Estimated by simulation."""
    rng = random.Random(seed); wins = 0
    for _ in range(trials):
        votes = [0] * (spread + 1)                       # index 0 is the right answer
        for _ in range(n):
            votes[0 if rng.random() < p else rng.randint(1, spread)] += 1
        top = max(votes)
        winners = [i for i, v in enumerate(votes) if v == top]
        wins += rng.choice(winners) == 0
    return wins / trials

print("A. two possible answers, independent votes: chance that the majority is right")
print(f"{'p of one vote':>14}" + "".join(f"{'n=' + str(n):>9}" for n in (1, 3, 5, 11, 21)))
for p in (0.3, 0.45, 0.55, 0.7, 0.9):
    print(f"{p:>14.2f}" + "".join(f"{majority_two_way(p, n):>9.3f}" for n in (1, 3, 5, 11, 21)))

print("\nB. wrong answers spread over 10 different values, plurality vote: chance that the right answer wins")
print(f"{'p of one vote':>14}" + "".join(f"{'n=' + str(n):>9}" for n in (1, 3, 5, 11, 21)))
for p in (0.1, 0.2, 0.3, 0.45, 0.7):
    print(f"{p:>14.2f}" + "".join(f"{plurality(p, n, 10):>9.3f}" for n in (1, 3, 5, 11, 21)))
```

**Output:**

```text
A. two possible answers, independent votes: chance that the majority is right
 p of one vote      n=1      n=3      n=5     n=11     n=21
          0.30    0.300    0.216    0.163    0.078    0.026
          0.45    0.450    0.425    0.407    0.367    0.321
          0.55    0.550    0.575    0.593    0.633    0.679
          0.70    0.700    0.784    0.837    0.922    0.974
          0.90    0.900    0.972    0.991    1.000    1.000

B. wrong answers spread over 10 different values, plurality vote: chance that the right answer wins
 p of one vote      n=1      n=3      n=5     n=11     n=21
          0.10    0.099    0.101    0.105    0.104    0.119
          0.20    0.201    0.216    0.271    0.383    0.525
          0.30    0.299    0.347    0.467    0.659    0.849
          0.45    0.449    0.550    0.713    0.914    0.990
          0.70    0.696    0.844    0.952    0.998    1.000
```

**Reading it.** The decision of how many chains has no single answer: it depends on p and on how the wrong answers spread. With scattered wrong answers, five chains took p = 0.30 from 0.299 to 0.467 and 11 chains to 0.659; with two possible answers and p just above a half, 21 chains were needed for 0.679. Section 5 measures the real model against these two idealised cases. The assumption of independent votes is generous: chains of the same problem from the same model share the same weaknesses, and the measured gains in Section 5 are smaller than a table with independent votes would give.

<!-- play: genai-prompt-vote -->

---

## 4. Runnable Python Example: Making Answers Comparable

The previous program is arithmetic and runs anywhere. This one is about the second box of the pipeline. Ten completions of one problem whose answer is 343 are written as raw text. Three of them say it in the exact same string, and three more say it with a unit, a decimal point or a dollar sign. Four say 340. The canonical function turns every answer into a number so that equal values count together.

```python
import re
from collections import Counter

# CONSTRUCTED: ten completions for a problem whose answer is 343, as the raw text of the answer.
raw = ["343", "343", "343 km", "343.0", "$343", "343", "340", "340", "340", "340"]

def canonical(text):
    """The number in the text as an int when it is whole, so '343', '343.0' and '343 km' become the same vote."""
    m = re.search(r"-?\d[\d,]*(?:\.\d+)?", text)
    if not m: return None
    v = float(m.group().replace(",", ""))
    return int(v) if v == int(v) else v

def show(name, votes):
    c = Counter(votes).most_common()
    print(f"{name:<22}" + "  ".join(f"{k!r} x{n}" for k, n in c) + f"   winner: {c[0][0]!r}")

show("raw strings", raw)
show("canonical numbers", [canonical(t) for t in raw])
print("\nwith the raw strings the right answer has", Counter(raw)["343"], "votes of 10 and loses to '340' with", Counter(raw)["340"],
      "; with canonical numbers it has", Counter(canonical(t) for t in raw)[343], "and wins.")
```

**Output:**

```text
raw strings           '340' x4  '343' x3  '343 km' x1  '343.0' x1  '$343' x1   winner: '340'
canonical numbers     343 x6  340 x4   winner: 343

with the raw strings the right answer has 3 votes of 10 and loses to '340' with 4 ; with canonical numbers it has 6 and wins.
```

On raw strings the vote is 4 for '340' against 3 for '343', and the right answer loses; on canonical numbers it is 6 against 4 and the right answer wins. Nothing about the model changed: six chains agreed all along, and string comparison split their votes. A voting pipeline therefore needs the same discipline as Lesson 04's parser, with extra care: the canonical form must also treat 1,200 and 1200 as the same, strip units and symbols, and decide what to do with answers that are not numbers at all (here they are dropped, which the next sections count). The function is deliberately simple; for text answers the canonical form is a normalised string, a label from a fixed list, or an answer extracted by a rule you have tested on constructed completions.

---

## 5. Practical CLI Workflows: Measuring a Vote

These ran on this machine on 2026-12-26 with Python 3.13, `torch` 2.11.0 (CUDA build) on the RTX PRO 500 Blackwell laptop GPU, and `transformers` 5.27.1, in bf16. Every run uses an explicit repetition penalty of 1.0 (Lesson 04 showed that the checkpoint's shipped 1.1 changes scores), the step-by-step prompt of Lesson 04, a cap of 300 tokens, and the answer read as the last number in the text. Sampling uses only the temperature: `top_p` is 1.0 and `top_k` is 0, so nothing is truncated. The GPU was shared with other jobs during the sampling run, so the seconds in the tables are not a measure of speed. Each number comes from one run of 20 samples for each of 40 problems, so one problem is 2.5 points and gaps of a point or two are not evidence. The first program needs `torch`, `transformers` and the checkpoint, so it is a plain block; the other programs read the file it writes and use only the standard library.

### Step 1: draw 20 chains per problem at four temperatures

The library of Lesson 04 loads the model and generates in batches. Here every prompt is repeated 20 times in one list, the sampling options go through `options`, the answer of each chain is the last number in its text, and a chain counts as cut off if it used all 300 tokens. The greedy run (the reference of Lesson 04, now without the repetition penalty) is saved too.

```python
import json, time, torch
from l04_lib import generate
from l04_parse import parse_last
from l04_problems import make_problems

N, CAP = 20, 300
problems = make_problems(40)
prompts = [p + "\nLet's think step by step." for p, _ in problems]
common = dict(repetition_penalty=1.0)            # no hidden penalty: only the temperature differs between runs
saved = {"gold": [g for _, g in problems], "runs": {}}

def collect(label, **options):
    t0 = time.time()
    many = [p for p in prompts for _ in range(N)]                     # N copies of each prompt, in order
    outs, lens = generate(many, CAP, batch=100, **common, **options)
    answers = [[parse_last(outs[i * N + j]) for j in range(N)] for i in range(len(prompts))]
    cut = [[lens[i * N + j] >= CAP for j in range(N)] for i in range(len(prompts))]
    tokens = [[lens[i * N + j] for j in range(N)] for i in range(len(prompts))]
    saved["runs"][label] = dict(answers=answers, cut=cut, tokens=tokens)
    right = sum(a == g for row, g in zip(answers, saved["gold"]) for a in row)
    print(f"{label:<16}{right / (40 * N):>14.3f}{sum(map(sum, cut)):>10}{sum(map(sum, tokens)) / (40 * N):>14.1f}{time.time() - t0:>9.1f}", flush=True)

print(f"{'run':<16}{'accuracy of one':>14}{'cut off':>10}{'mean tokens':>14}{'seconds':>9}")
torch.manual_seed(0)
outs, lens = generate(prompts, CAP, **common)                          # greedy, once per problem, as the reference
greedy = [parse_last(o) for o in outs]
saved["runs"]["greedy"] = dict(answers=[[a] for a in greedy], cut=[[n >= CAP] for n in lens], tokens=[[n] for n in lens])
print(f"{'greedy':<16}{sum(a == g for a, g in zip(greedy, saved['gold'])) / 40:>14.3f}{sum(n >= CAP for n in lens):>10}{sum(lens) / 40:>14.1f}", flush=True)
for T in (0.3, 0.7, 1.0, 1.3):
    torch.manual_seed(0)
    collect(f"T={T}", do_sample=True, temperature=T, top_p=1.0, top_k=0)
json.dump(saved, open("l05_samples.json", "w"))
print("saved l05_samples.json:", {k: len(v["answers"]) for k, v in saved["runs"].items()})
```

**Output:**

```text
run             accuracy of one   cut off   mean tokens  seconds
greedy                   0.725         1         195.2
T=0.3                    0.739        91         206.7    232.9
T=0.7                    0.686       163         214.8    342.5
T=1.0                    0.603       198         219.9    311.8
T=1.3                    0.196       609         270.2    346.3
saved l05_samples.json: {'greedy': 40, 'T=0.3': 40, 'T=0.7': 40, 'T=1.0': 40, 'T=1.3': 40}
```

**What the temperatures did to one chain.** The greedy reference scored 0.725 (29 of 40), one cut-off chain, 195.2 tokens on average. Sampling at 0.3 gave 0.739 for one chain, with 91 of 800 chains cut off (11.4 percent); at 0.7, 0.686 with 163 cut off (20.4 percent); at 1.0, 0.603 with 198 cut off (24.8 percent); at 1.3, 0.196 with 609 of 800 cut off (76.1 percent) and 270.2 tokens on average. A higher temperature makes the single chain worse and longer. At 1.3 three chains in four never finished within the cap. The lesson did not read those completions to find out what they were doing, so it does not say why.

### Step 2: the plurality vote at several N

For each problem, draw n of its 20 chains at random (300 times), vote, and average. A chain that was cut off does not vote, and neither does one with no number. Ties are broken at random. The last two columns of the table give the chance that any of 20 chains was right and the cut-off share.

```python
import json, random
from collections import Counter

data = json.load(open("l05_samples.json"))
gold = data["gold"]
SIZES = (1, 3, 5, 10, 20)

def vote(answers, cut, rng, count_cut=False):
    """Plurality over the samples that finished (and have a number). Ties are broken at random. None if nobody voted."""
    ballots = [a for a, c in zip(answers, cut) if a is not None and (count_cut or not c)]
    if not ballots: return None
    top = Counter(ballots).most_common()
    best = [a for a, n in top if n == top[0][1]]
    return rng.choice(best)

def vote_accuracy(run, n, count_cut=False, draws=300, seed=0):
    rng = random.Random(seed); total = 0
    for answers, cut, g in zip(run["answers"], run["cut"], gold):
        for _ in range(draws):
            pick = rng.sample(range(len(answers)), n)
            total += vote([answers[i] for i in pick], [cut[i] for i in pick], rng, count_cut) == g
    return total / (draws * len(gold))

def any_right(run, n, draws=300, seed=1):
    rng = random.Random(seed); total = 0
    for answers, g in zip(run["answers"], gold):
        for _ in range(draws):
            total += any(answers[i] == g for i in rng.sample(range(len(answers)), n))
    return total / (draws * len(gold))

print("accuracy of the plurality vote over n sampled answers (40 problems, 300 random draws of n per problem)")
print(f"{'run':<8}{'one sample':>11}" + "".join(f"{'vote n=' + str(n):>11}" for n in SIZES[1:]) + f"{'any of 20':>11}{'cut off':>9}{'tokens':>8}")
for label in ("T=0.3", "T=0.7", "T=1.0", "T=1.3"):
    run = data["runs"][label]
    single = sum(a == g for row, g in zip(run["answers"], gold) for a in row) / (40 * 20)
    cut = sum(map(sum, run["cut"])) / (40 * 20)
    toks = sum(map(sum, run["tokens"])) / (40 * 20)
    print(f"{label:<8}{single:>11.3f}" + "".join(f"{vote_accuracy(run, n):>11.3f}" for n in SIZES[1:]) + f"{any_right(run, 20):>11.3f}{cut:>9.3f}{toks:>8.1f}")
g = data["runs"]["greedy"]
print(f"greedy: {sum(a[0] == x for a, x in zip(g['answers'], gold)) / 40:.3f} for one sample, and the same for any n, because every greedy sample is identical")

run = data["runs"]["T=0.7"]
print("\nT=0.7, n=20: should cut-off samples vote?")
for flag in (False, True):
    print(f"  cut-off samples {'vote with their last number' if flag else 'do not vote':<30}{vote_accuracy(run, 20, count_cut=flag, draws=100):.3f}")

print("\nT=0.7: problems grouped by the share of their 20 samples that were right")
bins = [(0.0, 0.0), (0.05, 0.25), (0.3, 0.45), (0.5, 0.7), (0.75, 0.95), (1.0, 1.0)]
rng = random.Random(0)
print(f"{'share right':>12}{'problems':>10}{'vote right (n=20)':>19}")
for lo, hi in bins:
    rows = [(a, c, x) for a, c, x in zip(run["answers"], run["cut"], gold) if lo <= sum(v == x for v in a) / 20 <= hi]
    right = sum(vote(a, c, rng) == x for a, c, x in rows)
    name = "0" if hi == 0 else "all 20" if lo == 1 else f"{lo:.2f}-{hi:.2f}"
    print(f"{name:>12}{len(rows):>10}{right:>14}/{len(rows):<4}")
```

**Output:**

```text
accuracy of the plurality vote over n sampled answers (40 problems, 300 random draws of n per problem)
run      one sample   vote n=3   vote n=5  vote n=10  vote n=20  any of 20  cut off  tokens
T=0.3         0.739      0.770      0.775      0.773      0.738      0.950    0.114   206.7
T=0.7         0.686      0.744      0.785      0.816      0.833      1.000    0.204   214.8
T=1.0         0.603      0.686      0.725      0.769      0.810      1.000    0.247   219.9
T=1.3         0.196      0.364      0.463      0.591      0.670      0.700    0.761   270.2
greedy: 0.725 for one sample, and the same for any n, because every greedy sample is identical

T=0.7, n=20: should cut-off samples vote?
  cut-off samples do not vote                   0.834
  cut-off samples vote with their last number   0.838

T=0.7: problems grouped by the share of their 20 samples that were right
 share right  problems  vote right (n=20)
           0         0             0/0   
   0.05-0.25         7             2/7   
   0.30-0.45         6             5/6   
   0.50-0.70         3             3/3   
   0.75-0.95        13            13/13  
      all 20        11            11/11  

real	0m9.024s
user	0m0.015s
sys	0m0.062s
```

**Greedy copies.** The greedy line is the first thing to read: the same prompt decoded greedily gives the same chain every time, so n copies vote for one answer and the score stays at 0.725 for every n. A vote needs variation, and variation comes from temperature.

**At 0.3 there is little to vote on.** The one-chain score of 0.739 became 0.770 at three chains, 0.775 at five and 0.773 at ten, and 0.738 at twenty: a gain of three to four points at the best, and none at 20. The chains at this temperature are close to one another, so they make the same mistakes together.

**At 0.7 the vote keeps climbing.** One chain 0.686, then 0.744 at three, 0.785 at five, 0.816 at ten and 0.833 at 20. Against the greedy reference of 0.725 that is 33 of 40 problems instead of 29, at 20 times the tokens. The gain over one sampled chain is large (0.686 to 0.833), the gain over the greedy chain is more modest, and a gap of four problems on 40 is not a large sample. At 1.0 the same shape starts lower (0.603) and ends at 0.810: the vote repaired about 21 points of damage the temperature had done to the single chain, and still finished below the 0.7 vote. At 1.3 the vote reached 0.670 from 0.196, so even there, voting on mostly broken chains recovered most of the loss, and the chance that any of 20 was right was 0.700.

**What the ceiling says.** The 'any of 20' column says whether the right answer exists among the samples at all: 1.000 at 0.7 and 1.0 (every problem had at least one right chain), 0.950 at 0.3 and 0.700 at 1.3. The vote can only choose among what was sampled, and at 1.3 it could not choose what was never drawn.

### Step 3: what the cut-off rule did, and which problems the vote won

The program of Step 2 also prints two more things below its first table: the same vote at 0.7 with cut-off chains allowed to vote using the last number in their half-finished text, and a table of problems grouped by the share of their 20 chains that were right. They are read here.

The cut-off rule made little difference at this temperature: 0.834 when cut-off chains do not vote and 0.838 when they vote with their last number. That is not general: at 1.3, where three chains in four are cut off, the rule decides which chains vote at all, and it should be tested before relying on it. A rule that excludes them is the safer default, because a half-finished chain ends on whatever number it happened to be computing.

The grouped table is the one to read against Section 3. Of the 40 problems at 0.7, 11 were right in all 20 chains and the vote was right on all 11; 13 had 75 to 95 percent right and the vote was right on all 13; 3 had 50 to 70 percent and it was right on all 3. Six problems had only 30 to 45 percent of chains right, and the vote was right on 5 of them: the plurality can win with less than half the votes, as in the scattered-wrong-answers case of Section 3. Seven had 5 to 25 percent right, and the vote was right on 2 of them. No problem had all 20 chains wrong. So the vote won on most problems where the chain was right at least 30 percent of the time and lost on most where it was right less than a quarter. This table uses one pass of tie-breaking (34 of 40 right), which is why it does not equal the 0.833 average over tie-breaks and draws in the first table. The lesson did not look at what the wrong answers were, so it does not claim they were scattered; the pattern of 5 of 6 only fits that picture.

### Step 4: price the vote and stop it early

A fixed n spends the same on an easy problem, where the first three chains agree, as on a hard one. The sequential rule below draws chains one at a time in a random order and stops as soon as the leader has a chosen lead over the runner-up, or after a maximum number of chains.

```python
import json, random
from collections import Counter

data = json.load(open("l05_samples.json"))
gold = data["gold"]; run = data["runs"]["T=0.7"]

def sequential(answers, cut, tokens, order, lead, limit):
    """Draw samples one at a time. Stop when the leader is `lead` votes ahead of the runner-up, or after `limit` draws."""
    counts, used, spent = Counter(), 0, 0
    for i in order[:limit]:
        used += 1; spent += tokens[i]
        if answers[i] is not None and not cut[i]: counts[answers[i]] += 1
        top = counts.most_common(2)
        if top and top[0][1] - (top[1][1] if len(top) > 1 else 0) >= lead: break
    top = counts.most_common()
    return (top[0][0] if top else None), used, spent

def evaluate(lead, limit, draws=200, seed=0):
    rng = random.Random(seed); right = used = spent = 0
    for answers, cut, tokens, g in zip(run["answers"], run["cut"], run["tokens"], gold):
        for _ in range(draws):
            order = rng.sample(range(20), 20)
            pick, u, s = sequential(answers, cut, tokens, order, lead, limit)
            right += pick == g; used += u; spent += s
    n = draws * len(gold)
    return right / n, used / n, spent / n

print(f"{'rule (T=0.7)':<42}{'accuracy':>9}{'samples':>9}{'tokens':>9}")
for lead, limit in ((99, 1), (99, 3), (99, 5), (99, 10), (99, 20), (2, 10), (3, 10), (3, 20), (4, 20)):
    acc, used, spent = evaluate(lead, limit)
    name = f"always {limit} samples" if lead == 99 else f"stop when the leader is {lead} ahead, at most {limit}"
    print(f"{name:<42}{acc:>9.3f}{used:>9.1f}{spent:>9.0f}")
```

**Output:**

```text
rule (T=0.7)                               accuracy  samples   tokens
always 1 samples                              0.644      1.0      215
always 3 samples                              0.751      3.0      645
always 5 samples                              0.790      5.0     1074
always 10 samples                             0.818     10.0     2149
always 20 samples                             0.835     20.0     4296
stop when the leader is 2 ahead, at most 10    0.817      4.1      966
stop when the leader is 3 ahead, at most 10    0.818      5.6     1297
stop when the leader is 3 ahead, at most 20    0.832      7.2     1735
stop when the leader is 4 ahead, at most 20    0.834      9.0     2140
```

The "always 1" row scores 0.644, below the 0.686 that one chain scored in the first table, because here a single chain that was cut off has no vote and counts as wrong; the other rows differ in the last digit from the previous program because the random draws differ. Always drawing 10 chains scored 0.818 for 2,149 tokens, and always drawing 20 scored 0.835 for 4,296. A stop at a lead of four with at most 20 scored 0.834 using 9.0 chains and 2,140 tokens on average: the score of 20 chains for the tokens of 10. A lead of two (at most 10) scored 0.817 with 4.1 chains and 966 tokens, which is better than always drawing five (0.790, 1,074 tokens). The easy problems stop early and the hard ones spend the budget.

```python
# Measured in this lesson (Qwen2.5-0.5B-Instruct, 40 problems): accuracy, number of samples and output tokens per problem.
policies = [                                    # name, accuracy, samples drawn, output tokens drawn in total
    ("greedy, one chain",                  0.725,  1.0,  195.2),
    ("vote of 5 at T=0.7",                 0.790,  5.0, 1074.0),
    ("vote of 10 at T=0.7",                0.818, 10.0, 2149.0),
    ("vote of 20 at T=0.7",                0.835, 20.0, 4296.0),
    ("stop at lead 4, at most 20, T=0.7",  0.834,  9.0, 2140.0),
]
# MADE-UP prices: input token 1 unit, output token 4 units, a reused (cached) input token 0.1 unit,
# a 60-token prompt that is identical for every sample of one problem, 50 output tokens per second per chain.
IN, OUT, REUSED, PROMPT, SPEED = 1.0, 4.0, 0.1, 60, 50.0

base_cost = None
print(f"{'policy':<36}{'accuracy':>9}{'cost/problem':>14}{'cost per right':>16}{'seconds if run one after another':>34}")
for name, acc, samples, tokens in policies:
    cost = PROMPT * IN + (samples - 1) * PROMPT * REUSED + tokens * OUT      # the first prompt is read in full, the others reuse it
    seconds = tokens / SPEED
    note = ""
    if base_cost is None: base_cost, base_acc = cost, acc
    else: note = f"   +{(cost - base_cost) / (acc - base_acc):.0f} units per extra right answer"
    print(f"{name:<36}{acc:>9.3f}{cost:>14.1f}{cost / acc:>16.0f}{seconds:>34.1f}{note}")
print("\nIf the chains of one problem run in parallel, the wait is the longest chain, not the sum: at most 300 / 50 =", 300 / SPEED, "seconds here.")
```

**Output:**

```text
policy                               accuracy  cost/problem  cost per right  seconds if run one after another
greedy, one chain                       0.725         840.8            1160                               3.9
vote of 5 at T=0.7                      0.790        4380.0            5544                              21.5   +54449 units per extra right answer
vote of 10 at T=0.7                     0.818        8710.0           10648                              43.0   +84615 units per extra right answer
vote of 20 at T=0.7                     0.835       17358.0           20788                              85.9   +150156 units per extra right answer
stop at lead 4, at most 20, T=0.7       0.834        8668.0           10393                              42.8   +71809 units per extra right answer

If the chains of one problem run in parallel, the wait is the longest chain, not the sum: at most 300 / 50 = 6.0 seconds here.
```

At made-up prices (an input token costs 1 unit, an output token 4, a reused input token 0.1, a 60-token prompt, 50 output tokens per second per chain), one greedy chain cost 840.8 units per problem and 1,160 units per right answer. The vote of 20 cost 17,358 units per problem and 20,788 per right answer, and the extra accuracy of 0.110 over greedy costs about 150,156 units per extra right answer. The early-stopping rule reached the same 0.834 for 8,668 units per problem, 10,393 per right answer and 71,809 per extra right answer. If the chains of one problem run one after another the wait grows with their sum (42.8 seconds for the early-stopping rule); if they run in parallel it is the longest chain, at most 6.0 seconds here, but the units are still spent. Voting is a way to buy accuracy with tokens, and the table is the receipt: whether 54,449 to 150,156 units for one more right answer is worth paying depends on what a wrong answer costs you, which no table can say.

---

## 6. Going Deeper

**What the paper says, from its abstract (opened 2026-12-26).** Wang et al. (2022) describe self-consistency as a replacement for the greedy decoding used in chain-of-thought prompting: it samples diverse reasoning paths and selects the answer reached most consistently. The abstract reports gains over chain-of-thought prompting on arithmetic and commonsense benchmarks, listing GSM8K (+17.9%), SVAMP (+11.0%), AQuA (+12.2%), StrategyQA (+6.4%) and ARC-challenge (+3.9%). Those are the paper's numbers for its models and its benchmarks. The 0.5-billion-parameter model here, on constructed problems, gave a gain of about 11 points over its own greedy chain at 20 chains, and this lesson claims nothing about whether that matches the paper.

**Voting needs answers that can be compared.** The method counts agreement, so it fits tasks whose final answer is a number, a label or a short string that can be normalised. For long free-text answers there is no exact match to count, and a vote needs another way to measure agreement; this lesson did not test one.

**Independence is the hidden assumption.** The tables of Section 3 assume votes are independent. Chains from one model on one problem are not: the 0.3 temperature run shows it, where chains agree so closely that the vote gains three or four points at most. Raising the temperature makes the chains differ more, but it also makes each one worse and longer (0.739 to 0.686 to 0.603 to 0.196 from 0.3 to 1.3 here), so there is a best temperature in the middle, and it is measured, not chosen by habit.

**Where the cost lands.** The input is read once and shared by the chains (the made-up reused-token price in Section 5), so the main cost is output tokens, which scale with the number of chains. Each chain also holds its own stored keys and values while it runs, so a batch of chains uses memory in proportion to its size (Lesson 00 gave 12,288 bytes per token for this model). Early stopping saves both.

**Do not read a vote as confidence.** The share of chains that agree is correlated with being right in the grouped table (the problems with the most agreement were all right), but the model does not tell you how reliable that is for a new kind of problem. If you use agreement to route requests (for example, ask a person when fewer than half agree), calibrate the threshold on held-out problems, as in Lesson 02.

**What the old version of this lesson claimed and this one does not.** The earlier text described a production incident involving a voting service, with latency and billing figures and a recommendation of settings by product name. The incident is removed, because it was not a recorded event, and the product settings are removed because they were not checked against current documentation.

---

## 7. Hands-On Lab: Votes, Temperatures and Stopping on Your Own Task

**Goal.** By the end you will have computed how a vote scales for your own single-chain accuracy, made your answer format robust for voting, measured your own vote curve at two temperatures, and chosen an early-stopping rule from a table of accuracy against tokens. Steps 1 and 2 are standard-library Python (Run button); steps 3 and 4 need the file that Step 1 of Section 5 writes (they run on a CPU).

### Step 1: your own p

In `l05_binom.py` set p to your own single-chain accuracy on a task, and change the number of wrong values from 10 to 2 and to 50. For which spreads does the vote help at your p, and for which does it hurt?

### Step 2: break the canonical function

Add five raw answers of your own to `l05_canon.py` that the function turns into the wrong number or into None: an answer like "1,200.50" or "2 hours 30 minutes", for example. Fix the function for the case you find most likely in your data.

### Step 3: your own vote curve

Run `l05_vote.py` after sampling your own problems at two temperatures. At which n does the curve flatten? Is the gain over the greedy answer bigger than one problem on your set?

### Step 4: an early-stopping rule

In `l05_adaptive.py` add a rule of your own, for example "stop when three chains agree" (not a lead, a count), and compare it with the lead rules in tokens and accuracy.

### Change one thing and predict

Run `l05_adaptive.py` with a stop at a lead of five with at most 20 chains. **Predict** its accuracy and the average number of chains it uses, from the neighbouring rows (lead three at most 20: 0.832 with 7.2 chains; lead four: 0.834 with 9.0).

<details>
<summary>Answer</summary>

A lead of five with at most 20 chains gave 0.835 with 10.3 chains and 2,434 tokens on average (run on 2026-12-26). That is the accuracy of drawing 20 chains always (0.835) for about half the chains, and only 0.001 above the lead-four rule, which is a difference of no practical size on 40 problems. A lead of two with at most 20 gave 0.823 with 4.9 chains. The curve flattens quickly: most of the gain comes from the first few chains, and the extra chains are spent on the hard problems.
</details>

### Stretch

Find an early-stopping rule for the T=0.7 samples that scores at least 0.83 with at most 6 chains on average. Report the rule, its accuracy, its average chains and its tokens. No solution is given.

### What you should have noticed

A vote needs variation: greedy copies voted for the same answer, and low temperature gave chains too alike to add much. The score of one chain and the score of a vote move in opposite directions as the temperature rises, and the best vote came from a temperature in the middle. Making answers comparable is part of the method. The vote won on problems where the chain was right a third of the time or more, and the budget could be cut in half by stopping when the votes agreed. And every vote is paid for in tokens.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: Voting was switched on and accuracy did not move.</b></summary>

**Situation.** A team samples five chains and takes the most common answer, and the score equals the single-chain score.

**Question.** What do you check?

**Answer.** First the temperature: greedy decoding gives identical chains (0.725 for every n in Section 5), and 0.3 gave only three to four points. Then print the answers of one problem's chains: if they are the same strings, there is nothing to vote on; if they differ in format only (343, 343.0, $343), the canonical step is splitting the votes (Section 4: 4 for 340 against 3 for 343 on raw strings, 6 against 4 on numbers). A **pass** is a set of chains that differ in content and a canonical form that merges the ones that agree; a **fail** is identical chains or votes split by format.
</details>

<details>
<summary><b>Checkpoint 2: The vote is too expensive and too slow.</b></summary>

**Situation.** Twenty chains per request gave the best accuracy and a bill and wait nobody accepts.

**Question.** What do you check, and what do you change?

**Answer.** Measure accuracy against tokens for several rules on the same samples, as in Step 4: at a lead of four with at most 20 chains the score of 20 chains (0.834 against 0.835) used 9.0 chains and 2,140 tokens instead of 4,296. Check also that the parallel wait (the longest chain) fits the latency budget, and cap each chain: at 0.7, 20.4 percent of chains hit the 300-token cap. A **pass** is a rule whose accuracy is within noise of the full vote at a fraction of the tokens, with the cut-off share counted; a **fail** is a fixed n chosen without a table.
</details>

<details>
<summary><b>Checkpoint 3: Raising the temperature for more diversity made the vote worse.</b></summary>

**Situation.** To get more varied chains the temperature was raised from 0.7 to 1.3, and the vote got worse.

**Question.** What do you check?

**Answer.** Print the one-chain accuracy and the cut-off share at each temperature: 0.686 and 20.4 percent at 0.7, 0.196 and 76.1 percent at 1.3, with the 20-chain vote at 0.833 against 0.670. Also print the 'any of 20' ceiling (1.000 against 0.700): the vote cannot pick an answer that was never drawn. A **pass** is a temperature at which the chains differ but still finish, and a ceiling near 1.0; a **fail** is a high cut-off share or a falling ceiling.
</details>

---

## Key takeaways

- **When does a vote beat one chain?** When the right answer collects more votes than any wrong one: at 0.7 the 20-chain vote reached about 0.833 against 0.686 for one sampled chain and 0.725 for the greedy chain.
- **Why does greedy decoding not work for voting?** Greedy chains are identical, so n copies vote for the same answer and the score stays at 0.725 for every n.
- **What does the temperature do?** It trades single-chain quality for variety: one chain scored 0.739, 0.686, 0.603 and 0.196 at 0.3, 0.7, 1.0 and 1.3, while the 20-chain vote gained between 0 and 21 points over its one-chain score at 0.3 to 1.0 and the best vote came at 0.7.
- **Can a vote win with under half of the votes?** Yes, if wrong answers scatter: in the simulation with ten wrong values, p = 0.30 gives 0.849 at 21 chains, and in the measured run the vote was right on 5 of 6 problems whose chains were right 30 to 45 percent of the time.
- **When does a vote make things worse?** When the right answer is rarer than the most common wrong one, as in the two-answer case where p = 0.45 falls from 0.450 to 0.321 at 21 chains.
- **Why canonicalise answers?** Equivalent strings split the votes: on raw strings '340' beat '343' by 4 to 3, and on numbers '343' won 6 to 4.
- **What does a vote cost, and how can it be cut?** N times the output tokens (4,296 against 215 for 20 chains), and stopping when the leader is four ahead gave the same 0.834 with 9.0 chains and 2,140 tokens.
- **What must be measured beside accuracy?** The cut-off share, the share of problems where some chain was right (the ceiling), and the cost per right answer.

## Glossary: terms in one line

- **self-consistency**: sampling several chains of thought for one question and choosing the answer reached most often.
- **plurality vote**: choosing the answer with the most votes, even if it has less than half of them.
- **majority vote**: choosing an answer only if it has more than half of the votes.
- **temperature**: a setting that divides the logits before the softmax, so a higher value makes sampling more varied.
- **canonicalisation**: turning equivalent answer strings into one form so that they count as one vote.
- **ceiling (any of N)**: the share of problems for which at least one of the N chains was right; a vote cannot exceed it.
- **sequential stopping**: drawing chains one at a time and stopping when the votes meet a rule.
- **lead**: the number of votes by which the leading answer is ahead of the runner-up.
- **cut-off chain**: a chain that used all its allowed tokens before it finished.

---

## Further Reading & Sources

Opened for this lesson (dates are when they were read; only the abstract of the paper was read).

- [Self-Consistency Improves Chain of Thought Reasoning in Language Models (Wang et al., 2022)](https://arxiv.org/abs/2203.11171) - sampling diverse reasoning paths and choosing the most consistent answer, with the benchmark gains quoted above (2026-12-26).
- Earlier lessons in this track: [Chain-of-Thought](../04-chain-of-thought/README.md) (the problems, the parser and the cap used here) and [Zero-Shot Prompting](../02-zero-shot-prompting/README.md) (calibrating a score on held-out data).
- Model used: [Qwen/Qwen2.5-0.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct).

---

## Next

Continue to **[06-system-prompts-and-personas](../06-system-prompts-and-personas/README.md)** to move from how a single question is answered to the standing instructions that frame every request.
