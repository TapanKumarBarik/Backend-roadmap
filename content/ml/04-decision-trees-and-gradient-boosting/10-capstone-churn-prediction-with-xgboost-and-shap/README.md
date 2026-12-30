# Module 10: Capstone: End-to-End Customer Churn Prediction with XGBoost and SHAP

**Optional warm-up:** [Download the 04-tree-split starter and checker](/downloads/ml/04-tree-split.zip). Extract it, complete `starter.py`, and run `python check.py`. This small check prepares one skill for the full assignment below.

<!-- hero: hld -->
**Track 04: Decision Trees & Gradient Boosting · Lesson 11 of 11**

## What You Will Learn

- Work out by hand, from a table of payoffs, which accounts a retention team should contact, and say why the threshold is 0.10 and not 0.50.
- Build a churn pipeline in five milestones and prove each one: `python checks.py all` prints five PASS lines (four disjoint partitions, no leaked column, calibrated probabilities, a threshold from the costs, one test evaluation).
- Turn a score into an action: list the actionable drivers of one account's risk with TreeSHAP, and say what SHAP does not tell you.

## Before You Start

- [Module 06: XGBoost: Regularized Trees and Sparsity](../06-xgboost-regularized-trees-and-sparsity/README.md) for what the model is.
- [Module 08: Hyperparameter Tuning](../08-hyperparameter-tuning-grid-random-and-optuna/README.md) for the Optuna search in the reference solution (the assignment itself does not need it).
- [Module 09: Model Interpretability: SHAP Values and Partial Dependence](../09-model-interpretability-shap-and-partial-dependence/README.md) for what a SHAP value is.
- [Track 01, Module 02: Train, Validation and Test Splits and Data Leakage](../../01-ml-foundations-and-evaluation/02-train-validation-test-splits-and-data-leakage/README.md) and [Module 06: Probability Calibration and Error Analysis](../../01-ml-foundations-and-evaluation/06-probability-calibration-and-error-analysis/README.md), the two ideas this capstone leans on most.
- You can read Python with pandas and scikit-learn. Who this is for: engineers who will build, or review, a model whose output triggers an action that costs money.

## How to Read This Lesson

| Level | Sections | Reading time | You will be able to |
|---|---|---:|---|
| Core | 1 to 3 | about 12 minutes | Read the assignment, decide by hand whom to contact, and know what you must hand in |
| Hands-on | 4 to 9 and 14 | about 15 minutes, plus the build (2 to 4 hours) and the practice questions | Build the five milestones, run the reference solution, read SHAP output, and fix the usual mistakes |
| Advanced | 10 to 13, and the last group of questions in 14 | about 8 minutes, optional | Derive the threshold, explain point-in-time features, uplift and governance of explanations in an interview |

Reading time counts the prose at 200 words a minute; code, output and the build itself take longer.

## In 60 Seconds

A churn model is useful only if it changes a decision, so this capstone ends in dollars, not in a score. You get 6,000 synthetic accounts, 919 of which (15.3%) cancel in the next 30 days. You build a pipeline that holds out data for four different jobs, keeps a leaked column out of the model, makes the probabilities mean what they say, and contacts an account only when its expected gain beats the cost of a contact: the probability of churn times 0.40 times \$10,000 must reach \$400, so the threshold is 0.10. On 1,200 test accounts that nothing had touched, the threshold chosen on validation earned \$404,000; the default 0.50 earned \$156,000. The number that tells you it worked is the one on the test partition, in dollars.

| Test partition, 1,200 accounts | Accounts contacted | Dollars added against contacting nobody |
|---|---:|---:|
| Contact nobody | 0 | 0 |
| Threshold 0.50 | 80 | 156,000 |
| Contact everybody | 1,200 | 256,000 |
| Threshold 0.09 (chosen on validation) | 610 | 404,000 |

```mermaid
flowchart TD
    A["M1: four partitions,<br/>no leaked column"] --> B["M2: a model inside<br/>a Pipeline"]
    B --> C["M3: calibrate on<br/>its own partition"]
    C --> D["M4: a threshold from<br/>the payoff table"]
    D --> E["M5: one test evaluation<br/>and an action card"]
```

> [!TIP]
> **The Golden Rule of a Churn Model:** A churn model is a way of spending a retention budget. Score only with what is known on the day you score, make the probabilities mean what they say, contact an account when its expected gain beats the cost of the contact, and judge the whole thing once, in dollars, on data that played no part in any choice.

---

## 1. The Assignment (Core)

### The Business Problem

A company sells a subscription to an analytics tool. Every month its customer-success team can contact some accounts with a retention offer: a call from a senior engineer and a discount. A contact costs money whether or not the account was going to leave, and it works only on some of the accounts that were.

Your job: on a score date $S$, give every account the probability that it cancels in the next 30 days, and decide whom to contact.

> **A constructed scenario, not a documented case.** The company, the data and the three payoff numbers below are invented for this assignment. The mechanisms they exercise (a leaked column, probabilities that are not probabilities, a threshold taken from the costs) are real and well documented; the figures are not from any company.

| Payoff number | Symbol | Value | Meaning |
|---|---|---:|---|
| Lifetime value of an account that stays | $LTV$ | \$10,000 | What a saved account is worth |
| Cost of one contact | $C$ | \$400 | Paid for every contact, saved or not |
| Save rate | $p_{\text{save}}$ | 0.40 | Share of contacted accounts that would have cancelled and stay instead |

### The Data

`churn_data.py` (section 4) writes `churn.csv`: 6,000 accounts, 919 churners (15.3%). **It is synthetic**: a logistic model of the columns below plus a noise term that stands for everything nobody recorded, so the best honest ROC-AUC is about 0.8, not 1.0. A model that scores much higher has found something it should not have.

| Column | Meaning | Known on the score date? | Can the team act on it? |
|---|---|---|---|
| `account_id` | Identifier | Yes, but it carries no signal | No |
| `tenure_months` | Months since signup | Yes | No |
| `plan` | `annual_enterprise`, `multi_year_custom` or `monthly_flex` | Yes | No |
| `industry` | `fintech`, `healthcare`, `ecommerce` or `manufacturing` | Yes | No |
| `contract_value_k` | Contract value, thousands of dollars a year | Yes | No |
| `login_change_pct` | Change in logins against the quarter before, in percent | Yes | Yes (usage review) |
| `open_tickets` | Unresolved support tickets | Yes | Yes (escalate) |
| `feature_adoption` | Share of the core features used, 0 to 100 | Yes | Yes (training) |
| `last_nps` | Last survey score, 0 to 10; missing for 29.6% of the accounts, and more often for those who leave (55% against 25%) | Yes | A score, not a lever |
| `cancel_page_views_30d` | Views of the "cancel my plan" page, counted in the 30 days up to the export, which is the end of the outcome window | **No: read the sentence again** | No |
| `churned` | 1 if the account cancelled in the 30 days after $S$ | The label | n/a |

### The Constraints

1. Use only what is known on the score date. A column counted after $S$ is forbidden whatever it scores.
2. Use four disjoint partitions, each with one job (the table below), and evaluate on the test partition once.
3. Anything fitted to data (the encoder, the model, the calibrator) is fitted on the right partition only, and the preprocessing sits inside a scikit-learn `Pipeline`.
4. Use the payoff numbers above; the threshold comes from them, not from 0.50.
5. Python 3.13 and the versions in section 4. On the laptop used for this lesson the five checks take a few seconds and the reference solution, with its 30-trial Optuna search, about 20 seconds.

| Partition | Rows | Used for | Never used for |
|---|---:|---|---|
| Train | 3,000 | Fitting the encoder and the trees | Calibration, the threshold |
| Validation | 900 | Early stopping (how many trees), then the threshold | Calibration, the final report |
| Calibration | 900 | Fitting the Platt calibrator | Anything else |
| Test | 1,200 | One evaluation at the end, with everything frozen | Any decision |

---

## 2. By Hand: Who Should the Team Contact? (Core)

Before any code, the decision. Here is a table of eight accounts. **It is constructed for this lesson, it is not from the data set**: each account has the model's calibrated probability of cancelling and what really happened.

| Account | A | B | C | D | E | F | G | H |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Calibrated probability $p$ | 0.85 | 0.60 | 0.35 | 0.22 | 0.15 | 0.12 | 0.08 | 0.03 |
| Did it cancel? | yes | no | yes | no | yes | no | no | no |

**The payoffs.** Every payoff is measured against one baseline, contacting nobody, in which a churner leaves and takes its value with it. A contact on an account that was going to leave gains $p_{\text{save}} \cdot LTV - C$; a contact on an account that was staying loses $C$; no contact adds nothing either way.

**The expected value of contacting an account** whose probability of churning is $p$:

$$\mathbb{E}[\text{gain}] = p\,(p_{\text{save}} \cdot LTV - C) + (1-p)(-C) = p \cdot p_{\text{save}} \cdot LTV - C$$

It is worth contacting when this is at least zero, that is when $p \ge \tau^* = \dfrac{C}{p_{\text{save}} \cdot LTV}$.

| Symbol | Meaning |
|---|---|
| $p$ | Calibrated probability that the account cancels, between 0 and 1 |
| $LTV$ | Lifetime value of an account that stays, in dollars |
| $C$ | Cost of one contact, in dollars |
| $p_{\text{save}}$ | Probability that a contacted churner stays |
| $\tau^*$ | The threshold: contact when $p \ge \tau^*$ |

**Substitution:** $\tau^* = \dfrac{400}{0.40 \times 10{,}000} = \dfrac{400}{4{,}000} = 0.10$. Account F ($p = 0.12$) is worth $0.12 \times 4{,}000 - 400 = +80$ on average, and account G ($p = 0.08$) is worth $-80$.

**Questions to answer before you run anything:**

- Why is contacting an account with a 12% chance of leaving worth it, when 88% of such accounts stay?
- What happens to $\tau^*$ if the contact cost doubles? If the save rate halves?
- What does the formula assume about $p$? (If $p$ is not a probability, the rule is wrong however clever the model.)

**Predict.** Which of the thresholds 0.50, 0.20, 0.10, 0.05 and 0.00 earns the most on these eight accounts? Write your answer down, then run the program.

<details>
<summary>Answer to Predict</summary>

0.10 earns \$9,600, the most of the five. Contacting at 0.10 reaches A, B, C, D, E and F: three churners (A, C, E) gain \$3,600 each, three stayers (B, D, F) cost \$400 each. Moving to 0.05 adds account G, a stayer, and loses \$400.

</details>

**Run.**

```python
"""Who should the retention team call? Eight accounts, CONSTRUCTED for this lesson (not from the data set), each with the model's calibrated
probability of cancelling and what really happened. Payoffs are measured against one baseline: contacting nobody."""
LTV, COST, SAVE = 10_000, 400, 0.40          # lifetime value, cost of one contact, share of contacted churners who stay

accounts = [  # (calibrated probability of churn, did it churn?)
    (0.85, 1), (0.60, 0), (0.35, 1), (0.22, 0), (0.15, 1), (0.12, 0), (0.08, 0), (0.03, 0),
]
gain_if_churner = round(SAVE * LTV) - COST          # contacted and was going to leave: 0.40 x 10,000 - 400
loss_if_stayer = -COST                       # contacted but was staying: the contact is wasted
print(f"contacting a churner adds {gain_if_churner:,}; contacting a stayer adds {loss_if_stayer:,}; contacting nobody adds 0")

print("\nexpected value of contacting each account = p x 4,000 - 400")
for p, y in accounts:
    print(f"  p = {p:.2f}   expected {p * SAVE * LTV - COST:>7,.0f}   (it {'churned' if y else 'stayed'})")


def utility(threshold):
    total = 0
    for p, y in accounts:
        if p >= threshold:
            total += gain_if_churner if y else loss_if_stayer
    return total


print("\nwhat really happened, for each threshold (contact when p >= threshold)")
for threshold in (0.50, 0.20, 0.10, 0.05, 0.00):
    contacted = sum(1 for p, _ in accounts if p >= threshold)
    print(f"  threshold {threshold:.2f}: contact {contacted} accounts, utility {utility(threshold):>7,}")
print(f"\nthe rule 'contact when p x {round(SAVE * LTV):,} >= {COST}' means p >= {COST / (SAVE * LTV):.2f}")
```

