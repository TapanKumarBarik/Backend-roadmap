# Machine Learning Practice Arena & Active Recall Workbook

Welcome to the **Machine Learning Practice Arena**. Mastery of machine learning requires balancing two distinct skill sets: mathematical derivation fluency on the whiteboard, and vectorized numeric implementation speed in code.

> [!TIP]
> **The Active Recall Protocol:** Do not merely read proofs or copy scikit-learn boilerplate. Grab a blank notepad or digital whiteboard, derive each closed-form solution from first principles without looking at notes, and then implement the algorithm in pure NumPy.

---

## 🎯 Flagship Practice Center Links

Test yourself in the interactive browser runners:

| Practice Category | Resource | Format & Scope |
| :--- | :--- | :--- |
| **Technical Interview** | [Machine Learning & Math Interview Set](/practice/interview/machine-learning-interview) | 12 Senior Q&As on Bias-Variance, Normal Eq, Adam, SVMs, Leakage |
| **Coding Kata** | [Batch Cosine Similarity](/practice/code/vectorized-cosine-similarity) | $O(M \times N)$ Vectorized metric computation with epsilon stability |
| **Interactive Quiz** | [NumPy Arrays & Broadcasting](/practice/quiz/numpy-arrays-and-broadcasting/) | Stride manipulation, axis reduction, view vs copy rules |
| **Interactive Quiz** | [Pandas Wrangling & EDA](/practice/quiz/pandas-wrangling-and-eda/) | GroupBy split-apply-combine, missingness, leak-free transforms |
| **Interactive Quiz** | [Linear Models & Regularization](/practice/quiz/linear-models-and-regularization/) | Ridge vs Lasso geometry, odds ratios, SVM max-margin |
| **Interactive Quiz** | [ML Splitting & Evaluation Metrics](/practice/quiz/ml-splitting-and-evaluation-metrics/) | PR-AUC vs ROC-AUC, StratifiedKFold, F-beta calibration |

---

## 📝 Whiteboard Mathematical Derivation Drills

Before an ML systems interview, ensure you can reproduce these derivations on a whiteboard in under 10 minutes each:

```mermaid
flowchart TD
    Derivations["Whiteboard Derivation Drills"] --> D1["1. OLS Normal Equation"]
    Derivations --> D2["2. Logistic Regression Gradient"]
    Derivations --> D3["3. Adam Bias Correction"]
    Derivations --> D4["4. Softmax Cross-Entropy VJP"]

    D1 -->|"Set grad to 0"| D1R["w = (X^T X)^(-1) X^T y"]
    D2 -->|"Chain Rule on Log-Loss"| D2R["grad = X^T (sigma(Xw) - y)"]
    D3 -->|"Sum of geometric series"| D3R["m_hat = m_t / (1 - beta_1^t)"]
    D4 -->|"Vector Jacobian Product"| D4R["dL/dz = p - y"]
```

### Drill 1: Ordinary Least Squares (OLS) Normal Equation
1. Write the residual sum of squares in matrix notation:
   $$J(w) = \frac{1}{2} \|Xw - y\|_2^2 = \frac{1}{2} (Xw - y)^T (Xw - y)$$
2. Expand the quadratic matrix product into individual terms:
   $$J(w) = \frac{1}{2} \left( w^T X^T X w - 2 y^T X w + y^T y \right)$$
3. Take the matrix derivative with respect to vector $w$:
   $$\nabla_w J(w) = X^T X w - X^T y$$
4. Set $\nabla_w J(w) = 0$ and multiply by $(X^T X)^{-1}$ to isolate $w$:
   $$w^* = (X^T X)^{-1} X^T y$$
5. **Interview Follow-Up:** What makes $X^T X$ non-invertible? Answer: Multicollinearity (linearly dependent columns) or when $p > n$ (more features than samples). Ridge regression solves this by adding $\lambda I$, ensuring all eigenvalues are strictly positive.

---

### Drill 2: Logistic Regression Gradient Derivation
1. Write the negative log-likelihood for binary cross-entropy loss:
   $$J(w) = -\sum_{i=1}^n \left[ y_i \ln(\hat{y}_i) + (1 - y_i) \ln(1 - \hat{y}_i) \right]$$
   where $\hat{y}_i = \sigma(z_i) = \frac{1}{1 + e^{-z_i}}$ and $z_i = w^T x_i$.
2. Prove that the derivative of the sigmoid function is $\sigma'(z) = \sigma(z)(1 - \sigma(z))$.
3. Apply the scalar chain rule $\frac{\partial J}{\partial w_j} = \frac{\partial J}{\partial \hat{y}} \frac{\partial \hat{y}}{\partial z} \frac{\partial z}{\partial w_j}$:
   $$\frac{\partial J}{\partial w_j} = \sum_{i=1}^n \left( \frac{\hat{y}_i - y_i}{\hat{y}_i(1 - \hat{y}_i)} \right) \cdot \left( \hat{y}_i (1 - \hat{y}_i) \right) \cdot x_{ij} = \sum_{i=1}^n (\hat{y}_i - y_i) x_{ij}$$
4. Express the final gradient in clean matrix notation:
   $$\nabla_w J(w) = X^T (\hat{y} - y) = X^T (\sigma(Xw) - y)$$

---

### Drill 3: Adam Optimizer Bias Correction Proof
1. In Adam, the first moment estimate is $m_t = \beta_1 m_{t-1} + (1 - \beta_1) g_t$.
2. Assuming $m_0 = 0$, unroll the recurrence relation:
   $$m_t = (1 - \beta_1) \sum_{i=1}^t \beta_1^{t - i} g_i$$
3. Take mathematical expectation $\mathbb{E}[m_t]$, assuming gradients $g_i$ come from a stationary distribution with mean $\mathbb{E}[g]$:
   $$\mathbb{E}[m_t] = \mathbb{E}\left[ (1 - \beta_1) \sum_{i=1}^t \beta_1^{t - i} g_i \right] \approx \mathbb{E}[g] (1 - \beta_1) \sum_{k=0}^{t-1} \beta_1^k$$
4. Sum the finite geometric series $\sum_{k=0}^{t-1} \beta_1^k = \frac{1 - \beta_1^t}{1 - \beta_1}$:
   $$\mathbb{E}[m_t] = \mathbb{E}[g] (1 - \beta_1) \frac{1 - \beta_1^t}{1 - \beta_1} = \mathbb{E}[g] (1 - \beta_1^t)$$
5. Show why dividing by $(1 - \beta_1^t)$ provides an unbiased estimator $\hat{m}_t = \frac{m_t}{1 - \beta_1^t}$ during initial steps ($t \to 1$).

---

## ⚡ NumPy Vectorization Speed-Run Katas

Practice these 4 katas in an interactive Python shell without using loops or external packages:

### Kata 1: Vectorized Pairwise Euclidean Distance Matrix
Given matrix $A \in \mathbb{R}^{M \times D}$ and $B \in \mathbb{R}^{N \times D}$, compute $D_{ij} = \|A_i - B_j\|_2$ using the expansion $\|a - b\|^2 = \|a\|^2 + \|b\|^2 - 2 a^T b$:
```python
import numpy as np

def pairwise_distances(A: np.ndarray, B: np.ndarray) -> np.ndarray:
    # A: (M, D), B: (N, D)
    a_sq = np.sum(A**2, axis=1, keepdims=True)  # (M, 1)
    b_sq = np.sum(B**2, axis=1, keepdims=True)  # (N, 1)
    dists_sq = a_sq + b_sq.T - 2 * np.dot(A, B.T)
    return np.sqrt(np.maximum(dists_sq, 0.0))
```

### Kata 2: One-Hot Encoding Matrix Generation
Convert an integer class label vector $y \in \mathbb{R}^N$ into an $N \times K$ one-hot matrix using identity indexing:
```python
def to_one_hot(y: np.ndarray, num_classes: int) -> np.ndarray:
    return np.eye(num_classes)[y]
```

### Kata 3: Batch Softmax with Log-Sum-Exp Trick
```python
def stable_softmax(z: np.ndarray) -> np.ndarray:
    # z: (N, K)
    shift_z = z - np.max(z, axis=-1, keepdims=True)
    exps = np.exp(shift_z)
    return exps / np.sum(exps, axis=-1, keepdims=True)
```

### Kata 4: Gini Impurity of a Target Split
```python
def gini_impurity(y: np.ndarray) -> float:
    if len(y) == 0:
        return 0.0
    _, counts = np.unique(y, return_counts=True)
    probabilities = counts / len(y)
    return 1.0 - np.sum(probabilities**2)
```

---

## 🛡️ Production Leak-Free Audit Checklist

Before committing any ML model pipeline to production, verify each requirement:

- [ ] **Temporal Split:** Did you split chronologically (`TimeSeriesSplit`) rather than randomly (`train_test_split`) for time-dependent records?
- [ ] **Transformer Scoping:** Are all `StandardScaler`, `SimpleImputer`, and `OneHotEncoder` objects wrapped inside a scikit-learn `Pipeline` so `.fit()` runs strictly on training folds?
- [ ] **Target Encoding Cross-Validation:** Is target encoding calculated out-of-fold (`TargetEncoder(cv=5)`) to avoid overfitting label information into features?
- [ ] **Group Independence:** If records belong to the same entity (e.g., patient, customer, organization), did you use `GroupKFold` so an entity never appears in both train and validation folds?
- [ ] **Imbalance Metric Alignment:** Is evaluation based on PR-AUC or cost-weighted utility rather than raw accuracy when positive event rate is $< 5\%$?

---

## 🧩 Box-Joining & Dash-Matching Active Recall Drills

Connect machine learning modeling components across dashed lines to reinforce mathematical associations:

