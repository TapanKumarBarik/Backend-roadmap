# Module 05: Pandas Wrangling: groupby, merge, pivot, Reshaping, and Windows

> **Prerequisites:** [Module 04: Pandas Core: Series, DataFrame, .loc/.iloc, and CSV/Parquet I/O](../04-pandas-series-dataframes-and-indexing/README.md).  
> **Estimated Time:** 90 to 110 minutes with the lab and the programs  
> **Target Audience:** Engineers who summarize, join and reshape tables to build reports or model features, and need the totals to add up

> [!TIP]
> **The Golden Rule of Wrangling:** Before every aggregation, say **what one row stands for** and what each group should weigh; before every join, say **how many rows** each key should match and check it with `validate=`; and before every window, say **which past** it covers (rows or time, with or without the current row). Then compare row counts and totals before and after each step: a summary that does not reconcile with its input is wrong.

---

## Why This Matters

`groupby`, `merge`, `pivot` and `rolling` are where tables quietly change size and meaning. A group key that is missing drops its rows from every total. A key that repeats on the right side of a join doubles the amounts on the left. An average of group averages weighs a group of one row the same as a group of a thousand. A rolling window that includes the current row leaks the answer into a model's features. None of these raises an error. Section 3 shows two of them in a published economics result that influenced the debate on government debt.

---

## Build It Up: From a Dictionary of Totals to One `groupby`

### By Hand: Mean bmi by Decade of Age

Real data first. These are the first 12 of the 442 patients in scikit-learn's diabetes table (`load_diabetes(scaled=False)`, from Efron, Hastie, Johnstone and Tibshirani's 2004 paper on least-angle regression): the age in years and the body mass index.

| Patient | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| age | 59 | 48 | 72 | 24 | 50 | 23 | 36 | 66 | 60 | 29 | 22 | 56 |
| bmi | 32.1 | 21.6 | 30.5 | 25.3 | 23.0 | 22.6 | 22.0 | 26.2 | 32.1 | 30.0 | 18.6 | 28.0 |

Split the patients into groups by decade of age (the 20s are ages 20 to 29), add up each group's bmi, and divide by the number of patients in it.

**Pause here.** What is the mean bmi of the 20s? And is the average of the six group means the same as the average of all 12 bmi values?

<details><summary>Check your answer</summary>

Four patients are in their 20s (patients 3, 5, 9 and 10): 25.3 + 22.6 + 30.0 + 18.6 = 96.5, and 96.5 ÷ 4 = **24.125**. The average of the 12 values is 312.0 ÷ 12 = **26.000**, but the average of the six group means is **25.846**: it counts the one patient in his 30s as much as the four in their 20s. The program below prints both.

</details>

### The Slow Way: A Dictionary of Running Totals

Doing it in code, one row at a time: for each patient find the group's running total and count, and add to them. Standard library only, so the program runs here. The last lines check the totals reconcile: the 12 rows are all in a group, and the group totals add up to the column total.

```python
"""By hand, in code: mean body mass index (bmi) of the first 12 patients of scikit-learn's diabetes table, in groups by decade of age.
A dictionary of running totals, one row at a time: the plain way to split, apply and combine."""
# (age in years, bmi) of patients 0 to 11, copied from load_diabetes(scaled=False)
PATIENTS = [(59, 32.1), (48, 21.6), (72, 30.5), (24, 25.3), (50, 23.0), (23, 22.6),
            (36, 22.0), (66, 26.2), (60, 32.1), (29, 30.0), (22, 18.6), (56, 28.0)]

totals = {}    # decade -> [rows, sum of bmi]
for age, bmi in PATIENTS:
    decade = age // 10 * 10
    entry = totals.setdefault(decade, [0, 0.0])
    entry[0] += 1
    entry[1] += bmi

means = {}
for decade in sorted(totals):
    rows, total = totals[decade]
    means[decade] = total / rows
    print(f"{decade}s: {rows} patients, bmi total {total:5.1f}, mean {means[decade]:.2f}")

print()
print("rows seen:", len(PATIENTS), "| rows in the groups:", sum(rows for rows, _ in totals.values()))
print(f"bmi total: {sum(b for _, b in PATIENTS):.1f} | total of the group totals: {sum(t for _, t in totals.values()):.1f}")
print(f"mean of the 12 rows:           {sum(b for _, b in PATIENTS) / len(PATIENTS):.3f}")
print(f"mean of the {len(means)} group means:     {sum(means.values()) / len(means):.3f}")
weighted = sum(means[d] * totals[d][0] for d in means) / len(PATIENTS)
print(f"group means weighted by rows:  {weighted:.3f}")
```

**Output:**

```text
20s: 4 patients, bmi total  96.5, mean 24.12
30s: 1 patients, bmi total  22.0, mean 22.00
40s: 1 patients, bmi total  21.6, mean 21.60
50s: 3 patients, bmi total  83.1, mean 27.70
60s: 2 patients, bmi total  58.3, mean 29.15
70s: 1 patients, bmi total  30.5, mean 30.50

rows seen: 12 | rows in the groups: 12
bmi total: 312.0 | total of the group totals: 312.0
mean of the 12 rows:           26.000
mean of the 6 group means:     25.846
group means weighted by rows:  26.000
```

The loop is correct, and every property of a grouped summary is something you wrote by hand: what to do with a patient without an age (the loop would crash), which groups to show, in which order. Weighting is the same: the third average, the group means weighted by their sizes, gives 26.000 again, which is the mean of the rows.

### One Change at a Time: Let `groupby` Do the Splitting

`groupby("decade")["bmi"].agg(...)` is the loop in one line, in compiled code, with a defined answer for a missing key. The program checks that it gives the loop's numbers on all 442 patients, shows what each average weighs, uses `transform` to put each group's mean on every row, and times both on a million rows (the 442 patients repeated 2,262 times).

```python
"""One change at a time: the dictionary loop of the by-hand program against groupby, on all 442 diabetes patients and then on a million rows."""
import time

import numpy as np
import pandas as pd
from sklearn.datasets import load_diabetes

print("pandas", pd.__version__)
patients = load_diabetes(scaled=False, as_frame=True).frame
patients["decade"] = (patients["age"] // 10 * 10).astype(int)


def loop_means(decades, bmis):
    totals = {}
    for decade, bmi in zip(decades, bmis):
        entry = totals.setdefault(decade, [0, 0.0])
        entry[0] += 1
        entry[1] += bmi
    return {d: (rows, total / rows) for d, (rows, total) in sorted(totals.items())}


by_loop = loop_means(patients["decade"].tolist(), patients["bmi"].tolist())
by_groupby = patients.groupby("decade")["bmi"].agg(rows="size", mean="mean")
print("\n== 1. the same groups, two ways (all 442 patients) ==")
print(by_groupby.round(3).to_string())
agree = all(by_loop[d][0] == int(r.rows) and abs(by_loop[d][1] - r["mean"]) < 1e-9 for d, r in by_groupby.iterrows())
print("the loop and groupby agree on every group:", agree)

print("\n== 2. what each average weighs ==")
overall = patients["bmi"].mean()
of_means = by_groupby["mean"].mean()
weighted = np.average(by_groupby["mean"], weights=by_groupby["rows"])
print(f"  mean of the {len(by_groupby)} decade means: {of_means:.3f}   (the {int(by_groupby['rows'].min())} patients in the smallest group count as much as the {int(by_groupby['rows'].max())} in the largest)")
print(f"  mean of the 442 rows:         {overall:.3f}")
print(f"  decade means weighted by rows: {weighted:.3f}")

print("\n== 3. transform: a group value on every row ==")
patients["decade_mean"] = patients.groupby("decade")["bmi"].transform("mean")
patients["above_decade_mean"] = patients["bmi"] - patients["decade_mean"]
print(patients.loc[:5, ["age", "decade", "bmi", "decade_mean", "above_decade_mean"]].round(2).to_string())
print("  rows in the frame:", len(patients), "| rows in agg:", len(by_groupby), "| mean of the differences is 0:", abs(float(patients["above_decade_mean"].mean())) < 1e-9)

print("\n== 4. on a million rows (the table repeated 2,262 times: 999,804 rows) ==")
big = pd.concat([patients[["decade", "bmi"]]] * 2262, ignore_index=True)
decades, bmis = big["decade"].tolist(), big["bmi"].tolist()
t0 = time.perf_counter()
loop_means(decades, bmis)
t_loop = time.perf_counter() - t0
t0 = time.perf_counter()
big.groupby("decade")["bmi"].agg(rows="size", mean="mean")
t_groupby = time.perf_counter() - t0
print(f"  dictionary loop: {t_loop:5.2f} s   groupby: {t_groupby:5.3f} s   ({len(big):,} rows)")
```

**Observed output (Python 3.13.14, pandas 3.1.2, scikit-learn 1.10; times are on this machine):**

