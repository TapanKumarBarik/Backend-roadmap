# ML upgrade tracker

Scope: every module of the ML course (`content/ml/`, 15 tracks, 142 modules: 114 written lessons and 28 placeholders). Each one is rebuilt to the standard in [ML_LESSON_STANDARD.md](ML_LESSON_STANDARD.md), one at a time, in the order of the waves below. Update the Status column after each module.

**What "modernized" means:** a hand-worked on-ramp and build-up ladder before the formula, a real named dataset, 3 or more figures drawn from data by a committed script, an interactive lab, programs whose output was run (and Run buttons checked in the page), exercises with computed answers, quiz and interview questions, checked sources, glossary terms.

**Status words:** DONE = rebuilt and committed; Next = being worked on; Old = written, not yet modernized; Old (v2) = good older format, needs figures and labs only; Placeholder = about 800 characters, to be written from nothing.

## Summary

Modernized: **38** of 142 (track 00: 10 of 11; track 01: 8 of 8; track 02: 10 of 10; track 03: 10 of 10; 00/00 is being rewritten by another session). Written in a newer format by another session on 2026-12-27 (commits da62986d, 70bf3415) and not yet reviewed against the standard: track 11 lessons 05-08 and tracks 12, 13, 14 (28 lessons, no longer placeholders). Old written lessons: 76. Placeholders: 0.

| Track | Scope | Lectures | Done | Order |
|---|---|---:|---:|---|
| 00 | Python data stack, visualization and EDA | 11 | 10 | Wave 4 (figures and labs only: the lessons are already good) |
| 01 | ML foundations and evaluation | 8 | 0 | Wave 4 (figures and labs only) |
| 02 | Math for ML | 10 | 0 | Wave 3 |
| 03 | Linear models and SVM | 10 | 2 | Wave 1 (pilot track) |
| 04 | Decision trees and gradient boosting | 11 | 0 | Wave 1 |
| 05 | Feature engineering and feature stores | 10 | 0 | Wave 2 |
| 06 | Unsupervised learning and anomaly detection | 10 | 0 | Wave 2 |
| 07 | Time-series forecasting | 10 | 0 | Wave 3 |
| 08 | Recommender systems and ranking | 10 | 0 | Wave 4 |
| 09 | Reinforcement learning and bandits | 9 | 0 | Wave 4 |
| 10 | MLOps, serving, drift and experimentation | 10 | 0 | Wave 3 |
| 11 | Probability and statistics for ML | 9 | 0 | Wave 2 (05-08 are still to be written) |
| 12 | Optimisation for ML | 8 | 0 | Wave 5 (all to be written) |
| 13 | Explainability and fairness | 8 | 0 | Wave 5 (all to be written) |
| 14 | Privacy and causal inference | 8 | 0 | Wave 5 (all to be written) |

## Order of work

1. Wave 1: tracks 03 and 04 (linear models, trees and boosting): the models interviews ask about.
2. Wave 2: track 11 modules 05-08 plus a regression-as-inference lesson; track 05 features; track 06 unsupervised.
3. Wave 3: track 02 math; track 07 time series; track 10 MLOps.
4. Wave 4: track 08 recommenders; track 09 RL; figures and labs for tracks 00 and 01.
5. Wave 5: tracks 12, 13, 14 (placeholders, written from nothing).

## Track 00: Python data stack, visualization and EDA

Set up a reproducible environment, then NumPy, pandas, Polars/DuckDB, cleaning, matplotlib/seaborn plots and a systematic EDA with leakage checks.

Order: Wave 4 (figures and labs only: the lessons are already good).