```mermaid
flowchart LR
    subgraph ModelBoxes["Model & Prior Boxes"]
        M1["[Box 1: Gaussian Weight Prior]"]
        M2["[Box 2: Laplace Weight Prior]"]
        M3["[Box 3: Support Vector Machine]"]
        M4["[Box 4: Logistic Regression]"]
        M5["[Box 5: Adam Optimizer]"]
    end

    subgraph MathBoxes["Mathematical Property Boxes"]
        P1["[Property A: L2 Ridge penalty via smooth spherical shrinkage]"]
        P2["[Property B: L1 Lasso penalty via sharp diamond polytope corners]"]
        P3["[Property C: Maximum geometric margin hyperplane determined by support vectors]"]
        P4["[Property D: Logit link function with odds ratio multipliers exp(w)]"]
        P5["[Property E: Decoupled first and second moment bias-corrected estimates]"]
    end

    M1 -.-|"Dashes: Normal distribution prior"| P1
    M2 -.-|"Dashes: Sharp density peak"| P2
    M3 -.-|"Dashes: Support vector margin"| P3
    M4 -.-|"Dashes: Linear log-odds boundary"| P4
    M5 -.-|"Dashes: Adaptive moment estimation"| P5
```

---

## ✍️ Fill-in-the-Blanks with Dashes (`___`) Speed Drills

- [ ] **1. OLS Closed-Form Solution:** The Ordinary Least Squares Normal Equation is $w = (X^T X)^{-1} X^T y$; it becomes singular when features exhibit `_______` (multicollinearity/heteroskedasticity) or when features exceed samples ($p > n$). *(Answer: multicollinearity)*
- [ ] **2. Sigmoid Gradient Cancellation:** In binary classification, combining Sigmoid activation with Binary Cross-Entropy loss cancels out the saturating derivative $\sigma'(z)$, leaving a clean error gradient of $\nabla_w J = X^T (\sigma(Xw) - `____`)$. *(Answer: $y$)*
- [ ] **3. Metric Skew Selection:** Under severe class skew (e.g. 0.1% fraud), `_______` (ROC-AUC/PR-AUC) gives a misleadingly optimistic score because True Negatives dominate the denominator of False Positive Rate, making `_______` (PR-AUC/Accuracy) the essential metric. *(Answer: ROC-AUC; PR-AUC)*
- [ ] **4. Ridge Condition Number:** Adding $\lambda I$ to $X^T X$ increases every eigenvalue $\lambda_i$ by $\lambda > 0$, shifting the matrix condition number toward `____`, guaranteeing numerical invertibility. *(Answer: 1.0)*
- [ ] **5. Adam First Moment:** In Adam optimization, dividing $m_t$ by $(1 - \beta_1^t)$ provides an `_______` (unbiased/overfitted) estimator during initial training steps when $t \to 1$. *(Answer: unbiased)*


## Skills Checklist by Track

A track is finished when you can do each line below without looking it up. The last line of every track is its practical task: the capstone, or for tracks without one, the exercise named there. If you cannot tick a line, the lesson in brackets is where to go back to.

**Track 00: Python data stack and EDA**
- [ ] Set up a project with `uv` and a notebook that another person can reproduce [00]
- [ ] Predict the shape and dtype that a NumPy expression returns before you run it, including broadcasting [01, 02]
- [ ] Use `groupby`, `merge` and window functions without a loop, and say what each does to the row count [04, 05]
- [ ] Find and handle missing values, duplicates and outliers, and write down why you chose each rule [06]
- [ ] Practical task: the [EDA and cleaning capstone](00-python-data-stack-and-eda/10-capstone-end-to-end-eda-and-data-cleaning-report/README.md)

**Track 01: ML foundations and evaluation**
- [ ] Say what is learned, from what, and how you will know it generalises [00]
- [ ] Split data so that no row, group or future value leaks into training [02]
- [ ] Choose a cross-validation scheme for a given data shape and explain why [03]
- [ ] Read a learning curve and say whether to add data, add capacity or remove it [04]
- [ ] Pick a metric for a cost matrix and a threshold for a base rate [05, 06]
- [ ] Practical task: the [baseline pipeline capstone](01-ml-foundations-and-evaluation/07-capstone-end-to-end-baseline-pipeline/README.md)

**Track 02: Mathematics for machine learning**
- [ ] Compute a dot product, a projection and a norm by hand and say what each means for a model [00, 01]
- [ ] Take the gradient of a loss with respect to its weights and check it numerically [03, 04]
- [ ] Explain what momentum and Adam change in a gradient step [05]
- [ ] Apply Bayes' theorem to a base rate and derive a maximum-likelihood estimate [06, 07]
- [ ] Practical task: the [gradient descent capstone](02-math-for-machine-learning/09-capstone-gradient-descent-from-scratch/README.md)

**Track 03: Linear models and SVM**
- [ ] Solve least squares two ways and say when they disagree [00, 01]
- [ ] Choose between ridge, lasso and elastic net and read what the coefficients do [03]
- [ ] Interpret an odds ratio and explain why accuracy misleads on imbalanced data [04, 06]
- [ ] State what a margin and a kernel are, and when an RBF kernel overfits [07, 08]
- [ ] Practical task: the [credit risk and fraud baseline](03-linear-models-and-svm/09-capstone-credit-risk-and-fraud-baseline/README.md)

**Track 04: Decision trees and gradient boosting**
- [ ] Choose the best split of a small table by hand with Gini impurity [00]
- [ ] Say why a deep tree overfits and what pruning or a depth limit changes [01]
- [ ] Explain bagging against boosting and what out-of-bag error estimates [02, 03, 04]
- [ ] Tune a boosted model with a validation set and early stopping, and name the parameters that matter most [05 to 08]
- [ ] Practical task: the [churn capstone](04-decision-trees-and-gradient-boosting/10-capstone-churn-prediction-with-xgboost-and-shap/README.md)

**Track 05: Feature engineering and feature stores**
- [ ] Fit every imputer, scaler and encoder inside the training fold only [00, 01, 02]
- [ ] Build a `Pipeline` that is the same object in training and in serving [05]
- [ ] Name three sources of training-serving skew and a test for each [06]
- [ ] Explain a point-in-time join and why a plain join leaks the future [08]
- [ ] Practical task: the [leak-free feature pipeline](05-feature-engineering-and-feature-stores/09-capstone-leak-free-feature-pipeline/README.md)

**Track 06: Unsupervised learning and anomaly detection**
- [ ] Run k-means, hierarchical and density clustering on the same data and say when each fits [00, 01, 02]
- [ ] Reduce dimensions with PCA and say how much variance each component keeps [04]
- [ ] Score clusters and anomalies without labels and say what the score cannot tell you [06, 08]
- [ ] Practical task: the [segmentation and anomaly capstone](06-unsupervised-learning-and-anomaly-detection/09-capstone-customer-segmentation-and-anomaly-detector/README.md)

**Track 07: Time series forecasting**
- [ ] Split a series into trend, seasonality and remainder and test for stationarity [00, 01]
- [ ] Validate a forecast with a rolling origin and never with a random split [02]
- [ ] Beat a seasonal-naive baseline, or show honestly that you did not [03, 04]
- [ ] Give a forecast as an interval, not a single number [08]
- [ ] Practical task: the [forecasting service capstone](07-time-series-forecasting/09-capstone-demand-and-traffic-forecasting-service/README.md)

**Track 08: Recommender systems and ranking**
- [ ] Describe retrieval, scoring and re-ranking and what each stage optimises [00]
- [ ] Build a popularity baseline and say what a better model must beat [01]
- [ ] Compute NDCG, MAP and MRR for a small ranked list by hand [08]
- [ ] Practical task: the [two-stage feed ranker capstone](08-recommender-systems-and-ranking/09-capstone-two-stage-personalized-feed-ranker/README.md)

**Track 09: Reinforcement learning and bandits**
- [ ] Write a problem as states, actions, rewards and a policy [00]
- [ ] Compare epsilon-greedy, UCB and Thompson sampling on the same bandit [01]
- [ ] Say why off-policy evaluation needs the logged probability of each action [02]
- [ ] Practical task: the [bandit routing capstone](09-reinforcement-learning-and-bandits/08-capstone-contextual-bandit-routing-engine/README.md)

**Track 10: MLOps, serving, drift and experimentation**
- [ ] Track an experiment and register a model so that you can reproduce it [01, 02, 03]
- [ ] Write a data test and a behavioural test for a model [04]
- [ ] Choose a rollout (canary, shadow, blue-green) for a risk and say how you would roll back [06]
- [ ] Detect drift with PSI and a KS test and say what you would do when it fires [07]
- [ ] Practical task: the [production pipeline and drift monitor](10-mlops-serving-drift-and-experimentation/09-capstone-production-ml-pipeline-and-drift-monitor/README.md)

**Track 11: Probability and statistics**
- [ ] Say what a 95% interval does and does not mean [03]
- [ ] Choose a sample size for a test from an effect size and a variance [04, 05]
- [ ] Bootstrap an interval for a statistic that has no formula [07]
- [ ] Practical task: the [experiment analysis capstone](11-probability-and-statistics-for-ml/08-capstone-analyse-an-experiment-end-to-end/README.md)

**Track 12: Optimisation**
- [ ] Say when a problem is convex and what that guarantees [00, 01]
- [ ] Choose a step size and say what happens when it is too large [02]
- [ ] Write the Lagrangian and the KKT conditions of a small constrained problem [03, 04]
- [ ] Practical task: compare gradient descent, momentum and Newton on one objective, as in lessons [02, 05, 06]

**Track 13: Explainability and fairness**
- [ ] Explain one prediction with SHAP and say what the explanation does not show [02]
- [ ] Compute demographic parity, equal opportunity and calibration by group [04, 05]
- [ ] Fill in a model card that names what you did not check [06]
- [ ] Practical task: the [explainability and fairness audit](13-explainability-and-fairness/07-capstone-audit-a-model-for-explainability-and-fairness/README.md)

**Track 14: Privacy and causal inference**
- [ ] Describe a membership-inference attack and one defence [00, 01]
- [ ] Say what a confounder is and adjust for one with a causal graph [04, 05]
- [ ] Estimate an effect from observational data and list the assumptions it needs [06]
- [ ] Practical task: the uplift model of lesson [07], applied to the [churn project](PROJECT.md)

---

## Debugging Challenges

Each of these is a mistake that a lesson explains. Try to name the cause before you open the link.

