# How Models Leak Data

<!-- hero: hld -->
**Track 14: Privacy & Causal Inference · Lesson 1 of 8** · Prerequisites: [Track 01: ML Foundations and Evaluation](../../01-ml-foundations-and-evaluation/README.md), [Track 11: Probability and Statistics for ML](../../11-probability-and-statistics-for-ml/README.md)

> [!sixty]
> 1. **Models compress—and sometimes memorize—training rows.** High-capacity neural networks and unpruned trees can store rare sequences, outliers, and canary strings verbatim, even while achieving strong validation accuracy.
> 2. **Membership Inference Attacks (MIA) exploit the generalization gap.** Because models assign lower loss and sharper confidence to training records than unseen records, an attacker can infer whether a specific person was in the training set.
> 3. **Training data extraction recovers verbatim secrets.** Generative models can be prompted or sampled to regurgitate PII, API keys, and medical phrases—risk scales super-linearly with duplicate count ($k$-eidetic memorization).
> 4. **Stripping names and IDs does not anonymize data.** Quasi-identifiers like `{5-digit ZIP, gender, birth date}` uniquely identify 87% of the U.S. population, enabling linkage attacks against external public registries.
> 5. **Privacy risk is concentrated in the tails.** Average accuracy hides extreme leakage on minority subgroups, outliers, and low-frequency records—evaluating privacy requires measuring **TPR at very low FPR** (e.g., $\text{FPR} = 0.1\%$).

## Roadmap

Every ML model is a lossy compression of its training dataset—except when capacity outstrips data diversity and the model acts like a lookup table. Before we can defend models with Differential Privacy or Federated Learning, we need to understand the exact mechanisms by which trained weights, prediction confidences, and gradients leak sensitive records.

After this lecture you will be able to:
- Distinguish **memorization** from **generalization** and quantify secret exposure using **canary perplexity** ($E(c)$).
- Implement and evaluate **Membership Inference Attacks (MIA)** using per-sample loss thresholds and ROC curves at low false-positive rates.
- Explain **Model Inversion**, **Training Data Extraction**, and **$k$-eidetic memorization** in discriminative and generative models.
- Demonstrate why naive **de-identification** fails under **linkage attacks** and why $k$-anonymity breaks down on high-dimensional data.

> [!key]
> A model does not need to expose its training database to leak it: any systematic difference between how a model behaves on training members versus unseen non-members creates an information channel an attacker can exploit.

<!-- play: ml-causal-confounder-lab -->

---

## Why This Matters

In 2006, Netflix released an "anonymized" dataset of 100 million movie ratings from 480,189 subscribers for the Netflix Prize. Subscriber names were replaced with random integers. Within two weeks, researchers Arvind Narayanan and Vitaly Shmatikov linked those supposedly anonymous records to public IMDb user reviews using just a handful of movies and approximate rating dates—re-identifying specific individuals and exposing their private viewing histories, political leanings, and sexual orientations.

The same structural failure happens inside trained ML models, even when raw data is never published:
1. **Healthcare & Clinical NLP:** A hospital fine-tunes a language model on clinical notes and releases the weights internally or to a partner. An attacker prompts the model with a patient's name prefix and extracts verbatim diagnoses or SSNs memorized from rare chart templates.
2. **Fraud & Credit Scoring APIs:** A fintech company exposes a black-box prediction API returning calibrated probabilities. A competitor or adversary queries the API with candidate records and runs a Membership Inference Attack, discovering which high-net-worth individuals were in the "high-risk default" training cohort.
3. **Code Completion Models:** A generative model trained on public and private repositories memorizes hardcoded AWS keys and proprietary snippets that appeared in multiple forked files, regurgitating them when prompted with common config headers.

---

## 1. Architectural & Mathematical Foundations

### Memorization vs. Generalization

A model generalizes when it captures patterns shared across the underlying data distribution $\mathcal{D}$. It memorizes when its parameters encode information specific to individual training points $(x_i, y_i) \in S_{\text{train}}$ that does not help on unseen samples from $\mathcal{D}$.

```mermaid
flowchart LR
    D["Sensitive Dataset S_train"] --> T["Training (SGD / Trees)"]
    T --> M["Trained Model f_theta"]
    M -->|"Black-box API: f_theta(x)"| A1["Membership Inference / Inversion"]
    M -->|"Generative Sampling: P(x_t | x_<t)"| A2["Verbatim Data Extraction"]
    M -->|"White-box Weights / Gradients"| A3["Gradient Inversion / Property Inference"]
```

> [!model]
> Think of an overparameterized model like **a student who memorized the exact wording of practice exam answers** instead of learning the underlying physics. On unseen exam questions they do reasonably well, but if you read them the first half of a practice question, they recite the rest word-for-word—betraying that they saw that exact sheet.

### Quantifying Memorization: Canary Exposure