| # | Lecture | Status |
|---|---|---|
| 00 | Jupyter, uv, Virtual Environments, and Reproducible Setups | Old (v2) |
| 01 | NumPy Arrays: ndarray, Shapes, Dtypes, and Contiguous Memory | DONE |
| 02 | NumPy Indexing, Boolean Masks, Broadcasting, and Vectorization | DONE |
| 03 | NumPy Aggregations, Matrix Ops (@, linalg), and Generator RNG | DONE |
| 04 | Pandas Core: Series, DataFrame, .loc/.iloc, and CSV/Parquet I/O | DONE |
| 05 | Pandas Wrangling: groupby, merge, pivot, Reshaping, and Windows | DONE |
| 06 | Data Cleaning: Missingness, Duplicates, Strings, Dates, and Outliers | DONE |
| 07 | Polars LazyFrames and DuckDB for Larger-Than-Memory Tabular Data | DONE |
| 08 | Statistical Visualization with Matplotlib and Seaborn | DONE |
| 09 | Systematic EDA: Univariate, Bivariate, Correlations, and Audit Checks | DONE |
| 10 | Capstone: End-to-End EDA Report & Clean Parquet Dataset | DONE |

## Track 01: ML foundations and evaluation

What learning is, problem framing, splits and leakage, cross-validation, bias and variance, metrics, calibration, a baseline pipeline.

Order: Wave 4 (figures and labs only).

| # | Lecture | Status |
|---|---|---|
| 00 | What Is Machine Learning? Learning From Examples, Parameters, Loss, and Generalization | DONE |
| 01 | Problem Framing: Supervised, Unsupervised, Ranking, and RL | DONE |
| 02 | Train/Validation/Test Splits, Group Splits, and Data Leakage | DONE |
| 03 | Cross-Validation: K-Fold, Stratified, GroupKFold, and Time-Based | DONE |
| 04 | The Bias-Variance Tradeoff, Learning Curves, and Overfitting | DONE |
| 05 | Evaluation Metrics: Regression, Classification, and PR vs. ROC Curves | DONE |
| 06 | Probability Calibration (Platt, Isotonic) and Error Analysis | DONE |
| 07 | Capstone: End-to-End Baseline ML Pipeline | DONE |

## Track 02: Math for ML

Linear algebra, calculus, gradients, probability and Bayes, maximum likelihood, information theory, optimisers.

Order: Wave 3.

| # | Lecture | Status |
|---|---|---|
| 00 | Vectors, Matrices, and Linear Transformations | DONE |
| 01 | Norms, Dot Products, Projections, and Cosine Similarity | DONE |
| 02 | Eigenvalues, Eigenvectors, and Singular Value Decomposition (SVD) | DONE |
| 03 | Derivatives, Partial Derivatives, and the Multivariable Chain Rule | DONE |
| 04 | Gradients, Jacobians, Hessians, and Convexity | DONE |
| 05 | Gradient Descent: Batch, SGD, Momentum, and Adam | DONE |
| 06 | Probability Distributions, Expectation, and Bayes Theorem | DONE |
| 07 | Maximum Likelihood (MLE) and Maximum A Posteriori (MAP) Estimation | DONE |
| 08 | Information Theory: Entropy, KL Divergence, and Cross-Entropy | DONE |
| 09 | Capstone: Gradient Descent Optimizer from Scratch | DONE |

## Track 03: Linear models and SVM

Least squares, gradient descent, polynomial features, regularisation, logistic and softmax regression, class imbalance, SVM and kernels.

Order: Wave 1 (pilot track).

| # | Lecture | Status |
|---|---|---|
| 00 | Ordinary Least Squares and the Normal Equation | DONE (bca0772b) |
| 01 | Gradient Descent and Conditioning for Linear Regression | DONE (e739353b) |
| 02 | Polynomial Features, Basis Expansion, and Complexity | DONE |
| 03 | Regularization: Ridge (L2), Lasso (L1), and ElasticNet | DONE |
| 04 | Logistic Regression, Log-Loss, and Odds Ratios | DONE |
| 05 | Multiclass Classification: Softmax and One-vs-Rest | DONE |
| 06 | Handling Class Imbalance: Weights, Resampling, and Threshold Tuning | DONE |
| 07 | Support Vector Machines and Maximum-Margin Classifiers | DONE |
| 08 | The Kernel Trick, RBF Kernels, and Soft Margins | DONE |
| 09 | Capstone: Credit Risk and Fraud Baseline Model | DONE |

## Track 04: Decision trees and gradient boosting

Trees, pruning, bagging and forests, boosting, XGBoost, LightGBM, CatBoost, tuning, SHAP.

Order: Wave 1.