```text
pandas 3.1.2

== 1. the same groups, two ways (all 442 patients) ==
        rows    mean
decade              
10         3  22.567
20        41  23.856
30        73  26.112
40        97  26.370
50       125  26.888
60        90  27.012
70        13  27.392
the loop and groupby agree on every group: True

== 2. what each average weighs ==
  mean of the 7 decade means: 25.743   (the 3 patients in the smallest group count as much as the 125 in the largest)
  mean of the 442 rows:         26.376
  decade means weighted by rows: 26.376

== 3. transform: a group value on every row ==
    age  decade   bmi  decade_mean  above_decade_mean
0  59.0      50  32.1        26.89               5.21
1  48.0      40  21.6        26.37              -4.77
2  72.0      70  30.5        27.39               3.11
3  24.0      20  25.3        23.86               1.44
4  50.0      50  23.0        26.89              -3.89
5  23.0      20  22.6        23.86              -1.26
  rows in the frame: 442 | rows in agg: 7 | mean of the differences is 0: True

== 4. on a million rows (the table repeated 2,262 times: 999,804 rows) ==
  dictionary loop:  0.07 s   groupby: 0.014 s   (999,804 rows)
```

![Mean bmi of the diabetes patients in seven age groups, with the number of patients in each: 10s 22.57 (3 patients), 20s 23.86 (41), 30s 26.11 (73), 40s 26.37 (97), 50s 26.89 (125), 60s 27.01 (90), 70s 27.39 (13). The mean of the 442 rows is 26.376; the mean of the seven group means is 25.743.](images/group-weights.svg)

*The dots are the group means, sized by the number of patients. The solid line is the mean of all 442 rows; the dashed line is the mean of the seven group means, pulled down by the three patients of the smallest group.*

- **`groupby` and the loop agree** on all seven groups. The mean of the seven group means is 25.743 and the mean of the 442 rows is 26.376: neither is wrong, but they answer different questions, and the weighted version gives the second number back.
- **`transform` kept 442 rows** where `agg` returned 7, and the differences from the group mean average to zero.
- **On a million rows `groupby` was about five times faster** here (0.014 s against 0.07 s). Speed is not the main gain at this size. The gain is that the one line has a defined answer for the cases the loop did not handle (next section), and that the grouped result can be checked against the column total.

### Try It: Do the Groups Add Up?

Edit the table: one row per line, a key and a value, with an empty key or an empty value meaning missing. The table shows each group's **size** (rows) and **count** (values that are not missing), and the four numbers below it reconcile the summary with the input: the total of the column, the sum of the group sums, the mean of the rows, and the mean of the group means. Switch `dropna=False` to keep the rows whose key is missing as a group of their own. The rules are pandas's, checked against 14 tables from a pandas run.

<!-- play: groupby-lab -->

Things to try:

- **The `orders` table with the defaults.** The group sums add up to 57 of a total of 64: the order with no store (7) is in no group. Switch to `dropna=False` and they add up to 64, in four groups.
- **South has 2 rows and 1 value.** `size` is 2 and `count` is 1, so its mean is over one order.
- **The 12 patients.** The mean of the rows is 26 and the mean of the six group means is 25.846. Delete the lines of one group, and watch which of the two moves.
- **Make the means agree.** Give every group the same number of rows (or the same mean) and the message says they agree.
- **Your own table.** Try `x, 1`, `x, 3`, `y, 2`: the mean of the rows is 2, and the mean of the group means is 2 as well. Add a third `x` row with value 5 and they part.

---

## 1. Architectural Mental Model: Split, Apply, Combine

### groupby

**Step 1: Split and Apply**

```mermaid
flowchart TD
    T["Rows"] --> S["Split by key: north / south / east<br/>(missing keys dropped by default)"]
    S --> A1["agg:<br/>1 value per group"]
    S --> A2["transform:<br/>1 value per row"]
    S --> A3["filter:<br/>keep/drop groups"]
```

**Step 2: Combine Shapes**

```mermaid
flowchart TD
    A1["agg result"] --> C["Table indexed<br/>by the key"]
    A2["transform result"] --> C2["Aligned with<br/>original rows"]
```

- **Missing keys:** `groupby` drops rows whose key is missing unless you pass `dropna=False`. Their values vanish from every group total.
- **`size` versus `count`:** `size` counts rows; `count` counts non-missing values.
- **`agg` versus `transform`:** `agg` gives one row per group; `transform` broadcasts the group's value back to each row, which is how you compute shares, deviations from the group mean, or group-normalized features.

### Weights: What a Row Stands For

The mean of group means weighs every **group** equally; the mean of the rows weighs every **row** equally. They agree only when every group has the same number of rows. Neither is wrong in general, but the choice must be deliberate and stated, because it can flip the conclusion (the program in section 4 turns a positive average into a negative one this way).

### merge

**Case 1: Matched Keys (1-to-1 vs. Duplicate Right Keys)**

```mermaid
flowchart TD
    L["Left: 5 orders"] --> J{"Right key<br/>matches?"}
    J -->|"exactly 1"| OK["Row count unchanged<br/>(validate='many_to_one' passes)"]
    J -->|"2 or more"| DUP["Left rows repeated:<br/>amounts double-counted"]
```

**Case 2: Unmatched Keys (`inner` vs. `left`)**

```mermaid
flowchart TD
    L["Left: 5 orders"] --> J{"No matching<br/>right key?"}
    J -->|"how='inner'"| DROP["Order row dropped"]
    J -->|"how='left'"| KEEP["Order kept with<br/>NaN right columns"]
```

`validate="one_to_one"`, `"one_to_many"` or `"many_to_one"` makes pandas raise a `MergeError` when the keys break the relationship you expect; `indicator=True` adds a `_merge` column saying whether each row matched on both sides, only the left, or only the right.

### Reshaping and Windows

| Operation | Shape change |
| :--- | :--- |
| `pivot(index, columns, values)` | Long to wide; fails if an (index, column) pair repeats |
| `pivot_table(..., aggfunc=...)` | Long to wide, aggregating repeats |
| `melt(id_vars, ...)` | Wide to long |
| `rolling(3)` | A window of the last 3 **rows** |
| `rolling("3D")` | A window of the last 3 **days** of the time index |
| `shift(1)` | The previous row's value: the safe base for "past only" features |

---

## 2. Systematic Reference and Comparison Grids

### Aggregations

| Want | Write |
| :--- | :--- |
| Several named results | `df.groupby("k").agg(rows=("x", "size"), mean=("x", "mean"))` |
| Keep rows with a missing key | `groupby("k", dropna=False)` |
| A group value on every row | `groupby("k")["x"].transform("mean")` |
| Share of the group total | `df["x"] / df.groupby("k")["x"].transform("sum")` |
| Weighted mean of group means | `np.average(means, weights=counts)` |
| Keep only large groups | `groupby("k").filter(lambda g: len(g) >= 30)` |

### Joins

| Check | How |
| :--- | :--- |
| Keys unique where they should be | `validate="many_to_one"` (or `one_to_one`) |
| Which rows did not match | `indicator=True`, then look at `left_only` and `right_only` |
| Row count and totals | Compare `len()` and `sum()` before and after |
| Key types | Same dtype on both sides; pandas refuses int64 against str |
| Key text | Strip spaces and normalize case before joining |

### Windows and Lags for Features

| Feature | Safe version |
| :--- | :--- |
| Last value | `groupby("entity")["x"].shift(1)` |
| Mean of the previous k periods | `groupby("entity")["x"].transform(lambda s: s.shift(1).rolling(k, min_periods=1).mean())` |
| Mean of the previous 7 days | A time-indexed `rolling("7D", closed="left")` per entity |
| Unsafe | `shift` without `groupby` (crosses entities); a window that includes the current row |

---

## 3. Real Case Study: Weighting and Excluded Rows in "Growth in a Time of Debt"

| What Herndon, Ash and Pollin report (PERI Working Paper 322, April 2013) | Detail |
| :--- | :--- |
| The claim they replicated | Reinhart and Rogoff's "Growth in a Time of Debt" (2010) found average real GDP growth of -0.1 percent for countries with public debt above 90 percent of GDP |
| The corrected figure | "when properly calculated, the average real GDP growth rate for countries carrying a public-debt-to-GDP ratio of over 90 percent is actually 2.2 percent, not -0.1 percent" |
| The causes | "coding errors, selective exclusion of available data, and unconventional weighting of summary statistics" |
| The spreadsheet range | A coding error "entirely excludes five countries, Australia, Austria, Belgium, Canada, and Denmark"; footnote: the authors "averaged cells in lines 30 to 44 instead of lines 30 to 49" |
| The excluded years | 96 country-years reported against 110 available; with the spreadsheet error the estimate used "only 71" |
| The weighting | Growth was averaged per country, then "the country averages within each group were then averaged, equally weighted by country"; so New Zealand's single year at -7.6 percent weighed as much as the UK's 19 years averaging 2.4 percent |

**Step 1: Excluded Observations**

