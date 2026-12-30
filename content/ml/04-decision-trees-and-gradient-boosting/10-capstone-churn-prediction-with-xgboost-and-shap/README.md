# Module 10: Capstone: End-to-End Customer Churn Prediction with XGBoost and SHAP

<!-- hero: hld -->
**Track 04: Decision Trees & Gradient Boosting · Lesson 11 of 11** · Prerequisites: [Module 09: Model Interpretability: SHAP Values and Partial Dependence](../09-model-interpretability-shap-and-partial-dependence/README.md)

> [!sixty]
> 1. **Churn models are capital-allocation engines, not AUC contests.** Success is measured in Net Expected Dollar Retention Value, not offline ROC-AUC or default $\tau = 0.5$ accuracy.
> 2. **Point-in-time feature windows prevent temporal leakage.** Aggregating behavioral signals strictly before an observation cutoff ($t_{\text{obs}}$) and predicting churn in a future horizon ($[t_{\text{obs}}, t_{\text{obs}} + H]$) avoids post-intent signals like cancellation tickets.
> 3. **Probability calibration is mandatory before dollar-utility decisions.** Tree ensembles with shrinkage and regularization distort probabilities; Platt scaling or Isotonic Regression on a dedicated calibration fold aligns $\hat{p}$ with true empirical churn rates.
> 4. **Optimal thresholds come from asymmetric cost-benefit math.** Sweeping $\tau \in (0, 1)$ against true-positive retention savings, false-positive discount costs, and false-negative LTV losses selects the profit-maximizing cutoff.
> 5. **Actionable local SHAP turns scores into targeted CRM playbooks.** Exporting top mutable SHAP drivers tells Customer Success *why* an account is at risk and *what* intervention to trigger, while avoiding "Sleeping Dogs" uplift backfires.

> **Estimated Reading Time:** 50 minutes  
> **Target Audience:** Staff Machine Learning Engineers, Principal Data Scientists, Enterprise Backend Architects, and Retention Tech Leads deploying revenue-critical predictive systems.
>
> [!TIP]
> **The Capstone Golden Rule of Churn Engineering:** An enterprise churn model is not a Kaggle competition where log-loss or ROC-AUC is the terminal objective; it is a financial capital allocation engine. You must engineer leak-free point-in-time features, tune regularized tree ensembles via Bayesian optimization, calibrate posterior probabilities via Platt scaling or isotonic regression, optimize decision thresholds against an asymmetric dollar utility matrix, and export actionable local SHAP drivers directly into CRM workflows.

## Roadmap

Most enterprise churn models fail in production—not because XGBoost underperforms, but because temporal leakage, uncalibrated probabilities, naive $0.5$ thresholds, and unexplainable alerts burn retention budgets without saving customers.

After this lecture you will be able to:
- Design a leak-free point-in-time temporal split and feature window for subscription churn prediction.
- Build an end-to-end XGBoost + Optuna pipeline with separate train / validation / calibration / test partitions, preprocessing refitted inside every CV fold, and Platt probability calibration fitted on its own partition (verified via Brier score).
- Derive and optimize an asymmetric dollar utility threshold $\tau^*$ from customer LTV, save rate, and intervention cost.
- Operationalize TreeSHAP attributions into actionable CRM playbooks while guarding against "Sleeping Dogs" interventions.

> [!key]
> Combining point-in-time XGBoost features, calibrated probabilities, dollar-utility thresholding, and actionable TreeSHAP drivers turns a black-box classifier into a measurable retention profit engine.

<!-- play: ml-gbdt-residual-lab -->

---

## Why This Matters

In subscription-based business models—including SaaS, telecommunications, cloud infrastructure, media streaming, and fintech—customer retention is the primary determinant of long-term unit economics:
- **Customer Acquisition Cost (CAC)** is empirically $5\times$ to $25\times$ more expensive than customer retention.
- According to research by Bain & Company and the Harvard Business Review, a mere **$5\%$ increase in customer retention rates** increases overall corporate profits by **$25\%$ to $95\%$**, because existing customers generate compounding expansion revenue at near-zero marginal marketing cost.

Yet, over $80\%$ of enterprise churn models deployed to production fail to generate measurable business ROI. These models collapse due to five systemic architectural flaws:
1. **Target & Temporal Leakage**: Features are engineered using data collected *after* the customer formulated churn intent (e.g., using service cancellation support tickets as an input feature), creating models that look miraculous during offline validation but provide zero proactive lead-time in production.
2. **The Naive $\tau = 0.5$ Threshold Disaster**: Defaulting to a 0.5 probability cutoff assumes that losing a customer carries the same financial impact as offering an unnecessary retention discount. This burns retention budgets on customers who never intended to leave.
3. **Probability Miscalibration**: High-capacity tree ensembles with aggressive shrinkage and $L_1/L_2$ penalties frequently produce uncalibrated probabilities that are compressed toward the center or skewed to the extremes, corrupting expected monetary value calculations.
4. **Actionability Blindness**: Alerting a Customer Success Manager (CSM) that a Fortune 500 account has an "82% churn probability" without providing the specific, actionable root causes leads to alert fatigue and complete abandonment of the ML pipeline.

In this Capstone, you will construct an end-to-end, production-grade Customer Churn Prediction and Intervention Engine from scratch using **XGBoost**, **Optuna Bayesian Optimization**, **Platt Probability Calibration**, **Asymmetric Dollar Utility Optimization**, and **TreeSHAP Explainability**.

---

## A Constructed Production Incident (Illustrative)

> **A constructed scenario, not a documented incident.** The company, system, dates, figures and quotes in this section are invented to make the failure concrete. No source backs them, so do not cite them as real. Take the failure mechanism from it, not the numbers.

### The Incident: The \$2.4M Retention Budget Burn: Target Leakage and Blanket 20% Discounting Incident

In Q1 2023, a high-growth enterprise SaaS platform (\$120M Annual Recurring Revenue) launched an automated churn prevention workflow:

```
+-----------------------------------------------------------------------------------+
|  Automated Churn Mitigation Workflow                                              |
|  - Daily Batch Inference: Evaluates 45,000 Active Corporate Accounts              |
|  - Decision Rule: If Predicted Churn Probability > 0.50 -> Auto-Trigger Discount   |
|  - Automated Action: Dispatch email offering 20% Annual Contract Renewal Discount |
+-----------------------------------------+-----------------------------------------+
                                          |
                                          v
+-----------------------------------------------------------------------------------+
|  Systemic Production Failures                                                     |
|  - Defect 1: Uncalibrated XGBoost over-estimated churn probabilities on safe users|
|  - Defect 2: Feature `cancellation_survey_requested` leaked future churn intent    |
|  - Defect 3: Target population contained 65% "Sure Things" (Loyal Customers)      |
+-----------------------------------------+-----------------------------------------+
                                          |
                                          v
+-----------------------------------------------------------------------------------+
|  Financial & Operational Damage                                                   |
|  - 4,200 Loyal Accounts claimed the unneeded 20% discount: \$2,420,000 Margin Burn |
|  - 380 High-Value Enterprise Accounts churned due to unresolved software outages  |
|  - Model gave zero actionable root cause; discounts failed to retain broken users |
|  - CFO ordered immediate shutdown of the automated retention engine               |
+-----------------------------------------------------------------------------------+
```

### The Root Cause Analysis

A technical audit identified three fundamental breakdowns:
1. **Severe Ingestion Leakage**: Feature engineering included a column derived from user activity logs: `cancellation_survey_page_views_30d`. In practice, when an enterprise admin views the cancellation survey page, contract termination has already been approved by their executive team. The model achieved an offline ROC-AUC of 0.98 by simply detecting that the customer had already decided to leave. In production, this left customer success teams zero days of proactive operational runway.
2. **The "Sleeping Dogs" & Blanket Discount Fallacy**: Operating at a static $\tau = 0.5$ threshold without financial calibration resulted in thousands of false positives. Over 4,200 accounts that were completely healthy and satisfied received an unexpected email offering 20% off their renewal contract. Naturally, these customers claimed the discount, destroying **\$2.42M in pure gross margin**. Worse, some dormant accounts were reminded that they were paying for an underutilized tool, prompting them to cancel.
3. **Absence of Actionable Explanations**: For accounts that genuinely faced churn risk, the root cause was chronic platform API rate limits and unanswered support tickets. Offering a 20% discount insulted technical buyers whose infrastructure was crashing.

