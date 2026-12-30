# Track 04: Decision Trees & Gradient Boosting

Start with one decision tree and work out its first split by hand. Then compare a random forest, which averages the predictions of trees fitted separately, with gradient boosting, which adds trees to improve the current model.

Before comparing models, review [training and test splits](../01-ml-foundations-and-evaluation/02-train-validation-test-splits-and-data-leakage/README.md) and [feature pipelines](../05-feature-engineering-and-feature-stores/05-sklearn-pipelines-and-column-transformers/README.md). Keep the validation rows and the metric fixed as you try different tree depths and learning rates.

In the [churn capstone](10-capstone-churn-prediction-with-xgboost-and-shap/README.md), complete the leakage and calibration checks before comparing the boosted model with the linear baseline. As a stretch, add a random forest with the same split and feature availability rules. Report the change in predictive quality and whether it changes the contact decision.

## Modules

1. [Decision Trees: Gini Impurity, Entropy, and Information Gain](00-decision-trees-gini-entropy-and-information-gain/README.md)
1. [CART Regression Trees, Depth Limits, and Cost-Complexity Pruning](01-pruning-depth-limits-and-regression-trees/README.md)
1. [Bootstrap Aggregating (Bagging) and Random Forests](02-bagging-and-random-forests/README.md)
1. [Out-of-Bag Error and Permutation Feature Importance](03-out-of-bag-error-and-feature-importance/README.md)
1. [Boosting Intuition: From AdaBoost to Residual Fitting](04-boosting-intuition-adaboost-to-residual-fitting/README.md)
1. [Gradient Boosted Decision Trees (GBDT) Internals](05-gradient-boosted-decision-trees-gbdt-math/README.md)
1. [XGBoost: Regularized Trees, Second-Order Splits, and Sparsity](06-xgboost-regularized-trees-and-sparsity/README.md)
1. [LightGBM and CatBoost: Histogram Splits and Ordered Categoricals](07-lightgbm-and-catboost-categoricals-and-speed/README.md)
1. [Hyperparameter Tuning: Grid, Random, and Bayesian Search with Optuna](08-hyperparameter-tuning-grid-random-and-optuna/README.md)
1. [Model Interpretability: SHAP Values and Partial Dependence](09-model-interpretability-shap-and-partial-dependence/README.md)
1. [Capstone: Customer Churn Prediction with XGBoost and SHAP](10-capstone-churn-prediction-with-xgboost-and-shap/README.md)