```mermaid
flowchart TD
    A["110 country-years<br/>with debt above 90%"] --> B["Early years of Australia,<br/>Canada & NZ left out: 96"]
    B --> C["Average over rows 30-44,<br/>not 30-49: 71"]
```

**Step 2: Equal-Country Weighting Bias**

```mermaid
flowchart TD
    C["71 included<br/>country-years"] --> D["Average per country,<br/>then countries equally"]
    D --> E["-0.1% published vs. 2.2%<br/>with all years & weights"]
```

### What to Take From It

1. **A hard-coded range is a silent filter.** `groupby` over the whole column cannot forget the last five rows; a range of cells can. Reconcile counts: the number of country-years going into an average should be printed next to it.
2. **Weighting is a modelling decision.** Herndon, Ash and Pollin note that equal country weights might be argued for, but the choice was not stated, and it gave one year the weight of nineteen. State the unit of each average.
3. **Excluded rows need a reason in writing.** New Zealand's excluded early years were all in the highest-debt group; with them, its average changes from -7.6 to +2.6 percent (the program below). Log every exclusion with its effect.

---

## 4. Group Weights, in Four Languages (`carousel`)

The program uses only figures Herndon, Ash and Pollin print for four of the countries in the over-90-percent group: the UK (19 years, average 2.4 percent), Greece (19 years, 2.9 percent), the United States (its four years, 1946 to 1949) and New Zealand (the one year kept, 1951, and the four early years left out). It averages them per country and per country-year, with and without New Zealand's excluded years. Four countries are not the whole data set, so the results are an illustration of the mechanism, not a replication of the 2.2 or -0.1 percent figures.

````carousel
```python
"""A grouped average depends on what each row stands for. These are four of the countries in the over-90%-debt group, with the
figures Herndon, Ash and Pollin (2013) print: real GDP growth in percent. Averaging the country averages gives one year of
New Zealand the same weight as nineteen years of the United Kingdom; averaging the country-years does not."""

# (country, years in the group, growth in each year). The UK and Greece are given in the paper only as 19-year averages,
# so they enter as their average and their count.
UK = ("United Kingdom", 19, 2.4)
GREECE = ("Greece", 19, 2.9)
US_YEARS = [-10.9, -0.9, 4.4, -0.5]          # 1946 to 1949
NZ_KEPT = [-7.6]                              # 1951, the one year that stayed in the analysis
NZ_EXCLUDED = [7.7, 11.9, -9.9, 10.8]         # 1946 to 1949, left out of the working spreadsheet


def summarize(years):
    """Left-to-right total, so every language adds in the same order."""
    total = 0.0
    for g in years:
        total += g
    return len(years), total / len(years)


def groups(nz_years):
    us_n, us_mean = summarize(US_YEARS)
    nz_n, nz_mean = summarize(nz_years)
    return [UK, GREECE, ("United States", us_n, us_mean), ("New Zealand", nz_n, nz_mean)]


def per_country(rows):
    total = 0.0
    for _, _, mean in rows:
        total += mean
    return total / len(rows)


def per_country_year(rows):
    weighted, count = 0.0, 0
    for _, n, mean in rows:
        weighted += n * mean
        count += n
    return weighted / count


for title, nz in (("New Zealand with its one kept year", NZ_KEPT), ("New Zealand with all five years", NZ_EXCLUDED + NZ_KEPT)):
    rows = groups(nz)
    print(f"== {title} ==")
    print(f"  {'country':16} {'years':>5} {'mean growth %':>14} {'weight, by country':>19} {'weight, by year':>16}")
    years_total = sum(n for _, n, _ in rows)
    for name, n, mean in rows:
        print(f"  {name:16} {n:5d} {mean:14.3f} {1 / len(rows):19.3f} {n / years_total:16.3f}")
    print(f"  average of the country averages: {per_country(rows):7.3f} %")
    print(f"  average of the country-years:    {per_country_year(rows):7.3f} %")
```

<!-- slide -->

```typescript
// A grouped average depends on what each row stands for. These are four of the countries in the over-90%-debt group, with the
// figures Herndon, Ash and Pollin (2013) print: real GDP growth in percent. Averaging the country averages gives one year of
// New Zealand the same weight as nineteen years of the United Kingdom; averaging the country-years does not.

type Group = [name: string, years: number, mean: number];

// The UK and Greece are given in the paper only as 19-year averages, so they enter as their average and their count.
const UK: Group = ["United Kingdom", 19, 2.4];
const GREECE: Group = ["Greece", 19, 2.9];
const US_YEARS = [-10.9, -0.9, 4.4, -0.5]; // 1946 to 1949
const NZ_KEPT = [-7.6]; // 1951, the one year that stayed in the analysis
const NZ_EXCLUDED = [7.7, 11.9, -9.9, 10.8]; // 1946 to 1949, left out of the working spreadsheet

// Left-to-right total, so every language adds in the same order.
function summarize(years: number[]): [number, number] {
  let total = 0.0;
  for (const g of years) total += g;
  return [years.length, total / years.length];
}

function groups(nzYears: number[]): Group[] {
  const [usN, usMean] = summarize(US_YEARS);
  const [nzN, nzMean] = summarize(nzYears);
  return [UK, GREECE, ["United States", usN, usMean], ["New Zealand", nzN, nzMean]];
}

function perCountry(rows: Group[]): number {
  let total = 0.0;
  for (const [, , mean] of rows) total += mean;
  return total / rows.length;
}

function perCountryYear(rows: Group[]): number {
  let weighted = 0.0;
  let count = 0;
  for (const [, n, mean] of rows) {
    weighted += n * mean;
    count += n;
  }
  return weighted / count;
}

const cases: [string, number[]][] = [
  ["New Zealand with its one kept year", NZ_KEPT],
  ["New Zealand with all five years", [...NZ_EXCLUDED, ...NZ_KEPT]],
];
for (const [title, nz] of cases) {
  const rows = groups(nz);
  console.log(`== ${title} ==`);
  console.log(`  ${"country".padEnd(16)} ${"years".padStart(5)} ${"mean growth %".padStart(14)} ${"weight, by country".padStart(19)} ${"weight, by year".padStart(16)}`);
  const yearsTotal = rows.reduce((acc, [, n]) => acc + n, 0);
  for (const [name, n, mean] of rows) {
    console.log(`  ${name.padEnd(16)} ${String(n).padStart(5)} ${mean.toFixed(3).padStart(14)} ${(1 / rows.length).toFixed(3).padStart(19)} ${(n / yearsTotal).toFixed(3).padStart(16)}`);
  }
  console.log(`  average of the country averages: ${perCountry(rows).toFixed(3).padStart(7)} %`);
  console.log(`  average of the country-years:    ${perCountryYear(rows).toFixed(3).padStart(7)} %`);
}
```

<!-- slide -->

```go
// A grouped average depends on what each row stands for. These are four of the countries in the over-90%-debt group, with the
// figures Herndon, Ash and Pollin (2013) print: real GDP growth in percent. Averaging the country averages gives one year of
// New Zealand the same weight as nineteen years of the United Kingdom; averaging the country-years does not.
package main

import "fmt"

type group struct {
	name  string
	years int
	mean  float64
}

// The UK and Greece are given in the paper only as 19-year averages, so they enter as their average and their count.
var uk = group{"United Kingdom", 19, 2.4}
var greece = group{"Greece", 19, 2.9}
var usYears = []float64{-10.9, -0.9, 4.4, -0.5}   // 1946 to 1949
var nzKept = []float64{-7.6}                      // 1951, the one year that stayed in the analysis
var nzExcluded = []float64{7.7, 11.9, -9.9, 10.8} // 1946 to 1949, left out of the working spreadsheet

// summarize totals left to right, so every language adds in the same order.
func summarize(years []float64) (int, float64) {
	total := 0.0
	for _, g := range years {
		total += g
	}
	return len(years), total / float64(len(years))
}

func groups(nzYears []float64) []group {
	usN, usMean := summarize(usYears)
	nzN, nzMean := summarize(nzYears)
	return []group{uk, greece, {"United States", usN, usMean}, {"New Zealand", nzN, nzMean}}
}

func perCountry(rows []group) float64 {
	total := 0.0
	for _, r := range rows {
		total += r.mean
	}
	return total / float64(len(rows))
}

func perCountryYear(rows []group) float64 {
	weighted, count := 0.0, 0
	for _, r := range rows {
		weighted += float64(r.years) * r.mean
		count += r.years
	}
	return weighted / float64(count)
}

func main() {
	cases := []struct {
		title string
		nz    []float64
	}{
		{"New Zealand with its one kept year", nzKept},
		{"New Zealand with all five years", append(append([]float64{}, nzExcluded...), nzKept...)},
	}
	for _, c := range cases {
		rows := groups(c.nz)
		fmt.Printf("== %s ==\n", c.title)
		fmt.Printf("  %-16s %5s %14s %19s %16s\n", "country", "years", "mean growth %", "weight, by country", "weight, by year")
		yearsTotal := 0
		for _, r := range rows {
			yearsTotal += r.years
		}
		for _, r := range rows {
			fmt.Printf("  %-16s %5d %14.3f %19.3f %16.3f\n", r.name, r.years, r.mean, 1/float64(len(rows)), float64(r.years)/float64(yearsTotal))
		}
		fmt.Printf("  average of the country averages: %7.3f %%\n", perCountry(rows))
		fmt.Printf("  average of the country-years:    %7.3f %%\n", perCountryYear(rows))
	}
}
```

