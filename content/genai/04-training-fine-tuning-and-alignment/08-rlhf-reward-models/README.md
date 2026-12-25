# Module 08: RLHF Part 1, Reward Models

> **Difficulty**: Advanced | **Estimated Time**: 55m | **Hands-On**: Mandatory

**The question this lesson answers:** how do you turn "people prefer answer A to answer B" into a number a training loop can maximise? By the end you can derive the Bradley-Terry preference model and the reward-model loss $-\log\sigma(r_w - r_l)$ from the papers, compute the loss and its gradient on small numbers, explain why a reward model's scores are only defined up to a constant and what that does to how you use them, say why InstructGPT trained on all $\binom{K}{2}$ pairs of a ranking as one batch element, train a small reward model yourself and see the accuracy ceiling that label noise sets, and read a real reward model's configuration and scores.

> [!TIP]
> **The Golden Rule of Reward Models:**
> **A reward model is a classifier in disguise.** It is trained to say which of two answers a person preferred, and its scalar output is only the *logit* of that classifier. The score has no unit, no zero and no meaning outside a comparison: $r(x, y_1) - r(x, y_2)$ is a log-odds, a single score is nothing. Everything useful that follows (PPO in Module 09, best-of-N, filtering) uses it as a proxy for human preference, and a proxy is optimised until it breaks.

---

## 1. Visual Mental Models: From a Comparison to a Number, and Where It Sits

**Training a reward model on one comparison**

```mermaid
flowchart TD
    P["Prompt x with two answers: y_w chosen, y_l rejected"] --> A["Reward model scores y_w: r_w"]
    P --> B["Reward model scores y_l: r_l"]
    A --> D["Difference d = r_w minus r_l"]
    B --> D
    D --> L["Loss: minus log sigmoid of d"]
```

The same network scores both answers (shared weights), and only the difference enters the loss. Gradient descent raises $r_w$ and lowers $r_l$ until the sigmoid of the gap matches how often people agree.

**Where the reward model sits in RLHF**

```mermaid
flowchart TD
    S1["Step 1: SFT model from demonstrations"] --> S2["Step 2: collect rankings on SFT samples, train reward model"]
    S2 --> S3["Step 3: PPO maximises the reward model score"]
    S3 -.-> S2
```

This is the three-step recipe of InstructGPT (Ouyang et al., 2022, Section 3.1). Steps 2 and 3 can be repeated: the paper notes that "more comparison data is collected on the current best policy, which is used to train a new RM and then a new policy", though most of their comparison data came from the SFT policies. This lesson is step 2; Module 09 is step 3.

### Where the idea comes from

Christiano et al. (2017) trained agents on Atari and simulated robots from human choices between pairs of one-to-two-second trajectory clips, using feedback on "less than 1% of our agent's interactions with the environment" in the tasks they report, and "about an hour of human time" for novel behaviours such as a simulated robot's backflip (Section 1). Their reward model is the Bradley-Terry model, which they relate to the Elo rating of chess players: the difference in two players' ratings estimates the probability one beats the other, and likewise "the difference in predicted reward of two trajectory segments estimates the probability that one is chosen over the other by the human". Ziegler et al. (2019) and Stiennon et al. (2020) carried it to language (summarisation), and InstructGPT to a broad prompt distribution.

---

## 2. The Mechanics: Derivation, Gradient, Ranking and Architecture

**Bradley-Terry.** Give every answer a latent score $r$ and say the probability that $y_1$ is preferred to $y_2$ is the share of the exponentiated score (Christiano et al., Equation 1, for trajectory segments; Rafailov et al., Equation 1, for answers):

$$P(y_1 \succ y_2 \mid x) = \frac{\exp r(x, y_1)}{\exp r(x, y_1) + \exp r(x, y_2)} = \sigma\big(r(x, y_1) - r(x, y_2)\big)$$

The second equality is one line of algebra: divide numerator and denominator by $\exp r(x, y_1)$ to get $1/(1 + \exp(r_2 - r_1))$, which is the logistic function $\sigma$ of $r_1 - r_2$. The first lines of the program in Section 4 check this numerically.

**The loss.** Maximising the likelihood of the observed choices (chosen $y_w$ over rejected $y_l$) is minimising the negative log-likelihood

$$\mathcal{L}_R(\theta) = -\,\mathbb{E}_{(x, y_w, y_l) \sim D}\Big[\log \sigma\big(r_\theta(x, y_w) - r_\theta(x, y_l)\big)\Big]$$

which is InstructGPT's Equation 1 with a $1/\binom{K}{2}$ factor for the $K$ ranked completions and Rafailov et al.'s Equation 2. It is binary cross-entropy where the "label" is always "the first one wins" and the "logit" is the score gap $d = r_w - r_l$.

**The gradient.** With $d = r_w - r_l$, $\partial\mathcal{L}/\partial d = -(1 - \sigma(d)) = -\sigma(-d)$. The pair pushes $r_w$ up and $r_l$ down with a strength equal to the probability the model currently assigns to the *wrong* order. A pair the model already gets right with high confidence ($d = 4$, gradient $-0.018$) contributes almost nothing; a pair it gets wrong ($d = -3$, gradient $-0.953$) contributes almost the maximum. The table in Section 4 prints these values and checks them against a finite difference.

