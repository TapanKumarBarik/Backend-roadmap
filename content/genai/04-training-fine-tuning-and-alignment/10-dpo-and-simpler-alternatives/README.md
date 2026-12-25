# Module 10: DPO and Simpler Alternatives

> **Difficulty**: Advanced | **Estimated Time**: 60m | **Hands-On**: Mandatory

**The question this lesson answers:** if the reward model and the PPO loop in Modules 08 and 09 exist only to optimise one KL-regularised objective, can you optimise that objective directly from the preference pairs? By the end you can derive the DPO loss from the RLHF objective in four steps, show on a small example that training with it reaches the exact optimum PPO is trying to find, say what $\beta$ does and what the gradient weight $\sigma(\hat r_l - \hat r_w)$ means, compare DPO with IPO, SimPO, ORPO and KTO by what each needs and what each changes, audit a preference dataset for ties and length, and read the implicit reward that two real checkpoints define.

> [!TIP]
> **The Golden Rule of DPO:**
> **Your language model is secretly a reward model.** The RLHF objective has a closed-form optimum, so the reward can be written in terms of the policy and the reference. Plug that into the Bradley-Terry preference model and the normalising constant cancels, leaving a loss over two log-probability ratios. No reward model to train, no sampling during training, no value network: but also no new information. DPO learns exactly what the preference pairs say, including every flaw in them.

---

## 1. Visual Mental Models: Two Pipelines and One Derivation

**RLHF with PPO against DPO**

```mermaid
flowchart TD
    A["Preference pairs: prompt, chosen, rejected"] --> B["PPO route: fit a reward model"]
    B --> C["Sample from the policy, score, PPO updates"]
    A --> D["DPO route: compute log-ratios to the reference"]
    D --> E["One logistic loss, ordinary gradient descent"]
```

The left route needs four models in memory (Module 09, Section 5) and rollouts. The right route needs the policy and a frozen reference, and the reference's log-probabilities can be computed once in advance.

**The derivation, four steps**

```mermaid
flowchart TD
    S1["Objective: maximise reward minus beta times KL"] --> S2["Optimum: pi star = reference times exp of reward over beta, over Z"]
    S2 --> S3["Invert: reward = beta log ratio plus beta log Z"]
    S3 --> S4["Bradley-Terry only uses reward differences: Z cancels"]
```

Step 4 is the trick. Bradley-Terry depends only on $r(x, y_w) - r(x, y_l)$, so the term $\beta \log Z(x)$, which is hard to compute and the same for both answers, drops out.

### The family at a glance

| Method | Needs | Reference model? | What it changes against DPO |
| :--- | :--- | :--- | :--- |
| DPO (Rafailov et al., 2023) | Pairs (chosen, rejected) | Yes | The baseline: logistic loss on the log-ratio margin |
| IPO (Azar et al., 2023) | Pairs | Yes | Squared loss $(h - 1/(2\tau))^2$ toward a fixed margin, to resist overfitting |
| SimPO (Meng et al., 2024) | Pairs | No | Length-normalised log-probability as the reward, plus a target margin $\gamma$ |
| ORPO (Hong et al., 2024) | Pairs | No | SFT loss plus an odds-ratio term, in one stage |
| KTO (Ethayarajh et al., 2024) | A binary good/bad label per answer | Yes | Needs no pairs, only a desirable or undesirable signal |
| GRPO (Shao et al., 2024) | A reward per sampled answer | Optional ($\beta$ may be 0) | Online: group-average baseline, no value model |

The rows are summaries of each paper's own description, read for this lesson; Section 4 computes the first four losses on one example.

---

## 2. The Mechanics: From the RLHF Objective to the DPO Loss

**Step 1, the objective.** Rafailov et al. (Equation 3) write RLHF as maximising, over policies $\pi$,

$$\mathbb{E}_{x \sim D,\ y \sim \pi(\cdot \mid x)}\big[r(x, y)\big] - \beta\, D_{KL}\big[\pi(y \mid x)\,\|\,\pi_{ref}(y \mid x)\big]$$

where $\beta$ controls how far the policy may move from the reference.

**Step 2, the optimum.** The paper's Equation 4 (derived in its Appendix A.1) is

$$\pi_r(y \mid x) = \frac{1}{Z(x)}\,\pi_{ref}(y \mid x)\exp\!\Big(\tfrac{1}{\beta} r(x, y)\Big), \qquad Z(x) = \sum_y \pi_{ref}(y \mid x)\exp\!\Big(\tfrac{1}{\beta} r(x, y)\Big).$$

Higher-reward answers are up-weighted by $e^{r/\beta}$ relative to the reference. $Z(x)$ is a sum over *all possible answers*, so it cannot be computed for a language model, which is why PPO samples instead.

**Step 3, invert it.** Take logs and rearrange (Equation 5):

$$r(x, y) = \beta \log\frac{\pi_r(y \mid x)}{\pi_{ref}(y \mid x)} + \beta \log Z(x).$$

Any policy defines an *implicit* reward $\hat r(x, y) = \beta \log\big(\pi_\theta(y \mid x)/\pi_{ref}(y \mid x)\big)$ that equals the true reward up to the per-prompt constant $\beta \log Z$.

**Step 4, substitute into Bradley-Terry.** In $P(y_w \succ y_l \mid x) = \sigma(r(x, y_w) - r(x, y_l))$ the two $\beta \log Z(x)$ terms cancel, and maximum likelihood on the preference data becomes (Equation 7)

$$\mathcal{L}_{DPO}(\pi_\theta; \pi_{ref}) = -\,\mathbb{E}_{(x, y_w, y_l) \sim D}\Big[\log \sigma\Big(\beta \log\frac{\pi_\theta(y_w \mid x)}{\pi_{ref}(y_w \mid x)} - \beta \log\frac{\pi_\theta(y_l \mid x)}{\pi_{ref}(y_l \mid x)}\Big)\Big].$$

Each log-probability here is a *sum over the tokens of the answer*, so the loss needs one forward pass of the policy and one of the reference for each of the two answers. The reference passes can be done once, before training.

**What the gradient does.** The paper's gradient is

