# Correlation, Causation and Confounders

<!-- hero: hld -->
**Track 14: Privacy & Causal Inference · Lesson 5 of 8** · Prerequisites: [Track 11: Probability and Statistics for ML](../../11-probability-and-statistics-for-ml/README.md), [Track 10: Experimentation & A/B Testing](../../10-mlops-serving-drift-and-experimentation/README.md)

> [!sixty]
> 1. **Prediction is not intervention.** Associational probability $P(Y \mid T=1)$ describes what we *observe* when someone happens to be treated; causal effect $P(Y \mid do(T=1))$ describes what happens if we *force* treatment on everyone.
> 2. **The Fundamental Problem of Causal Inference:** For any individual $i$, we observe either $Y_i(1)$ (treated) or $Y_i(0)$ (control)—never both. The missing potential outcome is the **counterfactual**.
> 3. **Selection bias separates association from causation.** Naive comparison $\mathbb{E}[Y \mid T=1] - \mathbb{E}[Y \mid T=0]$ equals $\text{ATT} + \underbrace{\big(\mathbb{E}[Y(0) \mid T=1] - \mathbb{E}[Y(0) \mid T=0]\big)}_{\text{Selection Bias}}$—which can even flip the sign of the true effect (**Simpson's Paradox**).
> 4. **Every causal bias stems from three elemental motifs:** **Confounders** ($T \leftarrow Z \to Y$, open backdoor path), **Colliders** ($T \to C \leftarrow Y$, conditioning *creates* spurious correlation), and **Mediators** ($T \to M \to Y$, conditioning blocks part of the causal effect).
> 5. **Randomization (RCTs) breaks all confounding.** Assigning $T$ by a fair coin flip forces $(Y(1), Y(0)) \perp T$ (**exchangeability**), driving selection bias to zero in expectation.

## Roadmap

Supervised ML models excel at answering *"Given that a user clicked an ad, what is the probability they buy?"* Yet product, pricing, and healthcare decisions ask a fundamentally different question: *"If we show this ad (or prescribe this drug), how many **additional** conversions will occur?"* Confusing correlation with causation leads teams to ship features that actively destroy value.

After this lecture you will be able to:
- Formulate causal questions using the **Potential Outcomes Framework** ($Y_i(1), Y_i(0)$) and decompose naive differences into **ATT + Selection Bias**.
- Diagnose **Simpson's Paradox** with exact subgroup vs. aggregate calculations.
- Distinguish **Confounders**, **Colliders**, and **Mediators**—and know which ones to control for versus leave alone.
- Explain why **Randomized Controlled Trials (RCTs)** achieve **exchangeability** and when observational inference is needed instead.

> [!key]
> Association is $\mathbb{E}[Y \mid T=1] - \mathbb{E}[Y \mid T=0]$; causation is $\mathbb{E}[Y(1) - Y(0)]$. They are equal only when treated and control groups are **exchangeable**—meaning their baseline untreated outcomes $\mathbb{E}[Y(0) \mid T=1]$ and $\mathbb{E}[Y(0) \mid T=0]$ match.

<!-- play: ml-causal-confounder-lab -->

---

## Why This Matters

In 2019, a major e-commerce marketplace trained an observational propensity model on historical logs to measure the ROI of retargeting display ads. The raw data showed that users who saw retargeting ads converted at **12.4%**, while users who did not see them converted at **2.1%**—a massive $+10.3$ percentage-point lift! The marketing team tripled the retargeting budget.

When a data scientist finally ran a randomized **ghost-bid A/B test** (holding out 10% of eligible users into a placebo control), the true causal lift was **+0.3%**, not +10.3%. Why? The ad-bidding algorithm was specifically targeting high-intent users who had already put items in their cart and were going to buy anyway! Retargeting was merely taking credit for organic conversions (**confounding by user intent**).

Across engineering and science, failing to separate correlation from causation causes three recurring failures:
1. **Simpson's Paradox in Product Analytics:** A new UI flow looks worse overall because power users (who have higher baseline churn or harder tasks) self-selected into the beta, even though the UI helps *every* user segment individually.
2. **Berkson's / Collider Bias in Hiring & Healthcare:** Conditioning on hospitalized patients (or admitted candidates) induces a spurious negative correlation between two independent causes (e.g., coding skill and communication, or two unrelated diseases).
3. **Post-Treatment Bias:** Adjusting for a downstream metric (like `session_duration` when evaluating a `search_ranking` change) accidentally blocks the very causal mechanism you are trying to measure.

---

## 1. Architectural & Mathematical Foundations

### The Potential Outcomes Framework (Rubin Causal Model)

For each unit $i \in \{1, \dots, N\}$ and binary treatment $T_i \in \{0, 1\}$:
- $Y_i(1)$: outcome if unit $i$ receives treatment ($T_i = 1$).
- $Y_i(0)$: outcome if unit $i$ receives control ($T_i = 0$).
- Observed outcome: $Y_i = T_i Y_i(1) + (1 - T_i) Y_i(0)$ (**Consistency**).
- **Individual Treatment Effect (ITE):** $\tau_i = Y_i(1) - Y_i(0)$ (unobservable because we never see both potential outcomes for the same $i$).
- **Average Treatment Effect (ATE):** $\tau_{\text{ATE}} = \mathbb{E}[Y(1) - Y(0)]$.

### Decomposing Naive Association into Causation + Selection Bias

Why doesn't $\mathbb{E}[Y \mid T=1] - \mathbb{E}[Y \mid T=0]$ equal $\text{ATE}$? Add and subtract $\mathbb{E}[Y(0) \mid T=1]$:

$$\mathbb{E}[Y \mid T=1] - \mathbb{E}[Y \mid T=0] = \underbrace{\mathbb{E}[Y(1) - Y(0) \mid T=1]}_{\text{ATT (True effect on treated)}} + \underbrace{\big(\mathbb{E}[Y(0) \mid T=1] - \mathbb{E}[Y(0) \mid T=0]\big)}_{\text{Selection Bias}}$$

In an **RCT**, treatment $T$ is assigned randomly, so $(Y(1), Y(0)) \perp T$. Therefore $\mathbb{E}[Y(0) \mid T=1] = \mathbb{E}[Y(0) \mid T=0]$, **Selection Bias $= 0$**, and $\text{ATT} = \text{ATE}$.

### The Three Elemental Causal Structures

```mermaid
flowchart LR
    subgraph Fork["1. Confounder (Fork)"]
        Z1["Z (User Intent)"] --> T1["T (Ad Shown)"]
        Z1 --> Y1["Y (Purchase)"]
    end
    subgraph Chain["2. Mediator (Chain)"]
        T2["T (New Search)"] --> M2["M (Click Speed)"]
        M2 --> Y2["Y (Purchase)"]
    end
    subgraph Collider["3. Collider"]
        T3["T (Skill)"] --> C3["C (Hired)"]
        Y3["Y (Luck / Pedigree)"] --> C3
    end
```

> [!model]
> Think of causal paths like **water pipes**:
> - **Fork ($T \leftarrow Z \to Y$):** Water flows from $Z$ to both $T$ and $Y$. **Control for $Z$** (close the valve) to stop spurious correlation.
> - **Chain ($T \to M \to Y$):** Water flows from $T$ through $M$ to $Y$. **Leave $M$ open** if you want the *total* effect of $T$ on $Y$; closing $M$ blocks the effect!
> - **Collider ($T \to C \leftarrow Y$):** Two pipes dead-end into $C$; the path is *blocked by default*. **Never condition on $C$**—doing so connects the two pipes and creates fake correlation!

#### Hand-Worked Numeric Example: Simpson's Paradox (Kidney Stone Treatments)

Consider two treatments for kidney stones: **Treatment A** (open surgery) vs. **Treatment B** (small-incision procedure), stratified by stone size $Z \in \{\text{Small}, \text{Large}\}$:

| Subgroup ($Z$) | Treatment A Success | Treatment B Success | Winner in Subgroup |
| :--- | :--- | :--- | :--- |
| **Small Stones** | $81 / 87 = \mathbf{93.1\%}$ | $234 / 270 = 87.0\%$ | **A (+6.1%)** |
| **Large Stones** | $192 / 263 = \mathbf{73.0\%}$ | $55 / 80 = 68.8\%$ | **A (+4.2%)** |
| **Combined (Naive)** | $273 / 350 = 78.0\%$ | $289 / 350 = \mathbf{82.6\%}$ | **B (+4.6%)** |

Why did **A** win in *both* subgroups yet lose overall?!
- Doctors gave **A** mostly to **Large Stones** ($263 / 350 = 75\%$ of A's patients had severe large stones), and **B** mostly to **Small Stones** ($270 / 350 = 77\%$ of B's patients had easy small stones).
- Stone size $Z$ is a **confounder** ($T \leftarrow Z \to Y$). Adjusting for $Z$ using the population weights ($357/700 = 51\%$ small, $343/700 = 49\%$ large):
  $$\hat{P}(Y=1 \mid do(A)) = 0.51(0.931) + 0.49(0.730) = \mathbf{83.3\%}$$
  $$\hat{P}(Y=1 \mid do(B)) = 0.51(0.870) + 0.49(0.688) = 78.1\%$$
  So Treatment A is causally **+5.2% better**!

> [!pitfall]
> Never blindly "control for every feature in the database." If a feature is a **collider** (e.g., `hospitalized`, `churned_after_promo`, `approved_loan`) or a **mediator** (e.g., `clicks_after_treatment`), conditioning on it introduces bias instead of removing it.

---

## 2. Production Implementation & Try It Live

### Try It Live (Browser Python)

This pure-Python simulation generates:
1. An observational dataset with a confounder $Z$ that creates **Simpson's Paradox** (naive correlation is negative even though true causal effect is $+0.10$), showing how **stratified adjustment** and an **RCT** both recover $+0.10$.
2. A **Collider Bias (Berkson's Paradox)** experiment where two independent traits ($X \perp Y$) become negatively correlated when conditioned on $C = \mathbb{I}(X + Y > 1.0)$:

```python
import random

def simulate_simpsons_paradox(n=4000, seed=42):
    rng = random.Random(seed)
    # Z = severity (0=mild, 1=severe), true causal effect of T is +0.10 for BOTH groups
    obs_rows = []
    rct_rows = []
    for _ in range(n):
        z = 1 if rng.random() < 0.5 else 0
        # Observational: severe patients (z=1) are much more likely to get T=1
        p_treat_obs = 0.85 if z == 1 else 0.15
        t_obs = 1 if rng.random() < p_treat_obs else 0
        # Baseline recovery: 0.80 if mild (z=0), 0.30 if severe (z=1), +0.10 from T
        p_y_obs = (0.80 if z == 0 else 0.30) + 0.10 * t_obs
        y_obs = 1 if rng.random() < p_y_obs else 0
        obs_rows.append((z, t_obs, y_obs))

        # RCT: T assigned 50/50 independently of Z
        t_rct = 1 if rng.random() < 0.5 else 0
        p_y_rct = (0.80 if z == 0 else 0.30) + 0.10 * t_rct
        y_rct = 1 if rng.random() < p_y_rct else 0
        rct_rows.append((z, t_rct, y_rct))

    def naive_diff(rows):
        t1 = [y for _, t, y in rows if t == 1]
        t0 = [y for _, t, y in rows if t == 0]
        return (sum(t1) / len(t1)) - (sum(t0) / len(t0))

    def stratified_ate(rows):
        ate = 0.0
        for z_val in [0, 1]:
            sub = [r for r in rows if r[0] == z_val]
            p_z = len(sub) / len(rows)
            y1 = [y for _, t, y in sub if t == 1]
            y0 = [y for _, t, y in sub if t == 0]
            ate += p_z * ((sum(y1) / len(y1)) - (sum(y0) / len(y0)))
        return ate

    print(f"True Causal ATE:                 +0.1000")
    print(f"Observational Naive Diff:        {naive_diff(obs_rows):+.4f}  <-- Simpson's Paradox!")
    print(f"Observational Stratified ATE:    {stratified_ate(obs_rows):+.4f}")
    print(f"Randomized Trial (RCT) Diff:     {naive_diff(rct_rows):+.4f}")

def pearson_corr(xs, ys):
    mx = sum(xs) / len(xs)
    my = sum(ys) / len(ys)
    num = sum((x - mx) * (y - my) for x, y in zip(xs, ys))
    den = (sum((x - mx) ** 2 for x in xs) * sum((y - my) ** 2 for y in ys)) ** 0.5
    return num / den

def simulate_collider_bias(n=4000, seed=7):
    rng = random.Random(seed)
    xs = [rng.gauss(0, 1) for _ in range(n)]
    ys = [rng.gauss(0, 1) for _ in range(n)]  # Completely independent of xs!
    # Collider C: admitted if x + y > 1.0
    admitted = [(x, y) for x, y in zip(xs, ys) if x + y > 1.0]
    corr_all = pearson_corr(xs, ys)
    corr_adm = pearson_corr([p[0] for p in admitted], [p[1] for p in admitted])
    print(f"\nCollider Bias (Independent X, Y):")
    print(f"Corr(X, Y) overall:              {corr_all:+.4f}")
    print(f"Corr(X, Y | X + Y > 1.0):        {corr_adm:+.4f}  <-- Spurious negative correlation!")

simulate_simpsons_paradox()
simulate_collider_bias()
```

---

## 3. Common Pitfalls & Case Study

### Common Pitfalls

1. **Conditioning on a Collider (Berkson's Paradox):** Analyzing churn *only among users who contacted support*, or studying feature correlations *only among approved loan applicants*, induces spurious negative correlations between independent causes.
2. **Adjusting for Post-Treatment Mediators:** If a new checkout button increases `cart_adds` ($M$), which increases `revenue` ($Y$), controlling for `cart_adds` in a regression `revenue ~ treatment + cart_adds` will make `treatment` look like it has zero effect.
3. **Assuming A/B Tests Are Always Possible:** You cannot randomly assign someone to smoke for 20 years, randomly crash a bank's servers, or randomly deny life-saving care—which is why observational causal inference (Lessons 05–07) is essential.

### Case Study: Fixing an Ad-Attribution Model via Ghost-Bid RCT Calibration

A fintech company's observational attribution model credited email reminders with a `+18%` loan-completion lift. When engineering ran a 5% holdout RCT, true incremental lift was only `+2.1%`.
- **Root Cause:** The CRM system sent reminder emails primarily to users who had already uploaded 3 of 4 verification documents (**confounder**: `docs_uploaded`).
- **Fix:** Stratifying observational estimates by `docs_uploaded` and `session_recency` reduced the observational estimate from `+18%` to `+2.4%`, closely matching the `+2.1%` RCT benchmark.

---

> [!cheatsheet] Correlation, Causation & Confounders — Master Cheat Sheet
> ### 1. Potential Outcomes & Selection Bias
> - **ITE:** $Y_i(1) - Y_i(0)$; **ATE:** $\mathbb{E}[Y(1) - Y(0)]$.
> - **Bias Identity:** $\mathbb{E}[Y \mid T=1] - \mathbb{E}[Y \mid T=0] = \text{ATT} + \big(\mathbb{E}[Y(0) \mid T=1] - \mathbb{E}[Y(0) \mid T=0]\big)$.
> - **Exchangeability:** $(Y(1), Y(0)) \perp T$ (guaranteed by RCTs).
>
> ### 2. The Three Causal Motifs
> - **Confounder ($T \leftarrow Z \to Y$):** **Control for $Z$** to block spurious association.
> - **Mediator ($T \to M \to Y$):** **Do NOT control for $M$** when estimating total effect.
> - **Collider ($T \to C \leftarrow Y$):** **Do NOT control for $C$**; conditioning opens a fake path.
>
> ### 3. Analysis Checklist
> - [ ] Explicitly distinguish observational prediction ($P(Y \mid T)$) from intervention ($P(Y \mid do(T))$)
> - [ ] Check subgroup trends before trusting aggregate rates (watch for Simpson's Paradox)
> - [ ] Verify no post-treatment variables or colliders are included in your regression controls

---

## Interview questions

> [!interview]
> **What is the Fundamental Problem of Causal Inference, and how do RCTs solve it at the population level?**  
> For any individual $i$, we only ever observe one potential outcome—$Y_i(1)$ if treated or $Y_i(0)$ if untreated—so the individual causal effect $Y_i(1) - Y_i(0)$ is never directly observable. An RCT solves this at the population level by randomizing $T$, ensuring $(Y(1), Y(0)) \perp T$ (**exchangeability**), so the control group's observed mean $\mathbb{E}[Y \mid T=0]$ is an unbiased estimate of the treated group's counterfactual $\mathbb{E}[Y(0) \mid T=1]$.

> [!interview]
> **Explain Simpson's Paradox and give a concrete example of how it happens.**  
> Simpson's Paradox occurs when a trend appears in every stratified subgroup (e.g., Treatment A beats Treatment B for both small and large kidney stones) but reverses when the groups are combined. It is caused by a **confounder** (stone size) that is strongly correlated with both treatment assignment (doctors give A to harder cases) and outcome.

> [!interview]
> **Why shouldn't you throw every available column into a regression when estimating a causal effect?**  
> Including a **collider** ($T \to C \leftarrow Y$) opens a non-causal path and creates spurious correlation where none existed (Berkson's paradox). Including a **mediator** ($T \to M \to Y$) blocks part of the true causal effect you are trying to measure. You must only control for variables selected via a valid causal graph (Lesson 05).

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Correlation, Causation and Confounders Quiz](/practice/quiz/ml-priv-correlation-causation-confounders/).

<details>
<summary><strong>1. In the decomposition $\mathbb{E}[Y \mid T=1] - \mathbb{E}[Y \mid T=0] = \text{ATT} + \text{Selection Bias}$, what is the Selection Bias term?</strong></summary>

$\mathbb{E}[Y(0) \mid T=1] - \mathbb{E}[Y(0) \mid T=0]$: the difference in baseline untreated outcomes between those who received treatment and those who did not.
</details>

<details>
<summary><strong>2. If $T \to C \leftarrow Y$ (where $T$ and $Y$ are independent causes of $C$), what happens when you filter your dataset to $C = 1$?</strong></summary>

Conditioning on the collider $C$ induces a spurious correlation between $T$ and $Y$ (Berkson's paradox).
</details>

<details>
<summary><strong>3. In a causal chain $T \to M \to Y$, should you control for $M$ if your goal is to estimate the total causal effect of $T$ on $Y$?</strong></summary>

No. Controlling for the mediator $M$ blocks the causal pathway from $T$ to $Y$ and biases the total effect estimate toward zero.
</details>

<details>
<summary><strong>4. What property does a Randomized Controlled Trial (RCT) enforce between potential outcomes and treatment?</strong></summary>

**Exchangeability**: $(Y(1), Y(0)) \perp T$, which makes Selection Bias equal to zero in expectation.
</details>

<details>
<summary><strong>5. Why did an observational retargeting-ad model overestimate lift (+10.3% vs. +0.3% in an RCT)?</strong></summary>

High purchase intent was a **confounder**: the ad bidder targeted users who already had items in their cart and were likely to convert even without the ad.
</details>

<details>
<summary><strong>6. In the kidney-stone Simpson's Paradox example, why did Treatment A have a lower overall success rate despite beating Treatment B on both small and large stones?</strong></summary>

Treatment A was disproportionately assigned to severe (large-stone) cases, which have lower baseline recovery rates regardless of treatment.
</details>

## Summary

- **Causal vs. Associational:** Naive differences mix true treatment effect (ATT) with **Selection Bias** $\mathbb{E}[Y(0) \mid T=1] - \mathbb{E}[Y(0) \mid T=0]$.
- **Simpson's Paradox:** Confounders can invert subgroup effects when aggregated; always inspect domain structure before pooling.
- **Three Motifs:** Control for **confounders** ($T \leftarrow Z \to Y$); do *not* control for **mediators** ($T \to M \to Y$) or **colliders** ($T \to C \leftarrow Y$).
- **RCTs** achieve exchangeability $(Y(1), Y(0)) \perp T$, serving as the gold-standard baseline.
- **Up Next:** [Causal Graphs and Adjustment](../05-causal-graphs-and-adjustment/README.md) formalizes **DAGs**, **d-separation**, and the **Backdoor Criterion** to systematically choose valid adjustment sets.

---

Previous: [Federated Learning](../03-federated-learning/README.md) · Next: [Causal Graphs and Adjustment](../05-causal-graphs-and-adjustment/README.md) · Track overview: [Track: Privacy and Causal Inference](../README.md)