### The Remediation Architecture

The ML engineering and customer success teams completely refactored the pipeline:
- **Strict Temporal Observation Cutoff**: Engineered features using an observation window $[T - 90\text{d}, T - 30\text{d}]$ to predict churn during the outcome window $[T, T + 30\text{d}]$, establishing a mandatory **30-day proactive intervention buffer**.
- **Optuna Bayesian Optimization with Stratified K-Fold**: Replaced ad-hoc tuning with an automated TPE search optimizing log-loss under strict regularization.
- **Platt Probability Calibration**: Aligned predicted scores with empirical empirical frequencies via `CalibratedClassifierCV`.
- **Dollar-Utility Threshold Optimization**: Calibrated decision threshold $\tau^*$ against the true financial payoff matrix, maximizing total enterprise dollar profit.
- **TreeSHAP Actionable Intervention Cards**: Separated immutable features from actionable drivers, routing automated tickets directly to Engineering for bug fixes and to CSMs for workflow training.
- Within two quarters, customer gross churn decreased by **$19.4\%$**, saving **\$3.8M in ARR**, while zero unneeded discounts were distributed to healthy accounts.

---

## 1. Architectural Mental Model: End-to-End Churn Pipeline

> [!model]
> Think of an enterprise churn engine like **a hospital triage and resource-allocation desk**: point-in-time features ensure you diagnose from vital signs *before* the patient checks out, calibration ensures a "20% risk" badge truly means 1 in 5, the dollar-utility threshold decides who actually needs an expensive specialist, and TreeSHAP hands the doctor the exact chart of modifiable risk factors.

The production churn engine consists of six interconnected subsystems:

**Step 1: Define observation and intervention windows**

```mermaid
flowchart TD
    Events["Logins, invoices,\ntickets, telemetry"] --> Window{"Time windows"}
    Window --> Obs["Observation [T-90d,T-30d]\nLogin velocity, ticket spikes"]
    Window --> Buffer["Buffer [T-30d,T]\nOperational intervention"]
```

**Step 2: Label churn in the outcome window**

```mermaid
flowchart TD
    Events["Warehouse events"] --> Outcome["Outcome [T,T+30d]\nChurn label y in {0,1}"]
```

**Step 3: Preprocess columns without leakage**

```mermaid
flowchart TD
    Features["Leak-free ColumnTransformer"] --> Numeric["Usage, billing"]
    Features --> Categorical["Plan, region"]
    Numeric --> Scale["StandardScaler / RobustScaler"]
    Categorical --> Encode["OneHotEncoder(drop='first')"]
    Scale --> Matrix["Design matrix X in R^(N x D)"]
    Encode --> Matrix
```

**Step 4: Tune and validate XGBoost**

```mermaid
flowchart TD
    Matrix["Design matrix X"] --> TPE["Optuna TPE\nLearning rate, depth, regularization"]
    TPE --> CV["5-fold stratified CV"]
    CV --> Pruner["MedianPruner\nAbort inferior trials"]
    Pruner --> Best["Best regularized XGBoost"]
```

**Step 5: Calibrate probabilities and optimize utility**

```mermaid
flowchart TD
    Best["Best model"] --> Platt["Platt scaling\nCalibratedClassifierCV"]
    Platt --> Probs["Calibrated P(Churn | x)"]
    Probs --> Utility["Dollar utility matrix\nMaximize net expected ARR"]
    Utility --> Threshold["Optimal threshold tau*"]
```

**Step 6: Explain predictions and route actions**

```mermaid
flowchart TD
    Threshold["Decision and prediction"] --> SHAP["TreeSHAP phi_i(x)"]
    SHAP --> Filter["Separate actionable\nfrom immutable features"]
    Filter --> Card["JSON retention action card"]
    Card --> CRM["CRM / webhook"]
```

---

## 2. Mathematical Foundations & Theoretical Formulations

### 2.1 The Mathematics of Temporal Cutoff Windows

To prevent target leakage and lookahead bias, features must be strictly separated in time from the outcome window.

Let $T_{\text{split}}$ be the point in time at which a batch prediction is executed in production.
- **Observation Window $[T_{\text{split}} - \Delta t_{\text{obs}}, \; T_{\text{split}} - \Delta t_{\text{buffer}}]$**: 
  The historical time interval during which user behavioral telemetry is aggregated (e.g., login counts, API call frequency, payment failures).
- **Buffer Window $[T_{\text{split}} - \Delta t_{\text{buffer}}, \; T_{\text{split}}]$**: 
  The operational lead-time required for human customer success teams to execute an intervention (e.g., 30 days). No features are engineered within this window to guarantee that predictions provide actionable foresight.
- **Outcome Window $[T_{\text{split}}, \; T_{\text{split}} + \Delta t_{\text{outcome}}]$**: 
  The future evaluation period over which the churn label $y_i \in \{0, 1\}$ is measured:
  $$y_i = \begin{cases} 1 & \text{if customer } i \text{ terminates contract within } [T_{\text{split}}, T_{\text{split}} + \Delta t_{\text{outcome}}] \\ 0 & \text{otherwise} \end{cases}$$

```
Historical Telemetry ------------->| Operational Buffer |---> Prediction Horizon
[<--- Observation Window: 60d --->][<-- Buffer: 30d -->][<-- Outcome Window: 30d -->]
T_start                            T_obs                T_split                     T_end
Features extracted ONLY here!      No features here!    Predict here!  Label evaluated here!
```

---

### 2.2 The Asymmetric Dollar Utility Matrix

In standard machine learning, the decision threshold defaults to $\tau = 0.5$. In enterprise retention, the economic impact of classification outcomes is wildly asymmetric.

Let:
- $LTV$: Customer Lifetime Value (e.g., average net subscription margin across the contract horizon, $\$10{,}000$).
- $C_{\text{offer}}$: Direct cost of the retention intervention (e.g., executive CSM time, tailored engineering support, or special billing discount, $\$500$).
- $p_{\text{save}}$: Empirical efficacy of the intervention (the probability that an at-risk customer accepts the intervention and renews rather than churning, e.g., $p_{\text{save}} = 0.40$).

#### Derivation of Confusion Matrix Dollar Payoffs

Every payoff below is measured against **one baseline: doing nothing**. In that baseline each churner leaves and takes $LTV$ with them, so that loss is already "in the price" and is not charged again to a customer we fail to flag. A payoff is therefore what the campaign adds or costs compared with leaving everyone alone. (Mixing baselines, for example counting the lost $LTV$ for a missed churner while counting only the *saved* $LTV$ for a caught one, charges $LTV$ twice and pushes the threshold far too low.)

| Classification State | Ground Truth State | Operational Action Taken | Mathematical Net Financial Payoff ($\mathcal{U}$) |
| :--- | :--- | :--- | :--- |
| **True Positive ($TP$)** | Customer is churning ($y = 1$) | Intervene with retention offer ($C_{\text{offer}}$) | **$U_{TP} = p_{\text{save}} \cdot LTV - C_{\text{offer}}$** |
| **False Positive ($FP$)** | Customer is loyal ($y = 0$) | Intervene with retention offer ($C_{\text{offer}}$) | **$U_{FP} = -C_{\text{offer}}$** |
| **False Negative ($FN$)** | Customer is churning ($y = 1$) | No action taken; customer leaves | **$U_{FN} = 0$** (the $LTV$ loss is already in the do-nothing baseline) |
| **True Negative ($TN$)** | Customer is loyal ($y = 0$) | No action taken; customer stays | **$U_{TN} = \$0$** |

