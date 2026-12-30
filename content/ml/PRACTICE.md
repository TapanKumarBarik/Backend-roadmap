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

## Quizzes for Every Lesson

<!-- quiz-table:start -->
143 quizzes, 2296 questions, one per lesson. Each explains why a wrong answer is wrong.

### Track 00: Python Data Stack, Visualization & EDA

| Lesson | Quiz | Questions |
| :--- | :--- | ---: |
| Jupyter, uv, Virtual Environments, and Reproducible Setups | [Jupyter, uv and reproducible notebooks](/practice/quiz/ml-py-jupyter-uv-reproducible-notebooks/) | 18 |
| NumPy Arrays: ndarray, Shapes, Dtypes, and Contiguous Memory | [NumPy ndarrays, dtypes and memory layout](/practice/quiz/ml-py-numpy-ndarrays-dtypes-memory/) | 18 |
| NumPy Indexing, Boolean Masks, Broadcasting, and Vectorization | [NumPy arrays, shapes and broadcasting](/practice/quiz/numpy-arrays-and-broadcasting/) | 6 |
| NumPy Aggregations, Matrix Ops (@, linalg), and Generator RNG | [NumPy sums, solving and random numbers](/practice/quiz/ml-py-numpy-sums-solving-random/) | 18 |
| Pandas Core: Series, DataFrame, .loc/.iloc, and CSV/Parquet I/O | [Pandas Series, DataFrames and CSV types](/practice/quiz/ml-py-pandas-series-dataframes-csv-types/) | 18 |
| Pandas Wrangling: groupby, merge, pivot, Reshaping, and Windows | [Pandas groupby, merge and windows](/practice/quiz/ml-py-pandas-groupby-merge-windows/) | 18 |
| Data Cleaning: Missingness, Duplicates, Strings, Dates, and Outliers | [Cleaning data: missing values and outliers](/practice/quiz/ml-py-data-cleaning-missing-outliers/) | 18 |
| Polars LazyFrames and DuckDB for Larger-Than-Memory Tabular Data | [Polars LazyFrames and DuckDB at scale](/practice/quiz/ml-py-polars-lazy-duckdb-larger-data/) | 18 |
| Statistical Visualization with Matplotlib and Seaborn | [Charts: matplotlib, seaborn, honest axes](/practice/quiz/ml-py-charts-matplotlib-seaborn-honest-axes/) | 18 |
| Systematic EDA: Univariate, Bivariate, Correlations, and Audit Checks | [Pandas wrangling and systematic EDA](/practice/quiz/pandas-wrangling-and-eda/) | 6 |
| Capstone: End-to-End EDA Report & Clean Parquet Dataset | [Capstone: cleaning an order export](/practice/quiz/ml-py-capstone-cleaning-an-order-export/) | 18 |

### Track 01: ML Foundations & Evaluation

| Lesson | Quiz | Questions |
| :--- | :--- | ---: |
| What Is Machine Learning? Learning From Examples, Parameters, Loss, and Generalization | [Machine learning: parameters and loss](/practice/quiz/ml-found-what-is-machine-learning/) | 17 |
| Problem Framing: Supervised, Unsupervised, Ranking, and RL | [Framing a problem: task, metric, baseline](/practice/quiz/ml-found-problem-framing/) | 17 |
| Train/Validation/Test Splits, Group Splits, and Data Leakage | [Splits, group splits and data leakage](/practice/quiz/ml-found-splits-and-data-leakage/) | 17 |
| Cross-Validation: K-Fold, Stratified, GroupKFold, and Time-Based | [Cross-validation splitters, error bars](/practice/quiz/ml-found-cross-validation-splitters/) | 17 |
| The Bias-Variance Tradeoff, Learning Curves, and Overfitting | [Bias, variance and overfitting diagnosis](/practice/quiz/ml-found-bias-variance-overfitting/) | 17 |
| Evaluation Metrics: Regression, Classification, and PR vs. ROC Curves | [ML data splitting and evaluation metrics](/practice/quiz/ml-splitting-and-evaluation-metrics/) | 6 |
| Probability Calibration (Platt, Isotonic) and Error Analysis | [Calibration and error analysis](/practice/quiz/ml-found-calibration-error-analysis/) | 17 |
| Capstone: End-to-End Baseline ML Pipeline | [Capstone: an honest baseline pipeline](/practice/quiz/ml-found-capstone-baseline-pipeline/) | 18 |

