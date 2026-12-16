"""The capstone's reference pipeline with six decisions that can be switched to the mistake, for the lab of module 01.07.

The environment variable LAB_MASK holds the switches as a number: bit i set means SWITCHES[i] is the mistake. Mask 0 is the reference pipeline of the lesson (8 of 8 checks).
`python check_capstone.py m01_07_lab_pipeline` (with LAB_MASK set) then trains it, scores it on the future customers and prints the verdict of the eight checks.
Running this file writes report_m01_07_lab_pipeline.json, which the checker reads."""
import json
import os

import numpy as np
import pandas as pd
from sklearn.calibration import CalibratedClassifierCV
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import average_precision_score
from sklearn.model_selection import KFold, cross_val_predict
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

SWITCHES = ["ticket", "dedup", "random", "forest", "nocal", "half"]
MASK = int(os.environ.get("LAB_MASK", "0"))
ON = {name: bool(MASK >> i & 1) for i, name in enumerate(SWITCHES)}

NUMERIC = ["signup_month", "monthly_fee", "tenure_months", "support_calls_90d", "usage_hours_30d", "late_payments_12m"]
CATEGORICAL = ["region", "device", "plan"]
LEVELS = {"region": ["east", "north", "south", "west"], "device": ["android", "ios", "web"], "plan": ["basic", "plus", "pro"]}
MISSED_CHURNER, CONTACT = 30.0, 2.0
FOLDS = [(9, 12), (12, 15), (15, 18)]


def features(frame):
    numeric = NUMERIC + (["cancellation_ticket"] if ON["ticket"] else [])
    columns = [frame[numeric].astype(float)]
    for name in CATEGORICAL:
        columns.append(pd.DataFrame({f"{name}={level}": (frame[name] == level).astype(float) for level in LEVELS[name]}, index=frame.index))
    return pd.concat(columns, axis=1)


def make_model():
    base = RandomForestClassifier(n_estimators=100, random_state=0, n_jobs=1) if ON["forest"] else make_pipeline(StandardScaler(), LogisticRegression(max_iter=2000))
    # "forest, no repair": the forest is used as it comes, so the switch `forest` also means no calibration
    return base if (ON["nocal"] or ON["forest"]) else CalibratedClassifierCV(base, method="sigmoid", cv=5)


def prepare(frame):
    return frame if ON["dedup"] else frame.drop_duplicates()


def train(frame):
    frame = prepare(frame)
    return make_model().fit(features(frame), frame["churned"])


def predict_proba(model, frame):
    return model.predict_proba(features(frame))[:, 1]


def cost(probability, label, threshold):
    called = probability >= threshold
    return float(((~called) & (label == 1)).sum() * MISSED_CHURNER + called.sum() * CONTACT)


if __name__ == "__main__":
    raw = pd.read_csv("churn_train.csv")
    data = prepare(raw)
    if ON["random"]:
        X, y = features(data), data["churned"]
        oof = cross_val_predict(make_model(), X, y, cv=KFold(5, shuffle=True, random_state=0), method="predict_proba")[:, 1]
        scores = [average_precision_score(y, oof)]
        pooled = data.assign(p=oof)
        split = "random 5-fold"
    else:
        scores, held_out = [], []
        for last_train, last_valid in FOLDS:
            past = data[data.signup_month <= last_train]
            future = data[(data.signup_month > last_train) & (data.signup_month <= last_valid)]
            p = predict_proba(train(past), future)
            scores.append(average_precision_score(future.churned, p))
            held_out.append(future.assign(p=p))
        pooled = pd.concat(held_out)
        split = "forward in time by signup month (train on months 1..a, validate on the next three); households never span months"
    grid = np.round(np.arange(0.01, 1.0, 0.01), 2)
    threshold = 0.5 if ON["half"] else float(min(grid, key=lambda t: cost(pooled.p.to_numpy(), pooled.churned.to_numpy(), t)))
    by_region = {r: average_precision_score(g.churned, g.p) for r, g in pooled.groupby("region")}
    report = {
        "split": split,
        "features": list(features(data).columns),
        "duplicate_rows_removed": int(len(raw) - len(data)),
        "cv_average_precision": {"mean": float(np.mean(scores)), "std": float(np.std(scores))},
        "threshold": threshold,
        "weakest_slice": min(by_region, key=by_region.get),
    }
    json.dump(report, open("report_m01_07_lab_pipeline.json", "w", encoding="utf-8"), indent=2)