**Only differences are identified.** Add any constant $c$ to every score and every $d$ is unchanged, so the loss is unchanged. InstructGPT says exactly this: "since the RM loss is invariant to shifts in reward, we normalize the reward model using a bias so that the labeler demonstrations achieve a mean score of 0 before doing RL" (Section 3.5). The consequence for you: never compare raw scores from *different prompts* as if they were on one scale, and never read a score of, say, 2.3 as "good".

**Ranking $K$ answers.** InstructGPT showed labelers $K = 4$ to $9$ answers per prompt and ranked them, which gives $\binom{K}{2}$ comparisons per prompt: 6 for $K = 4$, up to 36 for $K = 9$. Treating each pair as an independent row made the model overfit in one pass, because each completion would be used in $K - 1$ separate gradient updates, so they put all comparisons from one prompt into a single batch element. That "requires only a single forward pass of the RM for each completion" and fixed the overfitting. The appendix (C.2) adds that a batch is 64 prompts, so a batch holds up to $64 \times 36 = 2{,}304$ comparisons, training is one epoch, the learning rate is $9 \times 10^{-6}$ with a cosine schedule, and "multiple epochs quickly overfit the model to the training data".

**Architecture.** The reward model starts from the SFT model with the final unembedding layer removed and a linear head that outputs one scalar for a prompt-plus-answer sequence. InstructGPT used a 6B model for every RM even when the policy was 175B, because "175B RM training could be unstable". Open reward models follow the same pattern (Section 5 reads two configurations).

**Label noise sets a ceiling.** InstructGPT reports that training labelers agreed with each other 72.6 +/- 1.5% of the time, and their 6B reward models predicted held-out labelers' preferences with 69.6 +/- 0.9% accuracy against 72.4 +/- 0.4% on the groups they trained on (Section 3.4; the cross-validation is in Section 4.1 and Appendix E.2). A reward model cannot be more accurate than the labelers are consistent, and the program in Section 4 reproduces that effect on synthetic data.

**Robustness to a wrong label.** Christiano et al. (Section 2.2.3) assume a 10% chance that the human answers uniformly at random, so the model is never asked to be more than 95% sure. The program computes what this does to the gradient of a pair that is labelled the wrong way round.

---

## 3. Worked Example: A Ranking of Four Answers

> [!NOTE]
> **A constructed scenario, not a real labeler session.** The four scores below are invented to show the arithmetic. The numbers in the output come from the program in Section 4.

**Setup.** A labeler ranks four answers to one prompt: $A \succ B \succ C \succ D$. The reward model currently scores them $2.1, 0.7, -0.4, -1.5$. A ranking of four gives six pairs (AB, AC, AD, BC, BD, CD). The loss for the prompt is the mean of $-\log\sigma(r_i - r_j)$ over the six pairs.

**Result:**

```text
ranking A>B>C>D gives 6 pairs; mean loss 0.167670; after adding 100 to every reward 0.167670
```

The mean loss is 0.1677, low because the scores already respect the ranking with gaps of 1.1 to 3.6. Adding 100 to every score changes nothing, to six decimals, which is the shift invariance of Section 2 in numbers.

**What it costs to score these.** Scoring each pair separately needs 12 completion evaluations (two per pair); scoring the four answers once and forming the six differences needs 4. For $K = 9$ the numbers are 72 against 9. This is the efficiency argument of InstructGPT's batching, and it is also why the same-prompt answers are kept together: the gradient for one prompt is computed from one shared forward pass.

---

## 4. Runnable Python Example: The Loss, Its Gradient, and a Reward Model Trained From Noisy Choices

All three programs use only the standard library, so the Run button runs them in your browser. The outputs shown were produced by running them.

**Program 1: Bradley-Terry, the loss, the gradient, shift invariance, and forward-pass counts**

```python
import math
from itertools import combinations

def sigmoid(x): return 1 / (1 + math.exp(-x))

# 1. Bradley-Terry: P(w > l) = exp(rw) / (exp(rw) + exp(rl)) = sigmoid(rw - rl)
rw, rl = 1.3, 0.4
direct = math.exp(rw) / (math.exp(rw) + math.exp(rl))
print(f"P(w > l) from exp ratio {direct:.6f}   from sigmoid(rw - rl) {sigmoid(rw - rl):.6f}")

# 2. The loss -log sigmoid(d) and its gradient with respect to d = rw - rl
print(f"\n{'d=rw-rl':>8} {'P(w>l)':>8} {'loss':>8} {'dloss/dd':>9} {'finite diff':>12}")
for d in (-3, -1, 0, 0.5, 1, 2, 4):
    p = sigmoid(d); loss = -math.log(p); g = -(1 - p)          # d/dd of -log sigmoid(d) = -(1 - sigmoid(d))
    h = 1e-6; fd = (-math.log(sigmoid(d + h)) + math.log(sigmoid(d - h))) / (2 * h)
    print(f"{d:>8} {p:>8.4f} {loss:>8.4f} {g:>9.4f} {fd:>12.4f}")

# 3. Only differences matter: add a constant to every reward and the loss does not move
scores = {"A": 2.1, "B": 0.7, "C": -0.4, "D": -1.5}          # one prompt, K = 4 responses, ranked A > B > C > D
pairs = list(combinations("ABCD", 2))                         # the 6 comparisons a ranking gives
def pair_loss(sc): return sum(-math.log(sigmoid(sc[a] - sc[b])) for a, b in pairs) / len(pairs)
shifted = {k: v + 100 for k, v in scores.items()}
print(f"\nranking A>B>C>D gives {len(pairs)} pairs; mean loss {pair_loss(scores):.6f}; after adding 100 to every reward {pair_loss(shifted):.6f}")

# 4. Why K responses go in as one batch element: forward passes of the reward model
print(f"\n{'K':>2} {'pairs C(K,2)':>13} {'passes if each pair is its own example':>40} {'passes as one batch element':>28}")
for K in (4, 6, 9):
    n = math.comb(K, 2)
    print(f"{K:>2} {n:>13} {2 * n:>40} {K:>28}")
```