#### Net Expected Business Utility Function
For any candidate probability decision threshold $\tau \in [0, 1]$, the model classifies observation $i$ as at-risk if $\hat{p}_i \ge \tau$.
The total realized financial utility across a portfolio of $N$ customers is:

$$\mathbf{\mathcal{U}(\tau) = TP(\tau) \cdot U_{TP} + FP(\tau) \cdot U_{FP} + FN(\tau) \cdot U_{FN} + TN(\tau) \cdot U_{TN}}$$

Substituting the financial expressions:
$$\mathcal{U}(\tau) = TP(\tau) \big( p_{\text{save}} \cdot LTV - C_{\text{offer}} \big) - FP(\tau) \cdot C_{\text{offer}}$$

The engineering objective is to find the global optimum:
$$\mathbf{\tau^* = \arg\max_{\tau \in [0, 1]} \mathcal{U}(\tau)}$$

#### Theoretical Bayes Optimal Cutoff
If predicted probabilities $\hat{p} = P(y = 1 \mid x)$ are perfectly calibrated, the expected utility of intervening on an individual customer with risk $\hat{p}$ is:
$$\mathbb{E}[\mathcal{U}_{\text{intervene}} \mid \hat{p}] = \hat{p} \big( p_{\text{save}} \cdot LTV - C_{\text{offer}} \big) + (1 - \hat{p}) (-C_{\text{offer}}) = \hat{p} \cdot p_{\text{save}} \cdot LTV - C_{\text{offer}}$$

The expected utility of not intervening (the baseline) is zero by construction:
$$\mathbb{E}[\mathcal{U}_{\text{no\_action}} \mid \hat{p}] = \hat{p} \cdot U_{FN} + (1 - \hat{p}) \cdot U_{TN} = 0$$

We should intervene if and only if $\mathbb{E}[\mathcal{U}_{\text{intervene}}] \ge \mathbb{E}[\mathcal{U}_{\text{no\_action}}]$:
$$\hat{p} \cdot p_{\text{save}} \cdot LTV - C_{\text{offer}} \ge 0$$
$$\hat{p} \cdot p_{\text{save}} \cdot LTV \ge C_{\text{offer}}$$

$$\mathbf{\tau^*_{\text{theoretical}} = \frac{C_{\text{offer}}}{p_{\text{save}} \cdot LTV}}$$

*Numerical Example*:
If $LTV = \$10{,}000$, $C_{\text{offer}} = \$500$, and $p_{\text{save}} = 0.40$:
$$\tau^*_{\text{theoretical}} = \frac{\$500}{0.40 \times \$10{,}000} = \frac{500}{4{,}000} = \mathbf{0.125} \quad (\mathbf{12.5\%})$$

Because a successful save is worth $0.40 \times \$10{,}000 = \$4{,}000$ in expectation while an intervention costs only $\$500$, the business should intervene whenever a customer's calibrated churn probability exceeds **$12.5\%$**. Operating at the naive $\tau = 0.50$ threshold would skip every account between $12.5\%$ and $50\%$ risk, each of which has a positive expected return.

---

### 2.3 Probability Calibration: Platt Scaling vs. Isotonic Regression

Because threshold optimization depends entirely on authentic probabilities, uncalibrated models destroy utility.

**Step 1: Choose calibration for small samples**

```mermaid
flowchart TD
    Score["Raw margin z in (-inf, +inf)\nor skewed sigmoid"] --> Platt["Small N (<5k)\nPlatt: P(y=1|s)=1/(1+exp(A*s+B))"]
```

**Step 2: Use isotonic regression for larger samples**

```mermaid
flowchart TD
    Score["Raw model score"] --> Isotonic["Large N (>10k)\nMin sum (y_i-m(s_i))^2\nm non-decreasing"]
```

**Step 3: Both methods produce calibrated posteriors**

```mermaid
flowchart TD
    Platt["Platt scaling"] --> Calib["Calibrated posterior probabilities"]
    Isotonic["Isotonic regression"] --> Calib
```

#### Brier Score Metric
Model probability calibration is audited using the **Brier Score**:
$$\text{BS} = \frac{1}{N} \sum_{i=1}^N (\hat{p}_i - y_i)^2$$
A lower Brier score represents superior probability accuracy ($0.0$ is perfect deterministic calibration).

---

### 2.4 Actionable vs. Immutable SHAP Attribution

Not all features can be modified by customer success teams. In production governance, feature space $\mathcal{X}$ is partitioned into two orthogonal subspaces:
$$\mathcal{X} = \mathcal{X}_{\text{actionable}} \cup \mathcal{X}_{\text{immutable}}$$

1. **Immutable Features ($\mathcal{X}_{\text{immutable}}$)**: Structural customer characteristics that cannot be influenced by operational intervention:
   - `tenure_months`, `company_headcount`, `contract_industry`, `geographic_region`.
2. **Actionable Features ($\mathcal{X}_{\text{actionable}}$)**: Operational interactions that company teams can actively remediate:
   - `open_unresolved_support_tickets`, `login_frequency_drop_30d`, `feature_adoption_breadth`, `invoice_dispute_count`, `admin_portal_sessions`.

For any at-risk customer ($f(x) \ge \tau^*$), the explanation engine isolates the top actionable drivers $\phi_j(x)$ where $j \in \mathcal{X}_{\text{actionable}}$ and $\phi_j > 0$. The CRM system then maps these drivers directly to operational playbooks.

---

## 3. Production Implementation from Scratch

The following comprehensive, fully runnable Python script executes the end-to-end production Capstone pipeline. It needs `scikit-learn >= 1.6` (for `FrozenEstimator`), `xgboost`, `optuna` and `shap`; the output below is from one run with scikit-learn 1.10.0, xgboost 3.5.0, optuna 5.1.0, shap 0.54.1, numpy 2.6.0 and pandas 3.1.2 (about 26 seconds on a laptop CPU).

1. Synthesizes a B2B enterprise subscription dataset ($N = 6{,}000$, $14\%$ churn rate) with class imbalance.
2. Splits it into **four disjoint partitions**, each with exactly one job:

| Partition | Rows | Used for | Never used for |
| :--- | ---: | :--- | :--- |
| Train | 3,000 | Fitting the preprocessor and the trees; the 5-fold CV inside Optuna runs on these rows only | Choosing the threshold, calibration |
| Validation | 900 | Early stopping (how many trees), then the dollar-utility threshold | Calibration, final reporting |
| Calibration | 900 | Fitting the Platt calibrator | Everything else |
| Test | 1,200 | One evaluation at the very end, with the model, calibrator and threshold already frozen | Any decision |

3. Puts the `ColumnTransformer` **inside** a `Pipeline`, so every cross-validation fold refits the scaler and the encoder on that fold's training rows only (fitting them once on all training rows and then cross-validating leaks the validation rows' statistics into every fold).
4. Runs an Optuna Bayesian search with 5-fold stratified CV on the train partition. The number of trees is a tuned hyperparameter, so no fold's validation rows decide when to stop.
5. Fits the final model on train with early stopping watched on the validation partition, then fits a Platt calibrator (`CalibratedClassifierCV` around a `FrozenEstimator`) on the calibration partition.
6. Picks the dollar-utility threshold $\tau^*$ on the validation partition using calibrated probabilities, then scores the test partition once.
7. Computes TreeSHAP attributions and exports a machine-readable JSON Retention Action Card.