Output:

```text
contacting a churner adds 3,600; contacting a stayer adds -400; contacting nobody adds 0

expected value of contacting each account = p x 4,000 - 400
  p = 0.85   expected   3,000   (it churned)
  p = 0.60   expected   2,000   (it stayed)
  p = 0.35   expected   1,000   (it churned)
  p = 0.22   expected     480   (it stayed)
  p = 0.15   expected     200   (it churned)
  p = 0.12   expected      80   (it stayed)
  p = 0.08   expected     -80   (it stayed)
  p = 0.03   expected    -280   (it stayed)

what really happened, for each threshold (contact when p >= threshold)
  threshold 0.50: contact 2 accounts, utility   3,200
  threshold 0.20: contact 4 accounts, utility   6,400
  threshold 0.10: contact 6 accounts, utility   9,600
  threshold 0.05: contact 7 accounts, utility   9,200
  threshold 0.00: contact 8 accounts, utility   8,800

the rule 'contact when p x 4,000 >= 400' means p >= 0.10
```

**Explain.** Why does the best threshold on these eight accounts agree with the rule $p \ge 0.10$? Would it still, if account E had stayed? (Then the realised best would move to 0.20, with \$6,400, although the rule has not changed: eight accounts decide little, and the rule is about averages. Section 7 repeats this on 1,200 accounts.)

---

## 3. What You Hand In and How It Is Checked (Core)

### Deliverables

1. **`solution.py`**, the starter of section 4 with every TODO filled in. It defines the eight functions of the table below, and `python solution.py` runs without a TODO line.
2. **Five PASS lines** from `python checks.py all`.
3. **`notes.md`**, at most ten lines: the columns you excluded and why; your threshold and whether it differs from 0.10 (and why); one sentence a customer-success manager could act on for one flagged account.

### Milestones and Their Checks

Work in this order. Each check is a few `assert` lines in `checks.py` (read it: it is short), and a failing assert says what is wrong.

| Milestone | You write | The check asserts | Taught in |
|---|---|---|---|
| M1 Partitions | `make_splits(df)`, `FEATURES` | Four disjoint partitions that together hold every account, near 50/15/15/20%, each with the overall churn rate (within 3 points); `FEATURES` has no label, no identifier and no `cancel_page_views_30d` | Track 01, Module 02 |
| M2 Model | `build_model(params)`, `fit_model(train, val)` | A `Pipeline` that starts with a `ColumnTransformer`; validation ROC-AUC between 0.72 and 0.90; PR-AUC at least 0.03 above the best single-column rule; predictions do not move when the cancel-page column does; cross-validating `build_model` works | Modules 06, 08 |
| M3 Calibration | `fit_calibrator(model, cal)` | Given a model trained with `scale_pos_weight` (mean probability about 0.37 against a churn rate of 0.153), your calibrator brings the mean within 0.03 of the rate and the ECE to at most 0.04, without changing the model | Track 01, Module 06 |
| M4 Threshold | `utility(y, p, tau)`, `choose_threshold(y, p)` | The by-hand toy table gives \$6,400; contacting nobody gives 0; on probabilities that are right by construction the threshold is within 0.03 of $C/(p_{\text{save}} LTV)$ and beats 0.50 | Section 2 |
| M5 Report and card | `final_report(...)`, `action_card(...)`, `ACTIONABLE` | The report matches what `utility` and scikit-learn compute on the test partition; the threshold earns more than 0.50 and both earn more than nothing; the card has a probability, one to three actionable drivers with positive SHAP values, largest first, and baseline plus SHAP sum equals the model's margin | Section 8 |

| Function | Called by |
|---|---|
| `make_splits(df)` returns `train, val, cal, test` | M1, M5 |
| `build_model(params)` returns an unfitted `Pipeline` | M2 |
| `fit_model(train, val, params=None)` returns a fitted `Pipeline` | M2, M5 |
| `fit_calibrator(model, cal)` returns an object with `predict_proba` | M3, M5 |
| `utility(y, p, tau)` and `choose_threshold(y, p)` | M4, M5 |
| `final_report(model, calibrator, tau, test)` and `action_card(model, calibrator, row)` | M5 |

### The Rubric

| Criterion | Weight | Evidence |
|---|---:|---|
| No column that is unknown on the score date, in the features or in the model | 20 | M1 and M2 pass; `notes.md` says which and why |
| Four partitions with the jobs of section 1; the test partition evaluated once | 15 | M1, M5; read your code: is `test` touched anywhere before `final_report`? |
| Preprocessing inside the `Pipeline` | 10 | M2 (cross-validation of `build_model` works) |
| Calibrator fitted on its own partition, model frozen | 15 | M3 |
| Threshold from the payoff table, chosen on validation | 15 | M4, M5 |
| The action card: actionable drivers only, SHAP additivity | 10 | M5 |
| `notes.md` states a number you measured, not one you assumed | 10 | Read it |
| Code another person can run and read | 5 | `python solution.py` prints no TODO |

---

## 4. Starter Files (Hands-on)

Versions used for every output in this lesson: Python 3.13.14, NumPy 2.6.0, pandas 3.1.2, scikit-learn 1.10.0 (1.6 or newer is needed for `FrozenEstimator`), XGBoost 3.5.0, SHAP 0.54.1, Optuna 5.1.0.

```bash
pip install numpy pandas "scikit-learn>=1.6" xgboost shap optuna
```

### The data: `churn_data.py`

Save this, run `python churn_data.py`, and you have `churn.csv`. Read the generator once to understand the data, then work from the CSV as you would from a real export.

```python
"""churn_data.py: the capstone's data. SYNTHETIC: generated here, not real customers. One row per account of a subscription (SaaS) company: what was measured in
the 90 days before the score date S, and whether the account cancelled in the 30 days after S (`churned`). Usage: python churn_data.py (writes churn.csv)."""
import numpy as np
import pandas as pd

PLANS = ["annual_enterprise", "multi_year_custom", "monthly_flex"]
INDUSTRIES = ["fintech", "healthcare", "ecommerce", "manufacturing"]


def generate(n=6000, seed=42):
    rng = np.random.default_rng(seed)
    tenure = rng.gamma(2.2, 11.0, n) + 1.0                       # months since signup
    plan = rng.choice(PLANS, n, p=[0.50, 0.30, 0.20])
    industry = rng.choice(INDUSTRIES, n, p=[0.30, 0.25, 0.25, 0.20])
    value = rng.lognormal(2.8, 0.6, n)                           # contract value, thousands of dollars a year
    login = rng.normal(0.0, 22.0, n)                             # change in logins vs the quarter before, in percent
    tickets = rng.poisson(1.1, n)                                # unresolved support tickets
    adoption = np.clip(rng.beta(4.0, 3.0, n) * 100.0, 0, 100)    # share of the core features used, 0 to 100
    nps = np.clip(np.round(rng.normal(6.5, 2.2, n)), 0, 10)      # last survey score, 0 to 10

    # the true risk: a logistic model of the features above PLUS a part nobody recorded (the noise term), so no model can be perfect
    z = (-2.9
         - 1.8 * np.tanh(login / 25.0)
         + 0.30 * np.minimum(tickets, 8)
         - 0.022 * (adoption - 55.0)
         + 1.1 * np.exp(-tenure / 7.0)
         + np.where(plan == "monthly_flex", 0.9, 0.0) - np.where(plan == "multi_year_custom", 0.8, 0.0)
         + np.where(industry == "ecommerce", 0.3, 0.0)
         + np.where((tickets >= 3) & (adoption < 40), 0.7, 0.0)
         - 0.08 * (nps - 6.5)
         + rng.normal(0.0, 0.9, n))
    churn = (rng.random(n) < 1.0 / (1.0 + np.exp(-z))).astype(int)

    # a survey that goes missing more often for accounts that are drifting away
    nps_seen = np.where(rng.random(n) < np.where(churn == 1, 0.45, 0.75), nps, np.nan)
    # the trap: views of the "cancel my plan" page, counted in the 30 days up to the export, which is the END of the outcome window.
    # About 60% of the accounts that leave look at that page first, so the column is written by the decision to leave.
    cancel_views = np.where((churn == 1) & (rng.random(n) < 0.6), rng.poisson(3.0, n), rng.poisson(0.05, n))

    return pd.DataFrame({
        "account_id": [f"ACC-{i:05d}" for i in range(n)],
        "tenure_months": tenure.round(1), "plan": plan, "industry": industry, "contract_value_k": value.round(2),
        "login_change_pct": login.round(1), "open_tickets": tickets, "feature_adoption": adoption.round(1), "last_nps": nps_seen,
        "cancel_page_views_30d": cancel_views, "churned": churn,
    })


if __name__ == "__main__":
    frame = generate()
    frame.to_csv("churn.csv", index=False)
    print(frame.shape, "churn rate", round(frame["churned"].mean(), 3))
    print(frame.head(5).to_string(index=False))
```

Output:

```text
(6000, 11) churn rate 0.153
account_id  tenure_months              plan   industry  contract_value_k  login_change_pct  open_tickets  feature_adoption  last_nps  cancel_page_views_30d  churned
 ACC-00000           26.5 annual_enterprise    fintech             36.56             -20.6             1              64.7      10.0                      0        0
 ACC-00001           35.0 multi_year_custom healthcare             52.73               5.8             1              55.0       5.0                      0        0
 ACC-00002           23.5 annual_enterprise    fintech             11.70             -40.4             0              65.4       3.0                      0        0
 ACC-00003           21.3 multi_year_custom  ecommerce             44.92              30.8             0              86.5       8.0                      0        0
 ACC-00004           37.8 multi_year_custom healthcare             18.85             -13.7             1              58.7       5.0                      0        0
```

### Your starting point: `solution.py`