| # | Lecture | Status |
|---|---|---|
| 00 | Decision Trees: Gini Impurity, Entropy, and Information Gain | Old |
| 01 | CART Regression Trees, Depth Limits, and Cost-Complexity Pruning | Old |
| 02 | Bootstrap Aggregating (Bagging) and Random Forests | Old |
| 03 | Out-of-Bag Error and Permutation Feature Importance | Old |
| 04 | Boosting Intuition: From AdaBoost to Residual Fitting | Old |
| 05 | Gradient Boosted Decision Trees (GBDT) Internals | Old |
| 06 | XGBoost: Regularized Trees, Second-Order Splits, and Sparsity | Old |
| 07 | LightGBM and CatBoost: Histogram Splits and Ordered Categoricals | Old |
| 08 | Hyperparameter Tuning: Grid, Random, and Bayesian Search with Optuna | Old |
| 09 | Model Interpretability: SHAP Values and Partial Dependence | Old |
| 10 | Capstone: End-to-End Customer Churn Prediction with XGBoost and SHAP | Old |

## Track 05: Feature engineering and feature stores

Imputation, scaling, encoding, text and time features, selection, pipelines, leakage and skew, feature stores.

Order: Wave 2.

| # | Lecture | Status |
|---|---|---|
| 00 | Missing Values: Imputation Strategies and Missingness Signals | Old |
| 01 | Feature Scaling, Normalization, and Power Transforms | Old |
| 02 | Categorical Encoding: One-Hot, Ordinal, and Target Encoding | Old |
| 03 | Text and Temporal Features: TF-IDF, Lags, and Cyclical Transforms | Old |
| 04 | Feature Selection: Filter, Wrapper, and Embedded Methods | Old |
| 05 | Composable Feature Pipelines with ColumnTransformer & Scikit-Learn | Old |
| 06 | Preventing Training-Serving Skew and Target Leakage | Old |
| 07 | Data-Centric AI, Label Quality, and Synthetic Tabular Data | Old |
| 08 | Feature Stores: Offline/Online Dual Stores and Point-in-Time Joins | Old |
| 09 | Capstone: Leak-Free Enterprise Feature Pipeline | Old |

## Track 06: Unsupervised learning and anomaly detection

K-means, hierarchical, DBSCAN, mixtures and EM, PCA, t-SNE/UMAP, anomaly detection, cluster evaluation.

Order: Wave 2.

| # | Lecture | Status |
|---|---|---|
| 00 | K-Means Clustering, K-Means++ Initialization, and the Elbow Method | Old |
| 01 | Hierarchical Clustering, Linkage Criteria, and Dendrograms | Old |
| 02 | DBSCAN, HDBSCAN, and Density-Based Clustering | Old |
| 03 | Gaussian Mixture Models (GMM) and the Expectation-Maximization (EM) Algorithm | Old |
| 04 | Principal Component Analysis (PCA) & Kernel PCA | Old |
| 05 | t-SNE and UMAP for High-Dimensional Data | Old |
| 06 | Anomaly Detection: Isolation Forest and One-Class SVM | Old |
| 07 | Statistical Outlier Detection and Mahalanobis Distance | Old |
| 08 | Evaluating Clustering: Silhouette, Davies-Bouldin, and Validation Metrics | Old |
| 09 | Capstone: Enterprise Customer Segmentation and Streaming Anomaly Detection | Old |

## Track 07: Time-series forecasting

Trend and seasonality, ACF/PACF, time-based validation, ETS, ARIMA, Prophet, tabular ML for series, multi-horizon, intervals.

Order: Wave 3.

| # | Lecture | Status |
|---|---|---|
| 00 | Time Series Anatomy — Trend, Seasonality, and Stationarity | Old |
| 01 | Autocorrelation, ACF, PACF, and Seasonal Decomposition (STL) | Old |
| 02 | Time Series Cross-Validation, Expanding/Rolling Windows, and Purged Walk-Forward Splitting | Old |
| 03 | Exponential Smoothing, Holt-Winters, and the ETS State-Space Framework | Old |
| 04 | ARIMA, SARIMA, Invertibility, and State-Space Estimation | Old |
| 05 | Additive Trend Models, Generalized Additive Models (GAMs), and Prophet Architecture | Old |
| 06 | Tabular Machine Learning for Time Series — Lags, Rolling Windows, and Leak-Free Feature Pipelines | Old |
| 07 | Multi-Horizon Forecasting — Recursive, Direct, DirRec, and Joint (MIMO) Architectures | Old |
| 08 | Probabilistic Forecasting, Quantile Loss, and Conformal Prediction Intervals | Old |
| 09 | Capstone — Production Demand and Traffic Forecasting Microservice | Old |