```python
"""
CAPSTONE PIPELINE: End-to-End Enterprise Customer Churn Prediction Engine.
Four disjoint partitions (train / validation / calibration / final test), preprocessing
fitted inside every cross-validation fold, Optuna Bayesian optimization, early stopping and the
dollar-utility threshold chosen on validation only, Platt calibration on its own partition,
the final test set touched once, and an actionable TreeSHAP export.
Needs scikit-learn >= 1.6 (FrozenEstimator).
"""

import json
import numpy as np
import pandas as pd
from sklearn.base import clone
from sklearn.calibration import CalibratedClassifierCV
from sklearn.compose import ColumnTransformer
from sklearn.frozen import FrozenEstimator
from sklearn.metrics import average_precision_score, brier_score_loss, roc_auc_score
from sklearn.model_selection import StratifiedKFold, cross_val_score, train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler
import xgboost as xgb
import optuna
import shap

# Suppress Optuna logging in production
optuna.logging.set_verbosity(optuna.logging.WARNING)


# =====================================================================
# 1. Enterprise Synthetic Data Generation
# =====================================================================
def generate_enterprise_churn_dataset(
    n_samples: int = 6000,
    churn_rate: float = 0.14,
    random_state: int = 42,
) -> tuple:
    """
    Generates a realistic enterprise SaaS subscription dataset with
    continuous behavioral telemetry and categorical account metadata.
    """
    rng = np.random.default_rng(random_state)
    n_churn = int(n_samples * churn_rate)
    n_stay = n_samples - n_churn

    # Feature 0: Contract Inception Tenure (Months) - Immutable
    tenure_stay = rng.gamma(shape=3.0, scale=8.0, size=n_stay) + 1.0
    tenure_churn = rng.gamma(shape=1.5, scale=6.0, size=n_churn) + 1.0

    # Feature 1: 30-Day Login Velocity (% change vs prior quarter) - Actionable
    login_stay = rng.normal(loc=+5.0, scale=12.0, size=n_stay)
    login_churn = rng.normal(loc=-35.0, scale=18.0, size=n_churn)

    # Feature 2: Unresolved Critical Support Tickets - Actionable
    tickets_stay = rng.poisson(lam=0.8, size=n_stay)
    tickets_churn = rng.poisson(lam=4.2, size=n_churn)

    # Feature 3: Monthly Net Contract Value ($k ARR) - Immutable
    arr_stay = rng.lognormal(mean=2.8, sigma=0.5, size=n_stay)
    arr_churn = rng.lognormal(mean=2.9, sigma=0.6, size=n_churn)

    # Feature 4: Core Feature Adoption Breadth (0 to 100 score) - Actionable
    adoption_stay = np.clip(rng.beta(a=6, b=2, size=n_stay) * 100.0, 0, 100)
    adoption_churn = np.clip(rng.beta(a=2, b=4, size=n_churn) * 100.0, 0, 100)

    # Categorical Feature 5: Subscription Billing Plan
    plans = ["annual_enterprise", "multi_year_custom", "monthly_flex"]
    plan_stay = rng.choice(plans, size=n_stay, p=[0.55, 0.35, 0.10])
    plan_churn = rng.choice(plans, size=n_churn, p=[0.20, 0.10, 0.70])

    # Categorical Feature 6: Customer Industry Vertical
    industries = ["fintech", "healthcare", "ecommerce", "manufacturing"]
    ind_stay = rng.choice(industries, size=n_stay, p=[0.3, 0.3, 0.2, 0.2])
    ind_churn = rng.choice(industries, size=n_churn, p=[0.2, 0.2, 0.4, 0.2])

    # Assemble Arrays
    X_num = np.vstack([
        np.column_stack([tenure_stay, login_stay, tickets_stay, arr_stay, adoption_stay]),
        np.column_stack([tenure_churn, login_churn, tickets_churn, arr_churn, adoption_churn]),
    ])
    X_cat = np.vstack([
        np.column_stack([plan_stay, ind_stay]),
        np.column_stack([plan_churn, ind_churn]),
    ])
    y = np.array([0] * n_stay + [1] * n_churn, dtype=int)

    # Shuffle
    perm = rng.permutation(n_samples)
    X_num, X_cat, y = X_num[perm], X_cat[perm], y[perm]

    df = pd.DataFrame({
        "tenure_months": X_num[:, 0],
        "login_velocity_30d": X_num[:, 1],
        "unresolved_support_tickets": X_num[:, 2],
        "monthly_arr_k": X_num[:, 3],
        "feature_adoption_score": X_num[:, 4],
        "billing_plan": X_cat[:, 0],
        "industry_vertical": X_cat[:, 1],
    })
    return df, y


# =====================================================================
# 2. Helpers: the dollar-utility curve
# =====================================================================
LTV = 10000.0         # $10,000 Customer Lifetime Value
COST_OFFER = 400.0    # $400 Specialized Retention Intervention Cost
SAVE_RATE = 0.40      # 40% probability of successfully saving an at-risk customer

U_TP = (SAVE_RATE * LTV) - COST_OFFER   # Payoff for detecting churner and intervening: $3,600
U_FP = -COST_OFFER                      # Penalty for intervening on healthy account: -$400
U_FN = 0.0                              # Missed churner: the LTV loss is already in the do-nothing baseline
U_TN = 0.0                              # Payoff for leaving healthy account alone: $0
# All four payoffs are measured against ONE baseline (contact nobody), so utility is the money the
# campaign adds. Theory for calibrated probabilities: contact iff p * SAVE_RATE * LTV >= COST_OFFER,
# i.e. tau* = COST_OFFER / (SAVE_RATE * LTV) = 400 / 4,000 = 0.10.


def net_utility(y_true: np.ndarray, probs: np.ndarray, tau: float) -> float:
    preds = probs >= tau
    tp = np.sum((y_true == 1) & preds)
    fp = np.sum((y_true == 0) & preds)
    fn = np.sum((y_true == 1) & ~preds)
    tn = np.sum((y_true == 0) & ~preds)
    return float(tp * U_TP + fp * U_FP + fn * U_FN + tn * U_TN)


# =====================================================================
# 3. Main Production Pipeline Execution
# =====================================================================
if __name__ == "__main__":
    print("=" * 80)
    print("CAPSTONE PIPELINE: ENTERPRISE CHURN PREDICTION & RETENTION ENGINE")
    print("=" * 80)

    # 1. Ingest Data
    df_raw, y_raw = generate_enterprise_churn_dataset(n_samples=6000, churn_rate=0.14, random_state=42)
    n_churn = int(np.sum(y_raw))
    print(f"Data Ingested: {len(y_raw)} Total Enterprise Accounts")
    print(f"Distribution:  {len(y_raw) - n_churn} Active/Retained (86.0%), {n_churn} Churned Accounts (14.0%)")

    # 2. Four disjoint partitions. Each one has exactly one job.
    #    train        -> fit preprocessing + trees (and the CV inside Optuna)
    #    validation   -> early stopping and the dollar-utility threshold
    #    calibration  -> fit the Platt calibrator (nothing else touches it)
    #    test         -> evaluated ONCE at the very end
    X_dev_df, X_test_df, y_dev, y_test = train_test_split(
        df_raw, y_raw, test_size=0.20, stratify=y_raw, random_state=42
    )
    X_train_df, X_hold_df, y_train, y_hold = train_test_split(
        X_dev_df, y_dev, test_size=0.375, stratify=y_dev, random_state=42
    )
    X_val_df, X_cal_df, y_val, y_cal = train_test_split(
        X_hold_df, y_hold, test_size=0.50, stratify=y_hold, random_state=42
    )
    print(f"Partitions:    train={len(y_train)}  validation={len(y_val)}  "
          f"calibration={len(y_cal)}  test={len(y_test)}")

    num_cols = ["tenure_months", "login_velocity_30d", "unresolved_support_tickets", "monthly_arr_k", "feature_adoption_score"]
    cat_cols = ["billing_plan", "industry_vertical"]

    # 3. Preprocessing is a pipeline step, so every CV fold refits it on that fold's training rows
    def make_preprocessor() -> ColumnTransformer:
        return ColumnTransformer(
            transformers=[
                ("num", StandardScaler(), num_cols),
                ("cat", OneHotEncoder(drop="first", sparse_output=False), cat_cols),
            ]
        )

    # 4. Optuna Bayesian search. Cross-validation runs on the TRAIN partition only.
    #    The number of trees is a tuned hyperparameter here (no early stopping inside the CV,
    #    so no fold's validation rows are used to decide when to stop).
    print("\nExecuting Optuna Bayesian Optimization (30 Trials, 5-Fold Stratified CV on train only)...")

    def objective(trial):
        model = Pipeline([
            ("prep", make_preprocessor()),
            ("xgb", xgb.XGBClassifier(
                verbosity=0,
                objective="binary:logistic",
                tree_method="hist",
                random_state=42,
                n_estimators=trial.suggest_int("n_estimators", 50, 400),
                learning_rate=trial.suggest_float("learning_rate", 0.01, 0.20, log=True),
                max_depth=trial.suggest_int("max_depth", 3, 7),
                min_child_weight=trial.suggest_float("min_child_weight", 1.0, 30.0, log=True),
                subsample=trial.suggest_float("subsample", 0.6, 1.0),
                colsample_bytree=trial.suggest_float("colsample_bytree", 0.5, 1.0),
                reg_alpha=trial.suggest_float("reg_alpha", 1e-4, 5.0, log=True),
                reg_lambda=trial.suggest_float("reg_lambda", 1e-2, 20.0, log=True),
            )),
        ])
        skf = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)
        scores = cross_val_score(model, X_train_df, y_train, cv=skf, scoring="neg_brier_score")
        return float(-np.mean(scores))   # mean Brier score across folds (lower is better)

    study = optuna.create_study(direction="minimize", sampler=optuna.samplers.TPESampler(seed=42))
    study.optimize(objective, n_trials=30)
    print(f"Bayesian Optimization Complete! Best CV Brier Score: {study.best_value:.4f}")

    # 5. Fit the final model on TRAIN; early stopping watches VALIDATION (never the test set)
    best_params = study.best_params.copy()
    best_params.pop("n_estimators")        # the tree count now comes from early stopping
    preprocessor = make_preprocessor().fit(X_train_df)
    booster = xgb.XGBClassifier(
        verbosity=0,
        objective="binary:logistic",
        eval_metric="logloss",
        tree_method="hist",
        random_state=42,
        n_estimators=600,
        early_stopping_rounds=30,
        **best_params,
    )
    booster.fit(
        preprocessor.transform(X_train_df), y_train,
        eval_set=[(preprocessor.transform(X_val_df), y_val)],
        verbose=False,
    )
    raw_model = Pipeline([("prep", preprocessor), ("xgb", booster)])
    print(f"Early stopping on validation kept {booster.best_iteration + 1} trees")

    # 6. Platt calibration on its OWN partition. FrozenEstimator keeps the fitted model unchanged.
    calibrated = CalibratedClassifierCV(FrozenEstimator(raw_model), method="sigmoid")
    calibrated.fit(X_cal_df, y_cal)

    val_raw = raw_model.predict_proba(X_val_df)[:, 1]
    val_cal = calibrated.predict_proba(X_val_df)[:, 1]
    print("\nValidation Brier score (the test set has not been touched yet):")
    print(f"  Raw XGBoost:        {brier_score_loss(y_val, val_raw):.4f}")
    print(f"  Platt-calibrated:   {brier_score_loss(y_val, val_cal):.4f}")

    # 7. Choose the dollar-utility threshold on VALIDATION, using the calibrated probabilities
    thresholds = np.linspace(0.01, 0.99, 300)
    val_utilities = [net_utility(y_val, val_cal, t) for t in thresholds]
    opt_tau = float(thresholds[int(np.argmax(val_utilities))])
    print(f"Threshold chosen on validation: tau* = {opt_tau:.3f}  "
          f"(theory for perfectly calibrated p: {COST_OFFER / (SAVE_RATE * LTV):.3f})")

    # 8. THE ONLY TOUCH OF THE TEST SET: fixed model, fixed calibrator, fixed threshold
    test_raw = raw_model.predict_proba(X_test_df)[:, 1]
    test_cal = calibrated.predict_proba(X_test_df)[:, 1]

    print("\nHeld-Out Test Evaluation (single pass):")
    print(f"  ROC-AUC Score:             {roc_auc_score(y_test, test_cal):.4f}")
    print(f"  PR-AUC Score:              {average_precision_score(y_test, test_cal):.4f}")
    print(f"  Brier, raw probabilities:  {brier_score_loss(y_test, test_raw):.4f}")
    print(f"  Brier, calibrated:         {brier_score_loss(y_test, test_cal):.4f}")

    naive_utility = net_utility(y_test, test_cal, 0.50)
    max_utility = net_utility(y_test, test_cal, opt_tau)
    print("\n" + "=" * 80)
    print("FINANCIAL UTILITY (test set, threshold fixed on validation)")
    print(f"Financial Constants: LTV = ${LTV:,.0f} | Offer Cost = ${COST_OFFER:,.0f} | Save Efficacy = {SAVE_RATE*100:.0f}%")
    print(f"Naive Cutoff (tau = 0.50) Realized Portfolio Value:   USD {naive_utility:>10,.0f}")
    print(f"Chosen Cutoff (tau* = {opt_tau:.3f}) Realized Portfolio Value: USD {max_utility:>10,.0f}")
    print(f"Difference:                                           USD {max_utility - naive_utility:>10,.0f}")
    print("=" * 80)

    # 9. Actionable TreeSHAP Interpretability & CRM Reason Code Export
    print("\nComputing TreeSHAP Explanations for At-Risk Enterprise Accounts...")
    cat_feature_names = list(preprocessor.named_transformers_["cat"].get_feature_names_out(cat_cols))
    all_feature_names = num_cols + cat_feature_names
    explainer = shap.TreeExplainer(booster)
    shap_values = explainer.shap_values(preprocessor.transform(X_test_df))

    # An account the model flags at tau* and that really churned (for the demonstration card)
    flagged_indices = np.where((test_cal >= opt_tau) & (y_test == 1))[0]
    audit_account_idx = flagged_indices[0]

    account_shap = shap_values[audit_account_idx]
    account_prob = test_cal[audit_account_idx]

    actionable_features = {
        "login_velocity_30d": "Significant drop in weekly user logins detected",
        "unresolved_support_tickets": "Unresolved customer support ticket backlog is high",
        "feature_adoption_score": "Core product workflow utilization is lagging",
    }

    # Top actionable churn drivers (positive SHAP values push the margin upward)
    top_actionable_drivers = []
    for f_idx in np.argsort(account_shap)[::-1]:
        fname = all_feature_names[f_idx]
        if fname in actionable_features and account_shap[f_idx] > 0:
            top_actionable_drivers.append({
                "feature": fname,
                "observed_value": round(float(X_test_df.iloc[audit_account_idx][fname]), 2),
                "shap_attribution": round(float(account_shap[f_idx]), 4),
                "recommended_action": actionable_features[fname],
            })

    crm_action_card = {
        "account_id": f"ACC-ENT-{audit_account_idx:05d}",
        "calibrated_churn_probability": round(float(account_prob), 4),
        "decision_action": "TRIGGER_PROACTIVE_RETENTION_INTERVENTION",
        "contract_arr_usd": round(float(X_test_df.iloc[audit_account_idx]["monthly_arr_k"] * 1000.0), 2),
        "primary_actionable_drivers": top_actionable_drivers,
        "compliance_audit": {
            "baseline_population_margin": round(float(np.ravel(explainer.expected_value)[0]), 4),
            "account_shap_margin_sum": round(float(np.sum(account_shap)), 4),
        },
    }

    print("\n" + "=" * 80)
    print("PRODUCTION CRM RETENTION ACTION CARD (JSON WEBHOOK PAYLOAD)")
    print("=" * 80)
    print(json.dumps(crm_action_card, indent=2))
```