```python
"""solution.py: your capstone. Fill in the TODOs in order. `python solution.py` lists what is still open; `python checks.py 1` (then 2 to 5) tests one milestone."""
import numpy as np
import pandas as pd

LTV, OFFER_COST, SAVE_RATE = 10_000.0, 400.0, 0.40       # dollars, dollars, share of contacted churners who stay (the brief's numbers)
# TODO M1: this list holds every column of the file. Remove each one that is NOT known on the score date.
NUMERIC = ["tenure_months", "contract_value_k", "login_change_pct", "open_tickets", "feature_adoption", "last_nps", "cancel_page_views_30d"]
CATEGORICAL = ["plan", "industry"]
FEATURES = NUMERIC + CATEGORICAL
# TODO M5: the columns a customer-success team can change, each with the action to take, for example {"open_tickets": "Escalate the tickets"}
ACTIONABLE = {}


def make_splits(df):
    """TODO M1: return four disjoint DataFrames (train, validation, calibration, test), about 50% / 15% / 15% / 20%, stratified on `churned`."""
    raise NotImplementedError("split the accounts four ways")


def build_model(params):
    """TODO M2: return an UNFITTED sklearn Pipeline: a ColumnTransformer (one-hot encode CATEGORICAL) followed by XGBClassifier(**params)."""
    raise NotImplementedError("a Pipeline with the preprocessing inside")


def fit_model(train, val, params=None):
    """TODO M2: fit on `train`, use `val` only for early stopping, return the fitted Pipeline (it must have .predict_proba)."""
    raise NotImplementedError("fit with early stopping on validation")


def fit_calibrator(model, cal):
    """TODO M3: return an object with .predict_proba(DataFrame)[:, 1] that maps the model's scores to probabilities, fitted on `cal` only, model left unchanged."""
    raise NotImplementedError("Platt scaling on the calibration partition")


def utility(y, p, tau):
    """TODO M4: dollars the campaign adds compared with contacting nobody, if every account with p >= tau is contacted."""
    raise NotImplementedError("the payoff of each outcome, summed")


def choose_threshold(y, p):
    """TODO M4: return the threshold in (0, 1) that maximises utility(y, p, tau)."""
    raise NotImplementedError("sweep thresholds, keep the best")


def action_card(model, calibrator, row):
    """TODO M5: `row` is a one-row DataFrame. Return a dict with account_id, churn_probability, drivers (at most 3 actionable features with a positive SHAP value,
    largest first, each a dict with feature, value, shap, action), baseline_margin and shap_sum."""
    raise NotImplementedError("TreeSHAP restricted to actionable features")


def final_report(model, calibrator, tau, test):
    """TODO M5: the one evaluation on `test`. Return a dict with at least tau, roc_auc, pr_auc, brier, utility_at_tau, utility_at_0_5, n_test."""
    raise NotImplementedError("evaluate once, with everything frozen")


def main():
    df = pd.read_csv("churn.csv")
    state = {}
    steps = [
        ("M1 four partitions", lambda: state.update(parts=make_splits(df))),
        ("M2 a model that uses only allowed columns", lambda: state.update(model=fit_model(state["parts"][0], state["parts"][1]))),
        ("M3 calibrated probabilities", lambda: state.update(calibrator=fit_calibrator(state["model"], state["parts"][2]))),
        ("M4 a threshold from the costs", lambda: state.update(tau=choose_threshold(state["parts"][1]["churned"],
                                                  state["calibrator"].predict_proba(state["parts"][1][FEATURES])[:, 1]))),
        ("M5 one test evaluation", lambda: print(final_report(state["model"], state["calibrator"], state["tau"], state["parts"][3]))),
    ]
    for name, step in steps:
        try:
            step()
            print(f"ran   {name}")
        except NotImplementedError as todo:
            print(f"TODO  {name}: {todo}")
        except KeyError:
            print(f"wait  {name}: an earlier step is still open")


if __name__ == "__main__":
    main()
```

`python solution.py` runs, and says what is open:

```text
TODO  M1 four partitions: split the accounts four ways
wait  M2 a model that uses only allowed columns: an earlier step is still open
wait  M3 calibrated probabilities: an earlier step is still open
wait  M4 a threshold from the costs: an earlier step is still open
wait  M5 one test evaluation: an earlier step is still open
```

### The checks: `checks.py`

```python
"""checks.py: the capstone's milestone checks. Each milestone is a few asserts; a failing assert says what is wrong.
Usage: python checks.py 3            (one milestone)
       python checks.py all          (all five)
       python checks.py all reference_solution    (check another module than solution.py)"""
import importlib
import sys

import numpy as np
import pandas as pd
import xgboost as xgb
from sklearn.compose import ColumnTransformer
from sklearn.metrics import average_precision_score, roc_auc_score
from sklearn.model_selection import cross_val_score, train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder

from churn_data import generate

LEAK, CAT = "cancel_page_views_30d", ["plan", "industry"]


def ece(p, y, bins=10):
    index = np.minimum((np.asarray(p) * bins).astype(int), bins - 1)
    return float(sum((index == b).mean() * abs(p[index == b].mean() - y[index == b].mean()) for b in range(bins) if (index == b).any()))


def m1(sol, df):
    train, val, cal, test = sol.make_splits(df)
    parts = [train, val, cal, test]
    ids = [set(part["account_id"]) for part in parts]
    assert sum(len(i) for i in ids) == len(df) and set().union(*ids) == set(df["account_id"]), "the four partitions must be disjoint and together hold every account"
    for part, share, name in zip(parts, (0.50, 0.15, 0.15, 0.20), ("train", "validation", "calibration", "test")):
        assert abs(len(part) / len(df) - share) <= 0.03, f"{name} holds {len(part) / len(df):.0%} of the accounts, expected about {share:.0%}"
        assert abs(part["churned"].mean() - df["churned"].mean()) <= 0.03, f"{name} has churn rate {part['churned'].mean():.3f}: stratify on the label"
    for banned in (LEAK, "churned", "account_id"):
        assert banned not in sol.FEATURES, f"{banned} must not be a feature (it is the label, an identifier, or written after the score date)"
    assert set(sol.FEATURES) <= set(df.columns), "FEATURES names a column that does not exist"
    return f"sizes {[len(p) for p in parts]}, features {len(sol.FEATURES)}"


def m2(sol, df):
    train, val, cal, test = make_reference_splits(df)
    model = sol.fit_model(train, val)
    assert isinstance(model, Pipeline) and isinstance(model[0], ColumnTransformer), "the model must be a Pipeline that starts with a ColumnTransformer"
    full = val.drop(columns="churned")                  # every column the file has, so a model that secretly reads the leak is caught
    p = model.predict_proba(full)[:, 1]
    y = val["churned"].to_numpy()
    auc, ap = roc_auc_score(y, p), average_precision_score(y, p)
    assert auc < 0.90, f"validation ROC-AUC {auc:.3f} is too good for this problem: look for a column that knows the outcome"
    assert auc > 0.72, f"validation ROC-AUC {auc:.3f} is too low: a correct model reaches about 0.80"
    rules = {"login_change_pct": -1, "open_tickets": 1, "feature_adoption": -1, "tenure_months": -1}      # the best one-column scoring rule
    best_single = max(average_precision_score(y, sign * val[c].fillna(val[c].median())) for c, sign in rules.items())
    assert ap > best_single + 0.03, f"PR-AUC {ap:.3f} does not beat the best single-column rule ({best_single:.3f}) by 0.03"
    assert np.allclose(model.predict_proba(full)[:, 1], model.predict_proba(full.assign(**{LEAK: 99}))[:, 1]), "predictions change with the cancel-page column: the model reads it"
    folds = cross_val_score(sol.build_model({"n_estimators": 40, "max_depth": 3}), train[sol.FEATURES], train["churned"], cv=3, scoring="roc_auc")
    assert folds.min() > 0.70, f"cross-validating build_model gave ROC-AUC {folds.min():.3f}: is the preprocessing inside the Pipeline?"
    return f"validation ROC-AUC {auc:.3f}, PR-AUC {ap:.3f} (best single column {best_single:.3f})"


def m3(sol, df):
    train, val, cal, test = make_reference_splits(df)
    prep = ColumnTransformer([("num", "passthrough", [c for c in sol.FEATURES if c not in CAT]), ("cat", OneHotEncoder(drop="first", sparse_output=False), CAT)])
    ratio = (train["churned"] == 0).sum() / (train["churned"] == 1).sum()
    heavy = Pipeline([("prep", prep), ("xgb", xgb.XGBClassifier(n_estimators=150, learning_rate=0.05, max_depth=3, scale_pos_weight=ratio, verbosity=0, random_state=0))])
    heavy.fit(train[sol.FEATURES], train["churned"])
    both = pd.concat([val, test])
    y = both["churned"].to_numpy()
    before = heavy.predict_proba(both[sol.FEATURES])[:, 1]
    calibrator = sol.fit_calibrator(heavy, cal)
    after = calibrator.predict_proba(both[sol.FEATURES])[:, 1]
    assert np.allclose(heavy.predict_proba(both[sol.FEATURES])[:, 1], before), "fit_calibrator changed the model: freeze it and fit only the calibrator"
    assert ece(before, y) > 0.10, "internal: the weighted model should be badly calibrated"
    assert abs(after.mean() - y.mean()) < 0.03, f"mean calibrated probability {after.mean():.3f} but the churn rate is {y.mean():.3f}"
    assert ece(after, y) <= 0.04, f"ECE after calibration is {ece(after, y):.3f} (limit 0.04): fit the calibrator on the calibration partition"
    return f"ECE of the over-weighted model {ece(before, y):.3f} -> {ece(after, y):.3f}"


def m4(sol, df):
    y = np.array([1, 1, 0, 0, 1, 0])
    p = np.array([0.90, 0.20, 0.15, 0.05, 0.08, 0.50])
    assert abs(sol.utility(y, p, 0.10) - 6400.0) < 1e-6, f"utility at tau 0.10 on the toy table should be 2 x 3,600 - 2 x 400 = 6,400, got {sol.utility(y, p, 0.10)}"
    assert abs(sol.utility(y, p, 0.99) - 0.0) < 1e-6, "contacting nobody must be worth 0"
    rng = np.random.default_rng(0)
    p = rng.beta(1.0, 6.0, 60_000)                       # probabilities that are exactly right by construction
    y = (rng.random(60_000) < p).astype(int)
    tau = sol.choose_threshold(y, p)
    assert abs(tau - 0.10) <= 0.03, f"on perfectly calibrated probabilities the best threshold is C / (p_save x LTV) = 0.10, you chose {tau:.2f}"
    assert sol.utility(y, p, tau) >= sol.utility(y, p, 0.5), "your threshold earns less than 0.5"
    return f"toy utility 6,400 and threshold {tau:.2f} on calibrated probabilities (theory 0.10)"


def m5(sol, df):
    train, val, cal, test = sol.make_splits(df)
    model = sol.fit_model(train, val)
    calibrator = sol.fit_calibrator(model, cal)
    tau = sol.choose_threshold(val["churned"], calibrator.predict_proba(val[sol.FEATURES])[:, 1])
    report = sol.final_report(model, calibrator, tau, test)
    p, y = calibrator.predict_proba(test[sol.FEATURES])[:, 1], test["churned"].to_numpy()
    assert abs(report["roc_auc"] - roc_auc_score(y, p)) < 1e-9 and report["n_test"] == len(test), "the report does not describe the test partition"
    assert abs(report["utility_at_tau"] - sol.utility(y, p, tau)) < 1e-6 and abs(report["utility_at_0_5"] - sol.utility(y, p, 0.5)) < 1e-6, "utilities in the report do not match utility()"
    assert report["utility_at_tau"] > report["utility_at_0_5"] > 0, "the threshold from the costs should earn more than 0.5, and both more than doing nothing"
    flagged = test[(p >= tau) & (y == 1)].iloc[[0]]
    card = sol.action_card(model, calibrator, flagged)
    assert 0 < card["churn_probability"] < 1 and 1 <= len(card["drivers"]) <= 3, "the card needs a probability and one to three drivers"
    shap_values = [d["shap"] for d in card["drivers"]]
    assert shap_values == sorted(shap_values, reverse=True) and min(shap_values) > 0, "drivers must be sorted, largest first, and push the risk up"
    assert all(d["feature"] in sol.ACTIONABLE for d in card["drivers"]), "a driver is not an actionable feature"
    margin = float(model[-1].predict(model[:-1].transform(flagged[sol.FEATURES]), output_margin=True)[0])
    assert abs(card["baseline_margin"] + card["shap_sum"] - margin) < 1e-2, f"SHAP additivity broken: {card['baseline_margin']} + {card['shap_sum']} != {margin:.4f}"
    return f"tau {tau:.2f}, utility {report['utility_at_tau']:,.0f} against {report['utility_at_0_5']:,.0f} at 0.5"


def make_reference_splits(df):
    """The checker's own partitions, so milestones 2 and 3 do not depend on your make_splits."""
    dev, test = train_test_split(df, test_size=0.20, stratify=df["churned"], random_state=1)
    train, hold = train_test_split(dev, test_size=0.375, stratify=dev["churned"], random_state=1)
    val, cal = train_test_split(hold, test_size=0.50, stratify=hold["churned"], random_state=1)
    return train, val, cal, test


MILESTONES = {"1": m1, "2": m2, "3": m3, "4": m4, "5": m5}

if __name__ == "__main__":
    which = sys.argv[1] if len(sys.argv) > 1 else "all"
    sol = importlib.import_module(sys.argv[2] if len(sys.argv) > 2 else "solution")
    data = generate()
    for key in (MILESTONES if which == "all" else [which]):
        try:
            print(f"[PASS] M{key}: {MILESTONES[key](sol, data)}")
        except NotImplementedError as todo:
            print(f"[TODO] M{key}: {todo}")
        except AssertionError as problem:
            print(f"[FAIL] M{key}: {problem}")
```