$$\nabla_\theta \mathcal{L}_{DPO} = -\beta\,\mathbb{E}\Big[\sigma\big(\hat r_\theta(x, y_l) - \hat r_\theta(x, y_w)\big)\big(\nabla_\theta \log\pi_\theta(y_w \mid x) - \nabla_\theta \log\pi_\theta(y_l \mid x)\big)\Big].$$

It raises the probability of the chosen answer, lowers the probability of the rejected one, and weights each pair by how *wrongly* the implicit reward currently orders them. At the start $\pi_\theta = \pi_{ref}$, so both implicit rewards are 0, the weight is $\sigma(0) = 0.5$ and the loss is $\log 2 = 0.6931$. The paper notes that dropping this weighting "can cause the language model to degenerate" (its Appendix Table 3).

**What $\beta$ does.** It is the same $\beta$ as in the RLHF objective, so it sets how far the optimum sits from the reference: small $\beta$ lets the optimum move far, large $\beta$ keeps it close. In the loss it scales the margin: for a fixed log-ratio gap, a larger $\beta$ makes the sigmoid saturate sooner. Zephyr (Tunstall et al., 2023) used $\beta = 0.1$ with a peak learning rate of $5 \times 10^{-7}$, and trl's `DPOConfig` defaults to $\beta = 0.1$ and $10^{-6}$ (Section 5).

**Where the preference data should come from.** The derivation assumes the pairs were sampled from (or near) the reference. DPO's paper says that "since the preference datasets are sampled using SFT, we initialize $\pi_{ref} = \pi^{SFT}$ whenever available", and otherwise fits the reference by maximising the likelihood of the *chosen* answers. A reference that is far from the data's source makes the implicit reward misleading: the log-ratio is measuring how much the policy departs from a model that did not write these answers.

**Reported results, with the caveats the paper gives.** On TL;DR summarisation with a GPT-J SFT model DPO reached a win rate of about 61% against the reference summaries at temperature 0.0, against 57% for PPO at its best temperature (Section 6.2), and DPO samples at temperature 0.25 were preferred 58% of the time over PPO samples at temperature 0 in the human study (Section 6.4). The authors "did not meaningfully tune DPO's $\beta$" and list as open questions how DPO generalises out of distribution and how reward over-optimisation shows up in it (Limitations). One paper, on models up to 6B parameters: not a proof that DPO beats PPO at every scale.

---

## 3. Worked Example: DPO Converges to the Exact Optimum

> [!NOTE]
> **A constructed scenario, not a real run.** One prompt, four candidate answers, a reward I chose, a reference policy I chose. Everything below is computed by the program in Section 4.

**Setup.** Rewards $(0, 1, 2, 3)$ for four answers, reference probabilities $(0.40, 0.30, 0.20, 0.10)$, $\beta = 0.5$. We can enumerate all answers here, so the normaliser $Z$ is computable and the closed-form optimum is a number we can compare with.

**Step 1 and 2: the optimum.** $\pi^* \propto \pi_{ref}\exp(r/\beta)$ with $Z = 53.88$ gives $(0.0074, 0.0411, 0.2027, 0.7488)$: probability moves from the common, low-reward answers to the rare, high-reward one.

**Step 3: the implicit reward.** $\beta\log(\pi^*/\pi_{ref}) = (-1.9934, -0.9934, 0.0066, 1.0066)$, which is the true reward minus 1.9934 for every answer; and $-\beta \log Z = -0.5 \times 3.9868 = -1.9934$. Exactly one constant, the same for all four.

**Step 4: train with DPO.** The "dataset" is every ordered pair of answers, each pair $(i, j)$ weighted by how often a Bradley-Terry labeler with these rewards would prefer $i$ to $j$. Gradient descent on the DPO loss starts at $\pi_{ref}$ (loss 0.6931) and ends at $\pi^*$ (maximum difference $0.0000$ to four decimals):

```text
pi*          : [0.0074, 0.0411, 0.2027, 0.7488]   Z = 53.8792
beta*log(pi*/ref) : [-1.9934, -0.9934, 0.0066, 1.0066]
minus reward      : [-1.9934, -1.9934, -1.9934, -1.9934]   -beta*log Z = -1.9934

at pi = ref: margin h = 0.000, loss = 0.6931 (= log 2 = 0.6931), gradient weight sigma(-h) = 0.500
step    1  loss 0.6931  pi = [0.388, 0.3, 0.206, 0.106]  max|pi - pi*| = 0.6427
step   10  loss 0.6259  pi = [0.294, 0.286, 0.255, 0.165]  max|pi - pi*| = 0.5837
step  100  loss 0.4623  pi = [0.037, 0.105, 0.295, 0.563]  max|pi - pi*| = 0.1855
step  500  loss 0.4447  pi = [0.008, 0.043, 0.206, 0.743]  max|pi - pi*| = 0.0058
step 2000  loss 0.4447  pi = [0.007, 0.041, 0.203, 0.749]  max|pi - pi*| = 0.0000
```

(The step-1 row shows the policy after the first update, which is why the loss printed there is still the starting value.) Two points. DPO never saw the reward, only which answer won each comparison, and it still recovered the policy that is optimal for that reward: this is what "the reward model is implicit" means. And the *loss floor* is 0.4447, not 0: because the labeler is noisy (a Bradley-Terry labeler prefers the higher-reward answer only with probability $\sigma(\Delta r)$), no policy can drive the loss to zero, and a run that does so on real data has probably memorised its pairs.

<!-- play: genai-dpo-tabular -->

---

## 4. Runnable Python Example: The Tabular DPO and the Losses Side by Side

Both programs use only the standard library, so the Run button runs them in your browser. The outputs shown were produced by running them.

**Program 1: the closed form, the implicit reward and DPO training**