### Execution Output & Verification

```text
# Output:
================================================================================
CAPSTONE PIPELINE: ENTERPRISE CHURN PREDICTION & RETENTION ENGINE
================================================================================
Data Ingested: 6000 Total Enterprise Accounts
Distribution:  5160 Active/Retained (86.0%), 840 Churned Accounts (14.0%)
Partitions:    train=3000  validation=900  calibration=900  test=1200

Executing Optuna Bayesian Optimization (30 Trials, 5-Fold Stratified CV on train only)...
Bayesian Optimization Complete! Best CV Brier Score: 0.0063
Early stopping on validation kept 465 trees

Validation Brier score (the test set has not been touched yet):
  Raw XGBoost:        0.0065
  Platt-calibrated:   0.0063
Threshold chosen on validation: tau* = 0.246  (theory for perfectly calibrated p: 0.100)

Held-Out Test Evaluation (single pass):
  ROC-AUC Score:             0.9993
  PR-AUC Score:              0.9962
  Brier, raw probabilities:  0.0046
  Brier, calibrated:         0.0052

================================================================================
FINANCIAL UTILITY (test set, threshold fixed on validation)
Financial Constants: LTV = $10,000 | Offer Cost = $400 | Save Efficacy = 40%
Naive Cutoff (tau = 0.50) Realized Portfolio Value:   USD    592,400
Chosen Cutoff (tau* = 0.246) Realized Portfolio Value: USD    590,000
Difference:                                           USD     -2,400
================================================================================

Computing TreeSHAP Explanations for At-Risk Enterprise Accounts...

================================================================================
PRODUCTION CRM RETENTION ACTION CARD (JSON WEBHOOK PAYLOAD)
================================================================================
{
  "account_id": "ACC-ENT-00000",
  "calibrated_churn_probability": 0.9896,
  "decision_action": "TRIGGER_PROACTIVE_RETENTION_INTERVENTION",
  "contract_arr_usd": 6895.72,
  "primary_actionable_drivers": [
    {
      "feature": "login_velocity_30d",
      "observed_value": -41.58,
      "shap_attribution": 4.7066,
      "recommended_action": "Significant drop in weekly user logins detected"
    },
    {
      "feature": "feature_adoption_score",
      "observed_value": 43.47,
      "shap_attribution": 1.7799,
      "recommended_action": "Core product workflow utilization is lagging"
    },
    {
      "feature": "unresolved_support_tickets",
      "observed_value": 3.0,
      "shap_attribution": 0.9865,
      "recommended_action": "Unresolved customer support ticket backlog is high"
    }
  ],
  "compliance_audit": {
    "baseline_population_margin": -1.8208,
    "account_shap_margin_sum": 6.4681
  }
}
```