| You see | Where it is explained |
|---|---|
| A preprocessing step that was fitted on all rows before the cross-validation | [Pipelines](05-feature-engineering-and-feature-stores/05-sklearn-pipelines-and-column-transformers/README.md) |
| A model whose probabilities are far too high after you re-weighted the classes | [Churn capstone](04-decision-trees-and-gradient-boosting/10-capstone-churn-prediction-with-xgboost-and-shap/README.md) |
| A weighted Gini that does not match your hand calculation | [Decision trees](04-decision-trees-and-gradient-boosting/00-decision-trees-gini-entropy-and-information-gain/README.md) |
| A forecast that was validated on a random split of a time series | [Time series cross-validation](07-time-series-forecasting/02-time-series-cross-validation-and-rolling-windows/README.md) |

## The Seven-Day Coding Plan

When you can tick the first two tracks, [Machine learning from scratch in 7 days](/practice/plan/ml-from-scratch-7/) has you write softmax, metrics, validation, linear and logistic models, k-means and a small network yourself, two problems a day.

## Applied Exercises

Each exercise has a decision to make after the calculation. Write down your prediction before opening the answer, then change one input and explain how it changes your decision. The data in these exercises is constructed.

### 06. Decide whether clusters are stable

Five customers A–E are assigned to clusters. Run 1 gives `[0, 0, 1, 1, 2]` and Run 2 gives `[2, 2, 0, 0, 1]`. Run 3 gives `[2, 2, 0, 1, 1]`. Predict which two runs agree completely. Compare the sets of customer pairs put together by Runs 1 and 3. Then rerun a cluster model on several training resamples and predict labels for the same held-out customers each time. Use adjusted Rand index across pairs of runs and inspect the customers who move most often.

<details><summary>Check your work</summary>

Runs 1 and 2 agree completely. Their labels name the same groups. Run 1 keeps AB and CD together, while Run 3 keeps AB and DE together. The Jaccard similarity of these pair sets is $1/3$. If unstable customers concentrate in a segment the business plans to target, review sample records with someone who knows the customers. Compare feature scales and a second reasonable distance before deciding whether the segments are usable.

</details>

Set anomaly alert thresholds separately. With a review budget of 20 events per day, replay several past days and report daily alert counts, confirmed incidents found and misses among audited non-alerts. Pick the threshold on validation days and evaluate it on later days. [Clustering validation](06-unsupervised-learning-and-anomaly-detection/08-evaluating-clustering-silhouette-and-davies-bouldin/README.md) · [Anomaly detection](06-unsupervised-learning-and-anomaly-detection/06-anomaly-detection-isolation-forest-and-one-class-svm/README.md).

### 07. Backtest intermittent demand and keep totals consistent

Weekly demand for SKU A is `[0, 0, 6, 0, 0, 3]`. Forecast week 7 three ways. Use the most recent observation, the value four weeks ago, and the mean of the previous six weeks. If week 7 is 3, use absolute error to compare the forecasts. Then advance the forecast origin one week at a time and compare average error across origins. Add Croston's method, which estimates nonzero demand size and the interval between demands separately, only after the baselines are running.

<details><summary>Check your work</summary>

The forecasts are 3, 6 and 1.5. The corresponding absolute errors are 0, 3 and 1.5. One origin is insufficient to choose a method. Many zero weeks can make percentage errors undefined. For two SKUs with forecasts 3 and 5, the bottom-up total is 8. If a separately fitted total forecast says 10, choose a reconciliation rule on earlier origins and apply it consistently. Include external variables such as a planned promotion only when you could have known their values at that forecast origin.

</details>

[Rolling windows](07-time-series-forecasting/02-time-series-cross-validation-and-rolling-windows/README.md) · [Lag features](07-time-series-forecasting/06-tabular-ml-for-time-series-lags-and-rolling-features/README.md).

### 08. Locate the failure in a recommender

One user has three held-out relevant items, A, B and C. The retrieval stage returns `[B, D, E, F]`. The ranker places B last. Compute candidate recall and precision at 2. Bring B to the top and recalculate. Decide which team could improve each metric.

<details><summary>Check your work</summary>

Candidate recall is $1/3$ under either ranking. Precision at 2 goes from zero to $1/2$. Only retrieval can put A or C in this candidate set. Evaluate retrieval against a popularity baseline, report cold-item results separately, and log which recommendations were shown. An unclicked exposure and an unseen item carry different evidence. If you sample negatives, keep the same sample across model comparisons and document how you collected it.

</details>

[Candidate generation](08-recommender-systems-and-ranking/06-two-tower-neural-retrieval-and-ann-indexes/README.md) · [Ranking metrics](08-recommender-systems-and-ranking/08-offline-metrics-ndcg-map-mrr-and-online-evals/README.md).

### 09. Audit a policy against a tiny grid

Put the start at (0, 0) and the goal at (1, 1). Allow four moves inside the grid. Each move costs one point and reaching the goal adds five points. Write down two legal routes, one direct and one with a two-step detour. Compare their undiscounted returns. Then imagine logs from a policy that always takes the same move at the start. Can those logs estimate what happens when another policy takes the other move there?

<details><summary>Check your work</summary>

Two moves return 3 and four moves return 1. A deterministic logger gives the other starting move zero probability. Its outcomes cannot be recovered from those logs alone. In a simulator, compare policies on the same starting states and seeded environments. For offline evaluation, log selection probabilities under the actual behavior policy, check that candidate actions have support, and report cases where the comparison depends on extrapolation.

</details>

[MDPs and rewards](09-reinforcement-learning-and-bandits/00-mdps-states-actions-rewards-and-policies/README.md) · [Bandit routing capstone](09-reinforcement-learning-and-bandits/08-capstone-contextual-bandit-routing-engine/README.md).

### 10. Rehearse a rollout and calculate its cost

Serve a saved model from the churn project in a clean environment. Pin the dependency versions, send a valid row and one with a missing field, check parity with the saved offline prediction, and record the model and feature schema versions. Use the previous artifact for a rollback drill. Verify it returns the old score and that the schema is still compatible. Define who rolls back, what triggers the rollback and how to confirm recovery.

For a constructed cost example, one worker costs $9 per hour and serves 180,000 successful predictions per hour at the tested load. What is the compute cost per 1,000 successful predictions? Recalculate when successful volume halves and fixed cost stays the same.

<details><summary>Check your work</summary>

Compute costs $0.05 per 1,000 successes at the first load and $0.10 at the second. Measure end-to-end latency and successful throughput at several loads. Include fixed capacity, idle time, retries and separate feature-store or network costs if you use the estimate to compare deployments.

</details>

[Batch versus real-time inference](10-mlops-serving-drift-and-experimentation/05-batch-vs-real-time-inference-and-onnx-triton/README.md) · [Safe rollouts](10-mlops-serving-drift-and-experimentation/06-deployment-patterns-canary-shadow-and-blue-green/README.md).

### 11. Compare models on the same rows

Two models predict delivery times on the same five orders. The absolute errors in minutes are A `[2, 3, 4, 1, 5]` and B `[1, 3, 5, 1, 3]`. Compute the mean paired difference A minus B. For an interval, resample five order IDs with replacement and compute the mean difference for each draw. Compare with a paired resampling unit of customer when an individual has several orders.

<details><summary>Check your work</summary>

The differences are `[1, 0, -1, 0, 2]` and average 0.4 minutes in B's favor. Keep the two errors from a single order together. Independent resampling discards their relationship. A tiny sample is useful for checking your arithmetic and gives a weak basis for a launch decision. A clustered or temporal dataset also needs a resampling scheme that reflects its dependence.

</details>

[Bootstrap and resampling](11-probability-and-statistics-for-ml/07-the-bootstrap-and-resampling/README.md).

### 12. Debug a gradient before choosing a solver

For $f(x,y)=x^2+4y^2$, compute the gradient at $(2,1)$. Perturb $y$ by $h=0.001$ in both directions and compare the central difference with your answer. If your optimizer uses a single step size, predict which coordinate first becomes unstable as the step size grows. Try a step of 0.1 and then 0.3 on the same initial point.

<details><summary>Check your work</summary>

The gradient is $(4,8)$ and the central difference in $y$ is 8. With step size $\eta$, the next $y$ equals $(1-8\eta)y$. The multiplier is 0.2 at 0.1 and −1.4 at 0.3, so the magnitude grows at 0.3. If the gradient check fails, debug the derivative first. If the check passes while progress differs sharply by direction, inspect conditioning and compare scaling or a second-order method on the same objective.

</details>

[Optimiser comparison capstone](12-optimisation-for-ml/08-capstone-compare-optimisers-on-one-objective/README.md).

### 13. Match an explanation to its evidence

A review finds that two correlated features, account age and lifetime purchases, give different importance rankings across model fits. A small group also has 2 true positives out of 5 positive examples, while a larger group has 40 out of 100. Calculate both rates. How would you report these observations in a model card?

<details><summary>Check your work</summary>

Both true-positive rates are 40%. The five-example group has greater uncertainty. Report numerators, denominators and appropriate uncertainty intervals, and check whether you need more data for the small group. Compare explanation results across seeds, and consider grouping the correlated features for a permutation check. A feature attribution describes the model's prediction. Estimating what would happen if you changed the feature requires causal evidence.

</details>

[Global explanations](13-explainability-and-fairness/01-global-explanations-importance-and-partial-dependence/README.md) · [Model cards](13-explainability-and-fairness/06-model-cards-and-documentation/README.md).

### 14. Ask how much hidden bias would change the decision

An observational analysis associates a retention offer with a 3-point increase in renewal. The offer breaks even at 2 points. Suppose the analysis has additive upward bias of 0, 1 or 2 points from an omitted confounder. Recompute the effect and the decision at each bias level. Propose an experiment that would help resolve the uncertainty. Specify what can be shared with the team working on the offer.

<details><summary>Check your work</summary>

The adjusted effects under the three assumptions are 3, 2 and 1 points. An upward bias of one point brings the decision to break-even. This sensitivity exercise shows how little bias could change the decision and does not estimate the actual bias. Random assignment among eligible customers can test the effect under the agreed launch conditions. Specify the data needed for that assignment and analysis, restrict customer-level access, and publish only the aggregate results needed for the decision.

</details>

