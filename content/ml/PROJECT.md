# The Churn Project: One Customer Problem Across the Curriculum

Most lessons in this curriculum end in their own capstone, each with its own data. This page is the other way through the material: one problem, kept for the whole course, so that you see how a decision changes as your tools get better. A subscription company wants to know which customers will cancel in the next 30 days and what it should do about it. You answer that question at eleven points of the curriculum, each time with what you have just learned, and you keep every answer.

## What You Will Learn

- Carry one problem from a raw table to a deployed, monitored, explained and defended model.
- See, with your own numbers, what each technique changes: a baseline, a better model, leak-free features, an honest threshold, a fairness check, a causal estimate.
- Finish with a folder you can show someone: code, checks, and a one-page decision memo.

## Before You Start

- You can write Python and use a terminal. Nothing else is assumed: every stage names the lessons that teach what it needs, and you do a stage when you have read them.
- The data is **synthetic**: the generator `churn_data.py` of the [Track 04 capstone](04-decision-trees-and-gradient-boosting/10-capstone-churn-prediction-with-xgboost-and-shap/README.md) (section 4, "Starter files") writes `churn.csv` with 6,000 accounts and a 15.3% churn rate. No conclusion drawn from it is a statement about real customers. Run the generator once and keep the CSV and the seed in your project folder.
- Make one folder, `churn-project/`, with a sub-folder per stage (`stage-01`, `stage-02`, ...). A stage is done when its "Done when" line is true for your folder.

## The Eleven Stages

| Stage | Track | You build | Learn it in | Done when |
|---|---|---|---|---|
| 1 | 00 | A clean customer table and a findings report | [EDA and cleaning capstone](00-python-data-stack-and-eda/10-capstone-end-to-end-eda-and-data-cleaning-report/README.md) | Every column has a type, a missing-value rule and a written reason; the report names three findings that would change a decision |
| 2 | 01 | A baseline and an evaluation plan | [Baseline pipeline capstone](01-ml-foundations-and-evaluation/07-capstone-end-to-end-baseline-pipeline/README.md) | The plan names the split, the metric and the score date before any model is trained, and the baseline's number is written down |
| 3 | 02 | A loss function and a gradient-descent optimiser written by hand | [Gradient descent from scratch](02-math-for-machine-learning/09-capstone-gradient-descent-from-scratch/README.md) | Your optimiser reaches the same loss as a library or closed-form solution on the same data, and you can say why the two differ in the last digits |
| 4 | 03 | A logistic regression model and its odds ratios | [Logistic regression and odds ratios](03-linear-models-and-svm/04-logistic-regression-and-odds-ratios/README.md) | It beats the baseline of stage 2 on the metric you chose, and each coefficient is explained in a sentence a manager can read |
| 5 | 04 | A gradient-boosted model, compared with stage 4 | [Churn prediction with XGBoost and SHAP](04-decision-trees-and-gradient-boosting/10-capstone-churn-prediction-with-xgboost-and-shap/README.md) | Both models are scored on the same untouched test partition, once, and you report whether boosting was worth its cost |
| 6 | 05 | A reusable feature pipeline with no leakage | [Leak-free feature pipeline](05-feature-engineering-and-feature-stores/09-capstone-leak-free-feature-pipeline/README.md) | One object turns raw rows into features for training and for serving, and a deliberately leaky version scores higher offline than yours |
| 7 | 06 | Customer segments | [Customer segmentation](06-unsupervised-learning-and-anomaly-detection/09-capstone-customer-segmentation-and-anomaly-detector/README.md) | You can say what each segment is, how stable it is across seeds, and whether it helps the retention team |
| 8 | 11 | Confidence intervals and a test design | [Analyse an experiment end to end](11-probability-and-statistics-for-ml/08-capstone-analyse-an-experiment-end-to-end/README.md) | A retention offer has a sample size, an interval for its effect and a stopping rule, written before the experiment starts |
| 9 | 13 | An explanation and a fairness audit | [Audit a model for explainability and fairness](13-explainability-and-fairness/07-capstone-audit-a-model-for-explainability-and-fairness/README.md) | A model card names the groups checked, the gaps found and the ones you could not check |
| 10 | 14 | An estimate of who benefits from the offer | [Uplift modelling and heterogeneous effects](14-privacy-and-causal-inference/07-uplift-modelling-and-heterogeneous-effects/README.md) | You separate customers who respond from customers who would have stayed anyway, and say which assumptions the estimate needs |
| 11 | 10 | Deployment, monitoring and a rollback plan | [Production inference and drift monitor](10-mlops-serving-drift-and-experimentation/09-capstone-production-ml-pipeline-and-drift-monitor/README.md) | A script serves the stage-6 pipeline and the stage-5 model, a drift check fires on a shifted copy of the data, and a written rollback step names who does what |

Tracks 07 (forecasting), 08 (recommenders), 09 (reinforcement learning) and 12 (optimisation) have their own capstones and no stage here: they answer other questions. The churn problem has no time series to forecast and no list to rank.

## The Last Page: The Decision Memo

When stage 11 is done, write one page for the head of retention. It states what you recommend (who to contact, with what offer, at what cost), the evidence for it from stages 5, 8 and 10, the risks from stages 9 and 11, and what you did not check. A recommendation without the last sentence is not finished.

## How to Check Yourself

- Compare stages 4 and 5 on the same partition: if your logistic regression is within a few points of the boosted model on the metric you chose, say so in the memo. That is a result, not a failure.
- Re-run stage 1 to 5 with a different seed. If a conclusion changes, it was a coin flip, and the memo must not rest on it.
- Ask a friend to run `python` on your folder from a clean checkout. If it does not run, stage 11 is not done.

## Next

Start with [stage 1](00-python-data-stack-and-eda/10-capstone-end-to-end-eda-and-data-cleaning-report/README.md) when you have finished Track 00, or read the [curriculum overview](README.md) to choose your route.