### Track 02: Math for Machine Learning

| Lesson | Quiz | Questions |
| :--- | :--- | ---: |
| Vectors, Matrices, and Linear Transformations | [Vectors, matrices and linear maps](/practice/quiz/ml-math-vectors-matrices-transformations/) | 18 |
| Norms, Dot Products, Projections, and Cosine Similarity | [Norms, dot products and cosine](/practice/quiz/ml-math-norms-dot-products-cosine/) | 18 |
| Eigenvalues, Eigenvectors, and Singular Value Decomposition (SVD) | [Eigenvalues, eigenvectors and SVD](/practice/quiz/ml-math-eigenvalues-svd/) | 18 |
| Derivatives, Partial Derivatives, and the Multivariable Chain Rule | [Derivatives, gradients and chain rule](/practice/quiz/ml-math-derivatives-chain-rule/) | 18 |
| Gradients, Jacobians, Hessians, and Convexity | [Gradients, Jacobians and Hessians](/practice/quiz/ml-math-gradients-jacobians-hessians/) | 16 |
| Gradient Descent: Batch, SGD, Momentum, and Adam | [Gradient descent, momentum and Adam](/practice/quiz/ml-math-gradient-descent-sgd-adam/) | 16 |
| Probability Distributions, Expectation, and Bayes Theorem | [Bayes' theorem and base rates](/practice/quiz/ml-math-bayes-and-base-rates/) | 16 |
| Maximum Likelihood (MLE) and Maximum A Posteriori (MAP) Estimation | [Maximum likelihood and MAP estimation](/practice/quiz/ml-math-mle-and-map-estimation/) | 16 |
| Information Theory: Entropy, KL Divergence, and Cross-Entropy | [Entropy, KL divergence and cross-entropy](/practice/quiz/ml-math-entropy-kl-cross-entropy/) | 16 |
| Capstone: Gradient Descent Optimizer from Scratch | [Testing an optimizer you wrote](/practice/quiz/ml-math-capstone-optimizer-checks/) | 16 |
| Math Bridge for Neural Networks — Shapes, Chain Rule & Numerical Stability | [Math Bridge for Neural Networks: Shapes, Chain Rule & Stability](/practice/quiz/ml02-10-math-bridge-neural-networks/) | 16 |

### Track 03: Linear Models & Support Vector Machines

| Lesson | Quiz | Questions |
| :--- | :--- | ---: |
| Ordinary Least Squares and the Normal Equation | [Least squares and the normal equation](/practice/quiz/ml-lin-ols-and-normal-equation/) | 16 |
| Gradient Descent and Conditioning for Linear Regression | [Gradient descent and feature units](/practice/quiz/ml-lin-gradient-descent-and-conditioning/) | 16 |
| Polynomial Features, Basis Expansion, and Complexity | [Polynomial features and model complexity](/practice/quiz/ml-lin-polynomial-features-and-complexity/) | 16 |
| Regularization: Ridge (L2), Lasso (L1), and ElasticNet | [Linear models, regularization and SVMs](/practice/quiz/linear-models-and-regularization/) | 10 |
| Logistic Regression, Log-Loss, and Odds Ratios | [Logistic regression and odds ratios](/practice/quiz/ml-lin-logistic-regression-and-odds/) | 16 |
| Multiclass Classification: Softmax and One-vs-Rest | [Multiclass softmax and one-vs-rest](/practice/quiz/ml-lin-multiclass-softmax-and-ovr/) | 16 |
| Handling Class Imbalance: Weights, Resampling, and Threshold Tuning | [Class imbalance, weights and thresholds](/practice/quiz/ml-lin-class-imbalance-and-thresholds/) | 16 |
| Support Vector Machines and Maximum-Margin Classifiers | [Support vector machines and the margin](/practice/quiz/ml-lin-svm-and-max-margin/) | 16 |
| The Kernel Trick, RBF Kernels, and Soft Margins | [The kernel trick and RBF SVMs](/practice/quiz/ml-lin-kernel-trick-and-rbf-svm/) | 16 |
| Capstone: Credit Risk and Fraud Baseline Model | [Credit risk baseline and its checks](/practice/quiz/ml-lin-credit-risk-baseline-capstone/) | 16 |

### Track 04: Decision Trees & Gradient Boosting

| Lesson | Quiz | Questions |
| :--- | :--- | ---: |
| Decision Trees: Gini Impurity, Entropy, and Information Gain | [Decision Trees: Gini Impurity, Entropy, and Information Gain](/practice/quiz/ml-dt-gini-entropy-info-gain/) | 20 |
| CART Regression Trees, Depth Limits, and Cost-Complexity Pruning | [CART Regression Trees, Depth Limits, and Cost-Complexity Pruning](/practice/quiz/ml-dt-pruning-and-regression-trees/) | 16 |
| Bootstrap Aggregating (Bagging) and Random Forests | [Bootstrap Aggregating (Bagging) and Random Forests](/practice/quiz/ml-dt-bagging-and-random-forests/) | 16 |
| Out-of-Bag Error and Permutation Feature Importance | [Out-of-Bag Error and Permutation Feature Importance](/practice/quiz/ml-dt-oob-and-feature-importance/) | 16 |
| Boosting Intuition: From AdaBoost to Residual Fitting | [Boosting Intuition: From AdaBoost to Residual Fitting](/practice/quiz/ml-dt-boosting-intuition/) | 16 |
| Gradient Boosted Decision Trees (GBDT) Internals | [Gradient Boosted Decision Trees (GBDT) Internals](/practice/quiz/ml-dt-gbdt-math/) | 16 |
| XGBoost: Regularized Trees, Second-Order Splits, and Sparsity | [XGBoost: Regularized Trees, Second-Order Splits, and Sparsity](/practice/quiz/ml-dt-xgboost-regularized-trees/) | 16 |
| LightGBM and CatBoost: Histogram Splits and Ordered Categoricals | [LightGBM and CatBoost: Histogram Splits and Ordered Categoricals](/practice/quiz/ml-dt-lightgbm-and-catboost/) | 16 |
| Hyperparameter Tuning: Grid, Random, and Bayesian Search with Optuna | [Hyperparameter Tuning: Grid, Random, and Bayesian Search with Optuna](/practice/quiz/ml-dt-hyperparameter-tuning-optuna/) | 16 |
| Model Interpretability: SHAP Values and Partial Dependence | [Model Interpretability: SHAP Values and Partial Dependence](/practice/quiz/ml-dt-shap-and-partial-dependence/) | 16 |
| Capstone: End-to-End Customer Churn Prediction with XGBoost and SHAP | [Capstone: Customer Churn Prediction with XGBoost and SHAP](/practice/quiz/ml-dt-capstone-churn-xgboost/) | 19 |

### Track 05: Feature Engineering & Feature Stores

| Lesson | Quiz | Questions |
| :--- | :--- | ---: |
| Missing Values: Imputation Strategies and Missingness Signals | [Missing values, imputation, and missingness signals](/practice/quiz/ml-fe-missing-values-imputation/) | 16 |
| Feature Scaling, Normalization, and Power Transforms | [Feature scaling, normalization, and power transforms](/practice/quiz/ml-fe-scaling-and-power-transforms/) | 16 |
| Categorical Encoding: One-Hot, Ordinal, and Target Encoding | [Categorical encoding: one-hot, ordinal, and target encoding](/practice/quiz/ml-fe-categorical-encoding/) | 16 |
| Text and Temporal Features: TF-IDF, Lags, and Cyclical Transforms | [Text and temporal features: TF-IDF, lags, and cyclical transforms](/practice/quiz/ml-fe-text-and-temporal-features/) | 16 |
| Feature Selection: Filter, Wrapper, and Embedded Methods | [Feature selection: filter, wrapper, and embedded methods](/practice/quiz/ml-fe-feature-selection/) | 16 |
| Composable Feature Pipelines with ColumnTransformer & Scikit-Learn | [Scikit-learn pipelines and ColumnTransformer](/practice/quiz/ml-fe-sklearn-pipelines/) | 19 |
| Preventing Training-Serving Skew and Target Leakage | [Preventing training-serving skew and target leakage](/practice/quiz/ml-fe-training-serving-skew-leakage/) | 16 |
| Data-Centric AI, Label Quality, and Synthetic Tabular Data | [Data-centric AI, label quality, and synthetic tabular data](/practice/quiz/ml-fe-synthetic-data-centric-ai/) | 16 |
| Feature Stores: Offline/Online Dual Stores and Point-in-Time Joins | [Feature stores: offline/online dual stores and point-in-time joins](/practice/quiz/ml-fe-feature-stores-pit-joins/) | 16 |
| Capstone: Leak-Free Enterprise Feature Pipeline | [Capstone: leak-free enterprise feature pipeline](/practice/quiz/ml-fe-capstone-feature-pipeline/) | 16 |

### Track 06: Unsupervised Learning & Anomaly Detection

| Lesson | Quiz | Questions |
| :--- | :--- | ---: |
| K-Means Clustering, K-Means++ Initialization, and the Elbow Method | [K-Means clustering, K-Means++, and the elbow method](/practice/quiz/ml-ul-kmeans-and-elbow-method/) | 16 |
| Hierarchical Clustering, Linkage Criteria, and Dendrograms | [Hierarchical clustering and dendrograms](/practice/quiz/ml-ul-hierarchical-clustering/) | 16 |
| DBSCAN, HDBSCAN, and Density-Based Clustering | [DBSCAN, HDBSCAN, and density-based clustering](/practice/quiz/ml-ul-dbscan-hdbscan/) | 16 |
| Gaussian Mixture Models (GMM) and the Expectation-Maximization (EM) Algorithm | [Gaussian Mixture Models and the EM algorithm](/practice/quiz/ml-ul-gmm-and-em/) | 16 |
| Principal Component Analysis (PCA) & Kernel PCA | [Principal Component Analysis (PCA) and Kernel PCA](/practice/quiz/ml-ul-pca/) | 16 |
| t-SNE and UMAP for High-Dimensional Data | [t-SNE and UMAP for high-dimensional data](/practice/quiz/ml-ul-tsne-and-umap/) | 16 |
| Anomaly Detection: Isolation Forest and One-Class SVM | [Anomaly detection: Isolation Forest and One-Class SVM](/practice/quiz/ml-ul-anomaly-isolation-forest-ocsvm/) | 16 |
| Statistical Outlier Detection and Mahalanobis Distance | [Statistical outlier detection and Mahalanobis distance](/practice/quiz/ml-ul-statistical-outlier-mahalanobis/) | 16 |
| Evaluating Clustering: Silhouette, Davies-Bouldin, and Validation Metrics | [Evaluating clustering: Silhouette, Davies-Bouldin, and validation metrics](/practice/quiz/ml-ul-evaluating-clustering/) | 16 |
| Capstone: Enterprise Customer Segmentation and Streaming Anomaly Detection | [Capstone: customer segmentation and streaming anomaly detection](/practice/quiz/ml-ul-capstone-segmentation-anomaly/) | 16 |

### Track 07: Time Series Forecasting

| Lesson | Quiz | Questions |
| :--- | :--- | ---: |
| Time Series Anatomy — Trend, Seasonality, and Stationarity | [Time series anatomy: trend, seasonality, and stationarity](/practice/quiz/ml-ts-anatomy-trend-seasonality/) | 16 |
| Autocorrelation, ACF, PACF, and Seasonal Decomposition (STL) | [Autocorrelation, ACF, PACF, and STL decomposition](/practice/quiz/ml-ts-acf-pacf-decomposition/) | 16 |
| Time Series Cross-Validation, Expanding/Rolling Windows, and Purged Walk-Forward Splitting | [Time series cross-validation and rolling windows](/practice/quiz/ml-ts-cross-validation-rolling-windows/) | 16 |
| Exponential Smoothing, Holt-Winters, and the ETS State-Space Framework | [Exponential smoothing, Holt-Winters, and ETS](/practice/quiz/ml-ts-exponential-smoothing-holt-winters/) | 16 |
| ARIMA, SARIMA, Invertibility, and State-Space Estimation | [ARIMA and SARIMA models](/practice/quiz/ml-ts-arima-and-sarima/) | 16 |
| Additive Trend Models, Generalized Additive Models (GAMs), and Prophet Architecture | [Prophet and additive decomposition models](/practice/quiz/ml-ts-prophet-additive-models/) | 16 |
| Tabular Machine Learning for Time Series — Lags, Rolling Windows, and Leak-Free Feature Pipelines | [Tabular ML for time series: lags and rolling features](/practice/quiz/ml-ts-tabular-ml-lags-rolling/) | 16 |
| Multi-Horizon Forecasting — Recursive, Direct, DirRec, and Joint (MIMO) Architectures | [Multi-horizon forecasting: direct vs. recursive](/practice/quiz/ml-ts-multi-horizon-direct-recursive/) | 16 |
| Probabilistic Forecasting, Quantile Loss, and Conformal Prediction Intervals | [Probabilistic forecasting and prediction intervals](/practice/quiz/ml-ts-probabilistic-forecasting/) | 16 |
| Capstone — Production Demand and Traffic Forecasting Microservice | [Capstone: demand and traffic forecasting service](/practice/quiz/ml-ts-capstone-demand-forecasting/) | 16 |

### Track 08: Recommender Systems & Ranking

| Lesson | Quiz | Questions |
| :--- | :--- | ---: |
| Anatomy of Modern Recommender Systems: Retrieval, Scoring, and Re-Ranking | [Anatomy of modern recommender systems: retrieval, scoring, and re-ranking](/practice/quiz/ml-rec-anatomy-of-recsys/) | 16 |
| Popularity Baselines, Content-Based Filtering, and TF-IDF Recommenders | [Popularity baselines, content-based filtering, and TF-IDF recommenders](/practice/quiz/ml-rec-popularity-content-tfidf/) | 16 |
| Neighborhood Collaborative Filtering: User-kNN and Item-kNN | [Neighborhood collaborative filtering: User-kNN and Item-kNN](/practice/quiz/ml-rec-collaborative-filtering-knn/) | 16 |
| Matrix Factorization: SVD, Regularized ALS, and Implicit Feedback | [Matrix factorization: SVD, regularized ALS, and implicit feedback](/practice/quiz/ml-rec-matrix-factorization-svd-als/) | 16 |
| Solving Cold-Start, Position Bias, and Exposure Skew | [Solving cold-start, position bias, and exposure skew](/practice/quiz/ml-rec-cold-start-popularity-bias/) | 16 |
| Learning to Rank: Pointwise, Pairwise, and Listwise Formulations | [Learning to rank: pointwise, pairwise, and listwise formulations](/practice/quiz/ml-rec-learning-to-rank/) | 16 |
| Two-Tower Candidate Generation and Vector ANN Indexes | [Two-tower candidate generation and vector ANN indexes](/practice/quiz/ml-rec-two-tower-ann-indexes/) | 16 |
| Heavy Ranking, Calibration, and Feature Crossing: DLRM and MMoE | [Heavy ranking, calibration, and feature crossing: DLRM and MMoE](/practice/quiz/ml-rec-multi-stage-ranking-dlrm/) | 16 |
| Ranking Metrics: NDCG, MAP, MRR, Beyond-Accuracy, and Online Evaluation | [Ranking metrics: NDCG, MAP, MRR, beyond-accuracy, and online evaluation](/practice/quiz/ml-rec-offline-metrics-ndcg-evals/) | 16 |
| Capstone: Production Two-Stage Personalized Feed Ranker | [Capstone: production two-stage personalized feed ranker](/practice/quiz/ml-rec-capstone-feed-ranker/) | 16 |

### Track 09: Reinforcement Learning & Bandits

| Lesson | Quiz | Questions |
| :--- | :--- | ---: |
| Markov Decision Processes: States, Actions, Rewards, and Policies | [Markov Decision Processes: States, Actions, Rewards, and Policies](/practice/quiz/ml-rl-mdps-and-policies/) | 16 |
| Multi-Armed Bandits: Epsilon-Greedy, UCB, and Thompson Sampling | [Multi-Armed Bandits: Epsilon-Greedy, UCB, and Thompson Sampling](/practice/quiz/ml-rl-multi-armed-bandits/) | 16 |
| Contextual Bandits for Recommendations and Ads | [Contextual Bandits for Recommendations and Ads](/practice/quiz/ml-rl-contextual-bandits/) | 16 |
| Dynamic Programming: Value and Policy Iteration | [Dynamic Programming: Value and Policy Iteration](/practice/quiz/ml-rl-dynamic-programming/) | 16 |
| Model-Free Control: Monte Carlo, SARSA, and Q-Learning | [Model-Free Control: Monte Carlo, SARSA, and Q-Learning](/practice/quiz/ml-rl-mc-and-td-qlearning/) | 16 |
| Deep Q-Networks (DQN): Experience Replay and Target Networks | [Deep Q-Networks (DQN): Experience Replay and Target Networks](/practice/quiz/ml-rl-dqn-replay-target-nets/) | 16 |
| Policy Gradients, REINFORCE, and Baseline Variance Reduction | [Policy Gradients, REINFORCE, and Baseline Variance Reduction](/practice/quiz/ml-rl-policy-gradients-reinforce/) | 16 |
| Actor-Critic Methods, GAE, and Proximal Policy Optimization (PPO) | [Actor-Critic Methods, GAE, and Proximal Policy Optimization (PPO)](/practice/quiz/ml-rl-actor-critic-and-ppo/) | 16 |
| Capstone: Production Contextual Bandit Routing Engine | [Capstone: Production Contextual Bandit Routing Engine](/practice/quiz/ml-rl-capstone-bandit-routing/) | 16 |

### Track 10: MLOps, Serving, Drift & Experimentation

| Lesson | Quiz | Questions |
| :--- | :--- | ---: |
| ML Systems Architecture: The Code, Data, and Model Triad | [ML Systems Architecture: The Code, Data, and Model Triad](/practice/quiz/ml-ops-ml-systems-architecture/) | 16 |
| Experiment Tracking and Model Registries with MLflow | [Experiment Tracking and Model Registries with MLflow](/practice/quiz/ml-ops-experiment-tracking-mlflow/) | 16 |
| Data and Artifact Versioning: DVC and Lakehouse | [Data and Artifact Versioning: DVC and Lakehouse](/practice/quiz/ml-ops-data-versioning-dvc/) | 16 |
| Reproducible Training and Automated Retraining Pipelines | [Reproducible Training and Automated Retraining Pipelines](/practice/quiz/ml-ops-reproducible-retraining/) | 16 |
| Testing ML Systems: Data Invariance and Behavioral Tests | [Testing ML Systems: Data Invariance and Behavioral Tests](/practice/quiz/ml-ops-testing-ml-systems/) | 16 |
| Batch vs. Real-Time Inference: ONNX, TensorRT, and Triton | [Batch vs. Real-Time Inference: ONNX, TensorRT, and Triton](/practice/quiz/ml-ops-batch-vs-realtime-onnx/) | 16 |
| Safe ML Rollouts: Canary, Shadow, and Blue-Green Deployments | [Safe ML Rollouts: Canary, Shadow, and Blue-Green Deployments](/practice/quiz/ml-ops-deployment-canary-shadow/) | 16 |
| Monitoring Data Drift, Concept Drift, PSI, and Label Delay | [Monitoring Data Drift, Concept Drift, PSI, and Label Delay](/practice/quiz/ml-ops-monitoring-drift-psi-ks/) | 16 |
| Online Experimentation: A/B Testing and Safety Guardrails | [Online Experimentation: A/B Testing and Safety Guardrails](/practice/quiz/ml-ops-online-experimentation-ab/) | 16 |
| Capstone: Production MLOps Deployment and Automated Drift Monitoring Platform | [Capstone: Production MLOps Deployment and Drift Monitoring](/practice/quiz/ml-ops-capstone-pipeline-drift/) | 16 |

### Track 11: Probability and Statistics for ML

| Lesson | Quiz | Questions |
| :--- | :--- | ---: |
| From Samples to Populations: What a Sample Can and Cannot Tell You | [From Samples to Populations: Bias, Noise, and Representativeness](/practice/quiz/ml-stat-samples-to-populations/) | 16 |
| The Law of Large Numbers and the Central Limit Theorem: Why Averages Work, and When They Do Not | [The Law of Large Numbers and the Central Limit Theorem](/practice/quiz/ml-stat-lln-and-clt/) | 16 |
| Estimation: Bias, Variance and Maximum Likelihood: Turning a Sample into a Good Guess | [Estimation: Bias, Variance, and Maximum Likelihood](/practice/quiz/ml-stat-estimation-mle-bias-variance/) | 16 |
| Confidence Intervals: What "95%" Does and Does Not Mean | [Confidence Intervals: Coverage, Wilson Score, and Comparisons](/practice/quiz/ml-stat-confidence-intervals/) | 16 |
| Hypothesis Testing, P-Values and Power: What a Significant Result Does and Does Not Tell You | [Hypothesis Testing, P-Values, and Power](/practice/quiz/ml-stat-hypothesis-testing-power/) | 16 |
| The Maths of A/B Tests: Sample Size, Variance Reduction, and Sequential Guardrails | [The Maths of A/B Tests: Sample Size, SRM, CUPED, and Sequential Testing](/practice/quiz/ml-stat-maths-of-ab-tests/) | 16 |
| Bayesian Inference: Priors, Posteriors, and Credible Intervals | [Bayesian Inference: Priors, Posteriors, and Credible Intervals](/practice/quiz/ml-stat-bayesian-priors-posteriors/) | 16 |
| The Bootstrap and Resampling: Uncertainty Without Closed-Form Formulas | [The Bootstrap and Resampling: Empirical Uncertainty and Permutation Tests](/practice/quiz/ml-stat-bootstrap-and-resampling/) | 16 |
| Capstone: Analyse an Experiment End to End | [Capstone: End-to-End Experiment Analysis](/practice/quiz/ml-stat-capstone-experiment-analysis/) | 16 |

### Track 12: Optimisation for ML

| Lesson | Quiz | Questions |
| :--- | :--- | ---: |
| Optimisation Problems and What Makes Them Hard | [Optimisation Problems and What Makes Them Hard](/practice/quiz/ml-opt-problems-and-hardness/) | 16 |
| Convex Sets and Convex Functions | [Convex Sets and Convex Functions](/practice/quiz/ml-opt-convex-sets-and-functions/) | 16 |
| Gradient Descent: Convergence and Step Sizes | [Gradient Descent: Convergence and Step Sizes](/practice/quiz/ml-opt-gd-convergence-step-sizes/) | 16 |
| Constrained Optimisation and Lagrange Multipliers | [Constrained Optimisation and Lagrange Multipliers](/practice/quiz/ml-opt-constrained-lagrange/) | 16 |
| Duality and the KKT Conditions | [Duality and the KKT Conditions](/practice/quiz/ml-opt-duality-and-kkt/) | 16 |
| Second-Order Methods: Newton and Quasi-Newton | [Second-Order Methods: Newton and Quasi-Newton](/practice/quiz/ml-opt-second-order-newton-lbfgs/) | 16 |
| Stochastic Optimisation: SGD, Momentum and Adaptive Methods | [Stochastic Optimisation: SGD, Momentum and Adaptive Methods](/practice/quiz/ml-opt-stochastic-sgd-adam/) | 16 |
| Non-Convex Landscapes in Deep Learning | [Non-Convex Landscapes in Deep Learning](/practice/quiz/ml-opt-non-convex-landscapes/) | 16 |

### Track 13: Explainability and Fairness

| Lesson | Quiz | Questions |
| :--- | :--- | ---: |
| Why Explain a Model | [Why Explain a Model](/practice/quiz/ml-xai-why-explain-a-model/) | 16 |
| Global Explanations: Importance and Partial Dependence | [Global Explanations: Importance and Partial Dependence](/practice/quiz/ml-xai-global-pfi-pdp-ale/) | 16 |
| SHAP Values | [SHAP Values](/practice/quiz/ml-xai-shap-values/) | 16 |
| LIME and Counterfactual Explanations | [LIME and Counterfactual Explanations](/practice/quiz/ml-xai-lime-and-counterfactuals/) | 16 |
| Fairness: Definitions and Trade-Offs | [Fairness: Definitions and Trade-Offs](/practice/quiz/ml-xai-fairness-definitions-tradeoffs/) | 16 |
| Measuring and Reducing Bias | [Measuring and Reducing Bias](/practice/quiz/ml-xai-measuring-reducing-bias/) | 16 |
| Model Cards and Documentation | [Model Cards and Documentation](/practice/quiz/ml-xai-model-cards-documentation/) | 16 |
| Capstone: Audit a Model for Explainability and Fairness | [Capstone: Audit a Model for Explainability and Fairness](/practice/quiz/ml-xai-capstone-audit-fairness/) | 16 |

### Track 14: Privacy and Causal Inference

| Lesson | Quiz | Questions |
| :--- | :--- | ---: |
| How Models Leak Data | [How Models Leak Data](/practice/quiz/ml-priv-how-models-leak-data/) | 16 |
| Differential Privacy Basics | [Differential Privacy Basics](/practice/quiz/ml-priv-differential-privacy-basics/) | 16 |
| Training with Differential Privacy | [Training with Differential Privacy (DP-SGD)](/practice/quiz/ml-priv-training-with-dp-sgd/) | 16 |
| Federated Learning | [Federated Learning](/practice/quiz/ml-priv-federated-learning/) | 16 |
| Correlation, Causation and Confounders | [Correlation, Causation and Confounders](/practice/quiz/ml-priv-correlation-causation-confounders/) | 16 |
| Causal Graphs and Adjustment | [Causal Graphs and Adjustment](/practice/quiz/ml-priv-causal-graphs-adjustment/) | 16 |
| Estimating Effects from Observational Data | [Estimating Effects from Observational Data](/practice/quiz/ml-priv-observational-effect-estimation/) | 16 |
| Uplift Modelling and Heterogeneous Effects | [Uplift Modelling and Heterogeneous Effects](/practice/quiz/ml-priv-uplift-heterogeneous-effects/) | 16 |

<!-- quiz-table:end -->