[Adjustment](14-privacy-and-causal-inference/05-causal-graphs-and-adjustment/README.md) · [Customer intervention capstone](14-privacy-and-causal-inference/08-capstone-evaluate-a-customer-intervention/README.md).

## Quizzes for Every Lesson

<!-- quiz-table:start -->
162 lesson quizzes and 2604 questions.

### Track 00: Python Data Stack, Visualization & EDA

| Lesson | Quiz | Questions |
| :--- | :--- | ---: |
| [Your Data: Rows, Columns, Types and a Data Dictionary](00-python-data-stack-and-eda/00-your-data-rows-columns-types-and-a-data-dictionary/README.md) | [Data Types and Data Dictionaries](/practice/quiz/ml-py-data-types-and-data-dictionaries/) | 16 |
| [Jupyter, uv, Virtual Environments, and Reproducible Setups](00-python-data-stack-and-eda/00-jupyter-uv-and-reproducible-data-environments/README.md) | [Jupyter, uv and reproducible notebooks](/practice/quiz/ml-py-jupyter-uv-reproducible-notebooks/) | 18 |
| [NumPy Arrays: ndarray, Shapes, Dtypes, and Contiguous Memory](00-python-data-stack-and-eda/01-numpy-ndarrays-dtypes-and-memory-layout/README.md) | [NumPy ndarrays, dtypes and memory layout](/practice/quiz/ml-py-numpy-ndarrays-dtypes-memory/) | 18 |
| [NumPy Indexing, Boolean Masks, Broadcasting, and Vectorization](00-python-data-stack-and-eda/02-numpy-indexing-slicing-and-broadcasting/README.md) | [NumPy arrays, shapes and broadcasting](/practice/quiz/numpy-arrays-and-broadcasting/) | 6 |
| [NumPy Aggregations, Matrix Ops (@, linalg), and Generator RNG](00-python-data-stack-and-eda/03-numpy-linear-algebra-random-and-aggregations/README.md) | [NumPy sums, solving and random numbers](/practice/quiz/ml-py-numpy-sums-solving-random/) | 18 |
| [Pandas Core: Series, DataFrame, .loc/.iloc, and CSV/Parquet I/O](00-python-data-stack-and-eda/04-pandas-series-dataframes-and-indexing/README.md) | [Pandas Series, DataFrames and CSV types](/practice/quiz/ml-py-pandas-series-dataframes-csv-types/) | 18 |
| [SQL to pandas for Backend Engineers](00-python-data-stack-and-eda/05-sql-to-pandas-for-backend-engineers/README.md) | [SQL to pandas for backend engineers](/practice/quiz/ml-py-sql-to-pandas/) | 17 |
| [Pandas Wrangling: groupby, merge, pivot, Reshaping, and Windows](00-python-data-stack-and-eda/05-pandas-groupby-merge-pivot-and-windows/README.md) | [Pandas groupby, merge and windows](/practice/quiz/ml-py-pandas-groupby-merge-windows/) | 18 |
| [Data Cleaning: Missingness, Duplicates, Strings, Dates, and Outliers](00-python-data-stack-and-eda/06-data-cleaning-missing-values-and-outliers/README.md) | [Cleaning data: missing values and outliers](/practice/quiz/ml-py-data-cleaning-missing-outliers/) | 18 |
| [Polars LazyFrames and DuckDB for Larger-Than-Memory Tabular Data](00-python-data-stack-and-eda/07-polars-lazy-frames-and-larger-than-memory-data/README.md) | [Polars LazyFrames and DuckDB at scale](/practice/quiz/ml-py-polars-lazy-duckdb-larger-data/) | 18 |
| [Statistical Visualization with Matplotlib and Seaborn](00-python-data-stack-and-eda/08-data-visualization-with-matplotlib-and-seaborn/README.md) | [Charts: matplotlib, seaborn, honest axes](/practice/quiz/ml-py-charts-matplotlib-seaborn-honest-axes/) | 18 |
| [Systematic EDA: Univariate, Bivariate, Correlations, and Audit Checks](00-python-data-stack-and-eda/09-systematic-eda-univariate-bivariate-and-leakage-checks/README.md) | [Pandas wrangling and systematic EDA](/practice/quiz/pandas-wrangling-and-eda/) | 6 |
| [Capstone: End-to-End EDA Report & Clean Parquet Dataset](00-python-data-stack-and-eda/10-capstone-end-to-end-eda-and-data-cleaning-report/README.md) | [Capstone: cleaning an order export](/practice/quiz/ml-py-capstone-cleaning-an-order-export/) | 18 |

### Track 01: ML Foundations & Evaluation

| Lesson | Quiz | Questions |
| :--- | :--- | ---: |
| [Your First Model in 20 Minutes](01-ml-foundations-and-evaluation/00-your-first-model-in-20-minutes/README.md) | [First model: baseline and held-out rows](/practice/quiz/ml-found-first-model-in-20-minutes/) | 16 |
| [What Is Machine Learning? Learning From Examples, Parameters, Loss, and Generalization](01-ml-foundations-and-evaluation/00-what-is-machine-learning/README.md) | [Machine learning: parameters and loss](/practice/quiz/ml-found-what-is-machine-learning/) | 17 |
| [Problem Framing: Supervised, Unsupervised, Ranking, and RL](01-ml-foundations-and-evaluation/01-problem-framing-supervised-unsupervised-rl/README.md) | [Framing a problem: task, metric, baseline](/practice/quiz/ml-found-problem-framing/) | 17 |
| [Regression or Classification, and Choosing a Model Family](01-ml-foundations-and-evaluation/01-regression-or-classification-and-choosing-a-model-family/README.md) | [Framing a question and choosing a family](/practice/quiz/ml-found-regression-or-classification-model-family/) | 16 |
| [Train/Validation/Test Splits, Group Splits, and Data Leakage](01-ml-foundations-and-evaluation/02-train-validation-test-splits-and-data-leakage/README.md) | [Splits, group splits and data leakage](/practice/quiz/ml-found-splits-and-data-leakage/) | 17 |
| [Cross-Validation: K-Fold, Stratified, GroupKFold, and Time-Based](01-ml-foundations-and-evaluation/03-cross-validation-k-fold-stratified-and-time-based/README.md) | [Cross-validation splitters, error bars](/practice/quiz/ml-found-cross-validation-splitters/) | 17 |
| [The Bias-Variance Tradeoff, Learning Curves, and Overfitting](01-ml-foundations-and-evaluation/04-bias-variance-tradeoff-underfitting-overfitting/README.md) | [Bias, variance and overfitting diagnosis](/practice/quiz/ml-found-bias-variance-overfitting/) | 17 |
| [Evaluation Metrics: Regression, Classification, and PR vs. ROC Curves](01-ml-foundations-and-evaluation/05-evaluation-metrics-regression-and-classification/README.md) | [ML data splitting and evaluation metrics](/practice/quiz/ml-splitting-and-evaluation-metrics/) | 6 |
| [Probability Calibration (Platt, Isotonic) and Error Analysis](01-ml-foundations-and-evaluation/06-probability-calibration-and-error-analysis/README.md) | [Calibration and error analysis](/practice/quiz/ml-found-calibration-error-analysis/) | 17 |
| [Offline Metrics, Business Value and When to Abstain](01-ml-foundations-and-evaluation/05-offline-metrics-business-value-and-when-to-abstain/README.md) | [Cost, abstention and offline metrics](/practice/quiz/ml-found-business-value-and-abstention/) | 16 |
| [Capstone: End-to-End Baseline ML Pipeline](01-ml-foundations-and-evaluation/07-capstone-end-to-end-baseline-pipeline/README.md) | [Capstone: an honest baseline pipeline](/practice/quiz/ml-found-capstone-baseline-pipeline/) | 18 |

### Track 02: Math for Machine Learning