**Reading this run honestly.** Two things in the output are worth a second look, and neither is a bug:

- **Calibration did not help on the test set here.** The calibrated Brier score is slightly better on validation ($0.0063$ vs $0.0065$) and slightly worse on test ($0.0052$ vs $0.0046$). The synthetic classes barely overlap (test ROC-AUC $0.9993$), so the raw scores are already close to $0$ or $1$ and a sigmoid fitted on 900 rows has little to correct. The point of the step is the procedure: it is a separate partition, it is checked on data it never saw, and you keep it only when it earns its place.
- **The tuned threshold did not beat $0.50$ on the test set** ($\$590{,}000$ vs $\$592{,}400$; the dollar figures are the money the campaign adds compared with contacting nobody). The validation maximum landed at $\tau^* = 0.246$, not at the theoretical $0.100$ the formula gives for perfectly calibrated probabilities. With nearly separable classes the utility curve is almost flat between a low threshold and $0.9$, so the validation maximum is one point on a plateau and the difference is a handful of accounts. A threshold choice is meant to matter when the score distributions overlap; this dataset cannot show that, and the run does not claim it.

The data is deliberately easy. If you want to watch calibration and the threshold do real work, make the generator's classes overlap (for example, shrink the gap between the `login_velocity_30d` means of the two groups) and rerun.

---

## 4. Failure Modes, Edge Cases & Antipatterns

> [!pitfall]
> **Applying blanket discounts at $\tau = 0.5$ on uncalibrated probabilities or targeting "Sleeping Dogs."** Uncalibrated XGBoost scores distort expected dollar value, a $0.5$ cutoff ignores asymmetric LTV vs. discount costs, and offering retention discounts to accounts whose churn probability *increases* when contacted destroys margin.

### Antipattern 1: The "Sleeping Dogs" Trap in Retention Campaigns

In causal inference and retention economics, customers are partitioned into four distinct behavioral quadrants:
1. **Persuadables**: Customers who will churn if left alone, but will renew if targeted with a retention intervention. (The ONLY group that generates positive ROI).
2. **Sure Things**: Customers who will renew regardless of whether they receive an intervention. Sending discounts burns margin for zero incremental retention.
3. **Lost Causes**: Customers who will churn regardless of intervention (e.g., company went bankrupt). Spending retention dollars is a pure loss.
4. **Sleeping Dogs**: Customers who are inactive and would have quietly renewed due to auto-rebill, but an intervention email wakes them up, prompting them to cancel!

```
+-----------------------------------+-----------------------------------+
|  PERSUADABLES                     |  SURE THINGS                      |
|  - Churn without offer: YES       |  - Churn without offer: NO        |
|  - Churn with offer:    NO        |  - Churn with offer:    NO        |
|  -> ACTION: TARGET AGGRESSIVELY   |  -> ACTION: DO NOT INTERVENE      |
+-----------------------------------+-----------------------------------+
|  LOST CAUSES                      |  SLEEPING DOGS                    |
|  - Churn without offer: YES       |  - Churn without offer: NO        |
|  - Churn with offer:    YES       |  - Churn with offer:    YES       |
|  -> ACTION: DO NOT WASTE BUDGET   |  -> ACTION: DO NOT WAKE UP!       |
+-----------------------------------+-----------------------------------+
```

Standard supervised classification models $P(\text{churn} \mid x)$ indiscriminately group Persuadables, Lost Causes, and Sleeping Dogs together under the label $y = 1$. 

*Production Remediation*: Combine the churn prediction model with **Uplift Modeling** (Conditional Average Treatment Effect, CATE) to strictly isolate Persuadables.

---

### Antipattern 2: Temporal Inconsistency in Rolling Aggregations

```python
# DISASTROUS TEMPORAL LEAKAGE:
# Calculating user login drops over the entire dataset table
df['avg_daily_logins'] = df.groupby('user_id')['login_timestamp'].transform('count') / df['account_age_days']
# This averages logins across the FUTURE outcome window!
# In the test set, churned users had 0 logins in their final month, which depresses this average,
# giving the model an impossible lookahead feature!

# ROBUST POINT-IN-TIME FEATURE STORE:
# Filter records strictly by cutoff timestamp T_obs
def extract_point_in_time_logins(events_df, user_id, t_cutoff):
    window_start = t_cutoff - pd.Timedelta(days=60)
    valid_events = events_df[
        (events_df['user_id'] == user_id) & 
        (events_df['timestamp'] >= window_start) & 
        (events_df['timestamp'] < t_cutoff)  # Strict boundary
    ]
    return len(valid_events)
```

---

## 5. Senior Technical Interview Questions & Model Answers

### Question 1: Mathematical Derivation of the Financial Utility Threshold
**Interviewer Prompt**: *"In an enterprise churn model, explain why the default threshold $\tau = 0.50$ is commercially suboptimal. Derive the exact mathematical formula for the Bayes-optimal decision threshold $\tau^*$ as a function of Customer Lifetime Value ($LTV$), intervention cost ($C$), and intervention success rate ($p_{\text{save}}$)."*

<details>
<summary>Show Model Answer</summary>

