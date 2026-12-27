# Causal Graphs and Adjustment

<!-- hero: hld -->
**Track 14: Privacy & Causal Inference · Lesson 6 of 8** · Prerequisites: [Correlation, Causation and Confounders](../04-correlation-causation-and-confounders/README.md), [Track 11: Probability and Statistics for ML](../../11-probability-and-statistics-for-ml/README.md)

> [!sixty]
> 1. **A Causal DAG encodes domain assumptions explicitly.** Directed edges $A \to B$ mean "$A$ directly causes $B$"; missing edges represent strong assumptions of no direct causal effect.
> 2. **d-Separation translates graph topology into conditional independence.** A path is **blocked** if it contains a conditioned chain/fork or an *unconditioned* collider (and none of its descendants are conditioned).
> 3. **Interventions perform graph surgery.** Setting $do(T=t)$ deletes all incoming arrows into $T$ ($G_{\overline{T}}$), isolating causal paths from backdoor confounding.
> 4. **The Backdoor Criterion tells you *exactly* which variables to control for.** A set $Z$ is valid if (a) no node in $Z$ is a descendant of $T$, and (b) $Z$ blocks every path between $T$ and $Y$ that enters $T$ via an incoming arrow.
> 5. **The Frontdoor Criterion identifies effects even with unmeasured confounders.** When an unobserved confounder $U$ links $T$ and $Y$, a clean, unconfounded mediator $M$ ($T \to M \to Y$) still lets you identify $P(Y \mid do(T))$.

## Roadmap

In real production systems, there are dozens of variables—user demographics, prior purchases, device type, latency, support tickets—and guessing which ones to include in a regression leads to **M-bias**, **collider bias**, or **overcontrol bias**. Judea Pearl's **Directed Acyclic Graphs (DAGs)** and **Backdoor Criterion** turn variable selection from guesswork into a deterministic graph algorithm.

After this lecture you will be able to:
- Draw a **Structural Causal Model (SCM)** / **Causal DAG** and apply **d-separation** rules to determine which paths are open vs. blocked.
- Apply **graph surgery** ($do(T=t)$) and derive the **Backdoor Adjustment Formula**.
- Use the **Backdoor Criterion** to pick minimal valid adjustment sets and reject "bad controls" (colliders, M-structures, post-treatment mediators).
- Apply the **Frontdoor Criterion** when an unmeasured confounder $U$ blocks direct backdoor adjustment.

> [!key]
> A valid adjustment set $Z$ must block **every backdoor path** between treatment $T$ and outcome $Y$ while **never conditioning on a descendant of $T$** or **opening a collider path**.

<!-- play: ml-causal-confounder-lab -->

---

## Why This Matters

In 2020, an insurance pricing team built a causal model to estimate how a new telematics safe-driving discount ($T$) affected annual claim payouts ($Y$). Following standard ML practice ("more features = better"), they threw 45 features into their adjustment set—including `mid_year_policy_renewal` ($C$) and `miles_driven_after_discount` ($M$).

Their model reported that the discount *increased* claims by $+\$140$ per policy. Why?
1. `miles_driven_after_discount` was a **post-treatment mediator** ($T \to M \to Y$)—conditioning on it blocked the true behavioral effect.
2. `mid_year_policy_renewal` was a **collider** affected by both receiving the discount ($T$) and having a clean driving record/low risk ($Y$), creating an **M-bias** spurious path!

When they pruned the feature set using a Causal DAG and the Backdoor Criterion (adjusting only for pre-treatment `prior_accidents`, `vehicle_age`, and `region`), the estimated effect flipped to $-\$85$ per policy, which was later validated in a 6-month regional rollout.

---

## 1. Architectural & Mathematical Foundations

### Structural Causal Models (SCMs) & DAGs

An SCM consists of endogenous variables $V = \{X_1, \dots, X_p\}$, exogenous noise $U = \{U_1, \dots, U_p\}$, and structural equations:

$$X_j := f_j(\text{Pa}_j, U_j)$$