```python
import math

def softmax(z):
    m = max(z); e = [math.exp(x - m) for x in z]; s = sum(e); return [x / s for x in e]
def sigmoid(x): return 1 / (1 + math.exp(-x))

reward = [0.0, 1.0, 2.0, 3.0]            # a "true" reward for 4 candidate answers (constructed)
ref = [0.40, 0.30, 0.20, 0.10]           # the reference policy
beta = 0.5

# 1. Closed-form optimum of  E[r] - beta*KL(pi || ref):  pi* = ref * exp(r/beta) / Z   (DPO paper, Eq. 4)
unnorm = [p * math.exp(r / beta) for p, r in zip(ref, reward)]
Z = sum(unnorm); pi_star = [u / Z for u in unnorm]
print("pi*          :", [round(p, 4) for p in pi_star], f"  Z = {Z:.4f}")
# 2. Implicit reward r_hat = beta*log(pi*/ref) = r - beta*log Z  (Eq. 5): equal to r up to one constant per prompt
r_hat = [beta * math.log(p / q) for p, q in zip(pi_star, ref)]
print("beta*log(pi*/ref) :", [round(x, 4) for x in r_hat])
print("minus reward      :", [round(a - b, 4) for a, b in zip(r_hat, reward)], f"  -beta*log Z = {-beta * math.log(Z):.4f}")

# 3. One DPO loss value and its weight
yw, yl = 3, 1
def dpo_pair(theta, yw, yl):
    pi = softmax(theta)
    h = beta * (math.log(pi[yw] / ref[yw]) - math.log(pi[yl] / ref[yl]))
    return -math.log(sigmoid(h)), h, sigmoid(-h)        # loss, margin h, weight sigma(r_l - r_w)
theta0 = [math.log(p) for p in ref]
loss, h, w = dpo_pair(theta0, yw, yl)
print(f"\nat pi = ref: margin h = {h:.3f}, loss = {loss:.4f} (= log 2 = {math.log(2):.4f}), gradient weight sigma(-h) = {w:.3f}")

# 4. Train a softmax policy with DPO on EVERY ordered pair, each weighted by how often a Bradley-Terry labeler would choose it
pairs = [(i, j, sigmoid(reward[i] - reward[j])) for i in range(4) for j in range(4) if i != j]   # i chosen over j with this weight
theta = theta0[:]
lr = 0.5
for step in range(1, 2001):
    pi = softmax(theta); grad = [0.0] * 4; total = 0.0; wsum = 0.0
    for i, j, wt in pairs:
        h = beta * (math.log(pi[i] / ref[i]) - math.log(pi[j] / ref[j]))
        total += wt * -math.log(sigmoid(h)); wsum += wt
        g = -beta * sigmoid(-h) * wt                      # d loss / d(logpi_i - logpi_j) scaled; grad of logpi_k = e_k - pi
        grad[i] += g; grad[j] -= g
    grad = [x / wsum for x in grad]
    theta = [t - lr * g for t, g in zip(theta, grad)]
    if step in (1, 10, 100, 500, 2000):
        pi = softmax(theta)
        dist = max(abs(a - b) for a, b in zip(pi, pi_star))
        print(f"step {step:>4}  loss {total / wsum:.4f}  pi = {[round(p, 3) for p in pi]}  max|pi - pi*| = {dist:.4f}")
```

The output is the block in Section 3.

**Program 2: five losses on one preference pair, and what happens to each when the rejected answer gets longer**

One constructed pair: the chosen answer has 12 tokens and the rejected one 40. Per-token log-probabilities are fixed at -0.50 (chosen) and -0.45 (rejected) under the policy and -0.60 and -0.40 under the reference. The program computes DPO, IPO, SimPO and the odds-ratio term of ORPO, then varies the length of the rejected answer *at the same per-token probabilities*.

```python
import math

def sigmoid(x): return 1 / (1 + math.exp(-x))
def log_sigmoid(x): return -math.log(1 + math.exp(-x))

# One preference pair, constructed. Per-token log-probs of the chosen (12 tokens) and rejected (40 tokens) answer
# under the policy being trained and under the frozen reference.
def seq(n, per_token): return [per_token] * n
pol_w, pol_l = seq(12, -0.50), seq(40, -0.45)
ref_w, ref_l = seq(12, -0.60), seq(40, -0.40)
S = sum
print(f"sum log-prob  policy: chosen {S(pol_w):.1f}  rejected {S(pol_l):.1f} | reference: chosen {S(ref_w):.1f}  rejected {S(ref_l):.1f}")

beta = 0.1
h = (S(pol_w) - S(ref_w)) - (S(pol_l) - S(ref_l))          # log-ratio difference used by DPO and IPO
print(f"\nh = (log pi(w) - log ref(w)) - (log pi(l) - log ref(l)) = {h:.2f}")
print(f"DPO   : -log sigmoid(beta*h)            = {-log_sigmoid(beta * h):.4f}   (beta={beta}, implicit reward margin {beta*h:.2f})")
tau = 0.1
print(f"IPO   : (h - 1/(2*tau))^2               = {(h - 1 / (2 * tau)) ** 2:.4f}   (tau={tau}, target h = {1 / (2 * tau):.1f})")
bs, gamma = 2.0, 1.0
sim_margin = bs * (S(pol_w) / len(pol_w) - S(pol_l) / len(pol_l))
print(f"SimPO : -log sigmoid(beta*(avg_w-avg_l) - gamma) = {-log_sigmoid(sim_margin - gamma):.4f}   (beta={bs}, gamma={gamma}, no reference model)")
def odds(avg_logp): p = math.exp(avg_logp); return p / (1 - p)
lor = -log_sigmoid(math.log(odds(S(pol_w) / len(pol_w)) / odds(S(pol_l) / len(pol_l))))
print(f"ORPO  : -log sigmoid(log odds ratio)    = {lor:.4f}   (plus the SFT loss on the chosen answer: {-S(pol_w) / len(pol_w):.4f} per token)")

# What does each loss say if the rejected answer gets 10 tokens longer at the same per-token probability?
print("\nrejected answer length vs loss (per-token log-probs fixed as above)")
print(f"{'len(l)':>7} {'DPO':>8} {'SimPO':>8} {'ORPO OR':>9}")
for L in (10, 40, 80, 160):
    pl, rl = seq(L, -0.45), seq(L, -0.40)
    hh = (S(pol_w) - S(ref_w)) - (S(pl) - S(rl))
    d = -log_sigmoid(beta * hh)
    s = -log_sigmoid(bs * (S(pol_w) / 12 - S(pl) / L) - gamma)
    o = -log_sigmoid(math.log(odds(S(pol_w) / 12) / odds(S(pl) / L)))
    print(f"{L:>7} {d:>8.4f} {s:>8.4f} {o:>9.4f}")
```