## Track 08: Recommender systems and ranking

Retrieval and re-ranking, content-based, collaborative filtering, matrix factorisation, cold start, learning to rank, two-tower, metrics.

Order: Wave 4.

| # | Lecture | Status |
|---|---|---|
| 00 | Anatomy of Modern Recommender Systems: Retrieval, Scoring, and Re-Ranking | Old |
| 01 | Popularity Baselines, Content-Based Filtering, and TF-IDF Recommenders | Old |
| 02 | Neighborhood Collaborative Filtering: User-kNN and Item-kNN | Old |
| 03 | Matrix Factorization: SVD, Regularized ALS, and Implicit Feedback | Old |
| 04 | Solving Cold-Start, Position Bias, and Exposure Skew | Old |
| 05 | Learning to Rank: Pointwise, Pairwise, and Listwise Formulations | Old |
| 06 | Two-Tower Candidate Generation and Vector ANN Indexes | Old |
| 07 | Heavy Ranking, Calibration, and Feature Crossing: DLRM and MMoE | Old |
| 08 | Ranking Metrics: NDCG, MAP, MRR, Beyond-Accuracy, and Online Evaluation | Old |
| 09 | Capstone: Production Two-Stage Personalized Feed Ranker | Old |

## Track 09: Reinforcement learning and bandits

MDPs, bandits, contextual bandits, dynamic programming, Q-learning, DQN, policy gradients, PPO.

Order: Wave 4.

| # | Lecture | Status |
|---|---|---|
| 00 | Markov Decision Processes: States, Actions, Rewards, and Policies | Old |
| 01 | Multi-Armed Bandits: Epsilon-Greedy, UCB, and Thompson Sampling | Old |
| 02 | Contextual Bandits for Recommendations and Ads | Old |
| 03 | Dynamic Programming: Value and Policy Iteration | Old |
| 04 | Model-Free Control: Monte Carlo, SARSA, and Q-Learning | Old |
| 05 | Deep Q-Networks (DQN): Experience Replay and Target Networks | Old |
| 06 | Policy Gradients, REINFORCE, and Baseline Variance Reduction | Old |
| 07 | Actor-Critic Methods, GAE, and Proximal Policy Optimization (PPO) | Old |
| 08 | Capstone: Production Contextual Bandit Routing Engine | Old |

## Track 10: MLOps, serving, drift and experimentation

ML systems, MLflow, versioning, retraining, testing, serving, rollouts, drift monitoring, A/B testing.

Order: Wave 3.

| # | Lecture | Status |
|---|---|---|
| 00 | ML Systems Architecture: The Code, Data, and Model Triad | Old |
| 01 | Experiment Tracking and Model Registries with MLflow | Old |
| 02 | Data and Artifact Versioning: DVC and Lakehouse | Old |
| 03 | Reproducible Training and Automated Retraining Pipelines | Old |
| 04 | Testing ML Systems: Data Invariance and Behavioral Tests | Old |
| 05 | Batch vs. Real-Time Inference: ONNX, TensorRT, and Triton | Old |
| 06 | Safe ML Rollouts: Canary, Shadow, and Blue-Green Deployments | Old |
| 07 | Monitoring Data Drift, Concept Drift, PSI, and Label Delay | Old |
| 08 | Online Experimentation: A/B Testing and Safety Guardrails | Old |
| 09 | Capstone: Production MLOps Deployment and Automated Drift Monitoring Platform | Old |

## Track 11: Probability and statistics for ML

Samples, LLN and CLT, estimation, confidence intervals, hypothesis tests, then A/B maths, Bayesian inference, bootstrap, capstone.