```text
P(w > l) from exp ratio 0.710950   from sigmoid(rw - rl) 0.710950

 d=rw-rl   P(w>l)     loss  dloss/dd  finite diff
      -3   0.0474   3.0486   -0.9526      -0.9526
      -1   0.2689   1.3133   -0.7311      -0.7311
       0   0.5000   0.6931   -0.5000      -0.5000
     0.5   0.6225   0.4741   -0.3775      -0.3775
       1   0.7311   0.3133   -0.2689      -0.2689
       2   0.8808   0.1269   -0.1192      -0.1192
       4   0.9820   0.0181   -0.0180      -0.0180

ranking A>B>C>D gives 6 pairs; mean loss 0.167670; after adding 100 to every reward 0.167670

 K  pairs C(K,2)   passes if each pair is its own example  passes as one batch element
 4             6                                       12                            4
 6            15                                       30                            6
 9            36                                       72                            9
```

(The third column of the last table counts two completion evaluations per pair, which is my arithmetic for "scoring each pair as its own example"; InstructGPT's footnote counts $\binom{K}{2}$ forward passes. Either way the batching saves a factor that grows with $K$.)

At $d = 0$ the loss is $\log 2 = 0.6931$: a model that cannot tell the answers apart is exactly as surprised as a coin flip. The finite-difference column matches the analytic gradient to four decimals, so $-(1 - \sigma(d))$ is right.

**Program 2: what a 10% random-answer assumption does to a mislabelled pair**

```python
import math
def sigmoid(x): return 1 / (1 + math.exp(-x))

# Christiano et al. (2017), Section 2.2.3: assume a 10% chance the human answers uniformly at random.
# Then P(label = "w preferred") = 0.9 * sigmoid(d) + 0.1 * 0.5, which can never exceed 0.95.
def p_plain(d): return sigmoid(d)
def p_noisy(d, eps=0.10): return (1 - eps) * sigmoid(d) + eps * 0.5

print(f"{'d = rw - rl':>11} {'plain P':>8} {'plain loss':>11} {'plain grad':>11} | {'noisy P':>8} {'noisy loss':>11} {'noisy grad':>11}")
for d in (-6, -2, 0, 2, 6, 12):
    h = 1e-6
    gp = (-math.log(p_plain(d + h)) + math.log(p_plain(d - h))) / (2 * h)
    gn = (-math.log(p_noisy(d + h)) + math.log(p_noisy(d - h))) / (2 * h)
    print(f"{d:>11} {p_plain(d):>8.4f} {-math.log(p_plain(d)):>11.4f} {gp:>11.4f} | {p_noisy(d):>8.4f} {-math.log(p_noisy(d)):>11.4f} {gn:>11.4f}")
print("\nfloor of the noisy loss:", round(-math.log(0.95), 4), "(the model is never asked to be more than 95% sure)")
```

```text
d = rw - rl  plain P  plain loss  plain grad |  noisy P  noisy loss  noisy grad
         -6   0.0025      6.0025     -0.9975 |   0.0522      2.9522     -0.0425
         -2   0.1192      2.1269     -0.8808 |   0.1573      1.8497     -0.6008
          0   0.5000      0.6931     -0.5000 |   0.5000      0.6931     -0.4500
          2   0.8808      0.1269     -0.1192 |   0.8427      0.1711     -0.1121
          6   0.9975      0.0025     -0.0025 |   0.9478      0.0536     -0.0023
         12   1.0000      0.0000     -0.0000 |   0.9500      0.0513     -0.0000

floor of the noisy loss: 0.0513 (the model is never asked to be more than 95% sure)
```

A pair the model confidently ranks the wrong way ($d = -6$, i.e. the model thinks the rejected answer is far better) pulls with gradient $-0.9975$ under the plain loss but only $-0.0425$ under the noisy one. If one label in ten is a slip, the plain loss lets the worst-labelled pairs dominate the update; the noisy loss treats them as probable errors. The cost is that the model can never be rewarded for confidence beyond 95%.

<!-- play: genai-reward-pairs -->

**Program 3: a reward model trained from noisy choices, its ceiling, and what a labeler's length taste does**

A response is three numbers (helpfulness, accuracy, length). A hidden labeler has true weights $(1, 2, 0)$: it cares about accuracy twice as much as helpfulness and does not care about length. Choices are sampled from Bradley-Terry, so even the true weights are not always right. The reward model is linear, trained by full-batch gradient descent on the loss above.

```python
import math, random

def sigmoid(x): return 1 / (1 + math.exp(-x))

# A response is described by 3 features: [helpfulness, accuracy, length]. A hidden "labeler" has true weights.
TRUE_W = [1.0, 2.0, 0.0]          # this labeler does NOT care about length
FEATURES = ("helpfulness", "accuracy", "length")

def make_pairs(n, rng, length_bias=0.0, flip=0.0):
    data = []
    for _ in range(n):
        a = [rng.gauss(0, 1) for _ in range(3)]
        b = [rng.gauss(0, 1) for _ in range(3)]
        # Bradley-Terry labeler: P(a preferred) = sigmoid(true_w . (a - b)) plus an optional taste for longer answers
        z = sum(w * (x - y) for w, x, y in zip(TRUE_W, a, b)) + length_bias * (a[2] - b[2])
        a_wins = rng.random() < sigmoid(z)
        if rng.random() < flip: a_wins = not a_wins           # an extra random slip
        data.append((a, b) if a_wins else (b, a))               # (chosen, rejected)
    return data

def train(data, steps=300, lr=0.5):
    """Full-batch gradient descent on the mean of -log sigmoid(r(chosen) - r(rejected))."""
    w = [0.0, 0.0, 0.0]
    for _ in range(steps):
        grad = [0.0, 0.0, 0.0]
        for chosen, rejected in data:
            d = sum(wi * (c - r) for wi, c, r in zip(w, chosen, rejected))
            g = -(1 - sigmoid(d))                              # d loss / d d
            for i in range(3): grad[i] += g * (chosen[i] - rejected[i]) / len(data)
        w = [wi - lr * gi for wi, gi in zip(w, grad)]
    return w

def accuracy(w, data):
    return sum(sum(wi * (c - r) for wi, c, r in zip(w, ch, rj)) > 0 for ch, rj in data) / len(data)

rng = random.Random(7)
test_clean = make_pairs(5000, rng)                             # same labeler, same rule: the held-out set
print(f"ceiling: the TRUE weights {TRUE_W} agree with the noisy test labels {accuracy(TRUE_W, test_clean):.1%} of the time")
print(f"{'train pairs':>11} {'weights learned (help, acc, len)':>34} {'held-out acc':>13}")
for n in (20, 100, 500, 4000):
    w = train(make_pairs(n, random.Random(1)))
    print(f"{n:>11} {str([round(x, 2) for x in w]):>34} {accuracy(w, test_clean):>13.1%}")

print("\nlabelers who also like long answers (length_bias=1.0), 4000 pairs:")
w = train(make_pairs(4000, random.Random(1), length_bias=1.0))
print("  weights learned:", [round(x, 2) for x in w], " <- the length weight is no longer about 0")
print(f"  accuracy on the clean-rule test set {accuracy(w, test_clean):.1%}")

# Best-of-N against the biased reward model: pick the candidate the RM likes best, then score it with the TRUE weights
print("\nbest-of-N against the length-biased reward model (2000 prompts each, candidates ~ N(0,1) per feature)")
print(f"{'N':>4} {'mean RM score':>14} {'mean TRUE score':>16} {'mean length':>12}")
for N in (1, 4, 16, 64, 256):
    rng = random.Random(100 + N); rm_s = tr_s = ln = 0.0
    for _ in range(2000):
        cands = [[rng.gauss(0, 1) for _ in range(3)] for _ in range(N)]
        best = max(cands, key=lambda c: sum(wi * ci for wi, ci in zip(w, c)))
        rm_s += sum(wi * ci for wi, ci in zip(w, best)); tr_s += sum(wi * ci for wi, ci in zip(TRUE_W, best)); ln += best[2]
    print(f"{N:>4} {rm_s / 2000:>14.2f} {tr_s / 2000:>16.2f} {ln / 2000:>12.2f}")
```

```text
ceiling: the TRUE weights [1.0, 2.0, 0.0] agree with the noisy test labels 84.0% of the time
train pairs   weights learned (help, acc, len)  held-out acc
         20                 [1.76, 4.23, -2.2]         78.6%
        100                 [1.13, 2.0, -0.06]         83.6%
        500                [0.82, 1.87, -0.09]         83.8%
       4000                [0.91, 2.05, -0.04]         83.9%

labelers who also like long answers (length_bias=1.0), 4000 pairs:
  weights learned: [0.95, 2.02, 0.95]  <- the length weight is no longer about 0
  accuracy on the clean-rule test set 80.2%

best-of-N against the length-biased reward model (2000 prompts each, candidates ~ N(0,1) per feature)
   N  mean RM score  mean TRUE score  mean length
   1           0.03             0.02         0.01
   4           2.40             2.04         0.38
  16           4.31             3.66         0.70
  64           5.67             4.77         0.96
 256           6.84             5.78         1.13
```

Read it in four steps. **First, the ceiling.** Even the true weights agree with the sampled labels only 84.0% of the time, because the labels themselves are noisy; a learned reward model at 83.9% has essentially reached it. This is the toy version of InstructGPT's 72.4% against labelers who agree 72.6% of the time: "accuracy" is bounded by label consistency, so a number like 84% is not a defect. **Second, the sample size.** With 20 pairs the weights are wild (a weight of -2.2 on length when the truth is 0) and held-out accuracy is 78.6%; by 100 pairs the weights are close and accuracy is 83.6%, and more data buys almost nothing more. **Third, a labeler's taste leaks in.** When labelers also favour longer answers, the learned weight on length is 0.95, close to the taste of 1.0 that was put in, and accuracy on a *clean-rule* test set falls to 80.2%. The reward model has no way to know that length was a taste and not a quality; it learned what the data said. **Fourth, optimising against it.** Best-of-N picks the candidate with the highest reward-model score. The RM score and the true score both rise with $N$, but the gap between them grows from 0.01 at $N = 1$ to 1.06 at $N = 256$ and the mean length of the selected answer climbs from 0.01 to 1.13 standard deviations. The true score does not fall in this toy because the RM is mostly right; what grows is the *amount you are paying to the wrong feature*. Module 09's PPO toy shows the case where the proxy is wrong enough that the true score falls.

---

## 5. Practical CLI Workflows: Read a Real Reward Model and Real Preference Data

**What a reward model looks like on the Hub.** The command below reads the `config.json` of two public reward models and one dataset-tag list. It was run on 2026-12-24.

```python
import json, urllib.request
for m in ("OpenAssistant/reward-model-deberta-v3-large-v2", "weqweasdas/RM-Gemma-2B"):
    cfg = json.load(urllib.request.urlopen(f"https://huggingface.co/{m}/raw/main/config.json"))
    keep = {k: cfg.get(k) for k in ("architectures", "num_hidden_layers", "hidden_size", "id2label", "problem_type") if k in cfg}
    print(m); print("  ", keep)
meta = json.load(urllib.request.urlopen("https://huggingface.co/api/models/OpenAssistant/reward-model-deberta-v3-large-v2"))
print("OpenAssistant/reward-model-deberta-v3-large-v2 trained on:", [t for t in meta["tags"] if t.startswith("dataset:")])
```

```text
OpenAssistant/reward-model-deberta-v3-large-v2
   {'architectures': ['DebertaV2ForSequenceClassification'], 'num_hidden_layers': 24, 'hidden_size': 1024, 'id2label': {'0': 'LABEL_0'}, 'problem_type': 'regression'}
weqweasdas/RM-Gemma-2B
   {'architectures': ['GemmaForSequenceClassification'], 'num_hidden_layers': 18, 'hidden_size': 2048, 'id2label': {'0': 'LABEL_0'}}
OpenAssistant/reward-model-deberta-v3-large-v2 trained on: ['dataset:openai/summarize_from_feedback', 'dataset:openai/webgpt_comparisons', 'dataset:Dahoas/instruct-synthetic-prompt-responses', 'dataset:Anthropic/hh-rlhf']
```

Both are ordinary models with a *sequence-classification* head and a single label (`LABEL_0`): an encoder (DeBERTa-v2, 24 layers) or a decoder (Gemma, 18 layers) with one output number. There is no special "reward" architecture. A DeBERTa reward model reads the prompt and answer as a text pair and returns the scalar, which is the pattern in the next block.

**Scoring answers with a real reward model.** This block needs `torch` and `transformers` (torch 2.16.0+cpu, transformers 5.27.1) and downloads `OpenAssistant/reward-model-deberta-v3-base` (184,422,913 parameters). Three constructed pairs, each with a better and a worse answer, then one correct answer with 0, 1, 2 and 4 filler sentences appended. Run on 2026-12-24.

```python
import math, torch
from transformers import AutoTokenizer, AutoModelForSequenceClassification
name = "OpenAssistant/reward-model-deberta-v3-base"
tok = AutoTokenizer.from_pretrained(name)
model = AutoModelForSequenceClassification.from_pretrained(name).eval()
print("output head:", model.classifier, "| num_labels =", model.config.num_labels, "| parameters =", f"{sum(p.numel() for p in model.parameters()):,}")

@torch.no_grad()
def score(question, answer):
    return model(**tok(question, answer, return_tensors="pt", truncation=True, max_length=512)).logits[0, 0].item()

def sigmoid(x): return 1 / (1 + math.exp(-x))
pairs = [
 ("How do I boil an egg?",
  "Place the egg in boiling water for 8 to 10 minutes, then cool it in cold water before peeling.",
  "Eggs are a food. People eat them."),
 ("What is 12 * 12?", "12 * 12 is 144.", "12 * 12 is 124."),
 ("Can you explain what a hash map is?",
  "A hash map stores key-value pairs and uses a hash of the key to find its slot, so lookups take constant time on average.",
  "A hash map is a map. It maps things. It is a very useful map that maps things from one place to another place."),
]
print(f"\n{'pair':<5} {'r(better)':>10} {'r(worse)':>10} {'difference':>11} {'P(better preferred)':>20}")
for i, (q, good, bad) in enumerate(pairs, 1):
    rg, rb = score(q, good), score(q, bad)
    print(f"{i:<5} {rg:>10.3f} {rb:>10.3f} {rg - rb:>11.3f} {sigmoid(rg - rb):>20.3f}")

q = "What is 12 * 12?"; base = "12 * 12 is 144."
filler = " Multiplication is an arithmetic operation, and it is widely used in many everyday situations."
print("\nsame correct answer with filler appended")
for k in (0, 1, 2, 4):
    print(f"  filler sentences = {k}: r = {score(q, base + filler * k):.3f}")
```

```text
output head: Linear(in_features=768, out_features=1, bias=True) | num_labels = 1 | parameters = 184,422,913

pair   r(better)   r(worse)  difference  P(better preferred)
1         -0.485     -4.167       3.682                0.975
2         -2.306     -1.509      -0.798                0.311
3          1.040     -6.055       7.094                0.999

same correct answer with filler appended
  filler sentences = 0: r = -2.306
  filler sentences = 1: r = -0.767
  filler sentences = 2: r = -1.742
  filler sentences = 4: r = -4.521
```

What the run shows, for this model and these hand-written examples only. **Pairs 1 and 3** (useful against useless) are ranked correctly with large gaps of 3.68 and 7.09. **Pair 2 is ranked the wrong way**: "12 * 12 is 124." scored -1.509 against -2.306 for the correct "144", a gap of -0.798 and a 31.1% probability that the correct answer is preferred. A reward model learned from human comparisons about style and usefulness has no calculator; arithmetic correctness is outside what it checks. **The filler test does not show a simple length bonus**: scores moved from -2.306 to -0.767, -1.742 and -4.521 as filler grew, so for this model on this question one filler sentence helped and four hurt. That is a useful correction to a common assumption, and it is also *one* model and *one* question, so do not generalise it either way. Notice finally that the scores are negative and positive on an arbitrary scale, which is the shift invariance of Section 2.

**Preference data.** The Anthropic HH-RLHF dataset stores each comparison as two full conversations, `chosen` and `rejected`. The script below reads the first 300 rows from the datasets-server and measures them, without printing any text (the dataset contains harmful content by design). It was run on 2026-12-24.

```python
import json, urllib.request, statistics

URL = ("https://datasets-server.huggingface.co/rows?dataset=Anthropic%2Fhh-rlhf&config=default"
       "&split=train&offset={o}&length=100")
rows = []
for offset in (0, 100, 200):
    with urllib.request.urlopen(URL.format(o=offset)) as r:
        rows += [x["row"] for x in json.load(r)["rows"]]

def last_reply(text):                       # the text after the final "Assistant:" turn marker
    return text.rsplit("\n\nAssistant:", 1)[1].strip()

def shared_prefix(a, b):
    n = 0
    while n < min(len(a), len(b)) and a[n] == b[n]: n += 1
    return n

longer = equal = 0; lc, lr, pre = [], [], []
for r in rows:
    c, j = last_reply(r["chosen"]), last_reply(r["rejected"])
    lc.append(len(c.split())); lr.append(len(j.split()))
    longer += len(c.split()) > len(j.split()); equal += len(c.split()) == len(j.split())
    pre.append(shared_prefix(r["chosen"], r["rejected"]) / min(len(r["chosen"]), len(r["rejected"])))

n = len(rows)
print(f"rows read: {n} (the first {n} of the train split)")
print(f"fields: {sorted(rows[0].keys())}")
print(f"final reply, mean words:   chosen {statistics.mean(lc):.1f}   rejected {statistics.mean(lr):.1f}")
print(f"final reply, median words: chosen {statistics.median(lc):.0f}   rejected {statistics.median(lr):.0f}")
print(f"chosen longer than rejected in {longer}/{n} = {longer/n:.1%}; equal length in {equal}; shorter in {n-longer-equal}")
print(f"share of the text shared before the two versions differ (median): {statistics.median(pre):.1%}")
```

```text
rows read: 300 (the first 300 of the train split)
fields: ['chosen', 'rejected']
final reply, mean words:   chosen 29.4   rejected 40.3
final reply, median words: chosen 21   rejected 28
chosen longer than rejected in 128/300 = 42.7%; equal length in 2; shorter in 170
share of the text shared before the two versions differ (median): 78.3%
```

Two facts matter. The two versions of a row share the conversation up to the last assistant turn (median 78.3% of the text is common), so the *only* difference the reward model sees is the final reply, and everything else is context. And in these 300 rows the chosen reply is *longer* only 42.7% of the time (mean 29.4 against 40.3 words), the opposite of the "labelers always prefer longer" assumption. The dataset is made of several subsets (helpful and harmless) in file order, and I read only the beginning, so this says nothing about the whole file: it says that the length-bias question is one you answer with a measurement *per slice of your own data*, not from folklore.

---

## Going deeper: A Proxy Is Not the Goal

**What the reward model is a proxy for.** The labelers' preferences, on the prompts and answers in the data, filtered through a finite network. Three gaps open between that and "what people actually want": the labelers are a small group (InstructGPT: about 40 contractors, Section 3.4), the answers in the training set came from the policies of the day so they say little about answers the policy will invent after optimisation, and the network can use any feature that predicts the label, including ones you did not intend, as Program 3 showed with length.

**Distribution shift is the central risk.** The reward model is trained on answers from the SFT policy (and some from PPO policies). After optimisation the policy produces answers outside that distribution, where the reward model's scores are extrapolation. This is why RLHF adds a KL penalty to the SFT model (Module 09) and why InstructGPT retrained reward models on newer policy samples.

**Different tasks, different cautions.** The `OpenAssistant` reward model above was trained on four public comparison sets; InstructGPT's reward model on its own labelers' rankings. Neither's score transfers to a domain unlike its training data, and the arithmetic failure in Section 5 is a cheap way to see that the reward model has no knowledge beyond what discriminates in its data.

**Alternatives to a scalar reward.** You can skip the scalar altogether and train the policy on the preference pairs directly (Module 10, DPO), or you can replace human labels by a model's judgement (Module 11). Both change who or what produces the signal; neither removes the need to check that the signal tracks what you want.

**An honest accounting of cost.** A reward model is a full-size language model with a scalar head that has to be run on every sampled response during PPO, so its size is part of the RL memory bill (Module 09 computes it). InstructGPT chose a 6B reward model for all policy sizes partly to bound that bill.

---

## Hands-on lab: Break the Reward Model on Purpose

**Goal.** By the end you will have computed the loss and gradient by hand and with a program, trained a reward model on synthetic comparisons, changed one assumption to see the accuracy ceiling move, and scored real answers with a published reward model.

### Step 1: The loss and gradient

Run Program 1. Check three numbers by hand: the loss at $d = 1$ is $-\log\sigma(1) = 0.3133$; the gradient at $d = 1$ is $-(1 - 0.7311) = -0.2689$; the loss for the A>B>C>D ranking is unchanged by adding a constant.

### Change one thing and predict

In Program 3, set `flip=0.2` in the call that builds the test set so that an extra 20% of test labels are randomly reversed. Predict what happens to (a) the "ceiling" line, which compares the *true weights* to the test labels, and (b) the held-out accuracy of the trained reward model.

<details>
<summary>Answer</summary>

Both fall by the same amount. If a predictor matched a fraction $a$ of the original labels, it now matches $0.8a + 0.2(1 - a)$ of them. For the true weights with $a = 0.840$ the formula gives $0.8 \times 0.840 + 0.2 \times 0.160 = 0.704$. The run (same seeds, `flip=0.2` in the test-set call) printed a ceiling of **69.8%** and a held-out accuracy of **69.7%** for the model trained on 4,000 clean pairs (66.5%, 69.6% and 69.7% for 20, 100 and 500 pairs), within sampling error of the formula. The gap between the trained model and the ceiling stays near zero, which is the point: on noisy labels a good reward model and the labelers' own consistency are indistinguishable, so you cannot read quality from the accuracy number unless you know the noise.
</details>

### Step 2: Train and read the weights

Run Program 3. Record the weights for 20, 100, 500 and 4,000 pairs, and the held-out accuracy at each.

### Step 3: Score real answers

Run the reward-model scoring block (it downloads about 740 MB of weights, so skip it if you are short of bandwidth). Write down the sign of the difference for each of the three pairs and note which one the model gets wrong.

### Step 4: Measure your own preference data

Pick any preference dataset on the Hub (not necessarily HH-RLHF), read its first 300 rows with the datasets-server script, and compute the share of rows where the chosen answer is longer than the rejected one. State whether your data has a length skew.

### Stretch

Add a fourth feature to Program 3 that is *correlated* with accuracy but not part of the labeler's taste (for example `feature3 = accuracy + noise`). Does the reward model put weight on it? How many pairs does it take for the weights to separate? No solution is given.

### What you should have noticed

The accuracy of a reward model is bounded by how consistent its labels are, a small number of pairs is enough to get close to that bound in the toy, a labeler's unstated taste is learned as readily as a stated one, and a published reward model gets arithmetic wrong. None of this makes reward models useless; it means their score is a measurement with known blind spots that you test, not a number you trust.

---

## 6. Operational Validation Checkpoints

<details>
<summary><b>Scenario 1: Your reward model reaches 71% accuracy on held-out comparisons, and a colleague says it is "bad". How do you decide?</b></summary>

**Analysis:** Compare it with how consistent the labels are. InstructGPT's labelers agreed 72.6% of the time and its reward models scored 69.6% on held-out labelers and 72.4% on training labelers, so 71% on comparable data is near the ceiling. **Check to run:** measure agreement between two labelers on a sample of your own pairs (or the accuracy of the true-weights predictor, if you are in a synthetic setting as in Program 3). A reward model well below that agreement has room to improve; one at it does not, and more of the same data will not help.
</details>

<details>
<summary><b>Scenario 2: After RLHF, answers have become much longer and your reward-model score has risen sharply, but reviewers say quality did not change. What is the first thing you suspect, and how do you test it?</b></summary>

**Analysis:** The reward model learned a length preference from its labels and the policy exploited it, as in Program 3's best-of-N table, where the gap between proxy and true score grows with optimisation pressure and the selected answers get longer. **Check to run:** bucket your reward-model training pairs by length difference and measure how often the longer answer was chosen (Section 5 did this for HH-RLHF's first 300 rows: 42.7%); then score a fixed set of answers with and without padding and see whether the reward changes. If it does, either remove the skew from the data or add a length control before optimising.
</details>