`python checks.py 1` runs one milestone, `python checks.py all` runs all five. On the unchanged starter every milestone says TODO (M5 stops at its first missing piece):

```text
[TODO] M1: split the accounts four ways
[TODO] M2: fit with early stopping on validation
[TODO] M3: Platt scaling on the calibration partition
[TODO] M4: the payoff of each outcome, summed
[TODO] M5: split the accounts four ways
```

---

## 5. What Goes Wrong: Three Measured Mistakes (Hands-on)

These are the mistakes the checks are built to catch. Each is a reproduced experiment on this data, with the code shown. Try to predict each result first.

### The Leaked Column

**Predict.** Add `cancel_page_views_30d` to the features. The model gets much better offline. Does it get better on the score date, when the column is still 0 for every account?

```python
"""leak_demo.py: what one leaked column does. Same model and partitions; the only change is the extra column cancel_page_views_30d.
On the score date that column is still 0 for every account (nobody has opened the cancellation page yet), so 'live' sets it to 0."""
import pandas as pd
import xgboost as xgb
from sklearn.metrics import average_precision_score, roc_auc_score

from churn_data import generate
from reference_solution import CATEGORICAL, TUNED, FEATURES, make_splits, utility

train, val, cal, test = make_splits(generate())
LEAK = "cancel_page_views_30d"


def fit(columns):
    encode = lambda d: pd.get_dummies(d[columns], columns=CATEGORICAL, dtype=float)
    X = encode(train)
    model = xgb.XGBClassifier(objective="binary:logistic", tree_method="hist", random_state=42, verbosity=0, **TUNED)
    model.fit(X, train["churned"])
    return model, (lambda d: model.predict_proba(encode(d).reindex(columns=X.columns, fill_value=0.0))[:, 1])


print(f"{'model':<18} {'scored on':<28} {'ROC-AUC':>8} {'PR-AUC':>7} {'mean p':>7}")
live = test.assign(**{LEAK: 0})
dollars = {}
for name, columns in (("honest", FEATURES), ("with the leak", FEATURES + [LEAK])):
    model, predict = fit(columns)
    scored = [("validation", val)] + [("test, as on the score date", live)]
    for where, data in scored:
        p = predict(data)
        print(f"{name:<18} {where:<28} {roc_auc_score(data['churned'], p):>8.3f} {average_precision_score(data['churned'], p):>7.3f} {p.mean():>7.3f}")
        if data is live:
            dollars[name] = utility(data["churned"], p, 0.10)
    gain = model.get_booster().get_score(importance_type="total_gain")
    top = max(gain, key=gain.get)
    print(f"{'':<18} largest share of total gain: {top} ({gain[top] / sum(gain.values()):.0%})")
print(f"dollars added at a threshold of 0.10 on the 1,200 test accounts: honest {dollars['honest']:,.0f}, with the leak {dollars['with the leak']:,.0f}")
print(f"churn rate in validation {val['churned'].mean():.3f}, in test {test['churned'].mean():.3f}")
```

