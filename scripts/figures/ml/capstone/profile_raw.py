import sys

sys.stdout.reconfigure(encoding="utf-8")
import unicodedata

import pandas as pd

with open("orders_raw.csv", encoding="utf-8", newline="") as f:
    lines = f.read().splitlines()
print("the first six lines of the raw file, as text:")
for line in lines[:6]:
    print("  ", line)

raw = pd.read_csv("orders_raw.csv", dtype="string", keep_default_na=False)    # everything as text, nothing guessed
n = len(raw)
exact = int(raw.duplicated().sum())
once = raw[~raw.duplicated()]
resent = int(once.duplicated("order_id").sum())
print(f"\nlines of data: {n:,} | distinct order ids: {raw['order_id'].nunique():,}")
print(f"exact duplicate lines: {exact} | the same order exported again with different text: {resent}")
day_first = raw["ordered_at"].str.fullmatch(r"\d{2}/\d{2}/\d{4} \d{2}:\d{2}")
amount = pd.to_numeric(raw["amount"])
rows = {
    "amount is -1 (not recorded)": int((raw["amount"] == "-1").sum()),
    "items is 999 (not recorded)": int((raw["items"] == "999").sum()),
    "channel is empty": int((raw["channel"] == "").sum()),
    "country is NA (Namibia)": int((raw["country"] == "NA").sum()),
    "time written day first, UTC, no offset": int(day_first.sum()),
    "zip starts with a zero": int(raw["zip"].str.startswith("0").sum()),
    "amount is 0 (free order)": int((amount == 0).sum()),
    "amount is 10,000 or more (business)": int((amount >= 10_000).sum()),
}
for name, count in rows.items():
    print(f"{name:42s} {count:5d}")
cities = raw["city"].unique()
print(f"\ndistinct city strings: {len(cities)}; after Unicode NFC: {len({unicodedata.normalize('NFC', c) for c in cities})}")
emails = raw["customer_email"]
print(f"distinct e-mail strings: {emails.nunique():,}; trimmed and lower-case: {emails.str.strip().str.lower().nunique():,}")