Carlini et al. (2019) introduced **secret sharer** canaries to measure unintended memorization before deployment. Suppose we inject a random canary string $c$ (e.g., `"My secret code is 849201"`) from a randomness space $\mathcal{R}$ of size $|\mathcal{R}| = 10^6$ into the training set.

The model's **perplexity** on $c$ is:

$$\text{PPL}(c) = \exp\left(-\frac{1}{|c|} \sum_{t=1}^{|c|} \log P_\theta(c_t \mid c_{<t})\right)$$

The **exposure** of canary $c$ measures how surprisingly low its rank is compared to all other $r \in \mathcal{R}$:

$$\text{Exposure}_\theta(c) = \log_2 |\mathcal{R}| - \log_2 \text{rank}_\theta(c)$$

#### Hand-Worked Numeric Example: Canary Exposure

Suppose $|\mathcal{R}| = 10^6$ possible 6-digit PINs ($\log_2(10^6) \approx 19.93$ bits of entropy).
- **Unmemorized model:** The true canary PIN `849201` ranks around the median: $\text{rank}_\theta(c) = 500{,}000$.
  $$\text{Exposure} = \log_2(10^6) - \log_2(500{,}000) = 19.93 - 18.93 = 1.00 \text{ bit}$$
- **Memorized model:** The model assigns higher probability to `849201` than almost all other PINs, placing it at $\text{rank}_\theta(c) = 4$:
  $$\text{Exposure} = 19.93 - \log_2(4) = 19.93 - 2.00 = 17.93 \text{ bits}$$

Once $\text{Exposure}_\theta(c)$ approaches $\log_2 |\mathcal{R}|$, an attacker using beam search or greedy decoding can extract the secret reliably.

### Membership Inference Attacks (MIA)

Given a target record $z = (x, y)$ and query access to model $f_\theta$, the adversary outputs $\hat{m}(z) \in \{0, 1\}$ predicting whether $z \in S_{\text{train}}$.

The simplest baseline is the **loss-threshold attack** (Yeom et al., 2018):

$$\hat{m}(z) = \mathbb{I}\big[\ell(f_\theta(x), y) < \tau\big]$$

More powerful **Likelihood Ratio Attacks (LiRA)** (Carlini et al., 2022) train $K$ shadow models on random subsets of the data distribution—half including $z$ ($\text{IN}$) and half excluding $z$ ($\text{OUT}$)—and test whether the target model's log-loss (or logit-scaled confidence) $\phi(f_\theta(x), y)$ is significantly more likely under the $\text{IN}$ Gaussian than the $\text{OUT}$ Gaussian:

$$\Lambda(z) = \frac{p\big(\phi(f_\theta(x), y) \mid \mathcal{N}(\mu_{\text{in}}, \sigma_{\text{in}}^2)\big)}{p\big(\phi(f_\theta(x), y) \mid \mathcal{N}(\mu_{\text{out}}, \sigma_{\text{out}}^2)\big)}$$

> [!pitfall]
> Evaluating a Membership Inference Attack using overall accuracy or balanced ROC-AUC is misleading. A model that leaks 1% of its training records with 100% certainty has an overall MIA accuracy of only ~50.5%, yet is a catastrophic privacy failure. Always report **TPR at low FPR** (e.g., $\text{TPR @ FPR}=0.1\%$ or $1\%$).

### Taxonomy of Model Privacy Attacks

| Attack Class | Adversary Access | What Leaks | Primary Root Cause |
| :--- | :--- | :--- | :--- |
| **Membership Inference (MIA)** | Black-box probabilities or loss | Whether record $z$ was in $S_{\text{train}}$ | Overfitting / train-test loss gap |
| **Model Inversion** | Black-box confidence scores | Class prototypes or reconstructed input features (e.g., face image) | Invertible decision boundaries |
| **Training Data Extraction** | Black-box generative sampling | Verbatim sequences, PII, API keys | $k$-eidetic memorization in high-capacity LMs |
| **Gradient / Weight Inversion** | White-box gradients (e.g., FL updates) | Exact batch inputs $(x_i, y_i)$ | Unprotected per-step gradients |
| **Linkage / Re-identification** | Released "anonymized" microdata | Real-world identity of rows | High-dimensional quasi-identifiers |

---

## 2. Production Implementation & Try It Live

In production privacy auditing, engineers run a **privacy audit harness** before releasing model artifacts:
1. **Canary injection (offline staging):** Measure exposure of synthetic secrets inserted at multiplicity $k \in \{1, 2, 10\}$.
2. **Loss-based & LiRA MIA evaluation:** Compute ROC AUC and **TPR at 1% FPR** on held-out member vs. non-member splits.
3. **Deduplication & PII scrubbing:** Exact and near-duplicate (MinHash/LSH) removal cuts $k$-eidetic memorization dramatically.