**Model Answer**:
The default cutoff $\tau = 0.50$ is only optimal when the cost of a False Positive equals the cost of a False Negative ($C_{FP} = C_{FN}$) and the class distribution is symmetric. In enterprise SaaS, failing to detect an at-risk customer results in an unmitigated loss of customer lifetime value ($-LTV \approx -\$10{,}000$), while falsely intervening on a loyal account incurs only the marginal outreach cost ($-C \approx -\$400$).

To derive $\tau^*$, consider an account with calibrated churn probability $\hat{p} = P(y = 1 \mid x)$.
1. **Expected Utility of Intervening ($\mathcal{U}_{\text{action}}$)**:
   Measure everything against the do-nothing baseline, in which a churner leaves and takes $LTV$. If the customer is truly at-risk (probability $\hat{p}$), an intervention succeeds with probability $p_{\text{save}}$, which gains $LTV$ relative to that baseline, and costs $C$ either way. If the customer is healthy (probability $1 - \hat{p}$), we lose cost $C$:
   $$\mathbb{E}[\mathcal{U}_{\text{action}}] = \hat{p} \left[ p_{\text{save}}(LTV - C) + (1 - p_{\text{save}})(-C) \right] + (1 - \hat{p})(-C)$$
   $$\mathbb{E}[\mathcal{U}_{\text{action}}] = \hat{p} \cdot p_{\text{save}} \cdot LTV - C$$

2. **Expected Utility of No Intervention ($\mathcal{U}_{\text{no\_action}}$)**:
   If we do not intervene we are, by definition of the baseline, at zero: the churner's departure is already counted, and a healthy customer stays (payoff $\$0$). Do not subtract $\hat{p} \cdot LTV$ here and also credit the saved $LTV$ above: that would count the same $LTV$ twice.
   $$\mathbb{E}[\mathcal{U}_{\text{no\_action}}] = 0$$

3. **Bayes Optimal Decision Rule**:
   The business should intervene if and only if $\mathbb{E}[\mathcal{U}_{\text{action}}] \ge \mathbb{E}[\mathcal{U}_{\text{no\_action}}]$:
   $$\hat{p} \cdot p_{\text{save}} \cdot LTV - C \ge 0$$
   $$\mathbf{\tau^* = \frac{C}{p_{\text{save}} \cdot LTV}}$$

If $LTV = \$10{,}000$, $C = \$400$, and $p_{\text{save}} = 0.40$, then $\tau^* = \frac{400}{0.40 \times 10{,}000} = \mathbf{0.10} \quad (10\%)$. Operating at $\tau = 0.50$ leaves every account between $10\%$ and $50\%$ risk untouched even though each has a positive expected return.

</details>

---

### Question 2: Uplift Modeling vs. Standard Churn Classification
**Interviewer Prompt**: *"Why does predicting high churn probability $P(\text{churn} \mid x)$ fail to maximize retention campaign ROI? Formulate the Uplift Modeling objective and explain how it prevents targeting 'Sleeping Dogs'."*

<details>
<summary>Show Model Answer</summary>

**Model Answer**:
Standard churn classification models the conditional probability of churn in the absence of treatment:
$$P(\text{churn} \mid X, T = 0)$$
Targeting users with high $P(\text{churn} \mid X, T = 0)$ fails because:
1. **Lost Causes**: Users with $\hat{p} = 0.95$ whose companies are bankrupt cannot be saved regardless of discounts. Targeting them burns retention capital.
2. **Sleeping Dogs**: Users who are dormant but subscribed on auto-renew. Contacting them with a retention offer reminds them of an unused subscription, prompting immediate cancellation:
   $$P(\text{churn} \mid X, T = 1) > P(\text{churn} \mid X, T = 0)$$

**The Uplift Formulation**:
Retention ROI depends not on risk, but on the **Individual Treatment Effect (ITE)**, modeled as the **Conditional Average Treatment Effect (CATE)**:
$$\tau_{\text{uplift}}(x) = \mathbb{E}[Y \mid X = x, T = 0] - \mathbb{E}[Y \mid X = x, T = 1]$$
where $Y \in \{0, 1\}$ is the churn indicator and $T \in \{0, 1\}$ is the retention intervention.
- For **Persuadables**, $\tau_{\text{uplift}} > 0$ (treatment reduces churn probability).
- For **Sleeping Dogs**, $\tau_{\text{uplift}} < 0$ (treatment increases churn probability).

By training a **Two-Model (T-Learner)** or **Causal Forest** directly on the difference $\tau_{\text{uplift}}(x)$, the pipeline targets only users where $\tau_{\text{uplift}}(x) \cdot LTV > C_{\text{offer}}$, maximizing campaign ROI and shielding Sleeping Dogs from unwanted contact.

</details>

---

### Question 3: Point-in-Time Correctness in Feature Stores
**Interviewer Prompt**: *"Describe the architecture of a point-in-time feature store designed to prevent temporal lookahead bias in churn prediction pipelines."*

<details>
<summary>Show Model Answer</summary>

**Model Answer**:
Point-in-time correctness guarantees that feature values computed for training match the exact state of knowledge that existed at the historical prediction cutoff timestamp $T_{\text{split}}$.

```
Feature Registry (Entity: account_id)
        |
        v
Timestamped Raw Event Log (Immutable Append-Only Table)
[ event_id | account_id | event_name | event_timestamp | payload ]
        |
        v
AS-OF Join Engine (Point-in-Time Join)
SELECT 
    obs.account_id,
    obs.cutoff_timestamp,
    COUNT(e.event_id) FILTER (WHERE e.event_timestamp >= obs.cutoff_timestamp - INTERVAL '30 DAYS') as logins_30d
FROM observation_labels obs
ASOF JOIN event_log e
    ON obs.account_id = e.account_id 
    AND e.event_timestamp < obs.cutoff_timestamp  -- STRICT POINT-IN-TIME INEQUALITY
GROUP BY obs.account_id, obs.cutoff_timestamp;
```

**Architectural Requirements**:
1. **Append-Only Immutable Event Tables**: The feature store must never overwrite entity records via `UPDATE`. Every state change is recorded as a new timestamped event row.
2. **AS-OF Joins**: When joining feature metrics to historical training observations with labels at $T_i$, the join engine executes an `ASOF` query that matches only event rows where $\text{event\_time} < T_i$.
3. **Dual Execution Engine**:
   - Offline Mode (Training): Executes vectorized point-in-time ASOF joins across millions of historical events.
   - Online Mode (Real-Time Serving): Queries low-latency Redis/DynamoDB tables maintaining rolling 30-day sliding windows updated via streaming Kafka/Flink pipelines.

</details>

---

### Question 4: Actionable vs. Immutable SHAP Governance in Automated Workflows
**Interviewer Prompt**: *"You are deploying an automated retention CRM webhook. How do you design an attribution parser that extracts actionable business interventions from TreeSHAP values while filtering out immutable features?"*

<details>
<summary>Show Model Answer</summary>

**Model Answer**:
Directly exposing raw SHAP values to Customer Success Managers creates operational paralysis (e.g., seeing that `tenure = 2 months` has a high SHAP value provides zero recourse). 

**The Production Governance Architecture**:
1. **Feature Metadata Schema Registry**:
   Every feature in the model registry is tagged with metadata:
   ```json
   {
     "feature_name": "unresolved_support_tickets",
     "actionable": true,
     "owner_team": "support_engineering",
     "playbook_id": "PB-SEV2-ESCALATION",
     "direction_bad": "positive"
   }
   ```
2. **Attribution Filtering & Normalization**:
   When an account is flagged ($\hat{p} \ge \tau^*$):
   - Extract the local TreeSHAP vector $\phi_i \in \mathbb{R}^M$.
   - Filter features where `metadata.actionable == true` and $\phi_{ij} > 0$ (features worsening churn risk).
   - Rank actionable features by descending $\phi_{ij}$.
