# Machine Learning: Data Stack & EDA → Math → Classical ML → Applied Systems → Production MLOps

A practical, engineering-first curriculum starting with the Python data stack (NumPy, Pandas, Polars, Matplotlib/Seaborn, and systematic EDA), progressing through mathematical foundations, classical and ensemble models (scikit-learn, XGBoost, LightGBM), feature engineering and feature stores, unsupervised learning, time series, recommender systems, reinforcement learning, and production MLOps, with tracks on probability and statistics, optimisation, explainability and fairness, and privacy and causal inference.

> **Build status:** All 15 tracks (00 to 14, 142 lessons) are written, with code you can run, diagrams and practice questions. Tracks 01 to 03 and most of track 00 have been rebuilt to the newest lesson standard; the rest are being rebuilt one track at a time. Deep neural architectures continue in [Neural Networks](../neural-networks/README.md) and LLM systems in [GenAI Engineering](../genai/README.md).

## Tracks (15 tracks, 142 lessons, all written)

| # | Track | Modules | Status |
|---|---|---|---|
| **00** | [Python Data Stack, Visualization & EDA](00-python-data-stack-and-eda/README.md) | 11 | Complete |
| **01** | [ML Foundations & Evaluation](01-ml-foundations-and-evaluation/README.md) | 8 | Complete |
| **02** | [Math for Machine Learning](02-math-for-machine-learning/README.md) | 10 | Complete |
| **03** | [Linear Models & Support Vector Machines](03-linear-models-and-svm/README.md) | 10 | Complete |
| **04** | [Decision Trees & Gradient Boosting](04-decision-trees-and-gradient-boosting/README.md) | 11 | Complete |
| **05** | [Feature Engineering & Feature Stores](05-feature-engineering-and-feature-stores/README.md) | 10 | Complete |
| **06** | [Unsupervised Learning & Anomaly Detection](06-unsupervised-learning-and-anomaly-detection/README.md) | 10 | Complete |
| **07** | [Time Series Forecasting](07-time-series-forecasting/README.md) | 10 | Complete |
| **08** | [Recommender Systems & Ranking](08-recommender-systems-and-ranking/README.md) | 10 | Complete |
| **09** | [Reinforcement Learning & Bandits](09-reinforcement-learning-and-bandits/README.md) | 9 | Complete |
| **10** | [MLOps, Serving, Drift & Experimentation](10-mlops-serving-drift-and-experimentation/README.md) | 10 | Complete |
| **11** | [Probability and Statistics for ML](11-probability-and-statistics-for-ml/README.md) | 9 | Complete |
| **12** | [Optimisation for ML](12-optimisation-for-ml/README.md) | 8 | Complete |
| **13** | [Explainability and Fairness](13-explainability-and-fairness/README.md) | 8 | Complete |
| **14** | [Privacy and Causal Inference](14-privacy-and-causal-inference/README.md) | 8 | Complete |

## In what order to study it

The track numbers are the order the folders were created in, not the best order to study them. The sidebar groups the tracks in the order below; you do not need to finish a track before moving on, and you can come back to the statistics and optimisation tracks when a lesson asks for them.

| Step | Tracks | What you can do afterwards |
|---|---|---|
| 1. Getting started | [Python refresher](../learn/00-python-refresher/README.md), 00, the first lessons of 01 | Read a dataset and build a first prediction |
| 2. Foundations | 02, and 01 to the end | Read the mathematics of a model and evaluate one honestly |
| 3. Classical models | 03, then 04 | Train and compare linear models, SVMs, forests and boosted trees |
| 4. Statistics and optimisation | 11, 12 | Put an interval on a result, run a test, understand why training converges |
| 5. Applied ML | 05, 06, 07, 08 | Engineer features, find structure without labels, forecast, recommend |
| 6. Responsible ML | 13, 14 | Explain a model, measure unfairness, limit what it leaks, ask what a change causes |
| 7. Reinforcement learning and production | 09, 10 | Learn from feedback, then deploy, monitor and test a model live |

## Three ways in

Pick the route that matches why you are here. Each names the lessons to read first, the ones that can wait, and the project that finishes it.

**You are new to machine learning**

