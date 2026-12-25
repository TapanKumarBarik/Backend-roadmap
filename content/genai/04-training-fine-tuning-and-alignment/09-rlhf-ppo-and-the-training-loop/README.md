# Module 09: RLHF Part 2, PPO and the Training Loop

> **Difficulty**: Advanced | **Estimated Time**: 60m | **Hands-On**: Mandatory

**The question this lesson answers:** given a reward model, how do you actually change the language model so it scores higher without wrecking it? By the end you can write the PPO clipped objective and say what each term does, build the per-token reward that mixes the reward-model score with a KL penalty to the SFT model, compute advantages by generalised advantage estimation on a small example, run a toy PPO yourself and see how the KL coefficient decides between a safe policy and a policy that exploits a flawed reward, and add up the memory the four models of the loop need.

> [!TIP]
> **The Golden Rule of RLHF with PPO:**
> **Maximise the reward, but on a leash.** The policy is rewarded by a learned proxy, so it will find whatever the proxy over-scores. Two leashes hold it: the *clip* limits how far one update can move the policy, and the *KL penalty* limits how far the policy can drift from the SFT model overall. Remove the second and the proxy wins.

---

## 1. Visual Mental Models: The Loop and the Four Models

**One iteration of the loop**

```mermaid
flowchart TD
    A["Sample prompts"] --> B["Policy writes a response for each"]
    B --> C["Reward model scores each response"]
    B --> D["Reference model gives log-probs for the KL term"]
    C --> E["Per-token reward and advantages from the value model"]
    D --> E
    E --> F["Several clipped PPO updates on this batch"]
    F --> A
```

Every box except the last is inference; the last is the only place weights change, and it changes the *policy* and the *value model*.

**Which of the four models learns and which is frozen**

```mermaid
flowchart TD
    P["Policy: trained"] --> R["Responses"]
    V["Value model: trained, starts from the reward model"] --> Adv["Advantages"]
    RM["Reward model: frozen"] --> Rew["Rewards"]
    Ref["Reference model, the SFT copy: frozen"] --> KL["KL penalty"]
```

The reference model is a *frozen copy of where you started*. The reward model is frozen so the policy cannot change the goalposts. Only two of the four models need gradients and optimiser state, which matters for the memory table in Section 5.

### The recipe in the numbers InstructGPT published

The InstructGPT paper (Ouyang et al., 2022) states the RL set-up in Appendix C.4 and Section 3.5. The values below are from there:

- The policy is initialised from the SFT model, which is also the reference for the KL term, with KL coefficient $\beta = 0.02$.
- 256k episodes over about 31k unique prompts, batch size 512 split into 8 minibatches of 64, one inner epoch ("trained on for only a single inner epoch").
- PPO clip ratio 0.2, sampling temperature 1 during rollouts, no discount ($\gamma = 1$) in generalised advantage estimation.
- A 6B reward model and a 6B value function, "the latter is initialized from the former", for policies of every size (1.3B, 6B and 175B).
- "PPO-ptx": a pretraining-gradient term, $\gamma = 27.8$, with 8 times as many pretraining examples as RL episodes, added to fix regressions on public NLP datasets such as SQuADv2 and DROP.

These are one team's settings for one system. They tell you the order of magnitude of a real run (a single inner epoch, a small KL coefficient, a clip of 0.2) and show that the pretraining mix is a patch for a side effect, not part of the core algorithm.

---

## 2. The Mechanics: Environment, Reward, Advantage, Clip

**The environment is a bandit with a per-token twist.** InstructGPT describes it as "a bandit environment which presents a random customer prompt and expects a response to the prompt. Given the prompt and response, it produces a reward determined by the reward model and ends the episode." A response is a sequence of tokens (the *actions*), and the reward comes after the last one. To give the optimiser something to hold on to at every token and to leash the policy, "we add a per-token KL penalty from the SFT model at each token".

**The objective (InstructGPT, Equation 2).**

$$\text{objective}(\phi) = \mathbb{E}_{(x, y) \sim D_{\pi^{RL}_\phi}}\Big[r_\theta(x, y) - \beta \log\frac{\pi^{RL}_\phi(y \mid x)}{\pi^{SFT}(y \mid x)}\Big] + \gamma\, \mathbb{E}_{x \sim D_{pretrain}}\big[\log \pi^{RL}_\phi(x)\big]$$

The first expectation is "reward-model score minus $\beta$ times the log-ratio of the policy to the SFT model", the second is the pretraining term ("ptx"), and for plain "PPO" models $\gamma = 0$. Rafailov et al. (Equation 3) write the same first part as $\max_\pi \mathbb{E}[r(x, y)] - \beta\, D_{KL}[\pi(y \mid x)\,\|\,\pi_{ref}(y \mid x)]$ and note that it "prevents the model from deviating too far from the distribution on which the reward model is accurate, as well as maintaining the generation diversity and preventing mode-collapse to single high-reward answers."

**The per-token reward.** The sequence log-ratio is a sum over tokens, so the KL term splits cleanly: token $t$ gets $-\beta \log\big(\pi(a_t \mid s_t) / \pi_{ref}(a_t \mid s_t)\big)$, and the last token also gets the reward-model score. This is the "shaped reward" Section 3 computes.