where $\text{Pa}_j$ are the **parents** of $X_j$ in the Directed Acyclic Graph $G$. Because the graph is acyclic, interventions propagate cleanly downstream: setting $do(T = t)$ replaces $T$'s structural equation with the constant $T := t$ (**graph surgery**, removing all arrows into $T$).

```mermaid
flowchart LR
    U["Unmeasured U"] -.-> T["Treatment T"]
    U -.-> Y["Outcome Y"]
    W["Pre-treatment W"] --> T
    W --> Y
    T --> M["Mediator M"]
    M --> Y
    T --> C["Collider C"]
    Y --> C
```

> [!model]
> Think of **graph surgery ($do(T=t)$)** like **overriding a thermostat**: normally room temperature ($W$) turns the heater ($T$) on or off, which affects your electricity bill ($Y$). When you tape the heater switch to ON ($do(T=1)$), you sever the wire from $W$ to $T$. Now any correlation between $T$ and $Y$ can only flow *out* of $T$, never backward through $W$.

### d-Separation Rules

A path $p$ between $T$ and $Y$ is **blocked** by a conditioning set $Z$ if and only if $p$ contains at least one of:
1. A **chain** ($A \to B \to C$) or **fork** ($A \leftarrow B \to C$) where the middle node $B \in Z$.
2. A **collider** ($A \to B \leftarrow C$) where **neither $B$ nor any descendant of $B$** is in $Z$.

If all paths between $T$ and $Y$ are blocked by $Z$, then $T$ and $Y$ are **d-separated** given $Z$, which implies $T \perp Y \mid Z$.

### The Backdoor Criterion & Adjustment Formula

A set of variables $Z$ satisfies the **Backdoor Criterion** relative to $(T, Y)$ if:
1. **No node in $Z$ is a descendant of $T$** (prevents blocking mediators or conditioning on post-treatment colliders).
2. **$Z$ blocks every path between $T$ and $Y$ that contains an arrow into $T$** (every "backdoor path").

When $Z$ satisfies the Backdoor Criterion, the causal effect is **identifiable** via the **Backdoor Adjustment Formula**:

$$P(Y = y \mid do(T = t)) = \sum_{z} P(Y = y \mid T = t, Z = z)\, P(Z = z)$$

#### Hand-Worked Numeric Example: Backdoor Adjustment vs. M-Bias

Consider an **M-structure** DAG:
- $U_1 \to T$, $U_1 \to M_{\text{col}}$, $U_2 \to M_{\text{col}}$, $U_2 \to Y$, and $T \to Y$, where $U_1, U_2$ are unobserved and $M_{\text{col}}$ is observed.
- Notice the path $T \leftarrow U_1 \to M_{\text{col}} \leftarrow U_2 \to Y$.
- **Is $M_{\text{col}}$ a confounder?** No! $M_{\text{col}}$ is a **collider** on that path.
- If $Z = \emptyset$: the path is **already blocked** at $M_{\text{col}}$! So $Z = \emptyset$ satisfies the Backdoor Criterion and $\mathbb{E}[Y \mid do(T=1)] - \mathbb{E}[Y \mid do(T=0)] = \mathbb{E}[Y \mid T=1] - \mathbb{E}[Y \mid T=0]$.
- If you mistakenly adjust for $Z = \{M_{\text{col}}\}$, you **open** the collider path $T \leftarrow U_1 - U_2 \to Y$ and introduce **M-bias**!

### The Frontdoor Criterion (When $U$ Is Unobserved)

What if an unmeasured confounder $U$ directly causes both $T$ and $Y$ ($T \leftarrow U \to Y$), so no observed backdoor set exists? If there is a **mediator** $M$ such that:
1. $T$ intercepts all directed paths from $T$ to $Y$ through $M$ ($T \to M \to Y$, no direct $T \to Y$ edge),
2. There is **no unblocked backdoor path** from $T$ to $M$, and
3. All backdoor paths from $M$ to $Y$ are blocked by $T$,

then $P(Y \mid do(T=t))$ is still identifiable via the **Frontdoor Formula**:

$$P(Y=y \mid do(T=t)) = \sum_{m} P(M=m \mid T=t) \sum_{t'} P(Y=y \mid T=t', M=m)\, P(T=t')$$

> [!pitfall]
> Frontdoor identification is mathematically exact only when **all** assumptions hold—specifically, $T$ has *no direct effect* on $Y$ bypassing $M$, and $U$ has *no arrow* into $M$. Always verify these domain assumptions before relying on frontdoor adjustment.

### Summary of "Good" vs. "Bad" Controls

| Variable Role | Graph Pattern | Include in $Z$? | Why |
| :--- | :--- | :--- | :--- |
| **Pre-treatment Confounder** | $T \leftarrow W \to Y$ | **Yes** | Blocks open backdoor path |
| **Outcome Precision Covariate** | $W \to Y$ (no path to $T$) | **Yes (optional)** | Reduces variance without introducing bias |
| **Post-Treatment Mediator** | $T \to M \to Y$ | **No** | Blocks causal effect (**overcontrol bias**) |
| **Collider / Descendant of Collider** | $T \to C \leftarrow Y$ | **No** | Opens non-causal path (**collider / M-bias**) |
| **Instrument (Bias Amplifier)** | $Z \to T \to Y$ (with unmeasured $U$) | **No** | Amplifies residual confounding variance (**Z-bias**) |

---

## 2. Production Implementation & Try It Live

### Try It Live (Browser Python)

This pure-Python Structural Causal Model (SCM) simulator constructs a graph with a pre-treatment confounder $W$, a mediator $M$, and a collider $C$ ($T \to C \leftarrow Y$), where the **true causal effect** of $T$ on $Y$ is **$+2.0$**. It compares:
1. Naive regression ($Y \sim T$) — biased by confounder $W$.
2. **Valid Backdoor Adjustment** ($Y \sim T + W$) — recovers **$+2.00$**.
3. **Bad Control: Mediator** ($Y \sim T + W + M$) — underestimates effect (**overcontrol bias**).
4. **Bad Control: Collider** ($Y \sim T + W + C$) — distorts effect (**collider bias**).

```python
import random

def ols_slope_t(rows):
    # Simple OLS via normal equations for [1, T, ...controls]
    k = len(rows[0][0])
    # X^T X and X^T y
    xtx = [[0.0] * k for _ in range(k)]
    xty = [0.0] * k
    for x, y in rows:
        for i in range(k):
            xty[i] += x[i] * y
            for j in range(k):
                xtx[i][j] += x[i] * x[j]

    # Gaussian elimination
    aug = [xtx[i][:] + [xty[i]] for i in range(k)]
    for col in range(k):
        piv = max(range(col, k), key=lambda r: abs(aug[r][col]))
        aug[col], aug[piv] = aug[piv], aug[col]
        div = aug[col][col]
        for j in range(col, k + 1):
            aug[col][j] /= div
        for r in range(k):
            if r != col:
                fac = aug[r][col]
                for j in range(col, k + 1):
                    aug[r][j] -= fac * aug[col][j]
    return aug[1][k]  # coefficient of T (index 1)

def generate_scm(n=5000, seed=42):
    rng = random.Random(seed)
    data = []
    for _ in range(n):
        w = rng.gauss(0, 1)                                # Confounder
        t = 0.8 * w + rng.gauss(0, 1)                      # W -> T
        m = 0.7 * t + rng.gauss(0, 0.5)                    # Mediator: T -> M
        # True total effect of T on Y:
        # Direct (1.3) + Indirect via M (0.7 * 1.0 = 0.7) = 2.0
        y = 1.3 * t + 1.0 * m + 1.5 * w + rng.gauss(0, 0.6)
        c = 0.9 * t + 0.9 * y + rng.gauss(0, 0.5)          # Collider: T -> C <- Y
        data.append((w, t, m, y, c))
    return data

data = generate_scm()
print("True total causal effect of T on Y: +2.0000\n")

specs = [
    ("Naive (no adjustment)", lambda w, t, m, c: [1.0, t]),
    ("Valid Backdoor {W}", lambda w, t, m, c: [1.0, t, w]),
    ("Bad Control: Mediator {W, M}", lambda w, t, m, c: [1.0, t, w, m]),
    ("Bad Control: Collider {W, C}", lambda w, t, m, c: [1.0, t, w, c]),
]

for name, feat_fn in specs:
    rows = [(feat_fn(w, t, m, c), y) for w, t, m, y, c in data]
    est = ols_slope_t(rows)
    print(f"{name:30s} | estimated_effect = {est:+.4f}")
```

---

## 3. Common Pitfalls & Case Study

### Common Pitfalls

1. **Treating DAGs as Static Truth Without Sensitivity Analysis:** Every missing edge in a DAG is a strong assumption ("zero direct causal effect"). Always document missing-edge assumptions and test robustness to plausible unmeasured confounders.
2. **Z-Bias (Controlling for an Instrument):** If $Z \to T \to Y$ and there is an unmeasured confounder $U$ between $T$ and $Y$, controlling for $Z$ *amplifies* the bias from $U$ because it removes valid exogenous variation in $T$, leaving a higher proportion of confounded variation.
3. **Time-Ordering Mistakes:** A variable measured *after* treatment assignment can never be a valid pre-treatment confounder—only a mediator or collider. Always timestamp features relative to the treatment decision point $t_0$.

### Case Study: Avoiding Post-Treatment Bias in Search Ranking Evaluation

A marketplace wanted to estimate the causal effect of a new neural ranking model ($T$) on 30-day user retention ($Y$) from historical rollout logs.
- **Mistake:** Analysts included `queries_per_session` and `avg_dwell_time` in the propensity/regression controls. Both were measured *after* the ranking model was applied, making them **mediators** ($T \to \text{dwell\_time} \to Y$). The estimate showed almost zero retention lift.
- **Fix:** Using a Causal DAG anchored at session start $t_0$, they restricted the adjustment set $Z$ strictly to pre-treatment covariates (`user_tenure`, `prior_30d_orders`, `device_os`, `country`). The Backdoor-adjusted estimate revealed a `+1.8%` retention lift, matching a subsequent randomized switchback experiment.

---

> [!cheatsheet] Causal Graphs & Adjustment — Master Cheat Sheet
> ### 1. d-Separation & Backdoor Rules
> - **Chain ($A \to B \to C$) & Fork ($A \leftarrow B \to C$):** Blocked iff $B \in Z$.
> - **Collider ($A \to B \leftarrow C$):** Blocked iff $B \notin Z$ and $\text{Desc}(B) \cap Z = \emptyset$.
> - **Backdoor Criterion for $Z$:** (1) No $z \in Z$ is a descendant of $T$; (2) $Z$ blocks all backdoor paths (paths with an arrow into $T$).
>
> ### 2. Identification Formulas
> - **Backdoor:** $P(Y \mid do(t)) = \sum_z P(Y \mid t, z)P(z)$.
> - **Frontdoor:** $P(Y \mid do(t)) = \sum_m P(m \mid t) \sum_{t'} P(Y \mid t', m)P(t')$.
>
> ### 3. DAG Modeling Checklist
> - [ ] Anchor every variable on a timeline relative to treatment assignment $t_0$
> - [ ] Exclude all post-treatment variables (mediators and colliders) from $Z$
> - [ ] Check for M-bias colliders before adding pre-treatment variables
> - [ ] Verify whether any unmeasured confounder $U$ invalidates backdoor adjustment

---

## Interview questions

> [!interview]
> **State the two conditions of Pearl's Backdoor Criterion and explain why each is necessary.**  
> A set $Z$ satisfies the Backdoor Criterion for $(T, Y)$ if: (1) **no node in $Z$ is a descendant of $T$**, and (2) **$Z$ blocks every path between $T$ and $Y$ that contains an arrow into $T$**. Condition (2) eliminates all non-causal confounding paths, while Condition (1) prevents conditioning on post-treatment mediators (which blocks the true effect) or post-treatment colliders (which creates spurious bias).

> [!interview]
> **What is M-bias, and how does a Causal DAG catch it?**  
> M-bias occurs in the graph $T \leftarrow U_1 \to M \leftarrow U_2 \to Y$ when an analyst controls for a pre-treatment variable $M$ thinking it is a confounder. Because $M$ is actually a **collider** between two unmeasured variables $U_1$ and $U_2$, the path is blocked when $M$ is *not* conditioned on; controlling for $M$ opens the path and creates spurious bias.

> [!interview]
> **When can you still identify a causal effect if an unmeasured confounder $U$ affects both $T$ and $Y$?**  
> When there is an observed **Frontdoor mediator** $M$ ($T \to M \to Y$) that captures the entire causal effect of $T$ on $Y$ and is unaffected by $U$ (no unblocked backdoor path from $T$ to $M$, and $T$ blocks all backdoor paths from $M$ to $Y$). You can then apply the **Frontdoor Adjustment Formula** (or alternatively use Instrumental Variables / Difference-in-Differences, covered in Lesson 06).

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Causal Graphs and Adjustment Quiz](/practice/quiz/ml-priv-causal-graphs-adjustment/).

<details>
<summary><strong>1. In a Causal DAG, what operation corresponds to setting an intervention $do(T = t)$?</strong></summary>

**Graph surgery**: deleting all incoming edges into $T$ (forming $G_{\overline{T}}$) and fixing $T = t$, while keeping all other structural equations unchanged.
</details>

<details>
<summary><strong>2. Under d-separation, when is a collider path $A \to B \leftarrow C$ open?</strong></summary>

Only when you condition on the collider $B$ itself or **any descendant** of $B$.
</details>

<details>
<summary><strong>3. Which condition of the Backdoor Criterion forbids controlling for a post-treatment mediator $M$?</strong></summary>

Condition 1: **No node in the adjustment set $Z$ may be a descendant of the treatment $T$**.
</details>

<details>
<summary><strong>4. In the Backdoor Adjustment Formula $P(Y \mid do(t)) = \sum_z P(Y \mid t, z) P(z)$, what distribution are we averaging over?</strong></summary>

The **marginal distribution** $P(Z = z)$ of the adjustment set across the population, not $P(Z \mid T = t)$.
</details>

<details>
<summary><strong>5. What is Z-bias (bias amplification)?</strong></summary>

Controlling for a variable $Z$ that causes $T$ ($Z \to T \to Y$) when an unmeasured confounder $U$ also affects $T$ and $Y$; removing valid variation from $Z$ amplifies the relative bias caused by $U$.
</details>

<details>
<summary><strong>6. Why is the Frontdoor Criterion useful?</strong></summary>

It allows causal effect identification even in the presence of an **unobserved confounder $U$** between $T$ and $Y$, provided an unconfounded mediator $M$ transmits the full effect of $T$ to $Y$.
</details>

## Summary

- **Causal DAGs & SCMs** make causal assumptions explicit and let us simulate interventions via **graph surgery** ($do(T=t)$).
- **d-Separation** identifies which paths are blocked vs. open when conditioning on a set $Z$.
- **The Backdoor Criterion** systematically selects valid adjustment sets while rejecting **mediators**, **colliders**, **M-bias**, and **Z-bias** controls.
- **The Frontdoor Criterion** recovers causal effects through a clean mediator $M$ even when an unmeasured confounder $U$ links $T$ and $Y$.
- **Up Next:** [Estimating Effects from Observational Data](../06-estimating-effects-from-observational-data/README.md) turns valid adjustment sets into practical estimators: **Propensity Scores**, **IPTW**, **Doubly Robust (AIPW)**, **Difference-in-Differences**, and **Instrumental Variables**.

---

Previous: [Correlation, Causation and Confounders](../04-correlation-causation-and-confounders/README.md) · Next: [Estimating Effects from Observational Data](../06-estimating-effects-from-observational-data/README.md) · Track overview: [Track: Privacy and Causal Inference](../README.md)