1. Start with the [Python refresher](../learn/00-python-refresher/README.md), then [NumPy arrays](00-python-data-stack-and-eda/01-numpy-ndarrays-dtypes-and-memory-layout/README.md), [pandas](00-python-data-stack-and-eda/04-pandas-series-dataframes-and-indexing/README.md) and [data cleaning](00-python-data-stack-and-eda/06-data-cleaning-missing-values-and-outliers/README.md).
2. Then [What Is Machine Learning?](01-ml-foundations-and-evaluation/00-what-is-machine-learning/README.md), [splits and leakage](01-ml-foundations-and-evaluation/02-train-validation-test-splits-and-data-leakage/README.md), [evaluation metrics](01-ml-foundations-and-evaluation/05-evaluation-metrics-regression-and-classification/README.md) and [logistic regression](03-linear-models-and-svm/04-logistic-regression-and-odds-ratios/README.md).
3. Can wait: the NumPy and pandas internals, Polars and DuckDB, the SVM and kernel lessons.
4. Finish with the [end-to-end baseline pipeline](01-ml-foundations-and-evaluation/07-capstone-end-to-end-baseline-pipeline/README.md).

**You are a backend engineer who will ship models**

1. [pandas](00-python-data-stack-and-eda/04-pandas-series-dataframes-and-indexing/README.md) and [data cleaning](00-python-data-stack-and-eda/06-data-cleaning-missing-values-and-outliers/README.md), then [splits and leakage](01-ml-foundations-and-evaluation/02-train-validation-test-splits-and-data-leakage/README.md) and the [baseline pipeline](01-ml-foundations-and-evaluation/07-capstone-end-to-end-baseline-pipeline/README.md).
2. Feature pipelines: [scikit-learn pipelines](05-feature-engineering-and-feature-stores/05-sklearn-pipelines-and-column-transformers/README.md), [training-serving skew and target leakage](05-feature-engineering-and-feature-stores/06-preventing-training-serving-skew-and-target-leakage/README.md), [feature stores](05-feature-engineering-and-feature-stores/08-feature-stores-offline-online-and-point-in-time-joins/README.md).
3. Deployment: [the ML systems triad](10-mlops-serving-drift-and-experimentation/00-ml-systems-architecture-code-data-model-triad/README.md), [batch and real-time serving](10-mlops-serving-drift-and-experimentation/05-batch-vs-real-time-inference-and-onnx-triton/README.md), [safe rollouts](10-mlops-serving-drift-and-experimentation/06-deployment-patterns-canary-shadow-and-blue-green/README.md), [drift monitoring](10-mlops-serving-drift-and-experimentation/07-monitoring-data-drift-concept-drift-and-psi-ks/README.md).
4. Can wait: the derivations in tracks 02 and 04, reinforcement learning, recommenders.
5. Finish with the [production inference and drift monitor](10-mlops-serving-drift-and-experimentation/09-capstone-production-ml-pipeline-and-drift-monitor/README.md).

**You are preparing for interviews**

1. The mathematics: [gradients and convexity](02-math-for-machine-learning/04-gradients-jacobians-and-hessians/README.md), [probability and Bayes](02-math-for-machine-learning/06-probability-distributions-and-bayes-theorem/README.md), [MLE and MAP](02-math-for-machine-learning/07-maximum-likelihood-and-map-estimation/README.md).
2. The models: [regularization](03-linear-models-and-svm/03-regularization-ridge-lasso-and-elasticnet/README.md), [logistic regression](03-linear-models-and-svm/04-logistic-regression-and-odds-ratios/README.md), [bagging and random forests](04-decision-trees-and-gradient-boosting/02-bagging-and-random-forests/README.md), [gradient boosting](04-decision-trees-and-gradient-boosting/05-gradient-boosted-decision-trees-gbdt-math/README.md), then the [bias-variance tradeoff](01-ml-foundations-and-evaluation/04-bias-variance-tradeoff-underfitting-overfitting/README.md) and [metrics](01-ml-foundations-and-evaluation/05-evaluation-metrics-regression-and-classification/README.md).
3. Practice: the [ML practice workbook](PRACTICE.md) and the practice pages on the site.
4. Can wait: Polars, feature stores, the framework-specific MLOps lessons.
5. Finish with the [credit risk and fraud baseline](03-linear-models-and-svm/09-capstone-credit-risk-and-fraud-baseline/README.md).

## One problem across the whole curriculum

If you would rather keep one problem for the whole course than finish a separate capstone per track, follow [the churn project](PROJECT.md): eleven stages, from a clean table to a deployed, monitored and defended model, each stage tied to the lessons that teach it.