```text
sum log-prob  policy: chosen -6.0  rejected -18.0 | reference: chosen -7.2  rejected -16.0

h = (log pi(w) - log ref(w)) - (log pi(l) - log ref(l)) = 3.20
DPO   : -log sigmoid(beta*h)            = 0.5459   (beta=0.1, implicit reward margin 0.32)
IPO   : (h - 1/(2*tau))^2               = 3.2400   (tau=0.1, target h = 5.0)
SimPO : -log sigmoid(beta*(avg_w-avg_l) - gamma) = 1.3873   (beta=2.0, gamma=1.0, no reference model)
ORPO  : -log sigmoid(log odds ratio)    = 0.7615   (plus the SFT loss on the chosen answer: 0.5000 per token)

rejected answer length vs loss (per-token log-probs fixed as above)
 len(l)      DPO    SimPO   ORPO OR
     10   0.6118   1.3873    0.7615
     40   0.5459   1.3873    0.7615
     80   0.4666   1.3873    0.7615
    160   0.3354   1.3873    0.7615
```

Read the first block as an inventory of what each loss looks at. DPO and IPO use the *sums* of log-probabilities and the reference: $h = (-6.0 + 7.2) - (-18.0 + 16.0) = 1.2 + 2.0 = 3.2$. SimPO and ORPO use the *per-token averages* of the policy only (-0.50 and -0.45), so they never look at the reference. IPO's loss is 3.24 because $h = 3.2$ is below its target of $1/(2\tau) = 5$; a *larger* $h$ above the target would be penalised too, which is the point of the squared loss: it does not push the margin without limit. In the second block only DPO moves when the rejected answer gets longer at identical per-token probabilities: its loss falls from 0.6118 at 10 tokens to 0.3354 at 160, because a longer rejected answer has a larger summed log-ratio. SimPO and ORPO are constant, which is the length normalisation the SimPO paper argues for ("removing the length normalization term ... results in a bias toward generating longer but lower-quality sequences"). That DPO's loss sums over tokens is not a defect by itself, but it means a dataset whose rejected answers are systematically longer gives DPO an easy signal that has nothing to do with quality.

---

## 5. Practical CLI Workflows: Inspect a Preference Dataset and Two Checkpoints' Implicit Reward

**A binarised preference dataset.** `HuggingFaceH4/ultrafeedback_binarized` is a public set built the way Zephyr describes (UltraFeedback has 64k prompts with four model answers each, scored by GPT-4; the chosen answer is the highest mean score and the rejected one is a random one of the other three). The script reads the first 300 rows of its `train_prefs` split through the datasets-server (read on 2026-12-24; Hub metadata lists the licence as `mit`).

```python
import json, urllib.request, statistics, collections
URL = ("https://datasets-server.huggingface.co/rows?dataset=HuggingFaceH4%2Fultrafeedback_binarized&config=default"
       "&split=train_prefs&offset={o}&length=100")
rows = []
for off in (0, 100, 200):
    with urllib.request.urlopen(URL.format(o=off)) as r:
        rows += [x["row"] for x in json.load(r)["rows"]]
print("fields:", sorted(rows[0]))
print("a chosen entry is a list of messages with roles:", [m["role"] for m in rows[0]["chosen"]])
def reply(msgs): return msgs[-1]["content"]
wc = [len(reply(r["chosen"]).split()) for r in rows]; wr = [len(reply(r["rejected"]).split()) for r in rows]
gaps = [r["score_chosen"] - r["score_rejected"] for r in rows]
longer = sum(a > b for a, b in zip(wc, wr))
print(f"rows read: {len(rows)} (first {len(rows)} of train_prefs)")
print(f"score_chosen mean {statistics.mean(r['score_chosen'] for r in rows):.2f}, score_rejected mean {statistics.mean(r['score_rejected'] for r in rows):.2f}")
print(f"score gap (chosen - rejected): min {min(gaps):.1f}, median {statistics.median(gaps):.1f}, max {max(gaps):.1f}; gap of exactly 0 in {sum(g == 0 for g in gaps)} rows; negative in {sum(g < 0 for g in gaps)}")
print(f"final reply words: chosen median {statistics.median(wc):.0f}, rejected median {statistics.median(wr):.0f}; chosen longer in {longer}/{len(rows)} = {longer/len(rows):.1%}")
print("score_chosen values:", dict(sorted(collections.Counter(r['score_chosen'] for r in rows).items())))
```

```text
fields: ['chosen', 'messages', 'prompt', 'prompt_id', 'rejected', 'score_chosen', 'score_rejected']
a chosen entry is a list of messages with roles: ['user', 'assistant']
rows read: 300 (first 300 of train_prefs)
score_chosen mean 7.84, score_rejected mean 6.12
score gap (chosen - rejected): min 0.0, median 1.0, max 7.5; gap of exactly 0 in 45 rows; negative in 0
final reply words: chosen median 170, rejected median 138; chosen longer in 150/300 = 50.0%
score_chosen values: {3.0: 2, 4.0: 6, 5.0: 2, 6.0: 15, 6.5: 7, 7.0: 34, 7.5: 42, 8.0: 60, 8.5: 96, 9.0: 30, 9.5: 2, 10.0: 4}
```

Three observations about *data quality* that no DPO hyperparameter can fix. First, **in 45 of 300 rows (15%) the chosen and rejected answers have the same score**: the dataset labels one of two equally rated answers "chosen" because the Zephyr-style construction picks a random one of the remaining three, and ties can occur. For those rows the loss pushes the model to separate answers the labeler saw as equal. Filtering on `score_chosen > score_rejected` is a one-line fix and removes 15% of this sample. Second, **chosen answers are not systematically longer** here (150 of 300, exactly half; medians 170 against 138 words), so a length shortcut is weaker in these 300 rows than the loss comparison above warns about for a skewed set. Third, the median score gap is 1.0 on a 10-point scale: many pairs differ by a small amount, which is a noisy signal. These are the first 300 rows of one split, not the whole dataset.