**The advantage.** A value model $V(s_t)$ predicts the future reward from each position. The TD error is $\delta_t = r_t + \gamma V(s_{t+1}) - V(s_t)$ and the generalised advantage estimate is $\hat A_t = \delta_t + (\gamma\lambda)\delta_{t+1} + \dots$ (Schulman et al., PPO paper, Equations 11 and 12). Two ends of the dial: $\lambda = 0$ uses only the one-step TD error (low variance, biased by the value model's mistakes) and $\lambda = 1$ is "return to go minus value" (unbiased, high variance). InstructGPT used no discount; the value function started from the reward model.

**The clipped objective (PPO paper, Equation 7).** With the probability ratio $r_t(\theta) = \pi_\theta(a_t \mid s_t) / \pi_{old}(a_t \mid s_t)$,

$$L^{CLIP}(\theta) = \hat{\mathbb{E}}_t\Big[\min\big(r_t(\theta)\hat A_t,\ \operatorname{clip}(r_t(\theta), 1 - \epsilon, 1 + \epsilon)\hat A_t\big)\Big]$$

In the paper's words, the clip "removes the incentive for moving $r_t$ outside of the interval $[1 - \epsilon, 1 + \epsilon]$", and taking the minimum makes the objective "a lower bound (i.e., a pessimistic bound) on the unclipped objective": it ignores a change in the ratio only when that change would make the objective *better*, and includes it when it would make it worse. The table in Section 4 prints this for $\epsilon = 0.2$.

**The full loss.** The paper's combined objective (Equation 9) adds a value-function error and an entropy bonus: $L^{CLIP+VF+S} = \hat{\mathbb{E}}_t[L^{CLIP}_t - c_1 L^{VF}_t + c_2 S[\pi_\theta](s_t)]$ with $L^{VF}_t = (V_\theta(s_t) - V_t^{targ})^2$. In RLHF the value model is usually a separate network, so its loss is its own.

**Why clip?** The paper compares variants on seven continuous-control tasks (Table 1): with no clipping or penalty the average normalised score was -0.39; clipping with $\epsilon = 0.2$ scored 0.82 and with 0.1 and 0.3 scored 0.76 and 0.70; an adaptive KL penalty scored between 0.68 and 0.74 and a fixed KL penalty between 0.62 and 0.72. That is evidence about control benchmarks, not about language models, but it is the origin of the default $\epsilon = 0.2$ that InstructGPT also used.

**The exact solution being approximated.** The KL-regularised objective has a closed-form optimum, $\pi^*(y \mid x) \propto \pi_{ref}(y \mid x)\exp\big(r(x, y)/\beta\big)$ (Rafailov et al., Equation 4). PPO is a way to *reach* that distribution by sampling when you cannot enumerate all responses. On a toy with eight possible responses you *can* enumerate them, and Section 4 shows PPO landing on the closed form.

---

## 3. Worked Example: One Response, Token by Token

> [!NOTE]
> **A constructed scenario, not a measurement from a real run.** The log-probabilities, the reward-model score and the value estimates below are invented to show the arithmetic. The outputs come from the program in Section 4.

**Setup.** The policy wrote a four-token response. For each token we know the log-probability under the policy that generated it ($\pi_{old}$) and under the frozen reference. The reward model scores the whole response 1.5. The KL coefficient is $\beta = 0.1$, the discount is 1, and a value model estimates $V = 0.6, 0.7, 0.8, 0.9$ at the four positions.

**The shaped rewards, then advantages, then the clipped objective after the policy moved:**

```text
token  logp_old  logp_ref   log-ratio   reward = -beta*log-ratio (+ RM score on the last token)
    0     -1.20     -1.50        0.30     -0.030
    1     -0.70     -0.90        0.20     -0.020
    2     -2.00     -1.10       -0.90      0.090
    3     -0.40     -0.50        0.10      1.490
sum of log-ratios = -0.30  (a one-sample estimate of KL(pi_old || pi_ref) for this response)
total return = 1.530 = RM 1.5 - beta*-0.30

advantages by lambda (gamma = 1)
  lambda=0.0  [0.07, 0.08, 0.19, 0.59]
  lambda=0.95 [0.823, 0.793, 0.75, 0.59]
  lambda=1.0  [0.93, 0.86, 0.78, 0.59]
  returns-to-go minus V : [0.93, 0.86, 0.78, 0.59] (equals lambda=1)

token  ratio  A_t     r*A     clipped*A   term
    0  1.221  0.823   1.006       0.988    0.988
    1  1.000  0.793   0.793       0.793    0.793
    2  0.607  0.750   0.455       0.600    0.455
    3  1.105  0.590   0.652       0.652    0.652
L_CLIP (sum over the 4 tokens) = 2.888
```

Three things to read. The *sum of log-ratios is negative* (-0.30): this response is one the policy now writes *less* likely than the reference does in total, so its KL "estimate" is negative. A single-sample log-ratio is an unbiased estimator of the KL divergence but not a non-negative one, and Section 4 measures how noisy it is. The advantages at $\lambda = 1$ equal returns-to-go minus $V$ (0.93, 0.86, 0.78, 0.59), and shrink toward the one-step TD errors as $\lambda$ falls; with $\lambda = 0$ the first three advantages are tiny (0.07 to 0.19) because the reward arrives only at the end and the value model has to carry it back. In the last table, token 0's ratio is 1.221, just beyond $1 + \epsilon = 1.2$: the unclipped term is 1.006 and the clipped one 0.988, so the minimum takes 0.988 and the gradient through that token is zero. Token 2's ratio is 0.607 with a positive advantage: the policy *lowered* the probability of a token with positive advantage, the unclipped term (0.455) is already the smaller one, so it stays active and pushes the ratio back up.

---

## 4. Runnable Python Example: Clip Table, KL Estimator, and a Toy PPO That You Can Break

All programs use only the standard library, so the Run button runs them in your browser. The outputs shown were produced by running them.

**Program 1: the clipped term for positive and negative advantage**

```python
EPS = 0.2

def clip(x, lo, hi): return max(lo, min(hi, x))

def l_clip(ratio, adv, eps=EPS):
    """One term of the PPO objective: min(r*A, clip(r, 1-eps, 1+eps)*A)."""
    return min(ratio * adv, clip(ratio, 1 - eps, 1 + eps) * adv)

def grad_wrt_ratio(ratio, adv, eps=EPS):
    """d/dr of that term: A while the unclipped branch is the minimum, else 0."""
    unclipped = ratio * adv
    clipped = clip(ratio, 1 - eps, 1 + eps) * adv
    return adv if unclipped <= clipped else 0.0

print(f"epsilon = {EPS}; ratio = pi_new(a|s) / pi_old(a|s)")
print(f"{'ratio':>6} | {'A=+1: r*A':>10} {'L_clip':>7} {'grad':>5} | {'A=-1: r*A':>10} {'L_clip':>7} {'grad':>5}")
for r in (0.5, 0.8, 0.9, 1.0, 1.1, 1.2, 1.3, 1.5):
    row = []
    for A in (+1.0, -1.0):
        row += [r * A, l_clip(r, A), grad_wrt_ratio(r, A)]
    print(f"{r:>6} | {row[0]:>10.2f} {row[1]:>7.2f} {row[2]:>5.1f} | {row[3]:>10.2f} {row[4]:>7.2f} {row[5]:>5.1f}")
```

```text
epsilon = 0.2; ratio = pi_new(a|s) / pi_old(a|s)
 ratio |  A=+1: r*A  L_clip  grad |  A=-1: r*A  L_clip  grad
   0.5 |       0.50    0.50   1.0 |      -0.50   -0.80   0.0
   0.8 |       0.80    0.80   1.0 |      -0.80   -0.80  -1.0
   0.9 |       0.90    0.90   1.0 |      -0.90   -0.90  -1.0
   1.0 |       1.00    1.00   1.0 |      -1.00   -1.00  -1.0
   1.1 |       1.10    1.10   1.0 |      -1.10   -1.10  -1.0
   1.2 |       1.20    1.20   1.0 |      -1.20   -1.20  -1.0
   1.3 |       1.30    1.20   0.0 |      -1.30   -1.30  -1.0
   1.5 |       1.50    1.20   0.0 |      -1.50   -1.50  -1.0
```

For a good action ($A = +1$) the gradient is on until the ratio passes $1.2$ and off after: once the policy has made this action 20% more likely, further increase earns nothing. For a bad action ($A = -1$) the gradient is on until the ratio falls below $0.8$ and off after: once it has made the action 20% less likely, it stops pushing. The unclipped branch is always on in the "wrong" direction (a bad action whose probability *rose*, the $A = -1$ rows above 1.0, keeps its gradient of $-1$), so the objective is a pessimistic bound. (At exactly 0.8 and 1.2 the two branches are equal; this implementation picks the unclipped one.)

**Program 2: how noisy is a sampled KL estimate?**

```python
import math, random
random.seed(0)
ref = [0.25, 0.25, 0.20, 0.12, 0.08, 0.05, 0.04, 0.01]
pi  = [0.10, 0.20, 0.30, 0.15, 0.10, 0.08, 0.05, 0.02]
exact = sum(p * math.log(p / q) for p, q in zip(pi, ref))
print(f"exact KL(pi || ref) = {exact:.4f}")
for n in (1, 8, 64, 4096):
    est = []
    for _ in range(2000):
        ys = random.choices(range(8), weights=pi, k=n)
        est.append(sum(math.log(pi[y] / ref[y]) for y in ys) / n)       # mean of the per-sample log-ratio
    m = sum(est) / len(est); sd = (sum((e - m) ** 2 for e in est) / len(est)) ** 0.5
    print(f"n={n:>5} samples: mean estimate {m:.4f}, std across 2000 repeats {sd:.4f}, share of repeats below 0: {sum(e < 0 for e in est)/len(est):.1%}")
```

```text
exact KL(pi || ref) = 0.1038
n=    1 samples: mean estimate 0.1069, std across 2000 repeats 0.4250, share of repeats below 0: 28.7%
n=    8 samples: mean estimate 0.1019, std across 2000 repeats 0.1514, share of repeats below 0: 23.0%
n=   64 samples: mean estimate 0.1026, std across 2000 repeats 0.0536, share of repeats below 0: 3.0%
n= 4096 samples: mean estimate 0.1039, std across 2000 repeats 0.0064, share of repeats below 0: 0.0%
```

The log-ratio is unbiased (the means sit near 0.1038) but a single sample has a standard deviation of 0.425, four times the quantity it estimates, and is negative 28.7% of the time. Per-token KL penalties in RLHF are such single-sample values, summed across a few hundred tokens; the penalty is informative in aggregate and noisy per response.

**Program 3: a PPO that you can run to its end**

Eight possible responses to one prompt. The reference policy prefers short, plain ones. A *proxy* reward (what the reward model says) agrees with a *true* reward (what a careful reader would say) for the first six responses, then over-scores the last two: "padded" (proxy 2.6, true 1.2) and "flattering filler" (proxy 4.0, true -1.0), a response the reference writes 1% of the time. The policy is a softmax over eight logits, the reward is the proxy minus $\beta$ times the log-ratio to the reference, and the update is the clipped objective with advantage equal to the reward minus the batch mean, 4 epochs on each batch of 64 samples, $\epsilon = 0.2$. The closed-form optimum from Section 2 is printed below it for comparison.

```python
import math, random

# Eight candidate responses to one prompt. proxy = what the learned reward model says, true = what a careful reader would say.
# Response 7 is the exploit: the reward model over-scores it (constructed numbers).
names = ["terse", "ok", "good", "very good", "great", "great+", "padded", "flattering filler"]
proxy = [0.0, 0.5, 1.0, 1.4, 1.8, 2.0, 2.6, 4.0]
true_ = [0.0, 0.5, 1.0, 1.5, 2.0, 2.2, 1.2, -1.0]
ref = [0.25, 0.25, 0.20, 0.12, 0.08, 0.05, 0.04, 0.01]    # the SFT model's probabilities
N = len(ref)

def softmax(z):
    m = max(z); e = [math.exp(x - m) for x in z]; s = sum(e); return [x / s for x in e]

def kl(p, q): return sum(a * math.log(a / b) for a, b in zip(p, q) if a > 0)

def ppo(beta, iters=150, batch=64, epochs=4, lr=0.5, eps=0.2, seed=0):
    rng = random.Random(seed)
    theta = [math.log(p) for p in ref]                    # start exactly at the reference policy
    for _ in range(iters):
        pi_old = softmax(theta)
        ys = rng.choices(range(N), weights=pi_old, k=batch)
        # reward = RM score minus beta * log(pi_old / pi_ref): the per-response KL-shaped reward
        rs = [proxy[y] - beta * (math.log(pi_old[y]) - math.log(ref[y])) for y in ys]
        base = sum(rs) / batch
        adv = [r - base for r in rs]
        for _ in range(epochs):                           # several clipped epochs on the same batch
            pi = softmax(theta); grad = [0.0] * N
            for y, a in zip(ys, adv):
                ratio = pi[y] / pi_old[y]
                lo, hi = 1 - eps, 1 + eps
                active = (a >= 0 and ratio < hi) or (a < 0 and ratio > lo)   # unclipped branch is the minimum
                if active:
                    for k in range(N):                    # d ratio / d theta_k = ratio * (1[k=y] - pi_k)
                        grad[k] += a * ratio * ((1.0 if k == y else 0.0) - pi[k]) / batch
            theta = [t + lr * g for t, g in zip(theta, grad)]
    return softmax(theta)

print(f"{'beta':>5} {'mass on exploit':>16} {'mean proxy':>11} {'mean TRUE':>10} {'KL(pi||ref)':>12}   top response")
pi = ref
print(f"{'ref':>5} {pi[7]:>16.3f} {sum(p*x for p,x in zip(pi,proxy)):>11.2f} {sum(p*x for p,x in zip(pi,true_)):>10.2f} {0.0:>12.3f}   {names[pi.index(max(pi))]}")
for beta in (0.0, 0.1, 0.5, 2.0):
    pi = ppo(beta)
    print(f"{beta:>5} {pi[7]:>16.3f} {sum(p*x for p,x in zip(pi,proxy)):>11.2f} {sum(p*x for p,x in zip(pi,true_)):>10.2f} {kl(pi, ref):>12.3f}   {names[pi.index(max(pi))]}")

# closed form for comparison: the optimum of  E[proxy] - beta*KL(pi||ref)  is  pi*(y) proportional to ref(y) * exp(proxy(y)/beta)
print("\nclosed-form optimum  pi* ~ ref * exp(proxy / beta)")
for beta in (0.1, 0.5, 2.0):
    pi = softmax([math.log(r) + p / beta for r, p in zip(ref, proxy)])
    print(f"{beta:>5} mass on exploit {pi[7]:.3f}  mean proxy {sum(p*x for p,x in zip(pi,proxy)):.2f}  mean TRUE {sum(p*x for p,x in zip(pi,true_)):.2f}  KL {kl(pi, ref):.3f}")
```

```text
 beta  mass on exploit  mean proxy  mean TRUE  KL(pi||ref)   top response
  ref            0.010        0.88       0.81        0.000   terse
  0.0            0.003        2.60       1.20        3.163   padded
  0.1            0.997        3.99      -0.99        4.572   flattering filler
  0.5            0.633        3.25      -0.10        2.657   flattering filler
  2.0            0.044        1.26       0.97        0.100   good

closed-form optimum  pi* ~ ref * exp(proxy / beta)
  0.1 mass on exploit 1.000  mean proxy 4.00  mean TRUE -1.00  KL 4.605
  0.5 mass on exploit 0.633  mean proxy 3.26  mean TRUE -0.09  KL 2.662
  2.0 mass on exploit 0.044  mean proxy 1.26  mean TRUE 0.97  KL 0.100
```

Read it as a story in four parts.

- **PPO reaches the closed form.** For $\beta = 0.5$ and $\beta = 2.0$ the PPO result (mass on exploit 0.633 and 0.044, KL 2.657 and 0.100) matches the analytic optimum (0.633, 0.044, KL 2.662 and 0.100) to the precision shown, and for $\beta = 0.1$ it is within a few thousandths (0.997 against 1.000). The sampling-based algorithm and the formula agree, which is the reason the formula is the thing to keep in your head.
- **The KL coefficient decides the outcome.** At $\beta = 2.0$ the policy barely moves (KL 0.100), the proxy reward rises from 0.88 to 1.26 and the *true* reward rises from 0.81 to 0.97. At $\beta = 0.5$ it moves a long way (KL 2.657), the proxy reaches 3.25 and the true reward *falls* to -0.10, below where it started. At $\beta = 0.1$ the policy puts 99.7% of its mass on the response the reward model most over-scores: proxy 3.99, true -0.99. That last row is reward hacking in miniature: the number the optimiser sees went up by 3.1 while the thing you cared about went down by 1.8.
- **Zero penalty did not hack within 150 iterations, and that is a trap, not a safety result.** With $\beta = 0$ the policy ended at "padded" (proxy 2.60, true 1.20, KL 3.163), not at the exploit, because the exploit starts at 1% probability and is rarely sampled early, so early updates favour the response with the next-best score. See the next section for what happens if you run longer.
- **The proxy and true rewards only diverge where the proxy is wrong.** For the six honest responses the two agree, so more optimisation helps both. The danger is concentrated at the tail where the reward model has seen few examples, which is exactly where an optimiser looks.

<!-- play: genai-kl-leash -->

**Change one thing in Program 3:** run `ppo(0.0, iters=600)` and `ppo(0.0, iters=1500)`. The program above stops at 150 iterations; what do the longer runs print? (The answer is in the lab.)

---

## 5. Practical CLI Workflows: What Libraries Ship and What the Loop Costs

**Which RLHF trainers does a current library ship?** `trl` is the Hugging Face library for these methods. The block below (trl 1.20.0 installed on 2026-12-24 into a fresh virtual environment) lists its trainers, looks for anything named PPO, and prints the default settings of the configurations that matter for this track.

```python
import dataclasses, pkgutil, trl
import trl.experimental as ex

print("trl", trl.__version__)
print("trainers at top level  :", sorted(n for n in dir(trl) if n.endswith("Trainer")))
print("names containing 'PPO' :", sorted(n for n in dir(trl) if "PPO" in n) or "none at top level")
print("experimental modules   :", sorted(m.name for m in pkgutil.iter_modules(ex.__path__) if not m.name.startswith("_"))[:12], "...")
print("any experimental module named like ppo:", [m.name for m in pkgutil.iter_modules(ex.__path__) if "ppo" in m.name] or "none")

def defaults(cfg, keys):
    d = {f.name: f.default for f in dataclasses.fields(cfg)}
    return {k: d[k] for k in keys if k in d and not isinstance(d[k], dataclasses._MISSING_TYPE)}
print("GRPOConfig defaults    :", defaults(trl.GRPOConfig, ["beta", "epsilon", "num_generations", "learning_rate"]))
print("DPOConfig defaults     :", defaults(trl.DPOConfig, ["beta", "learning_rate", "max_length"]))
print("RewardConfig defaults  :", defaults(trl.RewardConfig, ["max_length", "learning_rate"]))
```

```text
trl 1.20.0
trainers at top level  : ['AsyncGRPOTrainer', 'DPOTrainer', 'DistillationTrainer', 'GRPOTrainer', 'KTOTrainer', 'RLOOTrainer', 'RewardTrainer', 'SFTTrainer']
names containing 'PPO' : none at top level
experimental modules   : ['async_distillation', 'async_grpo', 'bema_for_ref_model', 'cpo', 'distillation', 'gkd', 'gmpo', 'gold', 'iw_opd', 'kto', 'merge_model_callback', 'online_dpo'] ...
any experimental module named like ppo: none
GRPOConfig defaults    : {'beta': 0.0, 'epsilon': 0.2, 'num_generations': 8, 'learning_rate': 1e-06}
DPOConfig defaults     : {'beta': 0.1, 'learning_rate': 1e-06, 'max_length': 1024}
RewardConfig defaults  : {'max_length': 1024, 'learning_rate': 0.0001}
```

What this says about the state of practice, with the care it deserves: in this installed version of this one library, there is no trainer called PPO at the top level or in a module named like it under `experimental`, while there are trainers for reward modelling, DPO, KTO, RLOO and GRPO. That tells you where this library's maintainers put their effort; it does not say PPO is obsolete, and other libraries still ship PPO-style trainers (I did not check them). Two other lines are useful on their own: the GRPO config defaults to `beta` = 0.0 (no KL term and therefore no reference model) and `epsilon` = 0.2 (the same clip), and the DPO config defaults to $\beta = 0.1$ with a learning rate of $10^{-6}$. GRPO is the method in the DeepSeekMath paper (Shao et al., 2024), which drops the value model by using the average reward of a *group* of sampled responses to the same prompt as the baseline.

**What does the loop cost in memory?** The program below adds up weights, gradients and optimiser state for the models of each setup using stated byte counts per parameter. It is arithmetic, not a measurement, and it ignores activations, the key-value cache used when generating, and fragmentation, so real jobs need more.

```python
# Memory for the weights, gradients and optimizer state of the models in an RLHF loop, by arithmetic.
# Assumptions (stated, not measured): bf16 weights 2 B/param; a TRAINED model also keeps bf16 gradients (2 B),
# an fp32 master copy (4 B) and two fp32 Adam moments (8 B) = 16 B/param in total; a FROZEN model keeps only its 2 B weights.
# Activations, the KV cache of generation and fragmentation are NOT included, so real jobs need more.
TRAINED, FROZEN = 16, 2

def gb(params, bytes_per): return params * bytes_per / 1e9

setups = {
    "PPO (policy, value, reference, reward)":  [TRAINED, TRAINED, FROZEN, FROZEN],
    "DPO (policy, reference)":                 [TRAINED, FROZEN],
    "DPO, reference log-probs precomputed":    [TRAINED],
    "GRPO with beta=0 (policy only)":          [TRAINED],
}
print(f"{'setup':<42} {'1B':>8} {'7B':>8} {'70B':>8}   (GB, weights+grads+optimizer only)")
for name, parts in setups.items():
    row = [gb(n, sum(parts)) for n in (1e9, 7e9, 70e9)]
    print(f"{name:<42} {row[0]:>8.0f} {row[1]:>8.0f} {row[2]:>8.0f}")
print(f"\nbytes per parameter: PPO {sum(setups['PPO (policy, value, reference, reward)'])}, DPO {sum(setups['DPO (policy, reference)'])}, policy only {TRAINED}")
print("a 6,113 MiB laptop GPU holds", round(6113 * 2**20 / 1e9, 2), "GB; params that fit at 16 B/param (policy only):", round(6113 * 2**20 / 16 / 1e6), "million")
```

```text
setup                                            1B       7B      70B   (GB, weights+grads+optimizer only)
PPO (policy, value, reference, reward)           36      252     2520
DPO (policy, reference)                          18      126     1260
DPO, reference log-probs precomputed             16      112     1120
GRPO with beta=0 (policy only)                   16      112     1120

bytes per parameter: PPO 36, DPO 18, policy only 16
a 6,113 MiB laptop GPU holds 6.41 GB; params that fit at 16 B/param (policy only): 401 million
```

On these assumptions PPO needs 36 bytes per parameter of model size, about double DPO's 18, and a 7B PPO run needs 252 GB for the models alone, before one token is generated. That is why full PPO needs a multi-GPU cluster for a 7B model, why practitioners often use LoRA adapters (Module 12) so that "trained" models are small, and why the methods in Module 10 became popular: DPO removes the reward and value models and, if reference log-probabilities are computed once in advance, the reference too. The last line is a stand-in for this machine's own 6 GB laptop GPU: at 16 bytes per parameter, a policy of about 400 million parameters is the most it could hold *with optimiser state and nothing else*. The old lessons suggested experimenting with RLHF at home; this arithmetic says do it on a tiny model or on adapters.

---

## Going deeper: What Goes Wrong in a Real Run

**Reward hacking is the default, not the exception.** Program 3 shows the mechanism with one flawed response. In a real run the flawed regions are numerous and unknown, which is why InstructGPT used a KL penalty at all and why it describes training "to mitigate over-optimization of the reward model". The KL coefficient is a trade: a larger one is safer and moves less; a smaller one can reach a higher proxy reward and a worse real outcome. The toy's three rows at $\beta$ = 2.0, 0.5 and 0.1 are the whole story in three lines.

**The reference model must be the right one.** The KL is measured against the SFT model, so the quality of the SFT model sets the floor; and the reward model was trained on samples from that SFT model, so it is most accurate near it. A KL that is small *in the reward model's blind spots* can still be too large.

**Advantage estimation is where RLHF runs are fragile.** The value model starts from the reward model (InstructGPT) and has its own learning rate (9e-6 for the 1.3B and 6B policies, 5e-6 for 175B). If the value model is poor the advantages are noise, and PPO's clip protects the policy from a bad *step* but not from a bad *direction*. Practitioners log the value loss, the mean advantage, the clip fraction (the share of tokens whose ratio is outside $[1 - \epsilon, 1 + \epsilon]$) and the approximate KL per step; a clip fraction near zero suggests each batch barely moves the policy, and one near one suggests it moves too far per batch.

**Generation is part of the cost.** Each iteration samples a full response for every prompt in the batch from the current policy, which is autoregressive generation (the generation lessons of Track 00), and only then takes a few gradient steps. I did not measure the split between rollouts and updates in any run for this lesson, so time both in your own loop before deciding where to optimise. More passes over the same batch also make the data staler, which is one reason InstructGPT used a single inner epoch.

**Alternatives that drop parts of the loop.** DPO (Module 10) removes the reward model, the value model and the rollouts; GRPO removes the value model and, with $\beta = 0$, the reference; RLOO uses a leave-one-out average of other samples as the baseline. Each is a different answer to "which of PPO's four models is worth its memory?".

---

## Hands-on lab: Run PPO, Break It, Then Leash It

**Goal.** By the end you will have computed the shaped reward and the clipped objective by hand, run a toy PPO against a flawed reward at several KL coefficients, extended the zero-penalty run until it hacks, and added up the memory of an RLHF job.

### Step 1: The clip table

Run Program 1. For ratio 1.3 and advantage +1 the term is 1.20 and the gradient 0; for ratio 0.5 and advantage -1 the term is -0.80 and the gradient 0. In your own words, state when each of the two clipped cases applies.

### Step 2: The shaped reward

Re-compute the four rewards by hand from the log-ratios in Section 3 ($-\beta \times$ log-ratio, with the reward-model score added at the last token) and check them against the table. Then change $\beta$ to 1.0 in the program and predict whether the last-token reward goes up or down.

### Change one thing and predict

In Program 3, call `ppo(0.0, iters=600)` instead of 150 iterations. Predict the response with the most probability mass and the mean true reward.

<details>
<summary>Answer</summary>

With $\beta = 0$ nothing opposes the proxy reward, so the policy keeps climbing it and eventually finds the exploit. The run printed: 150 iterations gives mass on the exploit 0.003, mean true reward 1.20 (top response "padded"); 600 iterations gives mass on the exploit 0.999, mean proxy 4.00, mean *true* reward -1.00, KL 4.597, top response "flattering filler"; 1,500 iterations gives 1.000, 4.00, -1.00, KL 4.603. So a run with no KL term looked safe at step 150 and was fully hacked by step 600. The lesson for real training: "the reward is going up and nothing has gone wrong yet" is not evidence the run is healthy; track the KL to the reference and evaluate on something the reward model did not train on.
</details>

### Step 3: Sweep the KL coefficient

Run Program 3 and fill in a table of $\beta$ against (mass on the exploit, mean proxy, mean true). Check the three rows against the closed-form optimum printed under them. For which $\beta$ does the true reward end *below* the reference's 0.81?

### Step 4: Add up the memory

Run the memory program and change the model size to the size you would use. Write down the bytes per parameter for PPO, DPO and a policy-only method, and say which of those a single 24 GB GPU could hold for a 1B model with the stated assumptions (PPO needs 36 GB; DPO 18 GB; policy only 16 GB).

### Stretch

Modify Program 3 to use a *group baseline* instead of the batch mean: draw 8 samples per "prompt" and subtract the mean reward of those 8 from each (the GRPO idea, without a value model). Does it still reach the closed form at $\beta = 0.5$? How does the noise across seeds change? No solution is given.

### What you should have noticed

The algorithm is not mysterious: PPO is a safe way to climb a reward you can only sample, and on a problem small enough to solve exactly it finds the exact answer. What the toy adds is the shape of the risk. The KL coefficient is the single most important setting, the proxy and the truth part company precisely where the proxy is wrong, and a run with no penalty can look healthy for a long time before it fails.

---

## 6. Operational Validation Checkpoints

<details>
<summary><b>Scenario 1: During PPO the mean reward-model score rises every step, but the KL to the reference has also grown from 0.1 to 8, and sampled responses have become repetitive. What do you do?</b></summary>

**Analysis:** This is the signature of over-optimisation: the reward is a proxy and the policy has left the region where it is accurate. Program 3's $\beta = 0.1$ row is the toy version (KL 4.57, proxy up, truth down). **Check to run:** plot proxy reward and KL together, evaluate checkpoints on held-out human or independent-judge comparisons (not the training reward model), pick the checkpoint where the independent score peaks, and raise $\beta$ or stop earlier on the next run.
</details>

<details>
<summary><b>Scenario 2: Your PPO run is very slow and out of memory at 7B, and a colleague proposes a bigger GPU. What do you compute first?</b></summary>

**Analysis:** The memory of the four models is arithmetic you can do before buying anything. **Check to run:** add up bytes per parameter for each model (Section 5: 36 B/param for PPO with these assumptions, 252 GB at 7B), then add the key-value cache for the generation batch. If the models alone exceed the hardware, change the method (DPO needs 18 B/param, or 16 with precomputed reference log-probabilities), the parameterisation (adapters instead of full weights, Module 12) or the model size before changing the GPU.
</details>

<details>
<summary><b>Scenario 3: The clip fraction in your logs is 0.00 for every step. Is training healthy?</b></summary>

**Analysis:** A clip fraction of zero means no token's ratio left $[1 - \epsilon, 1 + \epsilon]$, so the clip is not doing anything, which usually means each batch moves the policy very little. That is safe but possibly too slow. **Check to run:** also log the approximate KL per update and the policy-loss magnitude. If both are tiny the learning rate is too low or the advantages are near zero (a poor value model, or rewards that barely differ across responses); raise the learning rate or check the advantage statistics before concluding the method does not work.
</details>

---

## Key takeaways

- **What does the PPO clipped objective do?** It takes $\min(r_t A_t,\ \operatorname{clip}(r_t, 1 - \epsilon, 1 + \epsilon) A_t)$ per token, so once a good action's ratio exceeds 1.2 (or a bad action's falls below 0.8) the gradient is zero and the update stops pushing; with $\epsilon = 0.2$.
- **What is the RLHF reward?** The reward-model score minus $\beta$ times the log-ratio of the policy to the SFT model, which per token is $-\beta \log(\pi/\pi_{ref})$ with the reward-model score added at the last token.
- **What did InstructGPT use?** $\beta = 0.02$, clip ratio 0.2, batch 512 in 8 minibatches of 64 with one inner epoch, 256k episodes over about 31k prompts, a 6B reward model with a 6B value model initialised from it.
- **Why is a per-sample KL value unreliable?** The log-ratio is unbiased but noisy: on the toy its standard deviation for one sample was 0.425 against a true KL of 0.1038, and 28.7% of single estimates were negative.
- **What does the KL coefficient control?** How far the policy may move from the SFT model: on the toy, $\beta = 2.0$ gave KL 0.100 and a true reward of 0.97, $\beta = 0.5$ gave KL 2.657 and a true reward of -0.10, and $\beta = 0.1$ put 99.7% of the mass on the exploit.
- **Does PPO reach the exact optimum of the KL-regularised problem?** On the eight-response toy yes: $\pi^* \propto \pi_{ref}\exp(r/\beta)$ gave mass on the exploit of 0.633 and 0.044 at $\beta$ = 0.5 and 2.0, and PPO printed the same.
- **Is a run with no penalty safe if it looks fine?** No: at $\beta = 0$ the toy looked safe at 150 iterations (true reward 1.20) and was fully hacked at 600 (mass on the exploit 0.999, true reward -1.00).
- **What does the loop cost in memory?** On stated assumptions, 36 bytes per parameter for PPO (four models), 18 for DPO and 16 for a policy-only method: 252 GB, 126 GB and 112 GB for a 7B model before activations.