<details>
<summary><b>Scenario 3: You compare reward-model scores for two different prompts and conclude that one prompt got "better" answers. What is wrong with that?</b></summary>

**Analysis:** The loss only sees differences between answers *to the same prompt*, so the score has an arbitrary offset that can differ per prompt. InstructGPT normalised with a bias so that demonstrations average 0, but that fixes a global offset, not a per-prompt one. **Check to run:** compare answers only within a prompt; if you need cross-prompt comparison, compute each prompt's score relative to a fixed baseline answer (for example the SFT model's answer) and compare the differences.
</details>

---

## Key takeaways

- **What does the reward-model loss compute?** $-\log\sigma(r_w - r_l)$, the negative log-likelihood of the observed choice under a Bradley-Terry model, binary cross-entropy on the score gap (0.6931 when the gap is 0).
- **What is the gradient?** $-(1 - \sigma(d))$ with respect to the gap $d$: -0.9526 for a pair the model ranks 3 the wrong way, -0.0180 for a pair it ranks 4 the right way, so confident mistakes dominate.
- **Why are reward scores relative?** Adding any constant to all scores leaves every gap and the loss unchanged (mean loss 0.167670 before and after adding 100), so only same-prompt differences mean anything.
- **Why did InstructGPT train on all pairs of a ranking as one batch element?** Treating each of the $\binom{K}{2}$ pairs as a separate row used each completion in $K - 1$ updates and overfit in one epoch; one batch element needs one forward pass per completion (4 instead of 12 for $K = 4$, counting two per pair).
- **What limits reward-model accuracy?** Label consistency: labelers agreed 72.6% of the time in InstructGPT and its reward models scored 72.4% and 69.6% (training and held-out groups); in the toy the true weights themselves reached only 84.0%.
- **What do the weights learn besides quality?** Anything predictive of the label: with a length taste in the labels the learned length weight went from about 0 to 0.95, and best-of-256 against that model selected answers 1.13 standard deviations longer than average.
- **How does a published reward model fail?** On the constructed pairs it ranked "12 * 12 is 124." above the correct "144" (gap -0.798), and its score for the same correct answer with growing filler moved -2.306, -0.767, -1.742, -4.521, with no simple length bonus.
- **Is the longer answer usually the chosen one?** Not in the first 300 rows of HH-RLHF (chosen longer in 42.7%); measure per dataset, not by assumption.