Output (an uncalibrated model trained on the train partition, so its dollars differ from the reference solution's):

```text
model              scored on                     ROC-AUC  PR-AUC  mean p
honest             validation                      0.820   0.532   0.151
honest             test, as on the score date      0.807   0.453   0.164
                   largest share of total gain: login_change_pct (37%)
with the leak      validation                      0.912   0.810   0.147
with the leak      test, as on the score date      0.809   0.451   0.092
                   largest share of total gain: cancel_page_views_30d (64%)
dollars added at a threshold of 0.10 on the 1,200 test accounts: honest 408,000, with the leak 362,000
churn rate in validation 0.153, in test 0.153
```

**Explain.** On validation the leaky model scores ROC-AUC 0.912 and PR-AUC 0.810, against 0.820 and 0.532 for the honest one: an enormous gain, and 64% of the model's total gain comes from the one forbidden column. Scored as it will be on the score date, with that column at 0, it reaches 0.809 and 0.451, no better than the honest model's 0.807 and 0.453. The offline estimate was wrong by 0.10 ROC-AUC and 0.36 PR-AUC. And its probabilities are off: the mean predicted probability is 0.092 against a churn rate of 0.153, so a threshold taken from the cost table lands in the wrong place; at 0.10 the leaky model adds \$362,000 on the test accounts and the honest one \$408,000. A near-perfect univariate importance for a column you cannot defend is the warning sign; milestone M2 refuses a validation ROC-AUC above 0.90 for that reason.

### Probabilities That Are Not Probabilities

**Predict.** Imbalanced data tempts people to set XGBoost's `scale_pos_weight` to negatives over positives. Does it change the ranking? Does it change the probabilities?

```python
"""calibration_demo.py: when calibration earns its place. Same data and partitions, two models: the plain one and one with
scale_pos_weight = negatives / positives, a common 'fix' for imbalance. The ranking barely moves; the probabilities do."""
import numpy as np
import pandas as pd
from sklearn.metrics import brier_score_loss, roc_auc_score

from churn_data import generate
from reference_solution import TUNED, FEATURES, build_model, fit_calibrator, make_splits


def ece(p, y, bins=10):
    """Expected calibration error: the gap between predicted and observed rate in each probability bin, weighted by the bin's size."""
    index = np.minimum((p * bins).astype(int), bins - 1)
    return float(sum((index == b).mean() * abs(p[index == b].mean() - y[index == b].mean()) for b in range(bins) if (index == b).any()))


train, val, cal, test = make_splits(generate())
both = pd.concat([val, test])                 # 900 + 1200 = 2100 accounts, none used to fit anything
y = both["churned"].to_numpy()
ratio = (train["churned"] == 0).sum() / (train["churned"] == 1).sum()
print(f"churn rate in these 2100 accounts: {y.mean():.3f}; scale_pos_weight would be {ratio:.2f}")
print(f"{'model':<34} {'ROC-AUC':>8} {'mean p':>7} {'Brier':>7} {'ECE':>7}")
for name, weight in (("plain", 1.0), ("scale_pos_weight", ratio)):
    model = build_model({**TUNED, "scale_pos_weight": weight}).fit(train[FEATURES], train["churned"])
    calibrated = fit_calibrator(model, cal)
    for label, p in ((f"{name}, raw", model.predict_proba(both[FEATURES])[:, 1]), (f"{name}, Platt", calibrated.predict_proba(both[FEATURES])[:, 1])):
        print(f"{label:<34} {roc_auc_score(y, p):>8.3f} {p.mean():>7.3f} {brier_score_loss(y, p):>7.4f} {ece(p, y):>7.4f}")
```

Output:

```text
churn rate in these 2100 accounts: 0.153; scale_pos_weight would be 5.54
model                               ROC-AUC  mean p   Brier     ECE
plain, raw                            0.813   0.158  0.1034  0.0195
plain, Platt                          0.813   0.156  0.1034  0.0122
scale_pos_weight, raw                 0.809   0.398  0.1782  0.2448
scale_pos_weight, Platt               0.809   0.155  0.1043  0.0119
```

![A reliability diagram with three lines. The plain model and the weighted model after Platt scaling follow the diagonal. The weighted model's raw probabilities lie far below it: in the bin where it predicts about 0.55, 15.5% of the accounts churn.](images/reliability.svg)

*Predicted against observed churn rate in ten bins, for 2,100 accounts that fitted nothing (figure script `m04_10_capstone.py`).*

**Explain.** The ranking barely moves (ROC-AUC 0.813 against 0.809) but the weighted model's mean probability is 0.398 when 15.3% of the accounts churn, and its ECE (expected calibration error, the size-weighted gap between predicted and observed rate in ten bins) is 0.2448. A utility rule that multiplies those numbers by \$4,000 would contact the wrong accounts. Platt scaling on the calibration partition brings the ECE to 0.0119. On the plain model Platt scaling changes little (Brier 0.1034 before and after, ECE 0.0195 to 0.0122): calibration is a step you check, not a step that always helps. XGBoost's own tuning guide says the same about weights: if you care about predicting the right probability, you cannot re-balance the dataset.

### What the Checks Say

Each mistake below was put into the reference solution alone and the checker run. The messages are the checker's own.

```text
M1  the cancel-page column is a feature
    FAIL: cancel_page_views_30d must not be a feature (it is the label, an identifier, or written after the score date)
M2  the model is trained with the cancel-page column
    FAIL: validation ROC-AUC 0.915 is too good for this problem: look for a column that knows the outcome
M3  no calibration (the calibrator returns the raw scores)
    FAIL: mean calibrated probability 0.366 but the churn rate is 0.153
M4  the threshold is fixed at 0.5
    FAIL: on perfectly calibrated probabilities the best threshold is C / (p_save x LTV) = 0.10, you chose 0.50
M4  a missed churner is charged the full LTV as well
    FAIL: utility at tau 0.10 on the toy table should be 2 x 3,600 - 2 x 400 = 6,400, got -3600.0
M5  the drivers are listed smallest first
    FAIL: drivers must be sorted, largest first, and push the risk up
```

---

## 6. Optional Challenges (Hands-on)

**Compare boosting with a linear baseline.** Use the churn generator in this lesson and attach the same partition IDs to a logistic model and your boosted model. Reuse the raw feature list and the split, and fit each pipeline inside its own training folds. Freeze each model's calibration and decision threshold before the final run. In one report, compare average precision, Brier score and retention utility on the shared test rows. Include the contact-nobody baseline and explain which model you would deploy given the observed improvement and the operating cost.

1. **A capacity limit.** The team can contact 150 accounts a month. Rank by expected gain $p \cdot p_{\text{save}} \cdot LTV - C$ and contact the top 150. How many dollars does the limit cost compared with $\tau^*$, on validation? Which number would you show the business?
2. **Isotonic against Platt.** Change `method="sigmoid"` to `method="isotonic"` and compare the ECE and the Brier score on validation plus test. With 900 calibration rows, which is steadier? (scikit-learn's documentation says Platt scaling is most effective for small samples.)
3. **Drop the survey.** Remove `last_nps`, which is missing for 29.6% of the accounts and missing more often for churners, and measure what happens to ROC-AUC and to the dollars. Is a missing survey a feature?
4. **Another score date.** Generate a second data set with `generate(seed=7)` and score it with your frozen model, calibrator and threshold. Do the calibration and the dollars hold? This is what a monthly re-run in production would do.

---

## 7. A Reference Solution (Hands-on)

Open it after your own attempt. It passes all five checks and makes one decision per function that the assignment left open: depth-2 trees with strong regularisation (found by Optuna), Platt scaling on a frozen model, and a threshold swept on a grid of 0.01 to 0.99.

<details>
<summary>reference_solution.py</summary>

```python
"""reference_solution.py: one possible solution of the capstone. Open it after your own attempt.
Needs scikit-learn >= 1.6 (FrozenEstimator), xgboost, optuna and shap. Run: python reference_solution.py  (about 30 seconds)."""
import json

import numpy as np
import optuna
import pandas as pd
import shap
import xgboost as xgb
from sklearn.calibration import CalibratedClassifierCV
from sklearn.compose import ColumnTransformer
from sklearn.frozen import FrozenEstimator
from sklearn.metrics import average_precision_score, brier_score_loss, roc_auc_score
from sklearn.model_selection import StratifiedKFold, cross_val_score, train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder

from churn_data import generate

LTV, OFFER_COST, SAVE_RATE = 10_000.0, 400.0, 0.40          # dollars, dollars, share of contacted churners who stay
NUMERIC = ["tenure_months", "contract_value_k", "login_change_pct", "open_tickets", "feature_adoption", "last_nps"]
CATEGORICAL = ["plan", "industry"]
FEATURES = NUMERIC + CATEGORICAL                              # cancel_page_views_30d and account_id are left out on purpose
ACTIONABLE = {                                                # the columns a customer-success team can act on, and what to do
    "login_change_pct": "Logins have dropped: book a usage review",
    "open_tickets": "Support tickets are piling up: escalate them",
    "feature_adoption": "Core features are unused: offer training",
}
# what tune() finds below (rounded), pasted here so that the other scripts of this lesson do not have to repeat the 20-second search
TUNED = dict(n_estimators=345, learning_rate=0.0355, max_depth=2, min_child_weight=15.63, subsample=0.856, colsample_bytree=0.504, reg_lambda=6.39)


def make_splits(df):
    """Four disjoint partitions: train 3000, validation 900, calibration 900, test 1200 (stratified on the label)."""
    dev, test = train_test_split(df, test_size=0.20, stratify=df["churned"], random_state=42)
    train, hold = train_test_split(dev, test_size=0.375, stratify=dev["churned"], random_state=42)
    val, cal = train_test_split(hold, test_size=0.50, stratify=hold["churned"], random_state=42)
    return train, val, cal, test


def make_preprocessor():
    """Anything fitted to data (here the one-hot encoder's list of categories) lives inside the Pipeline, so cross-validation refits it per fold."""
    return ColumnTransformer([("num", "passthrough", NUMERIC),
                              ("cat", OneHotEncoder(drop="first", sparse_output=False), CATEGORICAL)], verbose_feature_names_out=False)


def build_model(params):
    """An UNFITTED pipeline (used inside cross-validation)."""
    return Pipeline([("prep", make_preprocessor()),
                     ("xgb", xgb.XGBClassifier(objective="binary:logistic", tree_method="hist", random_state=42, verbosity=0, **params))])


def fit_model(train, val, params=None):
    """Fit on train; early stopping watches validation to pick the number of trees (the test set plays no part)."""
    params = {k: v for k, v in (TUNED if params is None else params).items() if k != "n_estimators"}   # early stopping sets the number of trees
    prep = make_preprocessor().fit(train[FEATURES])
    booster = xgb.XGBClassifier(objective="binary:logistic", eval_metric="logloss", tree_method="hist", random_state=42, verbosity=0,
                                n_estimators=800, early_stopping_rounds=30, **params)
    booster.fit(prep.transform(train[FEATURES]), train["churned"], eval_set=[(prep.transform(val[FEATURES]), val["churned"])], verbose=False)
    return Pipeline([("prep", prep), ("xgb", booster)])


def tune(train, n_trials=30):
    """Optuna search; 5-fold stratified cross-validation on the TRAIN partition only, scored by log loss."""
    def objective(trial):
        params = dict(n_estimators=trial.suggest_int("n_estimators", 50, 400), learning_rate=trial.suggest_float("learning_rate", 0.01, 0.20, log=True),
                      max_depth=trial.suggest_int("max_depth", 2, 6), min_child_weight=trial.suggest_float("min_child_weight", 1.0, 30.0, log=True),
                      subsample=trial.suggest_float("subsample", 0.6, 1.0), colsample_bytree=trial.suggest_float("colsample_bytree", 0.5, 1.0),
                      reg_lambda=trial.suggest_float("reg_lambda", 0.01, 20.0, log=True))
        folds = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)
        return -cross_val_score(build_model(params), train[FEATURES], train["churned"], cv=folds, scoring="neg_log_loss").mean()
    study = optuna.create_study(direction="minimize", sampler=optuna.samplers.TPESampler(seed=42))
    study.optimize(objective, n_trials=n_trials)
    return study.best_params, study.best_value


def fit_calibrator(model, cal):
    """Platt scaling (a logistic curve on the model's score) fitted on the calibration partition; the model itself is frozen."""
    calibrated = CalibratedClassifierCV(FrozenEstimator(model), method="sigmoid")
    return calibrated.fit(cal[FEATURES], cal["churned"])


def utility(y, p, tau):
    """Dollars the campaign adds compared with contacting nobody: contact every account with p >= tau."""
    y, flagged = np.asarray(y), np.asarray(p) >= tau
    tp, fp = np.sum(flagged & (y == 1)), np.sum(flagged & (y == 0))
    return float(tp * (SAVE_RATE * LTV - OFFER_COST) - fp * OFFER_COST)


def choose_threshold(y, p):
    grid = np.linspace(0.01, 0.99, 99)
    return float(grid[int(np.argmax([utility(y, p, t) for t in grid]))])


def action_card(model, calibrator, row):
    """A JSON-ready retention card for one account (a one-row DataFrame): calibrated risk and the actionable SHAP drivers."""
    prep, booster = model[0], model[-1]
    names = list(prep.get_feature_names_out())
    x = prep.transform(row[FEATURES])
    explainer = shap.TreeExplainer(booster)
    phi = explainer.shap_values(x)[0]
    drivers = [{"feature": names[i], "value": float(row.iloc[0][names[i]]), "shap": round(float(phi[i]), 4), "action": ACTIONABLE[names[i]]}
               for i in np.argsort(phi)[::-1] if names[i] in ACTIONABLE and phi[i] > 0][:3]
    return {"account_id": str(row.iloc[0]["account_id"]), "churn_probability": round(float(calibrator.predict_proba(row[FEATURES])[0, 1]), 4),
            "drivers": drivers, "baseline_margin": round(float(np.ravel(explainer.expected_value)[0]), 4), "shap_sum": round(float(phi.sum()), 4)}


def final_report(model, calibrator, tau, test):
    """The ONE evaluation on the test partition: model, calibrator and threshold are already frozen. Everything the lesson quotes from test is computed here."""
    p, y = calibrator.predict_proba(test[FEATURES])[:, 1], test["churned"].to_numpy()
    reached = lambda cut: int(((p >= cut) & (y == 1)).sum())
    return {"tau": tau, "roc_auc": roc_auc_score(y, p), "pr_auc": average_precision_score(y, p), "brier": brier_score_loss(y, p),
            "utility_at_tau": utility(y, p, tau), "utility_at_0_5": utility(y, p, 0.5), "utility_at_theory_0_10": utility(y, p, 0.10),
            "utility_contact_everyone": utility(y, p, 0.0), "n_test": len(y), "churners": int(y.sum()),
            "contacted_at_tau": int((p >= tau).sum()), "reached_at_tau": reached(tau), "contacted_at_0_5": int((p >= 0.5).sum()), "reached_at_0_5": reached(0.5)}


def main():
    df = generate()
    train, val, cal, test = make_splits(df)
    print(f"accounts {len(df)}, churn rate {df['churned'].mean():.3f}; partitions train={len(train)} validation={len(val)} calibration={len(cal)} test={len(test)}")
    print(f"theoretical threshold C / (p_save x LTV) = {OFFER_COST:.0f} / ({SAVE_RATE} x {LTV:,.0f}) = {OFFER_COST / (SAVE_RATE * LTV):.3f}")
    optuna.logging.set_verbosity(optuna.logging.WARNING)
    found, cv_logloss = tune(train)
    same = all(abs(found[k] - v) <= 0.005 * abs(v) for k, v in TUNED.items())
    print(f"Optuna, 30 trials, 5-fold CV on train: best log loss {cv_logloss:.4f}; best parameters equal TUNED (rounded): {same}")
    model = fit_model(train, val)
    print(f"early stopping on validation kept {model[-1].best_iteration + 1} trees")
    calibrator = fit_calibrator(model, cal)
    p_val_raw, p_val = model.predict_proba(val[FEATURES])[:, 1], calibrator.predict_proba(val[FEATURES])[:, 1]
    print(f"validation Brier: raw {brier_score_loss(val['churned'], p_val_raw):.4f}, Platt {brier_score_loss(val['churned'], p_val):.4f}")
    tau = choose_threshold(val["churned"], p_val)
    print(f"threshold chosen on validation: tau* = {tau:.2f}")
    report = final_report(model, calibrator, tau, test)
    print(json.dumps({k: round(v, 4) if isinstance(v, float) else v for k, v in report.items()}, indent=2))
    p_test = calibrator.predict_proba(test[FEATURES])[:, 1]
    flagged = test[(p_test >= tau) & (test["churned"] == 1)]      # an account the model flags and that really did cancel, to explain
    card = action_card(model, calibrator, flagged.iloc[[0]])
    print(json.dumps(card, indent=2))
    margin = card["baseline_margin"] + card["shap_sum"]
    print(f"baseline + SHAP values = {margin:.4f} log-odds, a raw probability of {1 / (1 + np.exp(-margin)):.4f}; the calibrated one on the card is {card['churn_probability']:.4f}")


if __name__ == "__main__":
    main()
```

</details>

Output of `python reference_solution.py`:

```text
accounts 6000, churn rate 0.153; partitions train=3000 validation=900 calibration=900 test=1200
theoretical threshold C / (p_save x LTV) = 400 / (0.4 x 10,000) = 0.100
Optuna, 30 trials, 5-fold CV on train: best log loss 0.3455; best parameters equal TUNED (rounded): True
early stopping on validation kept 350 trees
validation Brier: raw 0.0996, Platt 0.0993
threshold chosen on validation: tau* = 0.09
{
  "tau": 0.09,
  "roc_auc": 0.8076,
  "pr_auc": 0.4483,
  "brier": 0.1064,
  "utility_at_tau": 404000.0,
  "utility_at_0_5": 156000.0,
  "utility_at_theory_0_10": 398800.0,
  "utility_contact_everyone": 256000.0,
  "n_test": 1200,
  "churners": 184,
  "contacted_at_tau": 610,
  "reached_at_tau": 162,
  "contacted_at_0_5": 80,
  "reached_at_0_5": 47
}
{
  "account_id": "ACC-01023",
  "churn_probability": 0.8678,
  "drivers": [
    {
      "feature": "login_change_pct",
      "value": -44.1,
      "shap": 1.0954,
      "action": "Logins have dropped: book a usage review"
    },
    {
      "feature": "feature_adoption",
      "value": 30.5,
      "shap": 0.4546,
      "action": "Core features are unused: offer training"
    },
    {
      "feature": "open_tickets",
      "value": 2.0,
      "shap": 0.2997,
      "action": "Support tickets are piling up: escalate them"
    }
  ],
  "baseline_margin": -1.7096,
  "shap_sum": 3.3872
}
baseline + SHAP values = 1.6776 log-odds, a raw probability of 0.8426; the calibrated one on the card is 0.8678
```

The checks it passes (`python checks.py all reference_solution`):

```text
[PASS] M1: sizes [3000, 900, 900, 1200], features 8
[PASS] M2: validation ROC-AUC 0.785, PR-AUC 0.438 (best single column 0.258)
[PASS] M3: ECE of the over-weighted model 0.213 -> 0.027
[PASS] M4: toy utility 6,400 and threshold 0.10 on calibrated probabilities (theory 0.10)
[PASS] M5: tau 0.09, utility 404,000 against 156,000 at 0.5
```

![Dollars added by the retention campaign against the decision threshold, for the validation and the test accounts. Both curves peak near the theoretical 0.10 and fall steadily as the threshold rises; at 0.50 the test curve is under half of its peak.](images/utility-by-threshold.svg)

*The curve the threshold is read from. The marker on the validation curve is the threshold chosen on validation; the dashed line is the theory (figure script `m04_10_capstone.py`).*

### Reading This Run Honestly

- **The model is decent, not perfect.** Test ROC-AUC 0.8076 and PR-AUC 0.4483. A scorer that ranks at random has a PR-AUC equal to the churn rate, 0.153, so 0.4483 is nearly three times better; it is far from the 0.99 a leaked column produces.
- **The threshold is chosen on validation and read on test.** The validation sweep chose 0.09, one grid step from the theory's 0.10. On the test partition 0.09 earns \$404,000 and 0.10 earns \$398,800: a difference of 1.3%, which is the noise of a plateau, not a finding. Both sit far above 0.50 (\$156,000) and above contacting everybody (\$256,000).
- **0.50 misses most of the money.** At 0.50 the team contacts 80 accounts and reaches 47 of the 184 churners; at 0.09 it contacts 610 accounts and reaches 162. The extra 530 contacts reach 115 more churners (162 against 47) and add \$248,000 (404,000 against 156,000), net of what they cost, which is what the payoff table predicts.
- **Calibration helped by a hair.** Validation Brier 0.0996 raw, 0.0993 after Platt. The plain model was nearly calibrated already, which is why section 5 needs an over-weighted model to show the step working.
- **610 contacts is half the accounts.** The rule says to contact everyone worth contacting, and with these payoffs that is 51% of the accounts. A real team has a capacity, which turns the problem into a ranking (challenge 1).

---

## 8. From a Score to an Action: SHAP (Hands-on)

A probability tells a customer-success manager that an account is at risk, not what to do. TreeSHAP splits the model's output for one account into a contribution from each feature, so that a baseline plus all the contributions equals the model's raw output, its log-odds. In the reference solution `action_card` keeps only the contributions of actionable features that push the risk up, largest first, and attaches an action to each. The card for the first flagged account that really did cancel:

```json
{
  "account_id": "ACC-01023",
  "churn_probability": 0.8678,
  "drivers": [
    {
      "feature": "login_change_pct",
      "value": -44.1,
      "shap": 1.0954,
      "action": "Logins have dropped: book a usage review"
    },
    {
      "feature": "feature_adoption",
      "value": 30.5,
      "shap": 0.4546,
      "action": "Core features are unused: offer training"
    },
    {
      "feature": "open_tickets",
      "value": 2.0,
      "shap": 0.2997,
      "action": "Support tickets are piling up: escalate them"
    }
  ],
  "baseline_margin": -1.7096,
  "shap_sum": 3.3872
}
```

Read it as follows. The baseline of -1.7096 is the model's average log-odds; the contributions sum to 3.3872; together they give 1.6776 log-odds, a raw probability of 0.8426. The card shows 0.8678, the calibrated probability: SHAP explains the raw model, and the calibrator sits on top of it. The largest actionable driver is a 44.1% drop in logins, so the playbook is a usage review.

The same explainer over all 1,200 test accounts shows what drives the scores overall, and which playbook the flagged accounts would be routed to:

```python
"""shap_summary.py: what drives the model's scores overall, and which playbook the flagged accounts would be routed to."""
import numpy as np
import pandas as pd
import shap

from churn_data import generate
from reference_solution import ACTIONABLE, FEATURES, choose_threshold, fit_calibrator, fit_model, make_splits

train, val, cal, test = make_splits(generate())
model = fit_model(train, val)
calibrator = fit_calibrator(model, cal)
tau = choose_threshold(val["churned"], calibrator.predict_proba(val[FEATURES])[:, 1])

names = list(model[0].get_feature_names_out())
phi = shap.TreeExplainer(model[-1]).shap_values(model[0].transform(test[FEATURES]))      # one row per test account, in log-odds
mean_abs = pd.Series(np.abs(phi).mean(axis=0), index=names).sort_values(ascending=False)
print(f"mean |SHAP| on the {len(test)} test accounts (log-odds), largest first")
for name, value in mean_abs.items():
    print(f"  {name:<24} {value:5.3f}  {'actionable' if name in ACTIONABLE else 'not actionable'}")

flagged = calibrator.predict_proba(test[FEATURES])[:, 1] >= tau
print(f"\ntau* = {tau:.2f} flags {flagged.sum()} of {len(test)} test accounts; the actionable feature with the largest positive SHAP value for each:")
action_columns = [names.index(f) for f in ACTIONABLE]
top = []
for row in phi[flagged]:
    pushes_up = [(row[i], names[i]) for i in action_columns if row[i] > 0]
    top.append(max(pushes_up)[1] if pushes_up else "none (route to finance)")
for name, count in pd.Series(top).value_counts().items():
    print(f"  {name:<24} {count:>4}")
```

```text
mean |SHAP| on the 1200 test accounts (log-odds), largest first
  login_change_pct         0.748  actionable
  last_nps                 0.497  not actionable
  feature_adoption         0.305  actionable
  open_tickets             0.281  actionable
  plan_monthly_flex        0.271  not actionable
  plan_multi_year_custom   0.242  not actionable
  tenure_months            0.092  not actionable
  contract_value_k         0.063  not actionable
  industry_manufacturing   0.048  not actionable
  industry_healthcare      0.043  not actionable
  industry_fintech         0.003  not actionable

tau* = 0.09 flags 610 of 1200 test accounts; the actionable feature with the largest positive SHAP value for each:
  login_change_pct          330
  open_tickets              126
  feature_adoption          124
  none (route to finance)    30
```

![Horizontal bars of mean absolute SHAP value per feature. Login change is the longest, then the last survey score, feature adoption, open tickets and the two plan indicators. Tenure, contract value and the industry indicators are short. The bars of login change, feature adoption and open tickets are coloured to show that a team can act on them.](images/shap-bars.svg)

*Mean absolute SHAP value on the 1,200 test accounts (figure script `m04_10_capstone.py`).*

What to read in it:

- **Login change dominates** (0.748 log-odds on average), then the last survey score (0.497), which is a measurement rather than a lever, so it never appears on a card.
- **Of the 610 accounts flagged, 580 have at least one actionable driver** and are routed by their largest one: 330 to a usage review, 126 to ticket escalation and 124 to training. 30 have none, and would go to the finance team to watch.
- **A SHAP value describes the model, not the world.** It says the model scores this account high because its logins fell. It does not say that restoring the logins would stop the account leaving. That second question is causal and needs the experiment of section 12.

---

## 9. Common Mistakes and How to Fix Them (Hands-on)

| Mistake | What you see | Fix |
|---|---|---|
| A column counted after the score date is a feature | Validation ROC-AUC near 0.91, one column holding most of the gain, a much lower score live (section 5) | Ask of every column "is this known on the score date?"; refuse a validation ROC-AUC above 0.90 here |
| The threshold is 0.50 by default | \$156,000 where \$404,000 was possible (section 7) | Take it from the payoff table, then sweep it on validation |
| The model is trained with `scale_pos_weight` and used as a probability | Mean probability 0.398 against a rate of 0.153, ECE 0.2448 | Calibrate on a held-out partition, or do not re-weight |
| The calibrator is fitted on the training rows | ECE 0.1343 for a deep model, worse than the uncalibrated 0.1069 (section 14, question 6) | Fit it on a partition the model never saw, with the model frozen |
| The test partition is used to pick the number of trees or the threshold | A test score that no longer estimates anything | Early stopping and the threshold use validation; test is read once |
| A missed churner is charged the full lifetime value | `utility` returns -3,600 on the toy table where 6,400 is right | One baseline for every payoff: contacting nobody |
| The card lists immutable features | A manager reads "tenure is the reason" and cannot act | Keep an `ACTIONABLE` registry; route accounts without an actionable driver elsewhere |
| SHAP read as cause | "Fix the logins and the account stays" | Treat it as a hypothesis; test it with a randomised holdout (section 12) |

---

## 10. Time Windows and Point-in-Time Features (Advanced)

The rule behind milestone M1 is one sentence: a feature may use only events before the score date.

![A timeline with the score date S in the middle. The 90 days before S, the observation window, supply the features. The 30 days after S, the outcome window, supply the label. The cancel-page view count is counted in the outcome window, so it cannot be known on the score date.](images/windows.svg)

*Which window each column comes from (figure script `m04_10_capstone.py`).*

In this assignment one snapshot carries every column, so the discipline is a column check. With a real warehouse you build features from an event log, and the same discipline becomes a join: for each account and score date, aggregate only events in a window that ends before that date. A SQL version, run here on a toy log with SQLite (other databases write the interval as `INTERVAL '30 days'`):

```sql
SELECT s.account_id, s.score_date, COUNT(e.event_ts) AS logins_30d
FROM scores AS s
LEFT JOIN events AS e
  ON  e.account_id = s.account_id
  AND e.event_name = 'login'
  AND e.event_ts >= date(s.score_date, '-30 days')
  AND e.event_ts <  s.score_date
GROUP BY s.account_id, s.score_date;
```

The toy log, scored on 1 March 2026 for both accounts:

| Account | Login events |
|---|---|
| A | 5, 20 and 28 February; 1 March and 9 March |
| B | 10 January and 15 March |

The window starts on 30 January. Account A has three logins inside it; the one on 1 March is at the score date and the one on 9 March is after it, so neither counts. Account B's January login is before the window and its March login is after the score date, so none counts. Run on SQLite the query returned (account, score date, logins):

```text
('A', '2026-03-01', 3)
('B', '2026-03-01', 0)
```

Two details carry the idea. The upper bound is strict (`<`), so an event at the score date itself is not used. And the join is on the score date of each row, not on today: re-running it for last year's score dates gives the features that were available then. [Track 05, Module 08: Feature Stores](../../05-feature-engineering-and-feature-stores/08-feature-stores-offline-online-and-point-in-time-joins/README.md) builds this into a feature store, and [Module 06](../../05-feature-engineering-and-feature-stores/06-preventing-training-serving-skew-and-target-leakage/README.md) of that track covers the matching serving side. If you have several score dates, split by time, not at random ([Track 01, Module 03](../../01-ml-foundations-and-evaluation/03-cross-validation-k-fold-stratified-and-time-based/README.md)): a random split puts the same account, a month later, on both sides.

---

## 11. The Mathematics Behind the Threshold (Advanced)

**Derivation.** Contact when the expected gain of contacting is at least the expected gain of not contacting, which is zero by the choice of baseline:

$$p\,\big[p_{\text{save}}\,LTV - C\big] + (1-p)(-C) \;\ge\; 0 \quad\Longleftrightarrow\quad p \;\ge\; \frac{C}{p_{\text{save}}\,LTV} = \tau^*.$$

**Why one baseline.** If a missed churner were charged $-LTV$ while a saved one were credited only the saved value, the same $LTV$ would be counted twice and the threshold pushed far too low. The mistake is easy to make; the toy table of milestone M4 exists to catch it (the version that charges it returns -3,600 on a table whose right answer is 6,400).

**What moves the threshold.** $\tau^* \propto C$ and $\tau^* \propto 1/(p_{\text{save}} LTV)$: doubling the contact cost to \$800 moves it from 0.10 to 0.20; halving the save rate to 0.20 does the same; with $p_{\text{save}} = 0.80$ it falls to 0.05. The threshold is only as good as $p_{\text{save}}$, which must itself be measured in an experiment, not assumed.

**Why the plateau.** For perfectly calibrated $p$, the accounts near $\tau^*$ have an expected gain near zero, so moving the threshold by a few hundredths changes the total by little. That is why 0.09 and 0.10 earned within 1.3% of each other in section 7, and why a threshold found on 900 validation accounts is a point on a plateau.

**Calibration methods.** Platt scaling fits $P(y=1\mid f) = 1/(1+\exp(Af+B))$, two numbers, on the model's score $f$; isotonic regression fits a non-decreasing step function and needs more data. scikit-learn's guide says the sigmoid is most effective for small samples, and warns that its assumption of a symmetric calibration error can be a problem for highly imbalanced problems (it worked here, with 15.3% churners: ECE 0.0119). The Brier score $\frac{1}{N}\sum_i (\hat p_i - y_i)^2$ mixes calibration with how well the classes are separated; ECE isolates the calibration part. Fit the calibrator on rows the model never saw: `FrozenEstimator` keeps the fitted model from being refitted, and keeping the data disjoint is, in the documentation's words, up to you.

---

## 12. Who Responds? Uplift and Sleeping Dogs (Advanced)

The threshold rule has a hidden assumption: that a contact saves a fraction $p_{\text{save}}$ of the churners, the same fraction for every account. A churn model estimates the risk of leaving, not the effect of the contact. Gutierrez and Gérardy's review of uplift modelling defines the quantity that matters, the incremental effect of an action on a customer's outcome, and names the case a churn model cannot see: a *Sleeping Dog* churns when exposed to the treatment but does not churn in the control group.

| | Churns without the offer | Stays without the offer |
|---|---|---|
| **Churns with the offer** | Lost cause: the offer does not help | Sleeping dog: the offer causes the cancellation |
| **Stays with the offer** | Persuadable: the only group that pays back | Sure thing: the offer is wasted |

The target is the uplift $\hat\tau(x) = P(\text{churn}\mid x, T{=}0) - P(\text{churn}\mid x, T{=}1)$, and the rule becomes: contact when $\hat\tau(x) \cdot LTV > C$. The capstone's rule is the special case $\hat\tau(x) = p(x)\, p_{\text{save}}$. A two-model (T-learner) estimate fits one model on treated accounts and one on control accounts and subtracts them. All of this needs data from a **randomised** contact experiment, because an account that was contacted last year was probably contacted because it looked at risk. This data set has no treatment column, so nothing in the capstone can measure uplift. [Track 14, Module 07: Uplift Modelling and Heterogeneous Effects](../../14-privacy-and-causal-inference/07-uplift-modelling-and-heterogeneous-effects/README.md) builds it.

---

## 13. Governing the Explanations (Advanced)

Showing raw SHAP values to a customer-success manager produces paralysis: "tenure is the main reason" gives no recourse. A production design keeps three things apart.

- **A registry of features,** one record each: whether it is actionable, who owns it, which playbook it triggers, and which direction is bad.

```json
{
  "feature_name": "open_tickets",
  "actionable": true,
  "owner_team": "support_engineering",
  "playbook_id": "PB-TICKET-ESCALATION",
  "direction_bad": "positive"
}
```

- **A filter** that, for a flagged account, takes the SHAP vector, keeps the actionable features with a positive value (those pushing risk up), sorts them, and attaches the playbooks of the top two or three. This is what `action_card` does with a three-entry dictionary.
- **A fallback** for the accounts with no actionable driver (30 of 610 here): route them to finance or account management for renewal monitoring, and do not contact them with a discount.

Governance also means logging, for every card, the model version, the threshold, the calibrated probability and the SHAP baseline, so that a month later you can say why an account was contacted. And it means saying plainly what the card is: a description of the model's reasoning (section 8), which is a hypothesis about the account, not a verdict.

---

## 14. Practice (Hands-on, then Advanced)

Answers are folded under each question: try first.

### Conceptual

<details>
<summary>1. A teammate's churn model scores ROC-AUC 0.91 on validation; yours scores 0.81. How do you find out which is better?</summary>

Ask what each model reads and when each value is known. Score both as they will run: the same columns as on the score date. Section 5 shows a model that gained 0.10 ROC-AUC on validation from a column that is 0 on the score date and scored 0.809 live against the honest model's 0.807. Then compare in dollars on a partition neither model touched.

</details>

<details>
<summary>2. Why must the calibrator not be fitted on the training rows?</summary>

The model has seen those rows, so its scores on them are not what its scores on new accounts look like. The calibrator then learns a correction for the wrong distribution. Question 6 below measures it: for a deep model, a calibrator fitted on the training rows has an ECE of 0.1343, worse than the 0.1069 of the uncalibrated model.

</details>

<details>
<summary>3. An account has a 90% chance of cancelling. Is it the best account to contact?</summary>

Not necessarily. The chance of cancelling is not the chance that a contact changes the outcome. A lost cause (it leaves anyway) and a sleeping dog (the contact makes it leave) both have high risk and no payback. Expected gain depends on the uplift, which this data cannot measure (section 12).

</details>

### Numerical

<details>
<summary>4. With LTV = \$6,000, C = \$300 and p_save = 0.25, what is the threshold? What if p_save is 0.05?</summary>

$\tau^* = 300 / (0.25 \times 6{,}000) = 300 / 1{,}500 = 0.20$. With $p_{\text{save}} = 0.05$: $300 / (0.05 \times 6{,}000) = 300 / 300 = 1.0$. No account has a probability of 1, so nobody is worth contacting.

</details>

<details>
<summary>5. At some threshold, 40 accounts are contacted and 12 of them are churners. With the payoffs of this lesson, how many dollars does the campaign add?</summary>

12 churners gain \$3,600 each, 12 × 3,600 = \$43,200. The other 28 contacts cost \$400 each, 28 × 400 = \$11,200. The campaign adds 43,200 - 11,200 = \$32,000.

</details>

### Implementation and Debugging

<details>
<summary>6. This calibrator gives worse probabilities than no calibrator at all for a deep model. Why, and what is the fix?</summary>

```python
from sklearn.calibration import CalibratedClassifierCV
from sklearn.frozen import FrozenEstimator

calibrated = CalibratedClassifierCV(FrozenEstimator(model), method="sigmoid")
calibrated.fit(train[FEATURES], train["churned"])
```

It is fitted on the training rows. The fix is `calibrated.fit(cal[FEATURES], cal["churned"])`. Measured on validation plus test, with an over-weighted model:

```python
"""debug_calibrator.py: where to fit the calibrator. The same over-weighted model, calibrated on the rows it was trained on and on the calibration
partition, for a shallow model (the reference's depth 2) and a deep one (depth 6, no regularisation to speak of)."""
import numpy as np
import pandas as pd

from churn_data import generate
from reference_solution import FEATURES, TUNED, build_model, fit_calibrator, make_splits


def ece(p, y, bins=10):
    index = np.minimum((p * bins).astype(int), bins - 1)
    return float(sum((index == b).mean() * abs(p[index == b].mean() - y[index == b].mean()) for b in range(bins) if (index == b).any()))


train, val, cal, test = make_splits(generate())
both = pd.concat([val, test])
y = both["churned"].to_numpy()
ratio = (train["churned"] == 0).sum() / (train["churned"] == 1).sum()
deep = dict(n_estimators=300, learning_rate=0.1, max_depth=6, min_child_weight=1, subsample=1.0, colsample_bytree=1.0, reg_lambda=1.0)
print(f"churn rate in validation + test: {y.mean():.3f}")
print(f"{'model':<8} {'calibrator fitted on':<22} {'mean p':>7} {'ECE':>7}")
for label, params in (("shallow", TUNED), ("deep", deep)):
    model = build_model({**params, "scale_pos_weight": ratio}).fit(train[FEATURES], train["churned"])
    for name, rows in (("nothing (raw model)", None), ("the training rows", train), ("the calibration rows", cal)):
        p = model.predict_proba(both[FEATURES])[:, 1] if rows is None else fit_calibrator(model, rows).predict_proba(both[FEATURES])[:, 1]
        print(f"{label:<8} {name:<22} {p.mean():>7.3f} {ece(p, y):>7.4f}")
```

```text
churn rate in validation + test: 0.153
model    calibrator fitted on    mean p     ECE
shallow  nothing (raw model)      0.398  0.2448
shallow  the training rows        0.159  0.0246
shallow  the calibration rows     0.155  0.0119
deep     nothing (raw model)      0.195  0.1069
deep     the training rows        0.102  0.1343
deep     the calibration rows     0.155  0.0131
```

For the shallow model the training rows were a tolerable substitute (ECE 0.0246 against 0.0119); for the deep one the calibrator learned the model's in-sample overconfidence and made things worse (0.1343 against the uncalibrated 0.1069, and 0.0131 when fitted on the calibration rows).

</details>

<details>
<summary>7. This `utility` returns -3,600 on the toy table of milestone M4 where 6,400 is right. Find the bug.</summary>

```python
import numpy as np


def utility(y, p, tau):
    y, flagged = np.asarray(y), np.asarray(p) >= tau
    return float(np.sum(flagged & (y == 1)) * (SAVE_RATE * LTV - OFFER_COST)
                 - np.sum(flagged & (y == 0)) * OFFER_COST
                 - np.sum(~flagged & (y == 1)) * LTV)
```

The last term charges every missed churner the full $LTV$. Against the baseline "contact nobody" that loss is already in the baseline, and the saved accounts were credited only with what the contact saves, so the same value is counted twice. Remove the term. On the toy table, one missed churner at 10,000 turns 6,400 into -3,600.

</details>

### A Decision

<details>
<summary>8. The team can contact only 200 accounts a month, but the model at the threshold flags 610 of the 1,200 test accounts (51%). What do you do?</summary>

The threshold rule assumes unlimited capacity. With a cap, the problem becomes a ranking: contact the 200 accounts with the highest expected gain $p \cdot p_{\text{save}} \cdot LTV - C$ (the same order as $p$ while the lifetime value is constant). Report the expected gain of the 200th account: if it is far above zero, the cap is binding and the business could pay for more capacity; the shortfall between the capped total and the uncapped total is what the cap costs. Keep the calibrated probabilities: ranking would survive a miscalibrated model, but the dollar figure would not.

</details>

### An Independent Exercise

<details>
<summary>9. Use each account's own lifetime value instead of a constant \$10,000. Assume it is half the yearly contract value (an assumption for this exercise). Contact when p × 0.40 × LTV_i ≥ \$400, and compare the dollars with the single threshold on the test accounts.</summary>

Pay both rules out with the same per-account values, so that the comparison is fair.

```python
"""exercise_solution.py: each account's own lifetime value. ASSUMPTION for this exercise: an account's lifetime value is half its yearly contract value
(contract_value_k is in thousands of dollars). Contact an account when p x SAVE_RATE x LTV_i >= OFFER_COST; both rules are paid out with the same per-account LTV."""
import numpy as np

from churn_data import generate
from reference_solution import FEATURES, LTV, OFFER_COST, SAVE_RATE, choose_threshold, fit_calibrator, fit_model, make_splits

train, val, cal, test = make_splits(generate())
model = fit_model(train, val)
calibrator = fit_calibrator(model, cal)
p_val, p_test = (calibrator.predict_proba(part[FEATURES])[:, 1] for part in (val, test))
tau = choose_threshold(val["churned"], p_val)                   # the capstone's single threshold


def payout(part, contacted):
    """Dollars added against contacting nobody, with each account's own value."""
    value = 0.5 * 1000.0 * part["contract_value_k"].to_numpy()
    churned = part["churned"].to_numpy() == 1
    return float(np.sum(np.where(churned, SAVE_RATE * value - OFFER_COST, -OFFER_COST)[contacted]))


value_test = 0.5 * 1000.0 * test["contract_value_k"].to_numpy()
print(f"mean lifetime value of the test accounts: {value_test.mean():,.0f} (the capstone assumed {LTV:,.0f})")
one_threshold = p_test >= tau
own_value = p_test * SAVE_RATE * value_test >= OFFER_COST
print(f"one threshold tau* = {tau:.2f}:   contacts {one_threshold.sum():>4}, adds {payout(test, one_threshold):>9,.0f}")
print(f"per-account rule:            contacts {own_value.sum():>4}, adds {payout(test, own_value):>9,.0f}")
print(f"accounts the two rules disagree on: {int((one_threshold != own_value).sum())}")
```

```text
mean lifetime value of the test accounts: 10,224 (the capstone assumed 10,000)
one threshold tau* = 0.09:   contacts  610, adds   435,966
per-account rule:            contacts  516, adds   435,668
accounts the two rules disagree on: 174
```

The per-account rule contacts fewer accounts (516 against 610) and adds almost the same, \$435,668 against \$435,966; the two rules disagree on 174 accounts. Those accounts have an expected gain close to zero under either rule, so moving them in or out changes little. What would make the per-account rule win by more: a wider spread in lifetime values, or a measured save rate that differs by account. Here the gain from the extra complexity is within noise.

</details>

### Interview Questions

**Beginner**

<details>
<summary>10. What is churn, and why is accuracy a poor way to judge a churn model?</summary>

Churn is an account cancelling in the period you predict. Only 15.3% of the accounts here cancel, so a model that predicts "stays" for everyone is 84.7% accurate and useless. Use a ranking measure (ROC-AUC, PR-AUC), calibration (Brier, ECE) and, above all, dollars at the chosen threshold.

</details>

<details>
<summary>11. What is target leakage, and what is the simplest test for it?</summary>

A feature that carries information about the label that would not be available when the model is used. The simplest test: for each column, ask when its value is known relative to the score date. A second test: a feature with suspiciously strong importance or an AUC that is too good (here, above 0.90 where the honest score is about 0.81).

</details>

<details>
<summary>12. Why not just contact every account with a probability above 0.5?</summary>

Because 0.5 is the right threshold only when a wrong contact and a missed churner cost the same. Here a contact costs \$400 and a saved churner is worth \$4,000 in expectation, so accounts as low as 0.10 are worth contacting. At 0.50 the test accounts earned \$156,000 where 0.09 earned \$404,000.

</details>

**Intermediate**

<details>
<summary>13. Why does `scale_pos_weight` leave ROC-AUC alone and wreck the probabilities?</summary>

The weight multiplies the loss of every positive example, which moves the model's scores up. The order of accounts barely changes (ROC-AUC 0.813 against 0.809) but the numbers no longer estimate frequencies: mean probability 0.398 where the churn rate is 0.153. Ranking uses the order; the dollar rule uses the numbers. XGBoost's tuning guide makes the same point: if you care about predicting the right probability, you cannot re-balance the dataset.

</details>

<details>
<summary>14. Why four partitions and not three?</summary>

Validation chooses the number of trees and the threshold, so its scores are slightly optimistic for those choices. The calibrator needs rows that did not influence the model, and the test needs rows that influenced nothing. Reusing validation for calibration would make the calibrated probabilities look better than they are on new accounts; reusing it for test would make the final number optimistic. With 6,000 accounts you can afford four; with few rows you would use cross-validated calibration instead.

</details>

<details>
<summary>15. Calibration did not improve the Brier score on the plain model. Was the step wasted?</summary>

No. The check that a model is calibrated is itself the point: on the plain model the Brier score was 0.1034 before and after and the ECE improved from 0.0195 to 0.0122, so you learned the model was fine; on the over-weighted model the ECE went from 0.2448 to 0.0119. The step costs one partition and a few lines, and it protects every later dollar figure.

</details>

**Advanced**

<details>
<summary>16. Derive the threshold that maximises expected profit, as a function of LTV, the cost C and the save rate.</summary>

Measure everything against the baseline of contacting nobody. For an account with calibrated churn probability $\hat p$, contacting gains $p_{\text{save}} \cdot LTV - C$ if it is a churner (probability $\hat p$) and loses $C$ if it is not. Expected gain: $\hat p\,(p_{\text{save}} LTV - C) - (1-\hat p) C = \hat p\, p_{\text{save}} LTV - C$. Contacting nobody is 0 by definition (the churner's loss is already in the baseline). Contact when $\hat p\, p_{\text{save}} LTV - C \ge 0$, so $\tau^* = C / (p_{\text{save}} LTV)$. With \$10,000, \$400 and 0.40 that is 0.10. The derivation needs $\hat p$ to be calibrated and $p_{\text{save}}$ to be the same for every account; uplift modelling relaxes the second assumption.

</details>

<details>
<summary>17. Why does a high churn probability not maximise retention ROI, and what do you model instead?</summary>

Because ROI depends on the effect of the contact, not on the risk. Lost causes and sleeping dogs have high risk and no payback or a negative one. Model the uplift $\hat\tau(x) = P(\text{churn}\mid x, T{=}0) - P(\text{churn}\mid x, T{=}1)$ from a randomised contact experiment (a two-model T-learner, or a causal forest) and contact when $\hat\tau(x) \cdot LTV > C$.

</details>

<details>
<summary>18. How do you build point-in-time features for a churn model in a warehouse?</summary>

Keep an append-only event log. For each (account, score date) row of the training table, aggregate only events with `event_ts` inside a window that ends strictly before the score date, as in the SQL of section 10; never join to a "current state" table, which would carry values written after the score date. The same definition runs offline for training and online (or in a daily batch) for serving, so the two cannot drift: that is what a feature store provides.

</details>

<details>
<summary>19. How do you stop an automated CRM workflow from sending immutable or misleading "reasons"?</summary>

Tag every feature in a registry with actionable or not, an owner and a playbook (section 13). Build the card from actionable features with a positive SHAP value only, largest first, cap it at three, route accounts without an actionable driver to a non-contact queue, and log the model version, threshold and SHAP baseline. State on the card that the drivers describe the model, not a proven cause, and test the playbooks with a randomised holdout.

</details>

You can also take the full [19-question Capstone Churn Prediction Quiz](/practice/quiz/ml-dt-capstone-churn-xgboost/).

---

## Further Reading and Sources

- [Zinkevich, "Rules of Machine Learning: Best Practices for ML Engineering"](https://developers.google.com/machine-learning/guides/rules-of-ml): the practical rules behind keeping training and serving consistent.
- [scikit-learn: Probability calibration](https://scikit-learn.org/stable/modules/calibration.html): the sigmoid (Platt) and isotonic methods, and the advice on small calibration sets and on `FrozenEstimator`.
- [scikit-learn: `FrozenEstimator`](https://scikit-learn.org/stable/modules/generated/sklearn.frozen.FrozenEstimator.html): wraps a fitted estimator so that calling `fit` does nothing.
- [XGBoost: Notes on parameter tuning](https://xgboost.readthedocs.io/en/stable/tutorials/param_tuning.html): the section on imbalanced datasets and `scale_pos_weight`.
- [Lundberg and Lee, "A Unified Approach to Interpreting Model Predictions" (arXiv 1705.07874)](https://arxiv.org/abs/1705.07874): SHAP.
- [Lundberg et al., "From local explanations to global understanding with explainable AI for trees" (Nature Machine Intelligence, 2020)](https://www.nature.com/articles/s42256-019-0138-9): the TreeSHAP algorithm and its use on tree models.
- [SHAP: `TreeExplainer`](https://shap.readthedocs.io/en/latest/generated/shap.TreeExplainer.html): the API used by `action_card`.
- [Kapoor and Narayanan, "Leakage and the Reproducibility Crisis in ML-based Science" (arXiv 2207.07048)](https://arxiv.org/abs/2207.07048): a taxonomy of leakage and a survey of how common it is.
- [Gutierrez and Gérardy, "Causal Inference and Uplift Modelling: A Review of the Literature" (PMLR 67, 2017)](https://proceedings.mlr.press/v67/gutierrez17a.html): uplift modelling and the Sleeping Dog definition used in section 12.

## Cheat Sheet

> [!cheatsheet] Churn model: from score to dollars
> ### The moves
> - `train_test_split(..., stratify=y)` twice or three times: train, validation, calibration, test.
> - `Pipeline([("prep", ColumnTransformer(...)), ("xgb", XGBClassifier(...))])`: everything fitted lives inside.
> - `CalibratedClassifierCV(FrozenEstimator(model), method="sigmoid").fit(cal_X, cal_y)`: Platt scaling, model frozen.
> - `utility(y, p, tau)`: `TP x (p_save x LTV - C) - FP x C`, one baseline.
> - `shap.TreeExplainer(booster).shap_values(X)`: log-odds contributions; baseline + sum = margin.
>
> ### Decide
> - Contact when `p x p_save x LTV >= C`: `tau* = C / (p_save x LTV)` = 400 / 4,000 = 0.10.
> - If the team has a capacity, rank by `p x p_save x LTV - C` and take the top N.
> - Calibrate only on rows the model never saw; judge the calibrator by ECE, not by hope.
> - Choose the threshold on validation; read the dollars on test once.
>
> ### Numbers worth remembering
> - Data: 6,000 accounts, 919 churners (15.3%); honest ROC-AUC about 0.81, test PR-AUC 0.4483.
> - Test dollars: 0.09 earns 404,000; 0.10 earns 398,800; 0.50 earns 156,000; everybody 256,000.
> - Leak: ROC-AUC 0.912 on validation, 0.809 on the score date; mean probability 0.092 against 0.153.
> - `scale_pos_weight` 5.54: mean probability 0.398, ECE 0.2448; Platt brings it to 0.0119.
> - 0.50 contacts 80 accounts and reaches 47 of 184 churners; 0.09 contacts 610 and reaches 162.
>
> ### Traps
> - A column counted after the score date: validation looks wonderful, live it is not.
> - `scale_pos_weight` for imbalance: ranking is fine, probabilities are not.
> - Calibrator fitted on the training rows: ECE 0.1343 for a deep model, worse than none.
> - Charging a missed churner the full value as well: -3,600 where 6,400 is right.
> - SHAP read as proof that fixing the driver keeps the account.
>
> ### Before you ship
> - [ ] Every column is known on the score date.
> - [ ] Four partitions, each used for its job only; test read once.
> - [ ] Preprocessing inside the Pipeline.
> - [ ] ECE checked after calibration, on rows that fitted nothing.
> - [ ] Threshold from the payoff table, swept on validation, dollars read on test.
> - [ ] Card shows actionable drivers only, with the model version and threshold logged.

## Next

You have finished Track 04. Return to the **[Decision Trees and Gradient Boosting overview](../README.md)**, or continue with **[Track 05: Feature Engineering and Feature Stores](../../05-feature-engineering-and-feature-stores/README.md)**, whose capstone builds the leak-free pipeline this one assumed.