<!-- slide -->

```csharp
// A grouped average depends on what each row stands for. These are four of the countries in the over-90%-debt group, with the
// figures Herndon, Ash and Pollin (2013) print: real GDP growth in percent. Averaging the country averages gives one year of
// New Zealand the same weight as nineteen years of the United Kingdom; averaging the country-years does not.
using System;
using System.Globalization;
using System.Linq;

CultureInfo.CurrentCulture = CultureInfo.InvariantCulture;

// The UK and Greece are given in the paper only as 19-year averages, so they enter as their average and their count.
var uk = (Name: "United Kingdom", Years: 19, Mean: 2.4);
var greece = (Name: "Greece", Years: 19, Mean: 2.9);
double[] usYears = { -10.9, -0.9, 4.4, -0.5 };      // 1946 to 1949
double[] nzKept = { -7.6 };                         // 1951, the one year that stayed in the analysis
double[] nzExcluded = { 7.7, 11.9, -9.9, 10.8 };    // 1946 to 1949, left out of the working spreadsheet

// Left-to-right total, so every language adds in the same order.
(int, double) Summarize(double[] years)
{
    double total = 0.0;
    foreach (double g in years) total += g;
    return (years.Length, total / years.Length);
}

(string Name, int Years, double Mean)[] Groups(double[] nzYears)
{
    var (usN, usMean) = Summarize(usYears);
    var (nzN, nzMean) = Summarize(nzYears);
    return new[] { uk, greece, ("United States", usN, usMean), ("New Zealand", nzN, nzMean) };
}

double PerCountry((string Name, int Years, double Mean)[] rows)
{
    double total = 0.0;
    foreach (var r in rows) total += r.Mean;
    return total / rows.Length;
}

double PerCountryYear((string Name, int Years, double Mean)[] rows)
{
    double weighted = 0.0;
    int count = 0;
    foreach (var r in rows)
    {
        weighted += r.Years * r.Mean;
        count += r.Years;
    }
    return weighted / count;
}

var cases = new (string Title, double[] Nz)[]
{
    ("New Zealand with its one kept year", nzKept),
    ("New Zealand with all five years", nzExcluded.Concat(nzKept).ToArray()),
};
foreach (var (title, nz) in cases)
{
    var rows = Groups(nz);
    Console.WriteLine($"== {title} ==");
    Console.WriteLine($"  {"country",-16} {"years",5} {"mean growth %",14} {"weight, by country",19} {"weight, by year",16}");
    int yearsTotal = rows.Sum(r => r.Years);
    foreach (var r in rows)
        Console.WriteLine($"  {r.Name,-16} {r.Years,5} {r.Mean,14:F3} {1.0 / rows.Length,19:F3} {(double)r.Years / yearsTotal,16:F3}");
    Console.WriteLine($"  average of the country averages: {PerCountry(rows),7:F3} %");
    Console.WriteLine($"  average of the country-years:    {PerCountryYear(rows),7:F3} %");
}
```
````

**Observed output (identical in Python 3.13.14, Node 24, Go 1.22 and .NET 10):**

```text
== New Zealand with its one kept year ==
  country          years  mean growth %  weight, by country  weight, by year
  United Kingdom      19          2.400               0.250            0.442
  Greece              19          2.900               0.250            0.442
  United States        4         -1.975               0.250            0.093
  New Zealand          1         -7.600               0.250            0.023
  average of the country averages:  -1.069 %
  average of the country-years:      1.981 %
== New Zealand with all five years ==
  country          years  mean growth %  weight, by country  weight, by year
  United Kingdom      19          2.400               0.250            0.404
  Greece              19          2.900               0.250            0.404
  United States        4         -1.975               0.250            0.085
  New Zealand          5          2.580               0.250            0.106
  average of the country averages:   1.476 %
  average of the country-years:      2.249 %
```

What to notice:

- **The same four countries give -1.069 or +1.981 percent** depending only on the weighting: by country, New Zealand's single year carries a quarter of the weight; by year, it carries 2.3 percent.
- **Restoring New Zealand's four excluded years** moves its average from -7.6 to +2.58 percent, and the per-country average from -1.069 to +1.476.
- **Both choices together** account for a swing of more than three percentage points on these four countries alone.

---

## 5. Practical Hands-On Verification Workflows (Python 3.13 + pandas 3.1.2)

### Workflow 1: groupby, Missing Keys, agg and transform

```python
"""groupby: split rows into groups, apply a function, combine. What it does with missing keys, how agg and transform differ,
and why the mean of group means is not the overall mean."""
import numpy as np
import pandas as pd

print("pandas", pd.__version__)
orders = pd.DataFrame({
    "store": ["north", "north", "north", "south", "south", None, "east"],
    "item": ["tea", "tea", "cake", "tea", "cake", "tea", "cake"],
    "amount": [4.0, 6.0, 12.0, 5.0, np.nan, 7.0, 30.0],
})
print(orders.to_string())

print("\n== 1. missing group keys are dropped unless you ask ==")
print("  sum by store:              ", orders.groupby("store")["amount"].sum().to_dict())
print("  sum by store, dropna=False:", orders.groupby("store", dropna=False)["amount"].sum().to_dict())
print("  total of all amounts:       ", orders["amount"].sum())

print("\n== 2. size counts rows, count counts non-missing values ==")
print(orders.groupby("store").agg(rows=("amount", "size"), values=("amount", "count"), mean=("amount", "mean")).to_string())

print("\n== 3. agg returns one row per group, transform one value per original row ==")
orders["store_mean"] = orders.groupby("store")["amount"].transform("mean")
orders["share_of_store"] = orders["amount"] / orders.groupby("store")["amount"].transform("sum")
print(orders[["store", "amount", "store_mean", "share_of_store"]].round(3).to_string())

print("\n== 4. the mean of group means is not the overall mean ==")
per_store = orders.groupby("store")["amount"].mean()
print("  store means:", per_store.round(3).to_dict())
print(f"  mean of the store means:      {per_store.mean():.3f}   (each store counts once)")
print(f"  mean over orders with a store: {orders.dropna(subset=['store'])['amount'].mean():.3f}   (each order counts once)")
weights = orders.groupby("store")["amount"].count()
print(f"  store means weighted by orders: {np.average(per_store, weights=weights):.3f}")
```

**Observed Output (pandas 3.1.2, re-run for this revision):**

```text
pandas 3.1.2
   store  item  amount
0  north   tea     4.0
1  north   tea     6.0
2  north  cake    12.0
3  south   tea     5.0
4  south  cake     NaN
5    NaN   tea     7.0
6   east  cake    30.0

== 1. missing group keys are dropped unless you ask ==
  sum by store:               {'east': 30.0, 'north': 22.0, 'south': 5.0}
  sum by store, dropna=False: {'east': 30.0, 'north': 22.0, 'south': 5.0, nan: 7.0}
  total of all amounts:        64.0

== 2. size counts rows, count counts non-missing values ==
       rows  values       mean
store                         
east      1       1  30.000000
north     3       3   7.333333
south     2       1   5.000000

== 3. agg returns one row per group, transform one value per original row ==
   store  amount  store_mean  share_of_store
0  north     4.0       7.333           0.182
1  north     6.0       7.333           0.273
2  north    12.0       7.333           0.545
3  south     5.0       5.000           1.000
4  south     NaN       5.000             NaN
5    NaN     7.0         NaN             NaN
6   east    30.0      30.000           1.000

== 4. the mean of group means is not the overall mean ==
  store means: {'east': 30.0, 'north': 7.333, 'south': 5.0}
  mean of the store means:      14.111   (each store counts once)
  mean over orders with a store: 11.400   (each order counts once)
  store means weighted by orders: 11.400
```

- **Missing keys:** the group sums add up to 57.0 while the column totals 64.0; the order with no store (7.0) is in no group until `dropna=False`.
- **`size` and `count`:** south has 2 rows but 1 value, so its mean (5.0) is over one order.
- **`transform`** put each store's mean and each order's share of its store on the original rows.
- **Weighting:** the mean of the store means is 14.111; the mean over orders is 11.400. Weighting the store means by their order counts gives back 11.400.

### Workflow 2: merge, validate and indicator