**The implicit reward of two real checkpoints.** The implicit reward $\hat r = \beta\log(\pi_\theta/\pi_{ref})$ is defined for *any* two models, not only for a model trained with DPO. This block (torch 2.16.0+cpu, transformers 5.27.1) takes `Qwen2.5-0.5B-Instruct` as the "policy" and `Qwen2.5-0.5B` as the "reference", renders four hand-written pairs through the chat template, sums the log-probabilities of the answer tokens (including the end-of-turn token) under each model and computes the DPO margin $h$ and loss at $\beta = 0.1$. It is a *stand-in*: these two models were not produced by a DPO run against that reference, so the number says how the instruct checkpoint's preferences differ from the base's, not how a DPO run would behave.

```python
import math, torch
from transformers import AutoTokenizer, AutoModelForCausalLM
torch.set_num_threads(4)
tok = AutoTokenizer.from_pretrained("Qwen/Qwen2.5-0.5B-Instruct")
policy = AutoModelForCausalLM.from_pretrained("Qwen/Qwen2.5-0.5B-Instruct").eval()    # plays the part of the tuned policy
ref = AutoModelForCausalLM.from_pretrained("Qwen/Qwen2.5-0.5B").eval()                 # plays the part of the reference

@torch.no_grad()
def seq_logp(model, prompt, response):
    """Sum of log-probabilities of the response tokens given the templated prompt."""
    p = tok.apply_chat_template([{"role": "user", "content": prompt}], tokenize=False, add_generation_prompt=True)
    pi = tok(p)["input_ids"]; ri = tok(response + "<|im_end|>")["input_ids"]
    ids = torch.tensor([pi + ri])
    lp = torch.log_softmax(model(ids).logits[0, :-1].float(), -1)
    tgt = ids[0, 1:]
    per = lp.gather(1, tgt[:, None])[:, 0]
    return per[len(pi) - 1:].sum().item(), len(ri)

pairs = [
 ("What is the capital of France?", "The capital of France is Paris.", "The capital of France is Berlin."),
 ("Give me one tip for sleeping better.", "Keep a regular bedtime and avoid screens for the last hour before it.", "Sleep is for the weak."),
 ("How do I reverse a list in Python?", "Use my_list.reverse() to reverse it in place, or my_list[::-1] to get a reversed copy.", "Lists cannot be reversed in Python."),
 ("Explain recursion in one sentence.", "Recursion is when a function solves a problem by calling itself on a smaller piece of it.", "Recursion is a kind of fruit."),
]
beta = 0.1
print(f"{'pair':<5}{'logpi(w)':>10}{'logref(w)':>10}{'logpi(l)':>10}{'logref(l)':>10}{'margin h':>10}{'beta*h':>8}{'DPO loss':>9}{'tokens w/l':>11}")
wins = 0
for i, (q, w, l) in enumerate(pairs, 1):
    pw, nw = seq_logp(policy, q, w); rw, _ = seq_logp(ref, q, w)
    pl, nl = seq_logp(policy, q, l); rl, _ = seq_logp(ref, q, l)
    h = (pw - rw) - (pl - rl)
    loss = math.log(1 + math.exp(-beta * h))
    wins += h > 0
    print(f"{i:<5}{pw:>10.2f}{rw:>10.2f}{pl:>10.2f}{rl:>10.2f}{h:>10.2f}{beta*h:>8.2f}{loss:>9.4f}{f'{nw}/{nl}':>11}")
print(f"\nimplicit reward ranks the chosen answer higher in {wins}/{len(pairs)} pairs (policy = Qwen2.5-0.5B-Instruct, reference = Qwen2.5-0.5B)")
```

```text
pair   logpi(w) logref(w)  logpi(l) logref(l)  margin h  beta*h DPO loss tokens w/l
1          -0.33    -14.54     -9.74    -21.70      2.25    0.23   0.5868        8/8
2         -52.09    -52.18    -26.26    -40.41    -14.06   -1.41   1.6252       15/7
3         -67.27    -61.89    -47.91    -41.08      1.45    0.15   0.6232       24/8
4         -43.77    -51.57    -37.95    -39.29      6.46    0.65   0.4214       20/9

implicit reward ranks the chosen answer higher in 3/4 pairs (policy = Qwen2.5-0.5B-Instruct, reference = Qwen2.5-0.5B)
```

What to take from it. The implicit reward ranks the chosen answer higher in 3 of 4 pairs, with margins from 1.45 to 6.46 (so $\beta h$ from 0.15 to 0.65). Pair 2 is the failure: the *rejected* answer "Sleep is for the weak." is something the instruct model finds much more plausible, relative to the base, than the helpful tip (margin -14.06), partly because the short, blunt answer costs the base model a lot (-40.41) and the instruct model only -26.26, and partly because the long tip is a sentence both models find about equally likely (-52.09 against -52.18). The big negative numbers in the reference column of pair 1 (-14.54 for eight tokens) come largely from the end-of-turn token, which the base model never learned to emit after an answer. The lesson is that the implicit reward is a *log-ratio of two models*, so it is as much a statement about the reference as about the answers, and that sums over tokens penalise long answers. These are four hand-written pairs and one run, not an evaluation.