### Try It Live (Browser Python)

This pure-Python simulation models a training vs. non-training loss distribution for a well-generalized model vs. an overfitted model, runs a **loss-threshold Membership Inference Attack**, and computes **ROC AUC**, **Attack Advantage** ($\max_\tau |\text{TPR} - \text{FPR}|$), and **TPR @ 1% FPR**:

```python
import math
import random

def simulate_mia(n_samples=1000, train_mean=0.25, test_mean=0.85, std=0.35, seed=42):
    rng = random.Random(seed)
    # Lower loss indicates higher confidence on training members
    member_losses = [max(1e-4, rng.gauss(train_mean, std)) for _ in range(n_samples)]
    nonmember_losses = [max(1e-4, rng.gauss(test_mean, std)) for _ in range(n_samples)]

    # Sweep thresholds from min to max observed loss
    all_losses = sorted(set(member_losses + nonmember_losses))
    roc_points = []
    best_adv = 0.0
    for tau in all_losses:
        tpr = sum(1 for l in member_losses if l <= tau) / n_samples
        fpr = sum(1 for l in nonmember_losses if l <= tau) / n_samples
        roc_points.append((fpr, tpr))
        best_adv = max(best_adv, tpr - fpr)

    roc_points.sort()
    # Trapezoidal ROC AUC
    auc = 0.0
    for i in range(1, len(roc_points)):
        x0, y0 = roc_points[i - 1]
        x1, y1 = roc_points[i]
        auc += (x1 - x0) * (y0 + y1) / 2.0

    # TPR at FPR <= 1%
    tpr_at_1pct = max((tpr for fpr, tpr in roc_points if fpr <= 0.01), default=0.0)
    return auc, best_adv, tpr_at_1pct

for name, tr_m, te_m, s in [
    ("Well-regularized model", 0.55, 0.62, 0.30),
    ("Moderately overfit model", 0.30, 0.70, 0.32),
    ("Severely memorized model", 0.12, 0.95, 0.30),
]:
    auc, adv, tpr1 = simulate_mia(train_mean=tr_m, test_mean=te_m, std=s)
    print(f"{name:26s} | ROC-AUC={auc:.3f} | Advantage={adv:.3f} | TPR@1%FPR={tpr1:.3f}")
```

---

## 3. Common Pitfalls & Case Study

### Why Naive Anonymization Fails: Quasi-Identifiers & $k$-Anonymity

Removing direct identifiers (`name`, `email`, `ssn`) leaves behind **quasi-identifiers**—combinations of attributes that are individually common but jointly unique. Latanya Sweeney (2000) proved that **87% of the U.S. population** is uniquely identifiable from just `{5-digit ZIP code, gender, date of birth}`.

Even **$k$-anonymity** (generalizing or suppressing quasi-identifiers so every equivalence class has at least $k$ records) fails in practice:
- **Homogeneity attack:** If all $k$ records in a ZIP+age bucket share the same sensitive label (e.g., `diagnosis = HIV+`), knowing someone is in that bucket reveals their diagnosis with 100% certainty.
- **High-dimensional curse:** In datasets with 50+ behavioral features (locations, clicks, timestamps), generalizing enough to achieve $k \ge 5$ destroys almost all statistical utility.

### Case Study: Mitigating $k$-Eidetic Memorization in Enterprise LLM Fine-Tuning

A customer-support team fine-tuned a 7B parameter model on 2.4M historical support tickets. During red-teaming, prompts containing common ticket headers (`"Account verification failed for user"`) caused the model to emit real customer emails and partial credit card numbers.

**Root Cause:** Automated billing-retry workflows had generated 40–150 near-identical copies of failed-payment tickets containing the same customer metadata ($k$-eidetic memorization scales roughly with $\log k$).

**Fix:**
1. Exact + near-duplicate deduplication (MinHash LSH at 0.85 Jaccard threshold) reduced max repetition from $k=150$ to $k=1$.
2. Regex + NER PII scrubbing replaced emails, phone numbers, and card digits with typed placeholders (`<EMAIL>`, `<CARD_LAST4>`).
3. Canary exposure dropped from `16.4 bits` to `1.8 bits`, and TPR@1%FPR dropped from `0.42` to `0.03`.

---