```python
"""merge: a join multiplies rows when a key repeats, drops rows that do not match, and refuses keys of different types.
validate= and indicator= turn each of these into something you can see."""
import pandas as pd
from pandas.errors import MergeError

orders = pd.DataFrame({"order_id": [1, 2, 3, 4, 5], "customer_id": ["c1", "c2", "c2", "c3", "c9"], "amount": [10.0, 20.0, 30.0, 40.0, 50.0]})
customers = pd.DataFrame({"customer_id": ["c1", "c2", "c2", "c3"], "segment": ["retail", "retail", "business", "retail"]})
print("orders:", len(orders), "rows, total amount", orders["amount"].sum(), "  customers:", len(customers), "rows (c2 appears twice)")

print("\n== 1. a repeated key multiplies rows ==")
joined = orders.merge(customers, on="customer_id", how="left")
print(f"  left join: {len(joined)} rows, total amount {joined['amount'].sum()}  (the two c2 orders are now four rows)")
try:
    orders.merge(customers, on="customer_id", how="left", validate="many_to_one")
except MergeError as err:
    print("  validate='many_to_one' ->", type(err).__name__ + ":", str(err).splitlines()[0])

print("\n== 2. what an inner join silently drops ==")
unique_customers = customers.drop_duplicates("customer_id", keep="last")
inner = orders.merge(unique_customers, on="customer_id", how="inner")
print(f"  inner join: {len(inner)} of {len(orders)} orders kept, total {inner['amount'].sum()} of {orders['amount'].sum()}")
outer = orders.merge(unique_customers, on="customer_id", how="outer", indicator=True)
print("  indicator=True:", outer["_merge"].value_counts().to_dict())
print("  orders with no customer:", outer.loc[outer["_merge"] == "left_only", "order_id"].astype(int).tolist())

print("\n== 3. keys of different types ==")
billing = pd.DataFrame({"order_id": ["1", "2", "3"], "paid": [True, True, False]})
try:
    orders.merge(billing, on="order_id")
except ValueError as err:
    print("  int64 keys vs text keys ->", str(err).split(".")[0])
billing["order_id"] = billing["order_id"].astype("int64")
print("  after converting the text keys:", len(orders.merge(billing, on="order_id")), "rows match")
spaced = pd.DataFrame({"customer_id": ["c1 ", "c2"], "region": ["west", "east"]})
print("  'c1 ' with a trailing space matches:", len(orders.merge(spaced, on="customer_id")), "orders;",
      "after str.strip():", len(orders.merge(spaced.assign(customer_id=spaced["customer_id"].str.strip()), on="customer_id")))
```

**Observed Output:**

```text
orders: 5 rows, total amount 150.0   customers: 4 rows (c2 appears twice)

== 1. a repeated key multiplies rows ==
  left join: 7 rows, total amount 200.0  (the two c2 orders are now four rows)
  validate='many_to_one' -> MergeError: Merge keys are not unique in right dataset; not a many-to-one merge

== 2. what an inner join silently drops ==
  inner join: 4 of 5 orders kept, total 100.0 of 150.0
  indicator=True: {'both': 4, 'left_only': 1, 'right_only': 0}
  orders with no customer: [5]

== 3. keys of different types ==
  int64 keys vs text keys -> You are trying to merge on int64 and str columns for key 'order_id'
  after converting the text keys: 3 rows match
  'c1 ' with a trailing space matches: 2 orders; after str.strip(): 3
```

- **The duplicated customer** turned 5 orders into 7 rows and a total of 150 into 200; `validate="many_to_one"` stopped it with a `MergeError`.
- **The inner join** kept 4 of 5 orders (100 of 150); `indicator=True` named order 5 as the one without a customer.
- **Types and text:** pandas refused to join int64 keys with text keys; after conversion, 3 rows matched. A trailing space in `"c1 "` cost one match until `str.strip()`.

### Workflow 3: pivot, melt, rolling windows and lag features

```python
"""Reshaping between long and wide tables, and windows over time: a window of 7 rows is not a window of 7 days, and a feature
built from a window must not include the value it is used to predict."""
import pandas as pd

sales = pd.DataFrame({
    "day": pd.to_datetime(["2026-03-01", "2026-03-01", "2026-03-02", "2026-03-02", "2026-03-02"]),
    "store": ["north", "south", "north", "south", "south"],
    "units": [5, 3, 7, 2, 4],
})

print("== 1. long to wide and back ==")
try:
    sales.pivot(index="day", columns="store", values="units")
except ValueError as err:
    print("  pivot with a repeated (day, store) ->", err)
wide = sales.pivot_table(index="day", columns="store", values="units", aggfunc="sum", fill_value=0)
print(wide.to_string())
long = wide.reset_index().melt(id_vars="day", var_name="store", value_name="units")
print("  melted back:", len(long), "rows (one per day and store; the two south rows of 2 March were summed)")

print("\n== 2. a window of rows is not a window of days ==")
days = pd.to_datetime(["2026-03-01", "2026-03-02", "2026-03-03", "2026-03-10", "2026-03-11", "2026-03-12"])
visits = pd.Series([10, 12, 11, 40, 42, 41], index=days)
frame = pd.DataFrame({
    "visits": visits,
    "mean of last 3 rows": visits.rolling(3).mean().round(2),
    "mean of last 3 days": visits.rolling("3D").mean().round(2),
})
print(frame.to_string())
print("  on 10 March the 3-row window still averages 2 and 3 March; the 3-day window holds 10 March alone")

print("\n== 3. features from the past only ==")
history = pd.DataFrame({
    "customer": ["a", "a", "a", "b", "b", "b"],
    "week": [1, 2, 3, 1, 2, 3],
    "spend": [10.0, 20.0, 30.0, 100.0, 200.0, 300.0],
})
history["leaky: mean incl. this week"] = history.groupby("customer")["spend"].transform(lambda s: s.rolling(2, min_periods=1).mean())
history["shift without groupby"] = history["spend"].shift(1)
history["last week's spend"] = history.groupby("customer")["spend"].shift(1)
history["mean of previous 2 weeks"] = history.groupby("customer")["spend"].transform(lambda s: s.shift(1).rolling(2, min_periods=1).mean())
print(history.to_string())
print("  'shift without groupby' gives customer b in week 1 the value of customer a in week 3")
```

**Observed Output:**

```text
== 1. long to wide and back ==
  pivot with a repeated (day, store) -> Index contains duplicate entries, cannot reshape
store       north  south
day                     
2026-03-01      5      3
2026-03-02      7      6
  melted back: 4 rows (one per day and store; the two south rows of 2 March were summed)

== 2. a window of rows is not a window of days ==
            visits  mean of last 3 rows  mean of last 3 days
2026-03-01      10                  NaN                 10.0
2026-03-02      12                  NaN                 11.0
2026-03-03      11                 11.0                 11.0
2026-03-10      40                 21.0                 40.0
2026-03-11      42                 31.0                 41.0
2026-03-12      41                 41.0                 41.0
  on 10 March the 3-row window still averages 2 and 3 March; the 3-day window holds 10 March alone

== 3. features from the past only ==
  customer  week  spend  leaky: mean incl. this week  shift without groupby  last week's spend  mean of previous 2 weeks
0        a     1   10.0                         10.0                    NaN                NaN                       NaN
1        a     2   20.0                         15.0                   10.0               10.0                      10.0
2        a     3   30.0                         25.0                   20.0               20.0                      15.0
3        b     1  100.0                        100.0                   30.0                NaN                       NaN
4        b     2  200.0                        150.0                  100.0              100.0                     100.0
5        b     3  300.0                        250.0                  200.0              200.0                     150.0
  'shift without groupby' gives customer b in week 1 the value of customer a in week 3
```

- **`pivot`** refused the repeated (2 March, south) pair; `pivot_table` summed it (2 + 4 = 6), and `melt` returned four long rows.
- **Rows versus days:** after a week with no data, the 3-row mean on 10 March (21.0) still mixed in 2 and 3 March; the 3-day mean (40.0) did not.
- **Leakage and crossing entities:** the "leaky" column includes the week being predicted; `shift` without `groupby` gave customer b in week 1 customer a's week-3 spend (30.0). The grouped `shift(1)` and the shifted rolling mean use only each customer's past.

### Workflow 4: groupby on 178 Real Wines

The wine table that ships with scikit-learn (`load_wine`): 178 wines from three cultivars, with chemical measurements (UCI Machine Learning Repository). The program summarises `alcohol` and `proline` per cultivar, puts a z-score computed within each cultivar on every row, and then blanks some cells to show what a missing key and a missing value do. The wine table has no missing values; the blanked cells are marked in the program and in its output.