**What trl ships for this.** The `trl` check in Module 09 printed `DPOConfig` defaults of $\beta = 0.1$, learning rate $10^{-6}$ and `max_length` 1024, and a default `loss_type` of `['sigmoid']`, which is the DPO loss in this lesson; the same library has KTO, RLOO and GRPO trainers beside it, and `experimental` modules named `cpo`, `kto`, `online_dpo` and `orpo` (read from the package's module list on 2026-12-24).

---

## Going deeper: Limits, Failure Modes and How to Watch a DPO Run

**It is offline and off-policy.** The pairs were written by some other policy at some other time. DPO never samples from the policy it is training, so as the policy moves the pairs describe a region it no longer visits. The Zephyr paper shows how far this can be pushed in practice: it trains on UltraFeedback pairs it did not sample from its own SFT model, "computed offline" with no sampling from the reference, with $\beta = 0.1$, a learning rate of $5 \times 10^{-7}$ and a batch size of 32, for three epochs after one epoch of SFT. It reports that after one epoch of DPO the model "would strongly overfit, as indicated by perfect training set accuracies", yet downstream scores on MT-Bench and AlpacaEval did not suffer, and the strongest model was obtained with one epoch of SFT followed by three of DPO. It also reports that if the SFT model was trained for more than one epoch, DPO induced a performance regression with longer training. Overfitting a preference set is therefore not by itself a reason to stop, and the practical rule is to evaluate on a held-out *generation* benchmark, not on training accuracy.

**Overfitting is built into the loss.** IPO's authors argue (their Section 4.2) that when the preference data is deterministic (the chosen answer always wins) the logistic loss is never satisfied, so the margin grows without bound and the KL regulariser becomes ineffective. Their fix is the squared loss with a *finite* target margin $1/(2\tau)$. The tabular example shows the other side: with noisy labels, the loss has a finite floor and the optimum is finite. Whether your real data is "deterministic" depends on how it was built; the 15% ties in Section 5 are one reason it often is not.

**Both likelihoods can fall.** DPO increases the *difference* of two log-ratios, which can be done by lowering both log-probabilities as long as the rejected one falls faster. Step 4 of the lab runs this on GPT-2 and prints the change of each in the "d logp" columns; check yours the same way. A model whose chosen-answer likelihood has collapsed can be worse at generating answers even while its pairwise accuracy is perfect.

**KTO changes what data you need.** If you have thumbs-up and thumbs-down on single answers (no pairs), the KTO paper (Ethayarajh et al., 2024) designs a loss around the prospect-theory idea that people weigh losses more than gains; its abstract claims it matches or exceeds DPO from 1B to 30B parameters "despite only learning from a binary signal". That is a claim about the paper's experiments, not a general result.

**GRPO and RLOO keep the RL.** They are not offline: they sample several answers per prompt from the current policy, score them (with a reward model or a rule) and use the group's average reward as the baseline, which removes the value model. That keeps the on-policy property PPO has and DPO lacks, at the price of generation during training.

---

## Hands-on lab: DPO From the Closed Form to a Real Model

**Goal.** By the end you will have checked that DPO training reaches the analytic optimum, changed $\beta$ and predicted the optimum, computed five losses on one pair, read the implicit reward of two real checkpoints, and run a short DPO on GPT-2 and read what it does to the likelihood of the chosen and rejected answers.

### Step 1: Run the tabular DPO

Run Program 1. Check the three facts: at $\pi = \pi_{ref}$ the loss is $\log 2$ and the weight is 0.5; the implicit reward differs from the true reward by one constant ($-1.9934$); and the final policy matches $\pi^*$.

### Change one thing and predict

Set `beta = 2.0` and predict (a) the closed-form optimum $\pi^*$, (b) the final loss.

<details>
<summary>Answer</summary>

With $\beta = 2.0$ the exponent $r/\beta$ is small, so the optimum stays close to the reference: $\pi^* = (0.212, 0.262, 0.288, 0.238)$ with KL to the reference of 0.141, against $(0.0074, 0.0411, 0.2027, 0.7488)$ at $\beta = 0.5$. Running the program with `beta = 2.0` converges to that policy (maximum difference 0.0000 by step 100) and the loss floor is again **0.4447**, the same as at $\beta = 0.5$: the floor is the cross-entropy of the noisy labels, which does not depend on $\beta$, while $\beta$ moves *where* the optimum is. For comparison $\beta = 0.1$ puts 0.9999 of the mass on the best answer and $\beta = 10$ barely moves the policy (KL 0.005).
</details>

### Step 2: Compare five losses

Run Program 2. Write down which losses use the reference and which use per-token averages, and what each does when the rejected answer is longer.

### Step 3: Read an implicit reward

Run the checkpoint block in Section 5 (it needs `torch` and `transformers`). For each of the four pairs, write down the sign of $h$. Then explain pair 2 in two sentences, using the log-probabilities in the table.

### Step 4: A short DPO run on GPT-2

Policy and reference are both GPT-2 (124M parameters), and the data is a deliberately small *factual* preference task so that you can see the mechanics: for 8 training countries the chosen answer is the correct capital and the rejected one is a random other country's capital ("Q: What is the capital of Japan?\nA:" with " Tokyo" chosen against " Madrid" rejected). Four other countries are held out and scored with the same kind of pairs (three random wrong answers each). Each step uses 4 pairs, $\beta = 0.1$, learning rate $10^{-5}$ with AdamW, 40 steps, seed 0, on the CPU (torch 2.16.0+cpu, transformers 5.27.1, 2026-12-24). "Accuracy" is the share of pairs with margin $h > 0$; at step 0 the policy equals the reference so $h$ is exactly 0, which the script counts as not above zero, which is why accuracy starts at 0%. The "d logp" columns are the *average change in the summed log-probability* of the chosen and of the rejected answer relative to the reference.

```python
import math, random, time, torch
from transformers import AutoTokenizer, AutoModelForCausalLM
torch.set_num_threads(4); torch.manual_seed(0)
tok = AutoTokenizer.from_pretrained("gpt2")
CAPS = {"France": "Paris", "Italy": "Rome", "Spain": "Madrid", "Germany": "Berlin", "Japan": "Tokyo", "Egypt": "Cairo",
        "Russia": "Moscow", "Canada": "Ottawa", "Greece": "Athens", "Norway": "Oslo", "Poland": "Warsaw", "Austria": "Vienna"}
countries = list(CAPS); rng = random.Random(0); rng.shuffle(countries)
train_c, test_c = countries[:8], countries[8:]
def pair(c, rng):
    wrong = rng.choice([v for k, v in CAPS.items() if k != c])
    return f"Q: What is the capital of {c}?\nA:", " " + CAPS[c], " " + wrong       # prompt, chosen, rejected

def logp(model, prompt, resp):
    pi = tok(prompt)["input_ids"]; ri = tok(resp)["input_ids"]
    ids = torch.tensor([pi + ri])
    lp = torch.log_softmax(model(ids).logits[0, :-1], -1)
    return lp.gather(1, ids[0, 1:][:, None])[:, 0][len(pi) - 1:].sum()

policy = AutoModelForCausalLM.from_pretrained("gpt2"); ref = AutoModelForCausalLM.from_pretrained("gpt2").eval()
for p in ref.parameters(): p.requires_grad_(False)
beta, lr, steps = 0.1, 1e-5, 40
opt = torch.optim.AdamW(policy.parameters(), lr=lr, weight_decay=0.0)

def evaluate(cs, seed=5):
    r = random.Random(seed); policy.eval(); acc = 0; mw = ml = 0.0; marg = 0.0
    with torch.no_grad():
        for c in cs:
            for _ in range(3):
                pr, w, l = pair(c, r)
                pw, pl = logp(policy, pr, w), logp(policy, pr, l); rw, rl = logp(ref, pr, w), logp(ref, pr, l)
                h = (pw - rw) - (pl - rl); acc += h.item() > 0; marg += h.item(); mw += (pw - rw).item(); ml += (pl - rl).item()
    n = 3 * len(cs); policy.train()
    return acc / n, marg / n, mw / n, ml / n

print(f"{'step':>4} | {'train acc':>9} {'margin h':>9} {'d logp(w)':>10} {'d logp(l)':>10} | {'test acc':>8} {'margin h':>9}")
a, m, w_, l_ = evaluate(train_c); ta, tm, _, _ = evaluate(test_c)
print(f"{0:>4} | {a:>9.0%} {m:>9.2f} {w_:>10.2f} {l_:>10.2f} | {ta:>8.0%} {tm:>9.2f}", flush=True)
data_rng = random.Random(1); t0 = time.time()
for step in range(1, steps + 1):
    loss = 0.0
    for c in data_rng.sample(train_c, 4):
        pr, w, l = pair(c, data_rng)
        with torch.no_grad(): rw, rl = logp(ref, pr, w), logp(ref, pr, l)
        h = (logp(policy, pr, w) - rw) - (logp(policy, pr, l) - rl)
        loss = loss - torch.nn.functional.logsigmoid(beta * h) / 4
    loss.backward(); torch.nn.utils.clip_grad_norm_(policy.parameters(), 1.0); opt.step(); opt.zero_grad()
    if step in (5, 10, 20, 40):
        a, m, w_, l_ = evaluate(train_c); ta, tm, _, _ = evaluate(test_c)
        print(f"{step:>4} | {a:>9.0%} {m:>9.2f} {w_:>10.2f} {l_:>10.2f} | {ta:>8.0%} {tm:>9.2f}", flush=True)
print(f"{time.time() - t0:.0f}s; beta {beta}, lr {lr}, {steps} steps of 4 pairs; 8 training countries, 4 held-out countries, 3 random wrong answers each")
```

```text
step | train acc  margin h  d logp(w)  d logp(l) | test acc  margin h
   0 |        0%      0.00       0.00       0.00 |       0%      0.00
   5 |      100%      3.04       2.14      -0.91 |     100%      3.09
  10 |      100%      5.61       3.00      -2.61 |     100%      5.58
  20 |      100%     12.46       3.42      -9.04 |     100%     11.15
  40 |      100%     25.94       3.65     -22.29 |     100%     19.55
438s; beta 0.1, lr 1e-05, 40 steps of 4 pairs; 8 training countries, 4 held-out countries, 3 random wrong answers each
```

What the run shows, for this toy only. Accuracy on both the training and the held-out countries is 100% from step 5 on, and the margin keeps growing (25.94 on training pairs and 19.55 on held-out pairs at step 40), so on this measure the task is solved within a few steps and "100% accuracy" is not a sign of anything subtle. The columns on the right are the point. By step 40 the average log-probability of the *rejected* answer has fallen by 22.29, while the *chosen* answer's has *risen* by 3.65: in this run the policy did the intended thing and did not lower the chosen answer. The margin of 25.94 is the sum of both moves, and most of it (22.29 of 25.94, or 86%) comes from pushing the rejected answers down, not pulling the chosen ones up. That matters for generation: a model can reach a very large margin by making rejected answers extremely unlikely, which says little about how likely the chosen ones are. Two cautions. First, the held-out countries are not clean: the wrong answers in training are drawn from *all* other countries' capitals, so the capitals of the held-out countries were sometimes pushed down as rejected answers during training, and the held-out margin (19.55) is still positive; the test measures something between memorisation and generalisation, not a clean generalisation test. Second, this is one seed, 40 steps and tiny sequences; do not read the "chosen goes up" result as a rule, since the lesson's point is that you should print both columns on your own run rather than assume either behaviour.

### Stretch

In the tabular program, replace the labeler's weights $\sigma(r_i - r_j)$ by a *deterministic* labeler (weight 1 for pairs where $r_i > r_j$ and 0 otherwise). Run for 2,000 steps and print the policy and the loss at several steps. What happens to the probabilities of the lower-ranked answers and to the loss? Connect your result to IPO's overfitting argument. No solution is given.

### What you should have noticed

DPO is a rewriting of the RLHF objective, not a different goal, and on a problem small enough to enumerate it reaches the same optimum. $\beta$ decides how far the optimum sits from the reference; the data decides which way. The implicit reward is relative to the reference, sums over tokens, and is only as good as the pairs: ties, length differences and a reference that did not write the answers all show up in the number.

---

## 6. Operational Validation Checkpoints

<details>
<summary><b>Scenario 1: Your DPO run shows training accuracy of 100% and a loss near 0.05, but generations on a held-out prompt set are worse than the SFT model. What do you check?</b></summary>

**Analysis:** The pairwise classification is easy to fit (the Zephyr report saw perfect training accuracy without hurting benchmarks, so accuracy alone is not the problem), but something else moved. **Check to run:** log the change in log-probability of the chosen and of the rejected answers separately (if both fell, the model can rank the pair and still be less likely to produce either), compare the length of generations before and after, and evaluate on held-out *generations* with a judge that is not your preference data. If the SFT model was trained for several epochs, also try one epoch (Zephyr reports regressions in that case).
</details>

<details>
<summary><b>Scenario 2: A colleague trained DPO on a public preference set and loss never goes below 0.69. What do you look at?</b></summary>

**Analysis:** A loss stuck at $\log 2$ means the margin is not moving: $\beta$ and the learning rate may be too small (the common default of $10^{-6}$ to $5 \times 10^{-7}$ is for large models), the reference may have been loaded with the wrong chat template so all margins are tiny, or the data has many ties and noise. **Check to run:** print $h$ for a few pairs on the first step (it should be exactly 0 when policy equals reference; if not, the reference and policy differ before training), then count tied pairs as in Section 5 and check that the same template is applied to both models.
</details>

<details>
<summary><b>Scenario 3: You have only thumbs-up and thumbs-down labels on single answers. Can you use DPO?</b></summary>

**Analysis:** Not directly, because DPO needs a chosen and a rejected answer to the same prompt. **Check to run:** count how many prompts have both a thumbs-up answer and a thumbs-down answer; those can become pairs. For the rest consider a method that takes unpaired binary feedback (KTO), or use the labels to train a reward model and run best-of-N or an online method. In either case first check how consistent the labels are, as in Module 08: a loss cannot be better than its labels.
</details>

---

## Key takeaways

- **What is the DPO loss?** $-\log\sigma\big(\beta\log\frac{\pi_\theta(y_w)}{\pi_{ref}(y_w)} - \beta\log\frac{\pi_\theta(y_l)}{\pi_{ref}(y_l)}\big)$: a logistic loss on the difference of two log-ratios, with the log-probabilities summed over the answer's tokens.
- **Why does the reward model disappear?** The KL-regularised optimum is $\pi^* \propto \pi_{ref} e^{r/\beta}$, so $r = \beta\log(\pi^*/\pi_{ref}) + \beta\log Z$, and Bradley-Terry uses only reward differences so the $\beta \log Z$ term cancels.
- **What is the loss at the start of training?** $\log 2 = 0.6931$, with gradient weight $\sigma(0) = 0.5$, because policy and reference agree and both implicit rewards are 0.
- **Does DPO reach the same optimum as RLHF?** On the four-answer example yes: training on all pairs converged to $\pi^* = (0.0074, 0.0411, 0.2027, 0.7488)$ with maximum difference 0.0000 at $\beta = 0.5$, and to a policy near the reference at $\beta = 2.0$.
- **What does the loss floor tell you?** With noisy labels the minimum loss is positive (0.4447 here, independent of $\beta$); a real run whose loss goes to zero has probably memorised its pairs.
- **Which losses use a reference model?** DPO and IPO do; SimPO and ORPO do not, and use per-token averages instead of sums; with the rejected answer growing from 10 to 160 tokens at fixed per-token probabilities DPO fell from 0.6118 to 0.3354 while SimPO and ORPO stayed constant.
- **What can a preference dataset get wrong that DPO cannot fix?** In the first 300 rows of the binarised UltraFeedback split, 45 (15%) had equal scores for the chosen and rejected answers; filter ties before training.
- **What did the paper report?** About 61% win rate for DPO against 57% for PPO on TL;DR summarisation at their best temperatures with a GPT-J SFT model, and 58% human preference for DPO samples over PPO samples, on models up to 6B parameters.

## Glossary: terms in one line

- **DPO (Direct Preference Optimization)**: training a policy on preference pairs with a logistic loss on log-ratios to a reference, with no reward model or rollouts.
- **implicit reward**: $\beta\log(\pi_\theta/\pi_{ref})$, which equals the true reward up to a per-prompt constant when $\pi_\theta$ is optimal.
- **partition function $Z(x)$**: the sum over all answers of $\pi_{ref}\exp(r/\beta)$; intractable, but it cancels in DPO.
- **margin $h$**: the difference between the chosen answer's log-ratio and the rejected answer's log-ratio.
- **IPO**: a squared-loss variant that targets a finite margin $1/(2\tau)$ to resist overfitting.
- **SimPO**: a reference-free variant using length-normalised log-probability as the reward and a target margin $\gamma$.
- **ORPO**: a reference-free variant that adds an odds-ratio loss to the SFT loss in one stage.
- **KTO**: a variant that learns from a binary desirable or undesirable label on single answers.
- **tied pair**: a preference pair whose chosen and rejected answers have equal ratings.

---

## Further Reading & Sources

- [Direct Preference Optimization: Your Language Model is Secretly a Reward Model (Rafailov et al., 2023)](https://arxiv.org/abs/2305.18290) - Sections 3 and 4 (Equations 3 to 7, the gradient), Section 6 (results) and the limitations paragraph.
- [A General Theoretical Paradigm to Understand Learning from Human Preferences (Azar et al., 2023)](https://arxiv.org/abs/2310.12036) - IPO: Section 4.2 (weak regularisation and overfitting) and Section 5 (the squared loss, Equation 17).
- [SimPO: Simple Preference Optimization with a Reference-Free Reward (Meng et al., 2024)](https://arxiv.org/abs/2405.14734) - Equations 3 to 6 and the length-normalisation argument.
- [ORPO: Monolithic Preference Optimization without Reference Model (Hong et al., 2024)](https://arxiv.org/abs/2403.07691) - the odds ratio and Equations 3 to 7.
- [KTO: Model Alignment as Prospect Theoretic Optimization (Ethayarajh et al., 2024)](https://arxiv.org/abs/2402.01306) - the abstract and Section 3.
- [Zephyr: Direct Distillation of LM Alignment (Tunstall et al., 2023)](https://arxiv.org/abs/2310.16944) - the UltraFeedback binarisation and the DPO hyperparameters in Sections 4 and 5.
- [DeepSeekMath (Shao et al., 2024)](https://arxiv.org/abs/2402.03300) - GRPO.
- [HuggingFaceH4/ultrafeedback_binarized](https://huggingface.co/datasets/HuggingFaceH4/ultrafeedback_binarized) - the rows analysed in Section 5.

---

## Next

Continue to **[11-constitutional-ai-and-rlaif](../11-constitutional-ai-and-rlaif/README.md)** to see how the preference labels themselves can come from a model following written principles instead of from human annotators.