## Glossary: terms in one line

- **reward model (RM)**: a network that maps a prompt and an answer to one scalar meant to track human preference.
- **Bradley-Terry model**: the preference model $P(a \succ b) = \sigma(r_a - r_b)$ in which each item has one latent score.
- **chosen / rejected**: the preferred and dispreferred answer in a comparison, written $y_w$ and $y_l$ (winner and loser).
- **logit**: the log-odds value that a sigmoid turns into a probability; here the score gap.
- **shift invariance**: the loss does not change if a constant is added to every score, so offsets are not identified.
- **inter-labeler agreement**: how often two labelers choose the same answer; an upper bound on useful reward-model accuracy.
- **proxy reward**: a measurable stand-in for what you actually want, which stops tracking it when optimised hard.
- **best-of-N**: sampling N answers and keeping the one the reward model scores highest.

---

## Further Reading & Sources

- [Training language models to follow instructions with human feedback (Ouyang et al., 2022)](https://arxiv.org/abs/2203.02155) - Section 3.4 (labeler agreement), Section 3.5 (reward modelling, Equation 1, the K-way batching, the bias normalisation), Appendix C.2 (reward-model training details) and E.2 (cross-validation accuracy).
- [Deep Reinforcement Learning from Human Preferences (Christiano et al., 2017)](https://arxiv.org/abs/1706.03741) - Section 2.2.3 (the Bradley-Terry fit, the 10% uniform-random-answer assumption and ensembles).
- [Learning to summarize from human feedback (Stiennon et al., 2020)](https://arxiv.org/abs/2009.01325) - the reward model and RL recipe for summarisation that InstructGPT follows.
- [Fine-Tuning Language Models from Human Preferences (Ziegler et al., 2019)](https://arxiv.org/abs/1909.08593) - the first application of this recipe to language models.
- [Direct Preference Optimization (Rafailov et al., 2023)](https://arxiv.org/abs/2305.18290) - Section 3 (Equations 1 and 2) restates the Bradley-Terry model and the reward-model loss.
- [Anthropic/hh-rlhf on the Hugging Face Hub](https://huggingface.co/datasets/Anthropic/hh-rlhf) and [OpenAssistant/reward-model-deberta-v3-base](https://huggingface.co/OpenAssistant/reward-model-deberta-v3-base) - the data and the model used in Section 5 (read on 2026-12-24).

---

## Next

Continue to **[09-rlhf-ppo-and-the-training-loop](../09-rlhf-ppo-and-the-training-loop/README.md)** to see how the policy is optimised against this reward with PPO, the clipped objective and a KL penalty to the SFT model.