```python
"""groupby on the 178 real wines of scikit-learn's wine table: a summary per cultivar, values relative to the group (transform), and what a missing
group key does to a total. The wine table has no missing values, so the program blanks some on purpose and says so."""
import numpy as np
import pandas as pd
from sklearn.datasets import load_wine

print("pandas", pd.__version__)
wine = load_wine(as_frame=True).frame[["target", "alcohol", "proline"]].rename(columns={"target": "cultivar"})
wine["cultivar"] = wine["cultivar"].map({0: "class_0", 1: "class_1", 2: "class_2"})
print("rows:", len(wine), "| missing values:", int(wine.isna().sum().sum()))

print("\n== 1. one row per group: agg ==")
summary = wine.groupby("cultivar").agg(wines=("proline", "size"), mean_alcohol=("alcohol", "mean"), mean_proline=("proline", "mean"), sd_proline=("proline", "std"))
print(summary.round(2).to_string())
print("  the three group sizes add up to", int(summary["wines"].sum()), "rows of", len(wine))

print("\n== 2. one value per row: transform ==")
wine["proline_z_in_cultivar"] = wine.groupby("cultivar")["proline"].transform(lambda s: (s - s.mean()) / s.std())
wine["proline_z_overall"] = (wine["proline"] - wine["proline"].mean()) / wine["proline"].std()
print(wine.loc[[0, 70, 150], ["cultivar", "proline", "proline_z_overall", "proline_z_in_cultivar"]].round(2).to_string())
by_group = wine.groupby("cultivar")[["proline_z_overall", "proline_z_in_cultivar"]].mean().round(3) + 0.0
print("  mean of each z-score within a cultivar:")
print(by_group.to_string())

print("\n== 3. a missing key drops rows from every total (7 labels blanked on purpose) ==")
blanked = wine.copy()
blanked.loc[[3, 20, 41, 60, 90, 120, 160], "cultivar"] = None
print("  rows with no cultivar:", int(blanked["cultivar"].isna().sum()))
print("  total proline:                  ", float(blanked["proline"].sum()))
print("  sum of the group totals:        ", float(blanked.groupby("cultivar")["proline"].sum().sum()))
kept = blanked.groupby("cultivar", dropna=False)["proline"].sum()
print("  with dropna=False, groups:      ", len(kept), "| sum of the group totals:", float(kept.sum()))
print("  missing from the first version: ", float(blanked["proline"].sum() - blanked.groupby("cultivar")["proline"].sum().sum()))

print("\n== 4. size against count (3 alcohol values blanked on purpose) ==")
gappy = wine.copy()
gappy.loc[[0, 1, 2], "alcohol"] = np.nan
print(gappy.groupby("cultivar").agg(rows=("alcohol", "size"), values=("alcohol", "count"), mean=("alcohol", "mean")).round(3).to_string())
```

**Observed output (Python 3.13.14, pandas 3.1.2, scikit-learn 1.10):**

```text
pandas 3.1.2
rows: 178 | missing values: 0

== 1. one row per group: agg ==
          wines  mean_alcohol  mean_proline  sd_proline
cultivar                                               
class_0      59         13.74       1115.71      221.52
class_1      71         12.28        519.51      157.21
class_2      48         13.15        629.90      115.10
  the three group sizes add up to 178 rows of 178

== 2. one value per row: transform ==
    cultivar  proline  proline_z_overall  proline_z_in_cultivar
0    class_0   1065.0               1.01                  -0.23
70   class_1    870.0               0.39                   2.23
150  class_2    500.0              -0.78                  -1.13
  mean of each z-score within a cultivar:
          proline_z_overall  proline_z_in_cultivar
cultivar                                          
class_0               1.171                    0.0
class_1              -0.722                    0.0
class_2              -0.372                    0.0

== 3. a missing key drops rows from every total (7 labels blanked on purpose) ==
  rows with no cultivar: 7
  total proline:                   132947.0
  sum of the group totals:         127347.0
  with dropna=False, groups:       4 | sum of the group totals: 132947.0
  missing from the first version:  5600.0

== 4. size against count (3 alcohol values blanked on purpose) ==
          rows  values    mean
cultivar                      
class_0     59      56  13.756
class_1     71      71  12.279
class_2     48      48  13.154
```