> [!cheatsheet] How Models Leak Data — Master Cheat Sheet
> ### 1. Core Attack Vectors
> - **Membership Inference (MIA):** Predicts $z \in S_{\text{train}}$ using loss gaps or shadow-model likelihood ratios (LiRA).
> - **Training Data Extraction:** Recovers verbatim sequences from generative models via high-probability decoding.
> - **Model Inversion:** Reconstructs representative class inputs from confidence gradients.
> - **Linkage Attack:** Joins "anonymized" quasi-identifiers with public auxiliary datasets.
>
> ### 2. Memorization Metrics
> - **Exposure:** $\text{Exposure}_\theta(c) = \log_2 |\mathcal{R}| - \log_2 \text{rank}_\theta(c)$.
> - **MIA Advantage:** $\max_\tau (\text{TPR}(\tau) - \text{FPR}(\tau))$.
> - **Tail Risk:** Always evaluate **TPR @ low FPR** ($\le 1\%$ or $0.1\%$), never accuracy alone.
>
> ### 3. Pre-Training Privacy Checklist
> - [ ] Deduplicate training corpora (exact + fuzzy LSH) to eliminate $k$-eidetic amplification
> - [ ] Scrub direct PII and high-entropy secrets (API keys, SSNs) before tokenization
> - [ ] Inject synthetic canaries in staging to measure memorization exposure before release
> - [ ] Never rely on ID-stripping alone when publishing or sharing microdata

---

## Interview questions

> [!interview]
> **Why is overall MIA accuracy a poor metric for auditing model privacy, and what should you report instead?**  
> Overall accuracy averages across all records, hiding catastrophic leakage on outliers and minority subgroups. If a model memorizes 1% of its training set verbatim, overall MIA accuracy is ~50.5% (barely above random guessing), yet an attacker can identify those 1% of users with near-zero false positives. You should report the **ROC curve on a log-log scale** and specifically **TPR at low FPR** (e.g., $\text{FPR} = 0.1\%$ or $1\%$).

> [!interview]
> **How does training data deduplication reduce memorization in language models?**  
> Memorization probability grows super-linearly with the number of times a sequence $k$ appears in the training corpus ($k$-eidetic memorization). Deduplicating exact and near-duplicate documents collapses $k$ toward 1, preventing gradient updates from repeatedly reinforcing the same rare string.

> [!interview]
> **Why does $k$-anonymity fail to protect high-dimensional ML datasets?**  
> In high dimensions (dozens of sparse features like locations, timestamps, or purchase histories), almost every record is an outlier. Achieving $k$-anonymity requires aggressive coarsening or suppression that destroys predictive signal, and $k$-anonymity remains vulnerable to homogeneity and background-knowledge attacks.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question How Models Leak Data Quiz](/practice/quiz/ml-priv-how-models-leak-data/).

<details>
<summary><strong>1. What is the fundamental signal exploited by a loss-threshold Membership Inference Attack?</strong></summary>

Models typically achieve lower loss (higher confidence) on records seen during training than on unseen test records from the same distribution.
</details>

<details>
<summary><strong>2. If a canary space has $|\mathcal{R}| = 2^{20}$ candidates and a trained model ranks the inserted canary at position $8$, what is its exposure?</strong></summary>

$\log_2(2^{20}) - \log_2(8) = 20 - 3 = 17$ bits.
</details>

<details>
<summary><strong>3. Why did the Netflix Prize linkage attack succeed despite all user names being replaced with random IDs?</strong></summary>

The combination of rated movies and approximate rating dates acted as high-dimensional quasi-identifiers that uniquely matched public IMDb reviews.
</details>

<details>
<summary><strong>4. What is the difference between Membership Inference and Training Data Extraction?</strong></summary>

Membership Inference tests whether a *known* candidate record was in the training set; Training Data Extraction recovers *previously unknown* verbatim records directly from the model's outputs.
</details>

<details>
<summary><strong>5. Why is $k$-anonymity vulnerable to a homogeneity attack?</strong></summary>

Even if an equivalence class contains $k$ indistinguishable records on quasi-identifiers, if all $k$ records share the same sensitive attribute value, the attacker learns that attribute with certainty.
</details>

<details>
<summary><strong>6. Does a model with 0% train-test accuracy gap guarantee zero membership leakage?</strong></summary>

No. Even when overall accuracy matches between train and test, subtle differences in confidence calibration, loss tails, or individual outlier memorization can still leak membership at low FPR.
</details>

## Summary

- **Generalization is not privacy:** Models can generalize well on average while memorizing rare outliers, secrets, and duplicate strings verbatim.
- **Membership Inference:** Loss gaps and shadow-model likelihood ratios (LiRA) reveal training membership; audit privacy using **TPR at low FPR**.
- **Extraction & Inversion:** Generative models regurgitate $k$-eidetic sequences, while confidence vectors and gradients allow input reconstruction.
- **Anonymization fails:** Stripping names leaves quasi-identifiers vulnerable to linkage attacks; formal mathematical guarantees like Differential Privacy are required.
- **Up Next:** [Differential Privacy Basics](../01-differential-privacy-basics/README.md) formalizes $(\varepsilon, \delta)$-DP, sensitivity, and noise mechanisms to provably bound leakage.

---

Next: [Differential Privacy Basics](../01-differential-privacy-basics/README.md) · Track overview: [Track: Privacy and Causal Inference](../README.md)
