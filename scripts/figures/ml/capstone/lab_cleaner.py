"""The reference cleaner of the capstone with seven switches, each of which puts back one decision a first attempt tends to get wrong.
CAP_BREAK is a comma-separated list of: zip, codes, times, dedup, text, outliers, outcome. With none of them it is the reference cleaner."""
import os
import unicodedata

import numpy as np
import pandas as pd

BREAK = {b for b in os.environ.get("CAP_BREAK", "").split(",") if b}
AMOUNT_UNKNOWN, ITEMS_UNKNOWN = "-1", "999"
DAY_FIRST_UTC = r"^\d{2}/\d{2}/\d{4} \d{2}:\d{2}$"
ROBUST_LIMIT = 3.5
CHANNELS = ["web", "app", "partner", "phone"]


def text_key(series):
    return series.map(lambda t: unicodedata.normalize("NFC", t).strip())


def clean(raw_path, out_path):
    raw = pd.read_csv(raw_path, dtype="string", keep_default_na=False)
    rows_in = len(raw)
    exact = raw.duplicated()
    df = raw[~exact].copy()
    if "text" not in BREAK:
        df["customer_email"] = text_key(df["customer_email"]).str.lower()
        df["city"] = text_key(df["city"])
    resent = df.duplicated("order_id") if "dedup" not in BREAK else pd.Series(False, index=df.index)
    df = df[~resent].copy()

    df["channel"] = df["channel"].replace("", pd.NA)
    if "codes" in BREAK:
        df["amount"] = pd.to_numeric(df["amount"]).astype("Float64")
        df["items"] = pd.to_numeric(df["items"]).astype("Int64")
        df["country"] = df["country"].replace("NA", pd.NA)
    else:
        df["amount"] = pd.to_numeric(df["amount"].replace(AMOUNT_UNKNOWN, pd.NA)).astype("Float64")
        df["items"] = pd.to_numeric(df["items"].replace(ITEMS_UNKNOWN, pd.NA)).astype("Int64")
    if "zip" in BREAK:
        df["zip"] = pd.to_numeric(df["zip"])
    if "times" in BREAK:
        df["ordered_at"] = pd.to_datetime(df["ordered_at"], utc=True, errors="coerce")
    else:
        day_first = df["ordered_at"].str.fullmatch(DAY_FIRST_UTC)
        df["ordered_at"] = pd.Series(pd.NaT, index=df.index, dtype="datetime64[us, UTC]")
        df.loc[day_first, "ordered_at"] = pd.to_datetime(raw.loc[df.index[day_first], "ordered_at"], format="%d/%m/%Y %H:%M", utc=True)
        df.loc[~day_first, "ordered_at"] = pd.to_datetime(raw.loc[df.index[~day_first], "ordered_at"], format="ISO8601", utc=True)
    df["returned"] = df["returned"] == "1"
    df["refund_issued_at"] = df["refund_issued_at"].replace("", pd.NA)

    with np.errstate(all="ignore"):
        log_amount = np.log1p(df["amount"].astype(float))
        median = log_amount.median()
        mad = (log_amount - median).abs().median()
        df["amount_is_extreme"] = ((log_amount - median).abs() / (1.4826 * mad) > ROBUST_LIMIT).fillna(False).astype(bool)

    removed = {"exact duplicate lines": int(exact.sum()), "same order exported again": int(resent.sum())}
    if "outliers" in BREAK:
        keep = df["amount"].isna() | (df["amount"] <= df["amount"].quantile(0.99))
        removed["top 1% of amounts"] = int((~keep).sum())
        df = df[keep]
    df.to_parquet(out_path, index=False)
    return {
        "rows_in": rows_in,
        "rows_out": len(df),
        "removed": removed,
        "duplicates_removed": int(exact.sum() + resent.sum()),
        "after_outcome_columns": [] if "outcome" in BREAK else ["refund_issued_at"],
        "extreme_rule": f"robust z-score of log(1 + amount) above {ROBUST_LIMIT}; flagged, not removed",
        "return_rate_by_channel": {c: {"orders": int((df["channel"] == c).sum()), "returns": int(((df["channel"] == c) & df["returned"]).sum())} for c in CHANNELS},
    }