- **`agg`** gave one row per cultivar: 59, 71 and 48 wines, which add up to the 178 rows. Mean proline was 1115.71, 519.51 and 629.90, so cultivar 0 sits far above the other two.
- **`transform` with a z-score** gave wine 0 an overall z-score of 1.01 (above the mean of all wines) and a z-score of -0.23 within its cultivar (slightly below its own cultivar's mean). Wine 70 was 0.39 overall and 2.23 within cultivar 1. The mean of the in-cultivar z-score is 0 in every group by construction; the mean of the overall one is 1.171, -0.722 and -0.372. A feature normalised within the group answers a different question from one normalised over the table.
- **A missing key dropped 7 wines from every group.** With 7 cultivar labels blanked, the total proline was 132,947 and the sum of the group totals 127,347: 5,600 was in no group. `dropna=False` made a fourth group and the totals agreed.
- **`size` counts rows and `count` counts values.** With 3 alcohol values blanked, cultivar 0 had 59 rows and 56 values, and its mean was over the 56.

### Workflow 5: merge on 150 Real Flowers

The iris table (`load_iris`: 150 flowers, 50 of each of three species, from Fisher's 1936 paper) joined to a species lookup. The flowers are real; the lookup tables are built in the program, one correct and two broken the way the module warns about: a species listed twice, and a species missing.

```python
"""merge on the 150 real flowers of scikit-learn's iris table: attach the species names from a three-row lookup table, then break the lookup in the
ways the module warns about and watch the row count, the mean and validate= react. The lookup tables are built here; the flowers are real."""
import pandas as pd
from pandas.errors import MergeError
from sklearn.datasets import load_iris

print("pandas", pd.__version__)
iris = load_iris(as_frame=True)
flowers = iris.frame[["sepal length (cm)", "target"]].rename(columns={"sepal length (cm)": "sepal_length", "target": "species_id"})
lookup = pd.DataFrame({"species_id": [0, 1, 2], "species": [str(n) for n in iris.target_names]})
print("flowers:", len(flowers), "| mean sepal length:", round(float(flowers["sepal_length"].mean()), 4), "| lookup rows:", len(lookup))


def report(label, frame):
    print(f"  {label:42} rows {len(frame):4}   mean sepal length {frame['sepal_length'].mean():.4f}   total {frame['sepal_length'].sum():8.1f}")


print("\n== 1. the join that works ==")
good = flowers.merge(lookup, on="species_id", how="left", validate="many_to_one")
report("lookup with one row per species", good)
print("  rows per species:", good["species"].value_counts().sort_index().to_dict())

print("\n== 2. the lookup gets a second row for one species ==")
doubled = pd.concat([lookup, pd.DataFrame({"species_id": [1], "species": ["iris versicolour"]})], ignore_index=True)
bad = flowers.merge(doubled, on="species_id", how="left")
report("lookup with versicolor listed twice", bad)
print("  rows per species:", bad["species"].value_counts().sort_index().to_dict())
try:
    flowers.merge(doubled, on="species_id", how="left", validate="many_to_one")
except MergeError as err:
    print("  validate='many_to_one' ->", type(err).__name__ + ":", str(err).splitlines()[0])

print("\n== 3. the lookup loses a species ==")
short = lookup[lookup["species_id"] != 2]
inner = flowers.merge(short, on="species_id", how="inner")
report("inner join, virginica missing from lookup", inner)
left = flowers.merge(short, on="species_id", how="left")
report("left join, virginica missing from lookup", left)
print("  flowers with no species name after the left join:", int(left["species"].isna().sum()))
outer = flowers.merge(short, on="species_id", how="outer", indicator=True)
print("  indicator=True:", outer["_merge"].value_counts().to_dict())
print("  mean sepal length by species after the left join:", left.groupby("species", dropna=False)["sepal_length"].mean().round(3).to_dict())
```

**Observed output (Python 3.13.14, pandas 3.1.2, scikit-learn 1.10):**

```text
pandas 3.1.2
flowers: 150 | mean sepal length: 5.8433 | lookup rows: 3

== 1. the join that works ==
  lookup with one row per species            rows  150   mean sepal length 5.8433   total    876.5
  rows per species: {'setosa': 50, 'versicolor': 50, 'virginica': 50}

== 2. the lookup gets a second row for one species ==
  lookup with versicolor listed twice        rows  200   mean sepal length 5.8665   total   1173.3
  rows per species: {'iris versicolour': 50, 'setosa': 50, 'versicolor': 50, 'virginica': 50}
  validate='many_to_one' -> MergeError: Merge keys are not unique in right dataset; not a many-to-one merge

== 3. the lookup loses a species ==
  inner join, virginica missing from lookup  rows  100   mean sepal length 5.4710   total    547.1
  left join, virginica missing from lookup   rows  150   mean sepal length 5.8433   total    876.5
  flowers with no species name after the left join: 50
  indicator=True: {'both': 100, 'left_only': 50, 'right_only': 0}
  mean sepal length by species after the left join: {'setosa': 5.006, 'versicolor': 5.936, nan: 6.588}
```

![Four joins of the 150 iris flowers to a species lookup. One row per species gives 150 rows and mean sepal length 5.8433. Versicolor listed twice gives 200 rows and 5.8665. An inner join without virginica gives 100 rows and 5.4710. A left join without virginica keeps 150 rows and 5.8433, with 50 species names missing.](images/merge-row-counts.svg)

- **A repeated key in the lookup added 50 rows.** Every versicolor flower was matched twice, so 150 flowers became 200 rows, the total sepal length went from 876.5 to 1,173.3, and the mean changed from 5.8433 to 5.8665 because one species now counts double. `validate="many_to_one"` raised `MergeError` instead.
- **An inner join dropped a whole species.** Without virginica in the lookup, 100 rows were left and the mean was 5.4710. Nothing was raised.
- **A left join kept the rows and lost the names.** 150 rows, mean 5.8433, and 50 flowers with no species name. The `indicator=True` outer join counted 100 `both` and 50 `left_only`. Grouping by species after this join, with `dropna=False`, shows a group with a missing name and a mean of 6.588; with the default `dropna=True` those 50 flowers would silently be in no group (Workflow 4).

### Workflow 6: Windows on Weekly CO2 and Quarterly GDP

Two real series that ship with statsmodels: weekly CO2 at Mauna Loa, 1958 to 2001 (Keeling and Whorf), where some weeks have no reading, and US quarterly macroeconomic data, 1959 to 2009 (Federal Reserve Economic Data). The first part compares a window of 4 rows with a window of 28 days; the second builds a "mean of the last 4 quarters" feature with and without the current quarter.

```python
"""Windows on two real time series that ship with statsmodels: weekly CO2 at Mauna Loa (some weeks are missing) and US quarterly GDP (macrodata).
A window of rows against a window of days, and a feature that includes the value it is meant to predict."""
import numpy as np
import pandas as pd
import statsmodels.api as sm

print("pandas", pd.__version__)
co2 = sm.datasets.co2.load_pandas().data["co2"]
print("co2 table:", len(co2), "weekly rows,", int(co2.isna().sum()), "with no reading;", co2.index[0].date(), "to", co2.index[-1].date())

print("\n== 1. a window of rows against a window of days ==")
seen = co2.dropna()
gaps = seen.index.to_series().diff().dt.days
print("  after dropping the empty weeks:", len(seen), "rows; days between neighbouring rows:", gaps.value_counts().sort_index().to_dict())
by_rows = seen.rolling(4).mean()
by_days = seen.rolling("28D").mean()
spans = seen.index.to_series().diff(3).dt.days  # first date of a 4-row window to the last
print("  4-row windows spanning more than 21 days (more than 4 weeks of calendar):", int((spans > 21).sum()), "of", int(spans.notna().sum()))
widest = spans.idxmax()
print("  the widest 4-row window ends", widest.date(), "and starts", int(spans.max()), "days earlier")
window = seen.loc[:widest].tail(6)
print(pd.DataFrame({"co2": window, "mean of last 4 rows": by_rows.loc[window.index].round(2), "mean of last 28 days": by_days.loc[window.index].round(2),
                    "rows in the 28-day window": seen.rolling("28D").count().loc[window.index].astype(int)}).to_string())

print("\n== 2. a feature that includes the value it predicts ==")
macro = sm.datasets.macrodata.load_pandas().data
growth = (macro["realgdp"].pct_change() * 100).rename("growth")
growth.index = pd.PeriodIndex.from_fields(year=macro["year"].astype(int), quarter=macro["quarter"].astype(int), freq="Q")
frame = pd.DataFrame({
    "growth": growth,
    "leaky: mean of last 4 quarters, this one included": growth.rolling(4).mean(),
    "honest: mean of the previous 4 quarters": growth.shift(1).rolling(4).mean(),
}).dropna()
print("  quarters:", len(frame), "|", frame.index[0], "to", frame.index[-1])
corr = frame.corr()["growth"]
for name in frame.columns[1:]:
    print(f"  correlation of growth with {name}: {corr[name]:.3f}")
print(frame.tail(3).round(3).to_string())
```

**Observed output (Python 3.13.14, pandas 3.1.2, statsmodels 0.15):**

```text
pandas 3.1.2
co2 table: 2284 weekly rows, 59 with no reading; 1958-03-29 to 2001-12-29

== 1. a window of rows against a window of days ==
  after dropping the empty weeks: 2225 rows; days between neighbouring rows: {7.0: 2202, 14.0: 14, 21.0: 2, 28.0: 2, 35.0: 1, 42.0: 1, 63.0: 1, 133.0: 1}
  4-row windows spanning more than 21 days (more than 4 weeks of calendar): 63 of 2222
  the widest 4-row window ends 1964-06-27 and starts 161 days earlier
              co2  mean of last 4 rows  mean of last 28 days  rows in the 28-day window
1964-01-04  319.0               318.60                318.60                          4
1964-01-11  319.4               318.90                318.90                          4
1964-01-18  319.8               319.22                319.22                          4
1964-05-30  322.0               320.05                322.00                          1
1964-06-06  322.0               320.80                322.00                          2
1964-06-27  321.5               321.32                321.75                          2

== 2. a feature that includes the value it predicts ==
  quarters: 198 | 1960Q2 to 2009Q3
  correlation of growth with leaky: mean of last 4 quarters, this one included: 0.625
  correlation of growth with honest: mean of the previous 4 quarters: 0.284
        growth  leaky: mean of last 4 quarters, this one included  honest: mean of the previous 4 quarters
2009Q1  -1.647                                             -0.833                                   -0.467
2009Q2  -0.185                                             -0.970                                   -0.833
2009Q3   0.689                                             -0.629                                   -0.970
```

![Weekly CO2 readings from December 1963 to August 1964 with no readings between 18 January and 30 May. On 30 May 1964 the mean of the last 4 rows is 320.05, because the window reaches back to January; the mean of the last 28 days is 322.00, from the one reading in that period.](images/window-rows-vs-days.svg)

![Quarterly US real GDP growth against the mean of the last four quarters including the current one (correlation 0.625) and against the mean of the previous four quarters (correlation 0.284).](images/leaky-window-feature.svg)

- **Gaps are in real data.** The table has 2,284 weekly rows, 59 with no reading. After dropping those, neighbouring rows are 7 days apart 2,202 times, and further apart 22 times, up to 133 days once. 63 of the 2,222 windows of 4 rows span more than 21 days.
- **A row window is not a time window.** On 30 May 1964, the 4-row mean (320.05) reached back to January; the 28-day window held one reading and its mean was 322.00. The widest 4-row window ends on 27 June 1964 and starts 161 days earlier.
- **The current quarter in its own feature.** For 198 quarters (1960Q2 to 2009Q3), the correlation of quarterly growth with the mean of the last 4 quarters including the current one was 0.625; with the mean of the 4 previous quarters it was 0.284. The first feature holds a quarter of the value it is predicting (the current quarter has weight 1/4 in its mean), so the higher correlation is the leak, not skill.

---

## 6. Hands-On Exercises and Independent Challenge

### Practical Exercises

1. **Reconcile a summary.** A report sums revenue by region and the regional totals are 3% below the company total. Name two causes from this module and the check for each.
2. **Choose the weights.** You report the average delivery time "per city". Some cities have 10 deliveries, some 10,000. When would you weight by city, and when by delivery?
3. **Guard a join.** Write the merge of `events` (many rows per `user_id`) with `users` (one row per `user_id`) that fails if `users` has duplicates and shows which events had no user.
4. **Build a feature.** For daily `sales` per `store`, write a feature "mean sales of the previous 7 days" that uses only past days of the same store.
5. **Reconcile the wines.** In Workflow 4, the sum of the group totals is 127,347 against a total proline of 132,947. How many rows are missing from the groups, and what two ways fix it?
6. **Count the rows.** In Workflow 5 the lookup lists versicolor twice. How many rows does the left join return, and what would you add to the merge so that it fails instead?

<details><summary>Answers</summary>

1. Rows with a missing region (dropped by `groupby`; check with `dropna=False` or `df["region"].isna().sum()`), and rows lost or duplicated by an earlier join (check `len()` and totals before and after it, and use `validate=`).
2. Per city when each city is a unit of decision (for example, comparing city managers), and say so; per delivery when the question is about a typical delivery. Report the counts next to each city's average either way.
3. ```python
   import pandas as pd

   # events and users are the two tables
   events.merge(users, on="user_id", how="left", validate="many_to_one", indicator=True)
   ```
   then `merged.loc[merged["_merge"] == "left_only"]`.
4. ```python
   import pandas as pd

   # sales has one row per store and day
   daily = sales.set_index("day").sort_index()
   feature = daily.groupby("store")["sales"].transform(lambda s: s.rolling("7D", closed="left").mean())
   ```
   `closed="left"` leaves the current day out of its own window.
5. 7 rows have no cultivar (their proline, 5,600 in total, is in no group). Either pass `dropna=False` so that they form a group of their own, or fill or repair the key first and check `df["cultivar"].isna().sum()` before grouping.
6. 200 rows: the 50 versicolor flowers are matched twice. Add `validate="many_to_one"`, which raises `MergeError` because the keys of the lookup are not unique.

</details>

### Independent Challenge

An illustrative scenario (the company is invented): a subscription company's churn dashboard shows the churn rate per plan, averaged across months, and a model uses each customer's "average monthly spend" as a feature. After a pricing change, a small new plan shows a 40% churn rate that leadership wants to act on, and the model's offline accuracy is much higher than its accuracy in production. Diagnose both.

<details><summary>Architectural Discussion</summary>

**The dashboard.** An average of monthly churn rates gives a month with 20 customers the weight of a month with 20,000, and a new plan has only a few months, each with few customers. Report churned and total customers next to every rate, weight by customer-months (or pool the counts), and show an interval; a 40% rate from 5 customers out of 12 is not a finding.

**The feature.** "Average monthly spend" was probably computed over the customer's whole history, including the months after the prediction date, or with a window that includes the month being predicted. Rebuild it as of each prediction date with `shift(1)` and a window per customer, and assert in a test that no feature uses a timestamp at or after the label's.

**Process.** Keep the unit of each average in its name (`churn_rate_by_customer_month`), and reconcile counts at each step of the pipeline.

</details>

---

## 7. Common Mistakes and Troubleshooting

- **Rows with a missing key disappear from groups.** Use `dropna=False` or fill the key first.
- **`count` mistaken for `size`.** Use `size` for rows, `count` for non-missing values.
- **Averaging averages without saying so.** Weight explicitly, and print the counts.
- **Joins that multiply rows.** Use `validate=`, and compare `len()` and totals before and after.
- **Inner joins that drop rows silently.** Use `indicator=True` on an outer join to see what is lost.
- **Keys that look equal but are not.** Match dtypes, strip spaces, normalize case.
- **`rolling(n)` on irregular time series.** Use a time window (`"7D"`) on a sorted time index.
- **Features that see the future.** `shift(1)` within each entity, `closed="left"` for time windows.

---

## 8. Operational Validation Checkpoints and Checkpoint Quiz

<details><summary><strong>Checkpoint 1: After a left join, the total revenue went up. What happened?</strong></summary>

A key on the right side matches more than one row, so left rows were repeated. Find the duplicated keys (`right[right.duplicated(key, keep=False)]`), decide which row is correct, deduplicate, and add `validate="many_to_one"` to the merge.

</details>

<details><summary><strong>Checkpoint 2: The per-region totals do not add up to the company total. Where do you look?</strong></summary>

Rows with a missing region (dropped by `groupby`), rows lost in an inner join upstream, and duplicated rows from a join. Run the same total with `dropna=False`, and compare row counts at each step.

</details>

<details><summary><strong>Checkpoint 3: A model with lag features scores far better offline than online. What do you check?</strong></summary>

Whether the features use data from the prediction period or later: windows that include the current row, `shift` across entities (no `groupby`), or aggregates computed over the whole history. Rebuild them as of the prediction time and compare.

</details>

### Checkpoint Quiz

1. What happens by default to rows whose `groupby` key is missing?
2. What is the difference between `agg` and `transform`?
3. When do the mean of group means and the overall mean agree?
4. What does `validate="many_to_one"` check?
5. Why is `rolling(7)` wrong for daily data with gaps, and what replaces it?

<details><summary>Answers</summary>

1. They are dropped from every group, so group totals do not add up to the column total.
2. `agg` returns one row per group; `transform` returns a value for each original row, aligned with it.
3. When every group has the same number of rows (or the group means are equal).
4. That every key in the right table is unique, so each left row matches at most one right row; otherwise it raises `MergeError`.
5. It covers 7 rows, which can span more than 7 days when days are missing; use a time-based window like `rolling("7D")` on a sorted datetime index.

</details>

---

## 9. Interview Practice

> [!interview]
> A stakeholder asks for "the average order value per country". What questions do you ask, and what do you deliver?

<details><summary>What a strong answer covers</summary>

- The unit: the mean over orders in each country, or something else; whether the overall figure should weight countries equally or by orders.
- Missing countries, refunds and currency: which rows are in, and how they are converted.
- Deliver the averages with order counts (and spread), a reconciled total, and a note on the weighting.

</details>

> [!interview]
> How do you build time-window features for a model without leaking the target?

<details><summary>What a strong answer covers</summary>

- Compute every feature as of the prediction time: `shift(1)` and windows closed on the left, within each entity.
- Use time-based windows for irregular data, and the same code for training and serving.
- Test it: assert that each feature's source timestamps are before the label's, and compare offline features with those logged at serving time.

</details>

---

## Further Reading and Sources

- [Herndon, Ash and Pollin, "Does High Public Debt Consistently Stifle Economic Growth? A Critique of Reinhart and Rogoff", PERI Working Paper 322 (April 2013)](https://peri.umass.edu/publication/item/526-does-high-public-debt-consistently-stifle-economic-growth-a-critique-of-reinhart-and-rogoff) — the source of the case study and of the figures in the program.
- [pandas: Group by: split-apply-combine](https://pandas.pydata.org/docs/user_guide/groupby.html) — `agg`, `transform`, `filter` and `dropna`.
- [pandas: Merge, join, concatenate and compare](https://pandas.pydata.org/docs/user_guide/merging.html) — `validate` and `indicator`.
- [pandas: Reshaping and pivot tables](https://pandas.pydata.org/docs/user_guide/reshaping.html) — `pivot`, `pivot_table` and `melt`.
- [pandas: Windowing operations](https://pandas.pydata.org/docs/user_guide/window.html) — row and time windows, and `closed`.
- [scikit-learn: `load_diabetes`](https://scikit-learn.org/stable/modules/generated/sklearn.datasets.load_diabetes.html) — the 442-patient table of the ladder (`scaled=False` gives the raw values).
- [Efron, Hastie, Johnstone and Tibshirani, "Least Angle Regression", Annals of Statistics 32(2) (2004)](https://arxiv.org/abs/math/0406456) — the source of the diabetes data.
- [scikit-learn: `load_wine`](https://scikit-learn.org/stable/modules/generated/sklearn.datasets.load_wine.html) and the [UCI Wine data set](https://archive.ics.uci.edu/dataset/109/wine) — Workflow 4.
- [scikit-learn: `load_iris`](https://scikit-learn.org/stable/modules/generated/sklearn.datasets.load_iris.html) — Workflow 5 (Fisher, "The use of multiple measurements in taxonomic problems", Annals of Eugenics 7(2), 1936).
- [statsmodels: Mauna Loa Weekly Atmospheric CO2 Data](https://www.statsmodels.org/stable/datasets/generated/co2.html) — Workflow 6, with its source (Keeling and Whorf, 2004).
- [statsmodels: US Macroeconomic Data](https://www.statsmodels.org/stable/datasets/generated/macrodata.html) — Workflow 6; the data are from the Federal Reserve Economic Data (FRED).

## Cheat Sheet

> [!cheatsheet] Pandas wrangling: groupby, merge, pivot and windows
> ### The moves
> - `groupby("k").agg(rows=("x", "size"), mean=("x", "mean"))` gives one row per group.
> - `groupby("k")["x"].transform("mean")` gives one value per original row.
> - `merge(..., validate="many_to_one", indicator=True)` guards and audits a join.
> - `pivot_table(..., aggfunc="sum")` goes wide; `melt(id_vars=...)` goes long.
> - `groupby("e")["x"].shift(1)` is a past-only feature.
> - `rolling("7D", closed="left")` is a time window without the current row.
>
> ### Decide
> - Rows with a missing key matter: use `groupby("k", dropna=False)`.
> - Mean of the rows or of the groups: weight with `np.average(means, weights=counts)`.
> - Repeated (index, column) pair: use `pivot_table`, because `pivot` raises.
> - Irregular dates: a time window, not `rolling(n)`, because rows can span weeks.
>
> ### Numbers worth remembering
> - 12 patients: mean of the rows 26.000; mean of the 6 group means 25.846.
> - 7 rows with no cultivar left 5,600 of 132,947 proline out of the groups.
> - A repeated lookup key turned 150 flowers into 200 rows.
> - An inner join without virginica kept 100 of 150 rows, with no error.
> - 63 of 2,222 four-row CO2 windows spanned more than 21 days.
> - Leaky feature correlation 0.625 against 0.284 for the honest one.
>
> ### Traps
> - Group totals that fall short of the column total: missing keys were dropped.
> - A left join that raises the total: a duplicated key on the right.
> - `size` counts rows; `count` counts values (south: 2 rows, 1 value).
> - `shift(1)` without `groupby` gives customer b customer a's spend.
> - A rolling mean that includes this row leaks the value you predict.
>
> ### Before you ship
> - [ ] Row counts and totals match before and after each step.
> - [ ] Every merge states its relationship with `validate=`.
> - [ ] Each average says whether it weighs rows or groups.
> - [ ] Windows use only the past of the same entity.
> - [ ] Group counts are printed next to each group's mean.

## Next

Continue to **[Module 06: Data Cleaning: Missingness, Duplicates, Strings, Dates, and Outliers](../06-data-cleaning-missing-values-and-outliers/README.md)**, where the problems these operations expose get fixed.