3. **Automated Playbook Dispatcher**:
   The top 2 actionable drivers are mapped to predefined business webhooks:
   - If `unresolved_support_tickets` ranks #1: Post an urgent ticket to the VP of Engineering's Slack channel with an SLA escalation.
   - If `login_velocity_30d` drop ranks #1: Trigger an automated calendar invite from the designated CSM for an executive workflow review.
   - If only immutable features are elevated: Route account to finance for renewal risk monitoring without disturbing the customer.

</details>

---

> [!cheatsheet] Capstone: Churn Prediction with XGBoost & SHAP — Master Cheat Sheet
> ### 1. Leak-Free Temporal & Calibration Architecture
> - **Point-in-Time Cutoff:** Compute features strictly from $[t_{\text{obs}} - W, t_{\text{obs}}]$; observe churn label in $(t_{\text{obs}}, t_{\text{obs}} + H]$.
> - **Calibration:** Fit Platt Scaling (`sigmoid`) or Isotonic Regression on a held-out calibration fold (never the training fold); verify with Brier Score & ECE.
>
> ### 2. Asymmetric Dollar Utility Optimization
> - **Expected Value Thresholding:** Intervene iff $\hat{p}_i \cdot (\text{SaveRate} \cdot \text{LTV}_i) > C_{\text{intervention}}$ (accounting for false-positive discount waste).
> - **Sleeping Dogs:** Avoid intervening on segments where treatment uplift $\tau_{\text{uplift}}(x) < 0$.
>
> ### 3. Production Churn Deployment Checklist
> - [ ] Audit every feature for post-intent temporal leakage (e.g., cancellation tickets, billing-pause flags)
> - [ ] Calibrate probabilities before computing expected dollar value or ranking accounts
> - [ ] Optimize $\tau^*$ directly on the business dollar-utility curve rather than F1 or $0.5$
> - [ ] Separate mutable SHAP drivers (login drop, feature adoption) from immutable ones in CRM alerts

---

### Try It Live (Browser Python)

Evaluate a churn model's calibration (Brier score), Precision@K, and net retention profit under asymmetric intervention costs to pick an optimal action threshold:

```python
# (predicted_churn_prob, actual_churn_y)
preds = [
    (0.88, 1), (0.81, 1), (0.74, 0), (0.68, 1), (0.55, 1),
    (0.49, 0), (0.35, 1), (0.28, 0), (0.15, 0), (0.08, 0),
]

brier = sum((p - y) ** 2 for p, y in preds) / len(preds)
print(f"Brier Score (lower is better): {brier:.4f}")

# Business economics: saving a true churner nets +$200; outreach costs -$25
save_value, contact_cost = 200.0, 25.0
print("\nThreshold | Targeted | Precision | Recall | Net Profit ($)")
print("----------+----------+-----------+--------+---------------")
total_pos = sum(y for _, y in preds)
for thr in [0.30, 0.50, 0.65, 0.75]:
    sel = [(p, y) for p, y in preds if p >= thr]
    tp = sum(y for _, y in sel)
    prec = tp / len(sel) if sel else 0.0
    rec = tp / total_pos if total_pos else 0.0
    profit = tp * save_value - len(sel) * contact_cost
    print(f"{thr:>9.2f} | {len(sel):>8} | {prec:>9.2f} | {rec:>6.2f} | {profit:>14.2f}")
```

---

## Interview questions

> [!interview]
> **Why must you calibrate XGBoost probabilities before using an asymmetric dollar-utility threshold for churn retention?**  
> Regularized GBDTs with shrinkage and `scale_pos_weight` often output uncalibrated probabilities whose ranking (ROC-AUC) is strong but whose absolute values $\hat{p}$ do not match true empirical frequencies. Because dollar-utility thresholding compares $\hat{p} \cdot \text{SaveRate} \cdot \text{LTV}$ directly against intervention cost $C$, miscalibrated probabilities misallocate retention spend.

> [!interview]
> **How do you detect and prevent temporal leakage in a subscription churn feature pipeline?**  
> Enforce a strict observation timestamp $t_{\text{obs}}$: all aggregations (login velocity, support tickets, usage drops) must be computed strictly prior to $t_{\text{obs}}$, with a buffer gap before the churn label window $(t_{\text{obs}}, t_{\text{obs}} + H]$. Any feature with near-perfect univariate AUC or suspiciously dominant SHAP importance (like `cancel_page_views`) should be audited as potential post-intent leakage.

> [!interview]
> **What is the "Sleeping Dogs" trap in churn retention, and how does it differ from high-risk churn prediction?**  
> A high churn probability $\hat{p}$ only measures baseline risk, not treatment effect. "Sleeping Dogs" are customers who would silently renew if left alone, but reminding them of their subscription or offering a discount triggers cancellation (negative uplift). Separating high-risk prediction from uplift/causal modeling prevents self-inflicted churn.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Capstone Churn Prediction Quiz](/practice/quiz/ml-dt-capstone-churn-xgboost/).

<details>
<summary><strong>1. Why did the $2.4M retention budget burn happen when using cancellation support tickets as a feature?</strong></summary>

That is **temporal/target leakage**: the ticket was created *after* the customer had already decided to churn, giving illusory offline AUC while providing zero proactive intervention lead-time in production.
</details>

<details>
<summary><strong>2. Why is a default probability threshold of $\tau = 0.5$ almost always suboptimal for enterprise churn?</strong></summary>

Because the cost of a false negative (losing a high-LTV customer) and the cost of a false positive (giving an unnecessary retention discount) are asymmetric; the optimal $\tau^*$ maximizes expected net dollar utility.
</details>

<details>
<summary><strong>3. When should you use Platt Scaling vs. Isotonic Regression to calibrate XGBoost probabilities?</strong></summary>

Use **Platt Scaling** (parametric logistic regression on logits) when calibration data is smaller or distortion is sigmoidal; use **Isotonic Regression** (non-parametric monotonic step function) when you have plenty of calibration samples ($>1{,}000+$) and non-sigmoidal distortion.
</details>

<details>
<summary><strong>4. Why must probability calibration be fit on a separate held-out or out-of-fold calibration set rather than the XGBoost training set?</strong></summary>

Training-set predictions from XGBoost are overly confident (closer to $0$ and $1$) due to fitting the training labels; fitting a calibrator on them fails to correct out-of-sample miscalibration.
</details>

<details>
<summary><strong>5. Why should CRM alerts separate mutable SHAP drivers from immutable attributes (like `account_tenure` or `company_size`)?</strong></summary>

Customer Success Managers can act on mutable behavioral drivers (e.g., `login_velocity_30d` drop triggering an onboarding check-in), whereas immutable attributes offer no actionable intervention.
</details>

<details>
<summary><strong>6. What is a "Sleeping Dog" in a retention campaign?</strong></summary>

A customer whose churn probability actually *increases* when contacted with a retention offer or reminder, resulting in negative treatment uplift.
</details>

## Summary

- **Leakage-Free Tabular Pipeline:** Temporal train/validation/test splits, out-of-fold target encoding, and point-in-time feature joins prevent optimistic offline metrics from collapsing in production.
- **Cost-Sensitive & Calibrated Decisions:** Under class imbalance, pair PR-AUC and Brier/log-loss calibration with business-driven probability thresholds rather than an arbitrary $0.50$ cutoff.
- **Regularized GBDT + Optuna:** Combining XGBoost's second-order $L_1/L_2$ regularization, early stopping, and Optuna search delivers strong tabular generalization.
- **Actionable Explainability & Monitoring:** TreeSHAP surfaces per-customer churn drivers for retention teams, while PSI feature drift, calibration decay, and p99 latency checks protect live SLAs.
- **Track Complete:** Return to the [Decision Trees & Gradient Boosting Overview](../README.md) or continue to the [Curriculum Overview](../../README.md).

---

---

[$\leftarrow$ Previous Module](../09-model-interpretability-shap-and-partial-dependence/README.md) | [Track Overview](../README.md) | [Curriculum Overview](../../README.md)