Order: Wave 2 (05-08 are still to be written).

| # | Lecture | Status |
|---|---|---|
| 00 | From Samples to Populations: What a Sample Can and Cannot Tell You | Old (v2) |
| 01 | The Law of Large Numbers and the Central Limit Theorem: Why Averages Work, and When They Do Not | Old (v2) |
| 02 | Estimation: Bias, Variance and Maximum Likelihood: Turning a Sample into a Good Guess | Old (v2) |
| 03 | Confidence Intervals: What "95%" Does and Does Not Mean | Old (v2) |
| 04 | Hypothesis Testing, P-Values and Power: What a Significant Result Does and Does Not Tell You | Old (v2) |
| 05 | The Maths of A/B Tests | Written 2026-12-27 (unreviewed) |
| 06 | Bayesian Inference: Priors and Posteriors | Written 2026-12-27 (unreviewed) |
| 07 | The Bootstrap and Resampling | Written 2026-12-27 (unreviewed) |
| 08 | Capstone: Analyse an Experiment End to End | Written 2026-12-27 (unreviewed) |

## Track 12: Optimisation for ML

Convexity, convergence, constraints and Lagrange, KKT, Newton, stochastic methods, non-convex landscapes.

Order: Wave 5 (all to be written).

| # | Lecture | Status |
|---|---|---|
| 00 | Optimisation Problems and What Makes Them Hard | Written 2026-12-27 (unreviewed) |
| 01 | Convex Sets and Convex Functions | Written 2026-12-27 (unreviewed) |
| 02 | Gradient Descent: Convergence and Step Sizes | Written 2026-12-27 (unreviewed) |
| 03 | Constrained Optimisation and Lagrange Multipliers | Written 2026-12-27 (unreviewed) |
| 04 | Duality and the KKT Conditions | Written 2026-12-27 (unreviewed) |
| 05 | Second-Order Methods: Newton and Quasi-Newton | Written 2026-12-27 (unreviewed) |
| 06 | Stochastic Optimisation: SGD, Momentum and Adaptive Methods | Written 2026-12-27 (unreviewed) |
| 07 | Non-Convex Landscapes in Deep Learning | Written 2026-12-27 (unreviewed) |

## Track 13: Explainability and fairness

Why explain, global explanations, SHAP, LIME and counterfactuals, fairness definitions, bias, model cards, audit.

Order: Wave 5 (all to be written).

| # | Lecture | Status |
|---|---|---|
| 00 | Why Explain a Model | Written 2026-12-27 (unreviewed) |
| 01 | Global Explanations: Importance and Partial Dependence | Written 2026-12-27 (unreviewed) |
| 02 | SHAP Values | Written 2026-12-27 (unreviewed) |
| 03 | LIME and Counterfactual Explanations | Written 2026-12-27 (unreviewed) |
| 04 | Fairness: Definitions and Trade-Offs | Written 2026-12-27 (unreviewed) |
| 05 | Measuring and Reducing Bias | Written 2026-12-27 (unreviewed) |
| 06 | Model Cards and Documentation | Written 2026-12-27 (unreviewed) |
| 07 | Capstone: Audit a Model for Explainability and Fairness | Written 2026-12-27 (unreviewed) |

## Track 14: Privacy and causal inference

Data leakage from models, differential privacy, federated learning, causal graphs, effect estimation, uplift.

Order: Wave 5 (all to be written).

| # | Lecture | Status |
|---|---|---|
| 00 | How Models Leak Data | Written 2026-12-27 (unreviewed) |
| 01 | Differential Privacy Basics | Written 2026-12-27 (unreviewed) |
| 02 | Training with Differential Privacy | Written 2026-12-27 (unreviewed) |
| 03 | Federated Learning | Written 2026-12-27 (unreviewed) |
| 04 | Correlation, Causation and Confounders | Written 2026-12-27 (unreviewed) |
| 05 | Causal Graphs and Adjustment | Written 2026-12-27 (unreviewed) |
| 06 | Estimating Effects from Observational Data | Written 2026-12-27 (unreviewed) |
| 07 | Uplift Modelling and Heterogeneous Effects | Written 2026-12-27 (unreviewed) |