| Lesson | Quiz | Questions |
| :--- | :--- | ---: |
| [Before You Start: Notation, Sums, Logs and Exponentials](02-math-for-machine-learning/00-before-you-start-notation-sums-logs-and-exponentials/README.md) | [Notation, sums, logs and exponentials](/practice/quiz/ml-math-notation-sums-logs-exponentials/) | 16 |
| [Vectors, Matrices, and Linear Transformations](02-math-for-machine-learning/00-vectors-matrices-and-linear-transformations/README.md) | [Vectors, matrices and linear maps](/practice/quiz/ml-math-vectors-matrices-transformations/) | 18 |
| [From Maths to NumPy: Matrix Shapes and Translation](02-math-for-machine-learning/01-from-maths-to-numpy-matrix-shapes-and-translation/README.md) | [From maths to NumPy: shapes](/practice/quiz/ml-math-from-maths-to-numpy-shapes/) | 16 |
| [Norms, Dot Products, Projections, and Cosine Similarity](02-math-for-machine-learning/01-norms-dot-products-and-cosine-similarity/README.md) | [Norms, dot products and cosine](/practice/quiz/ml-math-norms-dot-products-cosine/) | 18 |
| [Eigenvalues, Eigenvectors, and Singular Value Decomposition (SVD)](02-math-for-machine-learning/02-eigenvalues-eigenvectors-and-svd/README.md) | [Eigenvalues, eigenvectors and SVD](/practice/quiz/ml-math-eigenvalues-svd/) | 18 |
| [Derivatives, Partial Derivatives, and the Multivariable Chain Rule](02-math-for-machine-learning/03-derivatives-partial-derivatives-and-chain-rule/README.md) | [Derivatives, gradients and chain rule](/practice/quiz/ml-math-derivatives-chain-rule/) | 18 |
| [Gradients, Jacobians, Hessians, and Convexity](02-math-for-machine-learning/04-gradients-jacobians-and-hessians/README.md) | [Gradients, Jacobians and Hessians](/practice/quiz/ml-math-gradients-jacobians-hessians/) | 16 |
| [Gradient Descent: Batch, SGD, Momentum, and Adam](02-math-for-machine-learning/05-gradient-descent-sgd-momentum-and-adam/README.md) | [Gradient descent, momentum and Adam](/practice/quiz/ml-math-gradient-descent-sgd-adam/) | 16 |
| [Probability Distributions, Expectation, and Bayes Theorem](02-math-for-machine-learning/06-probability-distributions-and-bayes-theorem/README.md) | [Bayes' theorem and base rates](/practice/quiz/ml-math-bayes-and-base-rates/) | 16 |
| [Maximum Likelihood (MLE) and Maximum A Posteriori (MAP) Estimation](02-math-for-machine-learning/07-maximum-likelihood-and-map-estimation/README.md) | [Maximum likelihood and MAP estimation](/practice/quiz/ml-math-mle-and-map-estimation/) | 16 |
| [Information Theory: Entropy, KL Divergence, and Cross-Entropy](02-math-for-machine-learning/08-information-theory-entropy-kl-and-cross-entropy/README.md) | [Entropy, KL divergence and cross-entropy](/practice/quiz/ml-math-entropy-kl-cross-entropy/) | 16 |
| [Floating Point and Numerical Stability](02-math-for-machine-learning/04-floating-point-and-numerical-stability/README.md) | [Floating point and stability](/practice/quiz/ml-math-floating-point-stability/) | 17 |
| [Capstone: Gradient Descent Optimizer from Scratch](02-math-for-machine-learning/09-capstone-gradient-descent-from-scratch/README.md) | [Testing an optimizer you wrote](/practice/quiz/ml-math-capstone-optimizer-checks/) | 16 |
| [Math Bridge for Neural Networks — Shapes, Chain Rule & Numerical Stability](02-math-for-machine-learning/10-math-bridge-for-neural-networks/README.md) | [Math Bridge for Neural Networks: Shapes, Chain Rule & Stability](/practice/quiz/ml02-10-math-bridge-neural-networks/) | 16 |

### Track 03: Linear Models & Support Vector Machines

| Lesson | Quiz | Questions |
| :--- | :--- | ---: |
| [Ordinary Least Squares and the Normal Equation](03-linear-models-and-svm/00-ordinary-least-squares-and-normal-equation/README.md) | [Least squares and the normal equation](/practice/quiz/ml-lin-ols-and-normal-equation/) | 16 |
| [Gradient Descent and Conditioning for Linear Regression](03-linear-models-and-svm/01-gradient-descent-for-linear-regression/README.md) | [Gradient descent and feature units](/practice/quiz/ml-lin-gradient-descent-and-conditioning/) | 16 |
| [Residual Diagnostics, Multicollinearity, and Prediction Intervals](03-linear-models-and-svm/02-residual-diagnostics-multicollinearity-and-prediction-intervals/README.md) | [Residuals, Multicollinearity, Intervals](/practice/quiz/ml-lin-residuals-multicollinearity-intervals/) | 17 |
| [Polynomial Features, Basis Expansion, and Complexity](03-linear-models-and-svm/02-polynomial-features-and-model-complexity/README.md) | [Polynomial features and model complexity](/practice/quiz/ml-lin-polynomial-features-and-complexity/) | 16 |
| [Regularization: Ridge (L2), Lasso (L1), and ElasticNet](03-linear-models-and-svm/03-regularization-ridge-lasso-and-elasticnet/README.md) | [Linear models, regularization and SVMs](/practice/quiz/linear-models-and-regularization/) | 10 |
| [Logistic Regression, Log-Loss, and Odds Ratios](03-linear-models-and-svm/04-logistic-regression-and-odds-ratios/README.md) | [Logistic regression and odds ratios](/practice/quiz/ml-lin-logistic-regression-and-odds/) | 16 |
| [Generalized Linear Models and Poisson Regression](03-linear-models-and-svm/05-generalized-linear-models-and-poisson-regression/README.md) | [GLMs and Poisson Regression](/practice/quiz/ml-lin-glm-and-poisson/) | 18 |
| [Multiclass Classification: Softmax and One-vs-Rest](03-linear-models-and-svm/05-multiclass-softmax-and-one-vs-rest/README.md) | [Multiclass softmax and one-vs-rest](/practice/quiz/ml-lin-multiclass-softmax-and-ovr/) | 16 |
| [Naive Bayes: Gaussian and Multinomial](03-linear-models-and-svm/05-naive-bayes-gaussian-and-multinomial/README.md) | [Naive Bayes: Gaussian and Multinomial](/practice/quiz/ml-lin-naive-bayes/) | 17 |
| [Handling Class Imbalance: Weights, Resampling, and Threshold Tuning](03-linear-models-and-svm/06-handling-class-imbalance-weights-smote-thresholds/README.md) | [Class imbalance, weights and thresholds](/practice/quiz/ml-lin-class-imbalance-and-thresholds/) | 16 |
| [K-Nearest Neighbours for Classification and Regression](03-linear-models-and-svm/06-k-nearest-neighbours-for-classification-and-regression/README.md) | [K-Nearest Neighbours](/practice/quiz/ml-lin-knn/) | 17 |
| [Support Vector Machines and Maximum-Margin Classifiers](03-linear-models-and-svm/07-support-vector-machines-and-max-margin/README.md) | [Support vector machines and the margin](/practice/quiz/ml-lin-svm-and-max-margin/) | 16 |
| [The Kernel Trick, RBF Kernels, and Soft Margins](03-linear-models-and-svm/08-the-kernel-trick-and-rbf-svms/README.md) | [The kernel trick and RBF SVMs](/practice/quiz/ml-lin-kernel-trick-and-rbf-svm/) | 16 |
| [When to Use Which: Linear Models, KNN, Naive Bayes and SVM](03-linear-models-and-svm/08-when-to-use-which-linear-models-knn-naive-bayes-and-svm/README.md) | [Choosing a Linear or Simple Model](/practice/quiz/ml-lin-choosing-a-linear-or-simple-model/) | 16 |
| [Capstone: Credit Risk and Fraud Baseline Model](03-linear-models-and-svm/09-capstone-credit-risk-and-fraud-baseline/README.md) | [Credit risk baseline and its checks](/practice/quiz/ml-lin-credit-risk-baseline-capstone/) | 16 |

### Track 04: Decision Trees & Gradient Boosting

| Lesson | Quiz | Questions |
| :--- | :--- | ---: |
| [Decision Trees: Gini Impurity, Entropy, and Information Gain](04-decision-trees-and-gradient-boosting/00-decision-trees-gini-entropy-and-information-gain/README.md) | [Decision Trees: Gini Impurity, Entropy, and Information Gain](/practice/quiz/ml-dt-gini-entropy-info-gain/) | 20 |
| [CART Regression Trees, Depth Limits, and Cost-Complexity Pruning](04-decision-trees-and-gradient-boosting/01-pruning-depth-limits-and-regression-trees/README.md) | [CART Regression Trees, Depth Limits, and Cost-Complexity Pruning](/practice/quiz/ml-dt-pruning-and-regression-trees/) | 16 |
| [Bootstrap Aggregating (Bagging) and Random Forests](04-decision-trees-and-gradient-boosting/02-bagging-and-random-forests/README.md) | [Bootstrap Aggregating (Bagging) and Random Forests](/practice/quiz/ml-dt-bagging-and-random-forests/) | 16 |
| [Out-of-Bag Error and Permutation Feature Importance](04-decision-trees-and-gradient-boosting/03-out-of-bag-error-and-feature-importance/README.md) | [Out-of-Bag Error and Permutation Feature Importance](/practice/quiz/ml-dt-oob-and-feature-importance/) | 16 |
| [Boosting Intuition: From AdaBoost to Residual Fitting](04-decision-trees-and-gradient-boosting/04-boosting-intuition-adaboost-to-residual-fitting/README.md) | [Boosting Intuition: From AdaBoost to Residual Fitting](/practice/quiz/ml-dt-boosting-intuition/) | 16 |
| [Gradient Boosted Decision Trees (GBDT) Internals](04-decision-trees-and-gradient-boosting/05-gradient-boosted-decision-trees-gbdt-math/README.md) | [Gradient Boosted Decision Trees (GBDT) Internals](/practice/quiz/ml-dt-gbdt-math/) | 16 |
| [XGBoost: Regularized Trees, Second-Order Splits, and Sparsity](04-decision-trees-and-gradient-boosting/06-xgboost-regularized-trees-and-sparsity/README.md) | [XGBoost: Regularized Trees, Second-Order Splits, and Sparsity](/practice/quiz/ml-dt-xgboost-regularized-trees/) | 16 |
| [LightGBM and CatBoost: Histogram Splits and Ordered Categoricals](04-decision-trees-and-gradient-boosting/07-lightgbm-and-catboost-categoricals-and-speed/README.md) | [LightGBM and CatBoost: Histogram Splits and Ordered Categoricals](/practice/quiz/ml-dt-lightgbm-and-catboost/) | 16 |
| [Hyperparameter Tuning: Grid, Random, and Bayesian Search with Optuna](04-decision-trees-and-gradient-boosting/08-hyperparameter-tuning-grid-random-and-optuna/README.md) | [Hyperparameter Tuning: Grid, Random, and Bayesian Search with Optuna](/practice/quiz/ml-dt-hyperparameter-tuning-optuna/) | 16 |
| [Model Interpretability: SHAP Values and Partial Dependence](04-decision-trees-and-gradient-boosting/09-model-interpretability-shap-and-partial-dependence/README.md) | [Model Interpretability: SHAP Values and Partial Dependence](/practice/quiz/ml-dt-shap-and-partial-dependence/) | 16 |
| [Capstone: End-to-End Customer Churn Prediction with XGBoost and SHAP](04-decision-trees-and-gradient-boosting/10-capstone-churn-prediction-with-xgboost-and-shap/README.md) | [Capstone: Customer Churn Prediction with XGBoost and SHAP](/practice/quiz/ml-dt-capstone-churn-xgboost/) | 19 |

### Track 05: Feature Engineering & Feature Stores

| Lesson | Quiz | Questions |
| :--- | :--- | ---: |
| [Missing Values: Imputation Strategies and Missingness Signals](05-feature-engineering-and-feature-stores/00-missing-values-imputation-and-missingness-signals/README.md) | [Missing values, imputation, and missingness signals](/practice/quiz/ml-fe-missing-values-imputation/) | 16 |
| [Feature Scaling, Normalization, and Power Transforms](05-feature-engineering-and-feature-stores/01-scaling-normalization-and-power-transforms/README.md) | [Feature scaling, normalization, and power transforms](/practice/quiz/ml-fe-scaling-and-power-transforms/) | 16 |
| [Categorical Encoding: One-Hot, Ordinal, and Target Encoding](05-feature-engineering-and-feature-stores/02-categorical-encoding-onehot-ordinal-and-target-encoding/README.md) | [Categorical encoding: one-hot, ordinal, and target encoding](/practice/quiz/ml-fe-categorical-encoding/) | 16 |
| [High-Cardinality Categoricals and Interaction Features](05-feature-engineering-and-feature-stores/02-high-cardinality-categoricals-and-interaction-features/README.md) | [High-cardinality and interaction features](/practice/quiz/ml-fe-high-cardinality-and-interactions/) | 17 |
| [Text and Temporal Features: TF-IDF, Lags, and Cyclical Transforms](05-feature-engineering-and-feature-stores/03-text-and-temporal-features-tfidf-lags-cyclical/README.md) | [Text and temporal features: TF-IDF, lags, and cyclical transforms](/practice/quiz/ml-fe-text-and-temporal-features/) | 16 |
| [Geospatial Features: Distances, Grids and Geohashes](05-feature-engineering-and-feature-stores/03-geospatial-features-distances-grids-and-geohashes/README.md) | [Geospatial features and geohashes](/practice/quiz/ml-fe-geospatial-features/) | 16 |
| [Feature Selection: Filter, Wrapper, and Embedded Methods](05-feature-engineering-and-feature-stores/04-feature-selection-filter-wrapper-and-embedded/README.md) | [Feature selection: filter, wrapper, and embedded methods](/practice/quiz/ml-fe-feature-selection/) | 16 |
| [Composable Feature Pipelines with ColumnTransformer & Scikit-Learn](05-feature-engineering-and-feature-stores/05-sklearn-pipelines-and-column-transformers/README.md) | [Scikit-learn pipelines and ColumnTransformer](/practice/quiz/ml-fe-sklearn-pipelines/) | 19 |
| [Delayed Labels and Feature Freshness](05-feature-engineering-and-feature-stores/06-delayed-labels-and-feature-freshness/README.md) | [Delayed labels and feature freshness](/practice/quiz/ml-fe-delayed-labels-and-freshness/) | 16 |
| [Preventing Training-Serving Skew and Target Leakage](05-feature-engineering-and-feature-stores/06-preventing-training-serving-skew-and-target-leakage/README.md) | [Preventing training-serving skew and target leakage](/practice/quiz/ml-fe-training-serving-skew-leakage/) | 16 |
| [Data-Centric AI, Label Quality, and Synthetic Tabular Data](05-feature-engineering-and-feature-stores/07-synthetic-data-and-data-centric-ai/README.md) | [Data-centric AI, label quality, and synthetic tabular data](/practice/quiz/ml-fe-synthetic-data-centric-ai/) | 16 |
| [Labels, Annotation, Active Learning, and Weak Supervision](05-feature-engineering-and-feature-stores/07-labels-annotation-active-learning-and-weak-supervision/README.md) | [Label quality, active learning and weak supervision](/practice/quiz/ml-fe-labels-active-learning-and-weak-supervision/) | 12 |
| [Feature Stores: Offline/Online Dual Stores and Point-in-Time Joins](05-feature-engineering-and-feature-stores/08-feature-stores-offline-online-and-point-in-time-joins/README.md) | [Feature stores: offline/online dual stores and point-in-time joins](/practice/quiz/ml-fe-feature-stores-pit-joins/) | 16 |
| [Capstone: Leak-Free Enterprise Feature Pipeline](05-feature-engineering-and-feature-stores/09-capstone-leak-free-feature-pipeline/README.md) | [Capstone: leak-free enterprise feature pipeline](/practice/quiz/ml-fe-capstone-feature-pipeline/) | 16 |

### Track 06: Unsupervised Learning & Anomaly Detection

| Lesson | Quiz | Questions |
| :--- | :--- | ---: |
| [K-Means Clustering, K-Means++ Initialization, and the Elbow Method](06-unsupervised-learning-and-anomaly-detection/00-k-means-clustering-initialization-and-elbow-method/README.md) | [K-Means clustering, K-Means++, and the elbow method](/practice/quiz/ml-ul-kmeans-and-elbow-method/) | 16 |
| [Hierarchical Clustering, Linkage Criteria, and Dendrograms](06-unsupervised-learning-and-anomaly-detection/01-hierarchical-clustering-and-dendrograms/README.md) | [Hierarchical clustering and dendrograms](/practice/quiz/ml-ul-hierarchical-clustering/) | 16 |
| [DBSCAN, HDBSCAN, and Density-Based Clustering](06-unsupervised-learning-and-anomaly-detection/02-dbscan-hdbscan-and-density-clustering/README.md) | [DBSCAN, HDBSCAN, and density-based clustering](/practice/quiz/ml-ul-dbscan-hdbscan/) | 16 |
| [Gaussian Mixture Models (GMM) and the Expectation-Maximization (EM) Algorithm](06-unsupervised-learning-and-anomaly-detection/03-gaussian-mixture-models-and-em-algorithm/README.md) | [Gaussian Mixture Models and the EM algorithm](/practice/quiz/ml-ul-gmm-and-em/) | 16 |
| [Principal Component Analysis (PCA) & Kernel PCA](06-unsupervised-learning-and-anomaly-detection/04-principal-component-analysis-pca/README.md) | [Principal Component Analysis (PCA) and Kernel PCA](/practice/quiz/ml-ul-pca/) | 16 |
| [t-SNE and UMAP for High-Dimensional Data](06-unsupervised-learning-and-anomaly-detection/05-t-sne-and-umap-for-high-dimensional-data/README.md) | [t-SNE and UMAP for high-dimensional data](/practice/quiz/ml-ul-tsne-and-umap/) | 16 |
| [Anomaly Detection: Isolation Forest and One-Class SVM](06-unsupervised-learning-and-anomaly-detection/06-anomaly-detection-isolation-forest-and-one-class-svm/README.md) | [Anomaly detection: Isolation Forest and One-Class SVM](/practice/quiz/ml-ul-anomaly-isolation-forest-ocsvm/) | 16 |
| [Statistical Outlier Detection and Mahalanobis Distance](06-unsupervised-learning-and-anomaly-detection/07-statistical-outlier-detection-and-mahalanobis/README.md) | [Statistical outlier detection and Mahalanobis distance](/practice/quiz/ml-ul-statistical-outlier-mahalanobis/) | 16 |
| [Evaluating Clustering: Silhouette, Davies-Bouldin, and Validation Metrics](06-unsupervised-learning-and-anomaly-detection/08-evaluating-clustering-silhouette-and-davies-bouldin/README.md) | [Evaluating clustering: Silhouette, Davies-Bouldin, and validation metrics](/practice/quiz/ml-ul-evaluating-clustering/) | 16 |
| [Capstone: Enterprise Customer Segmentation and Streaming Anomaly Detection](06-unsupervised-learning-and-anomaly-detection/09-capstone-customer-segmentation-and-anomaly-detector/README.md) | [Capstone: customer segmentation and streaming anomaly detection](/practice/quiz/ml-ul-capstone-segmentation-anomaly/) | 16 |

### Track 07: Time Series Forecasting

| Lesson | Quiz | Questions |
| :--- | :--- | ---: |
| [Time Series Anatomy — Trend, Seasonality, and Stationarity](07-time-series-forecasting/00-time-series-anatomy-trend-seasonality-stationarity/README.md) | [Time series anatomy: trend, seasonality, and stationarity](/practice/quiz/ml-ts-anatomy-trend-seasonality/) | 16 |
| [Autocorrelation, ACF, PACF, and Seasonal Decomposition (STL)](07-time-series-forecasting/01-autocorrelation-acf-pacf-and-decomposition/README.md) | [Autocorrelation, ACF, PACF, and STL decomposition](/practice/quiz/ml-ts-acf-pacf-decomposition/) | 16 |
| [Time Series Cross-Validation, Expanding/Rolling Windows, and Purged Walk-Forward Splitting](07-time-series-forecasting/02-time-series-cross-validation-and-rolling-windows/README.md) | [Time series cross-validation and rolling windows](/practice/quiz/ml-ts-cross-validation-rolling-windows/) | 16 |
| [Exponential Smoothing, Holt-Winters, and the ETS State-Space Framework](07-time-series-forecasting/03-exponential-smoothing-and-holt-winters/README.md) | [Exponential smoothing, Holt-Winters, and ETS](/practice/quiz/ml-ts-exponential-smoothing-holt-winters/) | 16 |
| [ARIMA, SARIMA, Invertibility, and State-Space Estimation](07-time-series-forecasting/04-arima-and-sarima-models/README.md) | [ARIMA and SARIMA models](/practice/quiz/ml-ts-arima-and-sarima/) | 16 |
| [Additive Trend Models, Generalized Additive Models (GAMs), and Prophet Architecture](07-time-series-forecasting/05-prophet-and-additive-decomposition-models/README.md) | [Prophet and additive decomposition models](/practice/quiz/ml-ts-prophet-additive-models/) | 16 |
| [Tabular Machine Learning for Time Series — Lags, Rolling Windows, and Leak-Free Feature Pipelines](07-time-series-forecasting/06-tabular-ml-for-time-series-lags-and-rolling-features/README.md) | [Tabular ML for time series: lags and rolling features](/practice/quiz/ml-ts-tabular-ml-lags-rolling/) | 16 |
| [Multi-Horizon Forecasting — Recursive, Direct, DirRec, and Joint (MIMO) Architectures](07-time-series-forecasting/07-multi-horizon-forecasting-direct-vs-recursive/README.md) | [Multi-horizon forecasting: direct vs. recursive](/practice/quiz/ml-ts-multi-horizon-direct-recursive/) | 16 |
| [Probabilistic Forecasting, Quantile Loss, and Conformal Prediction Intervals](07-time-series-forecasting/08-probabilistic-forecasting-and-prediction-intervals/README.md) | [Probabilistic forecasting and prediction intervals](/practice/quiz/ml-ts-probabilistic-forecasting/) | 16 |
| [Capstone — Production Demand and Traffic Forecasting Microservice](07-time-series-forecasting/09-capstone-demand-and-traffic-forecasting-service/README.md) | [Capstone: demand and traffic forecasting service](/practice/quiz/ml-ts-capstone-demand-forecasting/) | 16 |

### Track 08: Recommender Systems & Ranking

| Lesson | Quiz | Questions |
| :--- | :--- | ---: |
| [Anatomy of Modern Recommender Systems: Retrieval, Scoring, and Re-Ranking](08-recommender-systems-and-ranking/00-anatomy-of-recsys-retrieval-scoring-and-reranking/README.md) | [Anatomy of modern recommender systems: retrieval, scoring, and re-ranking](/practice/quiz/ml-rec-anatomy-of-recsys/) | 16 |
| [Popularity Baselines, Content-Based Filtering, and TF-IDF Recommenders](08-recommender-systems-and-ranking/01-popularity-content-based-and-tf-idf-recommenders/README.md) | [Popularity baselines, content-based filtering, and TF-IDF recommenders](/practice/quiz/ml-rec-popularity-content-tfidf/) | 16 |
| [Neighborhood Collaborative Filtering: User-kNN and Item-kNN](08-recommender-systems-and-ranking/02-collaborative-filtering-user-and-item-knn/README.md) | [Neighborhood collaborative filtering: User-kNN and Item-kNN](/practice/quiz/ml-rec-collaborative-filtering-knn/) | 16 |
| [Matrix Factorization: SVD, Regularized ALS, and Implicit Feedback](08-recommender-systems-and-ranking/03-matrix-factorization-svd-and-als-implicit-feedback/README.md) | [Matrix factorization: SVD, regularized ALS, and implicit feedback](/practice/quiz/ml-rec-matrix-factorization-svd-als/) | 16 |
| [Solving Cold-Start, Position Bias, and Exposure Skew](08-recommender-systems-and-ranking/04-cold-start-and-popularity-bias-solutions/README.md) | [Solving cold-start, position bias, and exposure skew](/practice/quiz/ml-rec-cold-start-popularity-bias/) | 16 |
| [Learning to Rank: Pointwise, Pairwise, and Listwise Formulations](08-recommender-systems-and-ranking/05-learning-to-rank-pointwise-pairwise-listwise/README.md) | [Learning to rank: pointwise, pairwise, and listwise formulations](/practice/quiz/ml-rec-learning-to-rank/) | 16 |
| [Two-Tower Candidate Generation and Vector ANN Indexes](08-recommender-systems-and-ranking/06-two-tower-neural-retrieval-and-ann-indexes/README.md) | [Two-tower candidate generation and vector ANN indexes](/practice/quiz/ml-rec-two-tower-ann-indexes/) | 16 |
| [Heavy Ranking, Calibration, and Feature Crossing: DLRM and MMoE](08-recommender-systems-and-ranking/07-multi-stage-ranking-and-feature-crossing-dlrm/README.md) | [Heavy ranking, calibration, and feature crossing: DLRM and MMoE](/practice/quiz/ml-rec-multi-stage-ranking-dlrm/) | 16 |
| [Ranking Metrics: NDCG, MAP, MRR, Beyond-Accuracy, and Online Evaluation](08-recommender-systems-and-ranking/08-offline-metrics-ndcg-map-mrr-and-online-evals/README.md) | [Ranking metrics: NDCG, MAP, MRR, beyond-accuracy, and online evaluation](/practice/quiz/ml-rec-offline-metrics-ndcg-evals/) | 16 |
| [Capstone: Production Two-Stage Personalized Feed Ranker](08-recommender-systems-and-ranking/09-capstone-two-stage-personalized-feed-ranker/README.md) | [Capstone: production two-stage personalized feed ranker](/practice/quiz/ml-rec-capstone-feed-ranker/) | 16 |

### Track 09: Reinforcement Learning & Bandits

| Lesson | Quiz | Questions |
| :--- | :--- | ---: |
| [Markov Decision Processes: States, Actions, Rewards, and Policies](09-reinforcement-learning-and-bandits/00-mdps-states-actions-rewards-and-policies/README.md) | [Markov Decision Processes: States, Actions, Rewards, and Policies](/practice/quiz/ml-rl-mdps-and-policies/) | 16 |
| [Multi-Armed Bandits: Epsilon-Greedy, UCB, and Thompson Sampling](09-reinforcement-learning-and-bandits/01-multi-armed-bandits-epsilon-ucb-thompson-sampling/README.md) | [Multi-Armed Bandits: Epsilon-Greedy, UCB, and Thompson Sampling](/practice/quiz/ml-rl-multi-armed-bandits/) | 16 |
| [Contextual Bandits for Recommendations and Ads](09-reinforcement-learning-and-bandits/02-contextual-bandits-for-recommendations-and-ads/README.md) | [Contextual Bandits for Recommendations and Ads](/practice/quiz/ml-rl-contextual-bandits/) | 16 |
| [Dynamic Programming: Value and Policy Iteration](09-reinforcement-learning-and-bandits/03-dynamic-programming-value-and-policy-iteration/README.md) | [Dynamic Programming: Value and Policy Iteration](/practice/quiz/ml-rl-dynamic-programming/) | 16 |
| [Model-Free Control: Monte Carlo, SARSA, and Q-Learning](09-reinforcement-learning-and-bandits/04-monte-carlo-and-temporal-difference-sarsa-qlearning/README.md) | [Model-Free Control: Monte Carlo, SARSA, and Q-Learning](/practice/quiz/ml-rl-mc-and-td-qlearning/) | 16 |
| [Deep Q-Networks (DQN): Experience Replay and Target Networks](09-reinforcement-learning-and-bandits/05-deep-q-networks-dqn-replay-buffer-target-nets/README.md) | [Deep Q-Networks (DQN): Experience Replay and Target Networks](/practice/quiz/ml-rl-dqn-replay-target-nets/) | 16 |
| [Policy Gradients, REINFORCE, and Baseline Variance Reduction](09-reinforcement-learning-and-bandits/06-policy-gradients-reinforce-and-variance-reduction/README.md) | [Policy Gradients, REINFORCE, and Baseline Variance Reduction](/practice/quiz/ml-rl-policy-gradients-reinforce/) | 16 |
| [Actor-Critic Methods, GAE, and Proximal Policy Optimization (PPO)](09-reinforcement-learning-and-bandits/07-actor-critic-and-ppo-basics/README.md) | [Actor-Critic Methods, GAE, and Proximal Policy Optimization (PPO)](/practice/quiz/ml-rl-actor-critic-and-ppo/) | 16 |
| [Capstone: Production Contextual Bandit Routing Engine](09-reinforcement-learning-and-bandits/08-capstone-contextual-bandit-routing-engine/README.md) | [Capstone: Production Contextual Bandit Routing Engine](/practice/quiz/ml-rl-capstone-bandit-routing/) | 16 |

### Track 10: MLOps, Serving, Drift & Experimentation

| Lesson | Quiz | Questions |
| :--- | :--- | ---: |
| [ML Systems Architecture: The Code, Data, and Model Triad](10-mlops-serving-drift-and-experimentation/00-ml-systems-architecture-code-data-model-triad/README.md) | [ML Systems Architecture: The Code, Data, and Model Triad](/practice/quiz/ml-ops-ml-systems-architecture/) | 16 |
| [Experiment Tracking and Model Registries with MLflow](10-mlops-serving-drift-and-experimentation/01-experiment-tracking-and-model-registry-with-mlflow/README.md) | [Experiment Tracking and Model Registries with MLflow](/practice/quiz/ml-ops-experiment-tracking-mlflow/) | 16 |
| [Data and Artifact Versioning: DVC and Lakehouse](10-mlops-serving-drift-and-experimentation/02-data-and-artifact-versioning-dvc-and-lakehouse/README.md) | [Data and Artifact Versioning: DVC and Lakehouse](/practice/quiz/ml-ops-data-versioning-dvc/) | 16 |
| [Reproducible Training and Automated Retraining Pipelines](10-mlops-serving-drift-and-experimentation/03-reproducible-training-and-automated-retraining-pipelines/README.md) | [Reproducible Training and Automated Retraining Pipelines](/practice/quiz/ml-ops-reproducible-retraining/) | 16 |
| [Testing ML Systems: Data Invariance and Behavioral Tests](10-mlops-serving-drift-and-experimentation/04-testing-ml-systems-data-invariance-and-behavioral-tests/README.md) | [Testing ML Systems: Data Invariance and Behavioral Tests](/practice/quiz/ml-ops-testing-ml-systems/) | 16 |
| [Batch vs. Real-Time Inference: ONNX, TensorRT, and Triton](10-mlops-serving-drift-and-experimentation/05-batch-vs-real-time-inference-and-onnx-triton/README.md) | [Batch vs. Real-Time Inference: ONNX, TensorRT, and Triton](/practice/quiz/ml-ops-batch-vs-realtime-onnx/) | 16 |
| [Safe ML Rollouts: Canary, Shadow, and Blue-Green Deployments](10-mlops-serving-drift-and-experimentation/06-deployment-patterns-canary-shadow-and-blue-green/README.md) | [Safe ML Rollouts: Canary, Shadow, and Blue-Green Deployments](/practice/quiz/ml-ops-deployment-canary-shadow/) | 16 |
| [Monitoring Data Drift, Concept Drift, PSI, and Label Delay](10-mlops-serving-drift-and-experimentation/07-monitoring-data-drift-concept-drift-and-psi-ks/README.md) | [Monitoring Data Drift, Concept Drift, PSI, and Label Delay](/practice/quiz/ml-ops-monitoring-drift-psi-ks/) | 16 |
| [Online Experimentation: A/B Testing and Safety Guardrails](10-mlops-serving-drift-and-experimentation/08-online-experimentation-ab-testing-and-guardrails/README.md) | [Online Experimentation: A/B Testing and Safety Guardrails](/practice/quiz/ml-ops-online-experimentation-ab/) | 16 |
| [Capstone: Production MLOps Deployment and Automated Drift Monitoring Platform](10-mlops-serving-drift-and-experimentation/09-capstone-production-ml-pipeline-and-drift-monitor/README.md) | [Capstone: Production MLOps Deployment and Drift Monitoring](/practice/quiz/ml-ops-capstone-pipeline-drift/) | 16 |

### Track 11: Probability and Statistics for ML

| Lesson | Quiz | Questions |
| :--- | :--- | ---: |
| [From Samples to Populations: What a Sample Can and Cannot Tell You](11-probability-and-statistics-for-ml/00-from-samples-to-populations/README.md) | [From Samples to Populations: Bias, Noise, and Representativeness](/practice/quiz/ml-stat-samples-to-populations/) | 16 |
| [The Law of Large Numbers and the Central Limit Theorem: Why Averages Work, and When They Do Not](11-probability-and-statistics-for-ml/01-the-law-of-large-numbers-and-the-central-limit-theorem/README.md) | [The Law of Large Numbers and the Central Limit Theorem](/practice/quiz/ml-stat-lln-and-clt/) | 16 |
| [Estimation: Bias, Variance and Maximum Likelihood: Turning a Sample into a Good Guess](11-probability-and-statistics-for-ml/02-estimation-bias-variance-and-maximum-likelihood/README.md) | [Estimation: Bias, Variance, and Maximum Likelihood](/practice/quiz/ml-stat-estimation-mle-bias-variance/) | 16 |
| [Confidence Intervals: What "95%" Does and Does Not Mean](11-probability-and-statistics-for-ml/03-confidence-intervals/README.md) | [Confidence Intervals: Coverage, Wilson Score, and Comparisons](/practice/quiz/ml-stat-confidence-intervals/) | 16 |
| [Hypothesis Testing, P-Values and Power: What a Significant Result Does and Does Not Tell You](11-probability-and-statistics-for-ml/04-hypothesis-testing-p-values-and-power/README.md) | [Hypothesis Testing, P-Values, and Power](/practice/quiz/ml-stat-hypothesis-testing-power/) | 16 |
| [The Maths of A/B Tests: Sample Size, Variance Reduction, and Sequential Guardrails](11-probability-and-statistics-for-ml/05-the-maths-of-a-b-tests/README.md) | [The Maths of A/B Tests: Sample Size, SRM, CUPED, and Sequential Testing](/practice/quiz/ml-stat-maths-of-ab-tests/) | 16 |
| [Bayesian Inference: Priors, Posteriors, and Credible Intervals](11-probability-and-statistics-for-ml/06-bayesian-inference-priors-and-posteriors/README.md) | [Bayesian Inference: Priors, Posteriors, and Credible Intervals](/practice/quiz/ml-stat-bayesian-priors-posteriors/) | 16 |
| [The Bootstrap and Resampling: Uncertainty Without Closed-Form Formulas](11-probability-and-statistics-for-ml/07-the-bootstrap-and-resampling/README.md) | [The Bootstrap and Resampling: Empirical Uncertainty and Permutation Tests](/practice/quiz/ml-stat-bootstrap-and-resampling/) | 16 |
| [Capstone: Analyse an Experiment End to End](11-probability-and-statistics-for-ml/08-capstone-analyse-an-experiment-end-to-end/README.md) | [Capstone: End-to-End Experiment Analysis](/practice/quiz/ml-stat-capstone-experiment-analysis/) | 16 |

### Track 12: Optimisation for ML

| Lesson | Quiz | Questions |
| :--- | :--- | ---: |
| [Optimisation Problems and What Makes Them Hard](12-optimisation-for-ml/00-optimisation-problems-and-what-makes-them-hard/README.md) | [Optimisation Problems and What Makes Them Hard](/practice/quiz/ml-opt-problems-and-hardness/) | 16 |
| [Convex Sets and Convex Functions](12-optimisation-for-ml/01-convex-sets-and-convex-functions/README.md) | [Convex Sets and Convex Functions](/practice/quiz/ml-opt-convex-sets-and-functions/) | 16 |
| [Gradient Descent: Convergence and Step Sizes](12-optimisation-for-ml/02-gradient-descent-convergence-and-step-sizes/README.md) | [Gradient Descent: Convergence and Step Sizes](/practice/quiz/ml-opt-gd-convergence-step-sizes/) | 16 |
| [Constrained Optimisation and Lagrange Multipliers](12-optimisation-for-ml/03-constrained-optimisation-and-lagrange-multipliers/README.md) | [Constrained Optimisation and Lagrange Multipliers](/practice/quiz/ml-opt-constrained-lagrange/) | 16 |
| [Duality and the KKT Conditions](12-optimisation-for-ml/04-duality-and-the-kkt-conditions/README.md) | [Duality and the KKT Conditions](/practice/quiz/ml-opt-duality-and-kkt/) | 16 |
| [Second-Order Methods: Newton and Quasi-Newton](12-optimisation-for-ml/05-second-order-methods-newton-and-quasi-newton/README.md) | [Second-Order Methods: Newton and Quasi-Newton](/practice/quiz/ml-opt-second-order-newton-lbfgs/) | 16 |
| [Stochastic Optimisation: SGD, Momentum and Adaptive Methods](12-optimisation-for-ml/06-stochastic-optimisation-sgd-momentum-and-adaptive-methods/README.md) | [Stochastic Optimisation: SGD, Momentum and Adaptive Methods](/practice/quiz/ml-opt-stochastic-sgd-adam/) | 16 |
| [Non-Convex Landscapes in Deep Learning](12-optimisation-for-ml/07-non-convex-landscapes-in-deep-learning/README.md) | [Non-Convex Landscapes in Deep Learning](/practice/quiz/ml-opt-non-convex-landscapes/) | 16 |
| [Capstone: Compare Optimisers on One Objective](12-optimisation-for-ml/08-capstone-compare-optimisers-on-one-objective/README.md) | [Capstone: comparing optimisers](/practice/quiz/ml-opt-capstone-compare-optimisers/) | 16 |

### Track 13: Explainability and Fairness

| Lesson | Quiz | Questions |
| :--- | :--- | ---: |
| [Why Explain a Model](13-explainability-and-fairness/00-why-explain-a-model/README.md) | [Why Explain a Model](/practice/quiz/ml-xai-why-explain-a-model/) | 16 |
| [Global Explanations: Importance and Partial Dependence](13-explainability-and-fairness/01-global-explanations-importance-and-partial-dependence/README.md) | [Global Explanations: Importance and Partial Dependence](/practice/quiz/ml-xai-global-pfi-pdp-ale/) | 16 |
| [SHAP Values](13-explainability-and-fairness/02-shap-values/README.md) | [SHAP Values](/practice/quiz/ml-xai-shap-values/) | 16 |
| [LIME and Counterfactual Explanations](13-explainability-and-fairness/03-lime-and-counterfactual-explanations/README.md) | [LIME and Counterfactual Explanations](/practice/quiz/ml-xai-lime-and-counterfactuals/) | 16 |
| [Fairness: Definitions and Trade-Offs](13-explainability-and-fairness/04-fairness-definitions-and-trade-offs/README.md) | [Fairness: Definitions and Trade-Offs](/practice/quiz/ml-xai-fairness-definitions-tradeoffs/) | 16 |
| [Measuring and Reducing Bias](13-explainability-and-fairness/05-measuring-and-reducing-bias/README.md) | [Measuring and Reducing Bias](/practice/quiz/ml-xai-measuring-reducing-bias/) | 16 |
| [Model Cards and Documentation](13-explainability-and-fairness/06-model-cards-and-documentation/README.md) | [Model Cards and Documentation](/practice/quiz/ml-xai-model-cards-documentation/) | 16 |
| [Capstone: Audit a Model for Explainability and Fairness](13-explainability-and-fairness/07-capstone-audit-a-model-for-explainability-and-fairness/README.md) | [Capstone: Audit a Model for Explainability and Fairness](/practice/quiz/ml-xai-capstone-audit-fairness/) | 16 |

### Track 14: Privacy and Causal Inference

| Lesson | Quiz | Questions |
| :--- | :--- | ---: |
| [How Models Leak Data](14-privacy-and-causal-inference/00-how-models-leak-data/README.md) | [How Models Leak Data](/practice/quiz/ml-priv-how-models-leak-data/) | 16 |
| [Differential Privacy Basics](14-privacy-and-causal-inference/01-differential-privacy-basics/README.md) | [Differential Privacy Basics](/practice/quiz/ml-priv-differential-privacy-basics/) | 16 |
| [Training with Differential Privacy](14-privacy-and-causal-inference/02-training-with-differential-privacy/README.md) | [Training with Differential Privacy (DP-SGD)](/practice/quiz/ml-priv-training-with-dp-sgd/) | 16 |
| [Federated Learning](14-privacy-and-causal-inference/03-federated-learning/README.md) | [Federated Learning](/practice/quiz/ml-priv-federated-learning/) | 16 |
| [Correlation, Causation and Confounders](14-privacy-and-causal-inference/04-correlation-causation-and-confounders/README.md) | [Correlation, Causation and Confounders](/practice/quiz/ml-priv-correlation-causation-confounders/) | 16 |
| [Causal Graphs and Adjustment](14-privacy-and-causal-inference/05-causal-graphs-and-adjustment/README.md) | [Causal Graphs and Adjustment](/practice/quiz/ml-priv-causal-graphs-adjustment/) | 16 |
| [Estimating Effects from Observational Data](14-privacy-and-causal-inference/06-estimating-effects-from-observational-data/README.md) | [Estimating Effects from Observational Data](/practice/quiz/ml-priv-observational-effect-estimation/) | 16 |
| [Uplift Modelling and Heterogeneous Effects](14-privacy-and-causal-inference/07-uplift-modelling-and-heterogeneous-effects/README.md) | [Uplift Modelling and Heterogeneous Effects](/practice/quiz/ml-priv-uplift-heterogeneous-effects/) | 16 |
| [Capstone: Evaluate a Customer Intervention](14-privacy-and-causal-inference/08-capstone-evaluate-a-customer-intervention/README.md) | [Capstone: evaluating an intervention](/practice/quiz/ml-priv-capstone-evaluate-an-intervention/) | 16 |
<!-- quiz-table:end -->