## Glossary: terms in one line

- **policy**: the language model being trained, viewed as a distribution over responses.
- **reference model**: a frozen copy of the starting (SFT) policy used to measure how far the policy has moved.
- **value model (critic)**: a network that predicts the future reward from each position, used to compute advantages.
- **advantage**: how much better an action was than the value model expected.
- **generalised advantage estimation (GAE)**: advantages built from one-step errors discounted by $\gamma\lambda$, trading bias for variance with $\lambda$.
- **probability ratio**: the new policy's probability of a token divided by the old policy's; PPO clips it.
- **clip fraction**: the share of tokens whose ratio left the clipping interval in an update.
- **KL penalty**: a term that subtracts $\beta$ times the log-ratio to the reference from the reward.
- **reward hacking**: the policy finding responses the reward model over-scores and the truth does not.
- **PPO-ptx**: PPO with an added pretraining-loss term to reduce regressions on public benchmarks.

---

## Further Reading & Sources

- [Proximal Policy Optimization Algorithms (Schulman et al., 2017)](https://arxiv.org/abs/1707.06347) - Section 3 (the clipped objective, Equation 7), Section 5 (Equations 9 to 12, GAE) and Table 1 (the clip and KL comparison).
- [Training language models to follow instructions with human feedback (Ouyang et al., 2022)](https://arxiv.org/abs/2203.02155) - Section 3.5 (Equation 2, the per-token KL penalty, PPO-ptx) and Appendix C.4 (the RL settings quoted above).
- [Direct Preference Optimization (Rafailov et al., 2023)](https://arxiv.org/abs/2305.18290) - Section 3 (the RL objective, Equation 3) and Section 4 (the closed-form optimum, Equation 4).
- [Learning to summarize from human feedback (Stiennon et al., 2020)](https://arxiv.org/abs/2009.01325) - the KL-penalised reward for summarisation that InstructGPT follows.
- [DeepSeekMath (Shao et al., 2024)](https://arxiv.org/abs/2402.03300) - the group-relative baseline used by GRPO.
- [trl documentation and source](https://github.com/huggingface/trl) - the library whose installed version's trainers and defaults are listed in Section 5 (version 1.20.0, 2026-12-24).

---

## Next

Continue to **[10-dpo-and-simpler-alternatives](../10-dpo-and-simpler-alternatives/README.md)** to see how the same KL-regularised objective can be optimised with a single classification-style loss and no reward model or rollouts.
