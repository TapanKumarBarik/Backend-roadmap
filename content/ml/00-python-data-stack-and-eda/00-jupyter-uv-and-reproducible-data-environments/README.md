# Module 00: Jupyter, uv, Virtual Environments, and Reproducible Setups

> **Prerequisites:** Basic Python, a terminal and [uv](https://docs.astral.sh/uv/getting-started/installation/). Start here for the [Track 00 overview](../README.md).\
> **Estimated Time to Complete:** 75–90 minutes with the on-page exercises\
> **Target Audience:** Anyone who needs to hand a notebook to a teammate and trust what comes back

> [!TIP]
> **Two reports agree on the total. One includes a refunded order.** In this lesson you will reproduce both reports in a clean Python environment, find the first point where they disagree and write a check that rejects the wrong one.

The notebook replay archive described below is not published with this site. The five-row synthetic dataset, reasoning and key code excerpts are on this page. Commands that name files such as `orders.ipynb` and `verify.py` apply only if you already have a local copy of the lab project.

---

## Why This Matters

Imagine you maintain the daily training set for an order classifier. A colleague asks which orders were still paid at the reporting cutoff. Your notebook returns **three orders worth 2,150 cents**. A teammate rebuilds your project from its lockfile, restarts the kernel and gets exactly those numbers. Can you approve the dataset?

Here is the entire extract. Each row represents one order. The two status columns describe the same order at different instants. Assume every amount is in cents of the same currency.

| ID | Checkout | Cutoff | ¢ |
| :--- | :--- | :--- | ---: |
| A01 | paid | paid | 1,200 |
| A02 | paid | refunded | 700 |
| A03 | pending | paid | 700 |
| A04 | pending | cancelled | 1,200 |
| A05 | paid | paid | 250 |

**Pause here.** On paper, list the qualifying IDs at checkout and again at the cutoff. If you had to keep just one more piece of evidence alongside the total, what would you keep?

<details><summary>Compare the two reports</summary>

At checkout the paid orders are **A01, A02 and A05**. At the cutoff they are **A01, A03 and A05**. A02 left the set when it was refunded. A03 entered when its payment cleared. Both moved 700 cents, so their effects on the count and the sum cancel.

For a training dataset, the mistake can change which examples a model learns from even when the dashboard looks perfect. Keep the sorted order IDs for this small fixture. For a large private dataset, compare membership inside the data boundary and expose only the counts of mismatches or an approved digest.

</details>

There are three separate questions to answer when reviewing a notebook.

1. **Can I reconstruct the runtime?** Identify the interpreter, installed packages and code that actually ran.
2. **Can I replay the computation?** Start with the saved cells, known input and a new kernel. Remove opportunities for an old result to pass as a new one.
3. **Does the result answer the question?** Derive an expected answer independently. A consistently wrong filter can pass the first two checks indefinitely.

You will use these questions again when debugging a changed train/test split, a model score that moved after an upgrade or a dashboard that drifted overnight.

### The baseline, if you have the lab project

If you have a local copy, read `START-HERE.md`, `orders.ipynb` and `verify.py` first; a notebook can execute arbitrary code. Open a terminal in the `notebook-replay` folder, where `pyproject.toml` lives. The first install needs network access. Otherwise, use the dataset and code excerpts below to work through the result and the verification logic without running these commands.

```bash
uv --version
uv lock --check
uv sync --locked
uv run --locked python verify.py
```

The checker prints the following on a successful run. It starts its own Python kernel, so no browser or Jupyter server is needed.

```text
Input matches the reviewed snapshot
Observed: {"order_ids": ["A01", "A03", "A05"], "paid_cents": 2150}
PASS: order IDs and paid cents match
```

With a local copy of the project, you can explore the notebook interactively. The optional `lab` dependency group supplies the JupyterLab interface. Keep the terminal open while you work and use a second terminal in the same folder for the checks.

```bash
uv run --locked --group lab jupyter lab orders.ipynb
```

Open the Python kernel for the project. Run the cells in order, then **change just the filter** in the cell that creates `paid`. Replace `cutoff_status` with `checkout_status`, save the notebook and rerun `uv run --locked python verify.py`. You can leave the displayed notebook outputs untouched.

```text
Input matches the reviewed snapshot
Observed: {"order_ids": ["A01", "A02", "A05"], "paid_cents": 2150}
FAIL: expected {"order_ids": ["A01", "A03", "A05"], "paid_cents": 2150}
```

You have changed the answer without changing the packages, data file, row count or total. Restore `cutoff_status`, save and rerun the check. Leave `expected.json` alone. It represents the answer you worked out from the rows before reading the implementation.

---

## 1. Architectural Mental Model: What Makes a Result Repeatable

### Four Layers, From the Interpreter to Your Code

A useful way to debug a notebook is to trace a single line, `import pandas as pd`. The browser sends that text to a kernel. The kernel runs a particular Python executable. That Python process searches its import paths and may reuse a module it already loaded. Only then does your next line call a pandas function on some bytes from disk.

```mermaid
flowchart TD
    A["Notebook cell"] --> B["Jupyter server"]
    B --> C["Selected kernel"]
    C --> D["Python interpreter"]
    D --> E["Imported package"]
    E --> F["Result for this input"]
```

**The Python installation** supplies the interpreter and standard library. A project can declare a range of supported Python versions in `requires-python`. A developer can also record a specific interpreter request in `.python-version`. The lab permits Python 3.12 and later at the project level and pins 3.12.14 for this exercise. If the requested interpreter violates the declared range, resolve that conflict explicitly.

**The virtual environment** gives the project its own installation prefix and package directory. With a standard `venv`, `sys.prefix` describes the running environment and `sys.base_prefix` points back to the base interpreter. They differ inside the lab. On Windows, the project executable normally lives under `.venv/Scripts`. On macOS and Linux, look under `.venv/bin`.

Activation changes how your shell finds commands, mainly by putting that directory earlier on `PATH`. A shell prompt with a project name is weak evidence about a notebook because the server may already be running, and the kernel may have been launched from another installation. You can run the project's commands through `uv run` without first activating anything.

**The package resolution** connects direct dependencies to their transitive dependencies. Your code imports pandas. Its installation may pull in other libraries and select different artifacts depending on Python and the operating system. Review the whole dependency change when an upgrade moves a result. A universal lock can contain conditional choices for multiple platforms.

**The live process** holds module objects, variables and generator state. Replacing a package on disk leaves already imported objects in memory. A function imported with `from helpers import clean` can still refer to an earlier definition after you edit `helpers.py`. Restarting the kernel is the simplest way to take those old objects out of the experiment.

### The uv Workflow in One Picture

```mermaid
flowchart TD
    P["Project requirements"] --> L["Resolve into uv.lock"]
    L --> S["Sync selected groups"]
    S --> V["Project .venv"]
    V --> K["Start fresh kernel"]
    K --> O["Check actual result"]
```

A lockfile records the solver's choices. A sync installs the subset appropriate to the platform and selected groups. A run starts a process. Each operation answers a different debugging question.

Suppose a test imports a library somebody installed by hand last week. `uv run` normally leaves extra installed packages alone. The test can keep passing on that laptop. A clean `uv sync --locked` installs only the selected dependencies by default, so a fresh build exposes the undeclared import. This is also why syncing the base group alone while the optional lab server is running can remove JupyterLab from the environment. Stop the server first or include the same group.

### Why Notebooks Are Special

The `.ipynb` file is a JSON document. A code cell has source, stored outputs and an execution count. The document can retain a previous output even after its source changes. The kernel is a separate process whose memory can contain names that no saved cell defines.

Try to predict what each action resets.

| Action | Still at risk |
| :--- | :--- |
| Clear outputs | Variables and imports in the kernel |
| Save the file | Outputs from earlier versions of the cells |
| Restart the kernel | Saved outputs, installed packages and cached files |
| Restart and run all | Old files, remote data, clock and environment settings |
| Rebuild elsewhere | The task definition and mutable external sources |

A notebook that reads yesterday's `features.parquet` can pass a fresh-kernel check even if the cell that builds the file is missing. Run the pipeline in an empty output directory when you want to test whether it can create everything it needs.

### Try it yourself in three cells

In JupyterLab, create a new Python notebook in the lab folder. Keep `orders.ipynb` unchanged. A **code cell** sends Python instructions to the kernel. A **Markdown cell** is useful for recording the question and the result you predict. Use the run control to execute one code cell at a time. The execution count beside a cell records when it last ran in that session.

**Cell A** sets prices in cents and a discount percentage.

```python
prices = [1200, 700, 250]
rate = 10
```

**Cell B** calculates the discount in whole cents. For this exercise, integer division rounds down.

```python
total = sum(prices)
discount = total * rate // 100
```

**Cell C** prints the amount after discount.

```python
print(total - discount)
```

Run A, B and C once. Change `rate` to 20 in A. Now run **only A and C**. Predict what C will print. Then use the Kernel menu to restart and run all cells in order. Compare the results.

<details><summary>Why did the result stay the same until the restart?</summary>

The first pass printed `1935`. The second pass also printed `1935`. After a restart and a complete run it printed `1720`.

Cell B stored the value of an expression at the instant it ran. Changing `rate` later did nothing to that stored integer. Cell C still found a valid name and a perfectly plausible number. The notebook raised no exception. Running B and C in order would fix the immediate result. Restarting and running everything also checks for other forgotten dependencies.

**Design improvement.** Keep the calculation and its inputs together. Here the prices are expressed in currency units using decimal arithmetic. These particular inputs give whole cents. For other amounts, specify your rounding policy explicitly.

```python
from decimal import Decimal

prices = [Decimal("12.00"), Decimal("7.00"), Decimal("2.50")]
rate = Decimal("0.10")
total = sum(prices)

def quote(amount, discount):
    return (amount * (1 - discount)).quantize(Decimal("0.01"))

print("Original:", quote(total, rate))
rate = Decimal("0.20")
print("Updated:", quote(total, rate))
print("Repeat:", quote(total, rate))
```

```text
Original: 19.35
Updated: 17.20
Repeat: 17.20
```

An explicit parameter makes the dependency visible at the call site. If you change the function itself you still need to rerun the cell that defines it.

</details>

### Trace the kernel before reinstalling packages

Run `uv run --locked python diagnose.py` from the lab root. Then paste this same code into a temporary notebook cell and compare the two reports.

```python
from pathlib import Path
import sys
import importlib.util

print("Interpreter:", sys.executable)
print("Inside a venv:", sys.prefix != sys.base_prefix)
print("Working directory:", Path.cwd())
print("Project prefix:", Path(".venv").is_dir() and Path(sys.prefix).samefile(".venv"))
spec = importlib.util.find_spec("pandas")
print("pandas location:", spec.origin if spec else "missing")
```

Read the results in order.

- **Interpreter.** Compare `sys.executable` in the terminal and the notebook. Two executables can both print the same Python version.
- **Project prefix.** `Inside a venv` can be true for the wrong project. `Project prefix` checks whether the running prefix and this folder's `.venv` refer to the same directory. Check the working directory before interpreting a false result.
- **Import location.** A local file named `pandas.py` can be found before the installed distribution. If the path points at your own file, rename it and restart the kernel. Reinstalling pandas leaves the name collision in place.

To investigate a mismatch, run `uv run --locked jupyter kernelspec list`. A kernelspec is a launch recipe. Its `kernel.json` includes the command and arguments used to start a kernel. A friendly display name such as “Python 3” can survive a project move even when the executable it names no longer exists. Choose the project interpreter, restart, and repeat the probe inside the notebook before assuming the repair worked.

---

## 2. Systematic Reference and Comparison Grids

### Environment and Packaging Tools

- **A small script.** If the standard library covers your needs, record the Python version and how to launch the script. A virtual environment becomes useful when you need separate packages.
- **An existing pip project.** Use its venv and pinned requirements workflow. Check how the team reviews upgrades, hashes and platform differences.
- **A new analysis repository.** A uv project can manage the interpreter request, groups of dependencies and a reviewed lock together.
- **A project with native libraries.** Conda or mamba can help manage non-Python dependencies. Record channels, platform and the native builds you relied on.
- **A job with specific system dependencies.** Pin a container image by digest alongside the project lock. Record the host hardware, drivers, mounted data and runtime configuration where they affect the computation.

### The Files of a uv Project

| Project file | Purpose |
| :--- | :--- |
| `pyproject.toml` | Direct requirements and the optional `lab` group |
| `uv.lock` | Resolved versions and artifacts |
| `.python-version` | Interpreter request |
| `.venv/` | The local installation |
| `orders.csv` | Synthetic input |
| `orders.ipynb` | Computation and explanation |
| `expected.json` | Reviewed input digest and result |
| `verify.py` | Acceptance check |

Share all of these **except the local `.venv/` directory**. An environment can contain machine-specific paths and binaries. Recreate it from the project files on the receiving machine.

### Commands You Will Use

- **Does the current lock satisfy the project's declarations?** Run `uv lock --check`.
- **Which direct dependencies did this project resolve?** Run `uv tree --locked --depth 1`.
- **Can I create the selected environment without changing the lock?** Run `uv sync --locked`.
- **Can the project run its checker with the reviewed lock?** Run `uv run --locked python verify.py`.
- **Which distributions are installed in the selected environment right now?** Run `uv pip freeze`.
- **What resolution satisfies the current requirements, preferring existing compatible choices?** Run `uv lock`.

Do you want a wider version range or a newer installed package? Those are different changes. Relaxing a requirement can leave the current version valid. For a deliberate upgrade, request the package upgrade separately, inspect the lock diff and rerun the same input and result checks. Avoid upgrading the whole environment as the first step of an investigation.

### Sources of a Different Result, and the Pin for Each

| Change | First evidence |
| :--- | :--- |
| Python or a native package | Interpreter, lock revision, selected groups, platform, imported file |
| Data | Snapshot digest, schema, row identity and reporting cutoff |
| Code | Commit plus any local edits, saved notebook source and imported helpers |
| State | Fresh kernel, clean output directory and cached intermediate files |
| Sampling | Stable IDs, ordering, seed, generator and sequence of draws |
| Execution hardware | Numerical backend, precision, thread settings and relevant device details |

A query with a date in its name can return different rows after a late refund or a backfill. Record when the data was **known** as well as when the events **happened**. For a historical prediction, a refund visible next week may have to be excluded even though its business date is yesterday. An immutable extract or a versioned source gives you something concrete to replay.

---

## 3. Real Case Study: Running the Notebooks Behind Published Research

Samuel and Mietchen reported a large rerun experiment in their [2022 preprint](https://arxiv.org/abs/2209.04308). They attempted to run 4,169 Python notebooks with declared dependencies. Follow what happens as the denominator changes.

| Gate | Passed | Pass rate |
| :--- | ---: | ---: |
| Install the declared dependencies | 2,684 of 4,169 | 64.4% |
| Complete execution without errors | 396 of 2,684 | 14.8% |
| Match the published results | 245 of 396 | 61.9% |

```mermaid
flowchart TD
    A["4,169 attempted"] --> B["2,684 installed"]
    B --> C["396 ran cleanly"]
    C --> D["245 matched"]
```

### What to Take From It

**Which percentage should appear in a review?** If the question is how often a *completed run* matched the original, use 245 divided by 396. If the question is how often an *attempt* got all the way to an identical result, use 245 divided by 4,169, about **5.9%**. The second measure includes installation and execution failures.

These counts describe the study's selected notebooks and rerun procedure. They cannot tell you which author forgot to declare a package or whether a numerical discrepancy changed a scientific conclusion. An exception and a changed answer also lead to different repairs. Capture the stage that failed and the evidence needed to investigate it.

Our orders exercise adds another gate. An unchanged implementation of the wrong filter can reproduce its own published result exactly. Only an independent definition of which rows belong in the report catches that mistake.

---

## 4. Is This the Same Environment? In Four Languages (`carousel`)

A teammate sends you two package lists. One says `scikit_learn` and the other says `Scikit-Learn`. A line-based diff calls that a change. The [Python package naming rule](https://peps.python.org/pep-0503/) treats them as the same distribution. Normalize the names, sort the entries and compare the version strings before drawing conclusions.

The following exercise accepts simple, unique `name==version` lines and comments. The data is illustrative. Editable installs, direct URLs, conditional requirements and conflicting duplicate entries need a proper packaging parser. For the Python version, run `uv run --locked python pins.py` in the lab.

````carousel
```python
import hashlib
import re

LAPTOP = """
NumPy==2.5.5
scikit_learn==1.9.1
pandas==3.1.1
python-dateutil==4.0.0
"""
CI_RUNNER = """
# exported by the CI job
python_dateutil == 4.0.0
pandas==3.1.1
numpy==2.5.5
Scikit-Learn==1.9.1
"""
SERVER = """
numpy==2.5.5
pandas==3.0.2
scikit-learn==1.9.1
python-dateutil==4.0.0
scipy==1.18.1
"""


def normalize(name):
    """PEP 503: lower case, and every run of '.', '-' or '_' becomes a single '-'."""
    return re.sub(r"[-_.]+", "-", name).lower()


def parse(text):
    pins = {}
    for line in text.splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        name, version = line.split("==")
        pins[normalize(name.strip())] = version.strip()
    return pins


def canonical(pins):
    return "".join(f"{name}=={pins[name]}\n" for name in sorted(pins))


def fingerprint(pins):
    return hashlib.sha256(canonical(pins).encode("utf-8")).hexdigest()[:16]


def diff(old, new):
    lines = []
    for name in sorted(set(old) | set(new)):
        if name not in new:
            lines.append(f"  removed  {name}=={old[name]}")
        elif name not in old:
            lines.append(f"  added    {name}=={new[name]}")
        elif old[name] != new[name]:
            lines.append(f"  changed  {name} {old[name]} -> {new[name]}")
    return lines


if __name__ == "__main__":
    exports = {"laptop": parse(LAPTOP), "CI runner": parse(CI_RUNNER), "server": parse(SERVER)}
    print("canonical form of the laptop's export:")
    print(canonical(exports["laptop"]), end="")
    for name, pins in exports.items():
        print(f"{name:10} {len(pins)} packages  fingerprint {fingerprint(pins)}")
    print(f"laptop and CI runner have matching pins: {fingerprint(exports['laptop']) == fingerprint(exports['CI runner'])}")
    print(f"laptop and server have matching pins: {fingerprint(exports['laptop']) == fingerprint(exports['server'])}")
    print("what the server has that the laptop does not:")
    print("\n".join(diff(exports["laptop"], exports["server"])))
```

<!-- slide -->

```typescript
import { createHash } from "node:crypto";

const LAPTOP = `
NumPy==2.5.5
scikit_learn==1.9.1
pandas==3.1.1
python-dateutil==4.0.0
`;
const CI_RUNNER = `
# exported by the CI job
python_dateutil == 4.0.0
pandas==3.1.1
numpy==2.5.5
Scikit-Learn==1.9.1
`;
const SERVER = `
numpy==2.5.5
pandas==3.0.2
scikit-learn==1.9.1
python-dateutil==4.0.0
scipy==1.18.1
`;

type Pins = Map<string, string>;

/** PEP 503: lower case, and every run of '.', '-' or '_' becomes a single '-'. */
const normalize = (name: string): string => name.replace(/[-_.]+/g, "-").toLowerCase();

function parse(text: string): Pins {
  const pins: Pins = new Map();
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (line === "" || line.startsWith("#")) continue;
    const [name, version] = line.split("==");
    pins.set(normalize(name.trim()), version.trim());
  }
  return pins;
}

const sortedNames = (pins: Pins): string[] => [...pins.keys()].sort();
const canonical = (pins: Pins): string => sortedNames(pins).map((name) => `${name}==${pins.get(name)}\n`).join("");
const fingerprint = (pins: Pins): string => createHash("sha256").update(canonical(pins), "utf8").digest("hex").slice(0, 16);

function diff(old: Pins, now: Pins): string[] {
  const names = [...new Set([...old.keys(), ...now.keys()])].sort();
  const lines: string[] = [];
  for (const name of names) {
    if (!now.has(name)) lines.push(`  removed  ${name}==${old.get(name)}`);
    else if (!old.has(name)) lines.push(`  added    ${name}==${now.get(name)}`);
    else if (old.get(name) !== now.get(name)) lines.push(`  changed  ${name} ${old.get(name)} -> ${now.get(name)}`);
  }
  return lines;
}

const exports: [string, Pins][] = [["laptop", parse(LAPTOP)], ["CI runner", parse(CI_RUNNER)], ["server", parse(SERVER)]];
const [laptop, ci, server] = exports.map(([, pins]) => pins);
const py = (flag: boolean): string => (flag ? "True" : "False");
console.log("canonical form of the laptop's export:");
process.stdout.write(canonical(laptop));
for (const [name, pins] of exports) console.log(`${name.padEnd(10)} ${pins.size} packages  fingerprint ${fingerprint(pins)}`);
console.log(`laptop and CI runner have matching pins: ${py(fingerprint(laptop) === fingerprint(ci))}`);
console.log(`laptop and server have matching pins: ${py(fingerprint(laptop) === fingerprint(server))}`);
console.log("what the server has that the laptop does not:");
console.log(diff(laptop, server).join("\n"));
```

<!-- slide -->

```go
package main

import (
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"regexp"
	"sort"
	"strings"
)

const laptop = `
NumPy==2.5.5
scikit_learn==1.9.1
pandas==3.1.1
python-dateutil==4.0.0
`

const ciRunner = `
# exported by the CI job
python_dateutil == 4.0.0
pandas==3.1.1
numpy==2.5.5
Scikit-Learn==1.9.1
`

const server = `
numpy==2.5.5
pandas==3.0.2
scikit-learn==1.9.1
python-dateutil==4.0.0
scipy==1.18.1
`

var separators = regexp.MustCompile(`[-_.]+`)

// normalize follows PEP 503: lower case, and every run of '.', '-' or '_' becomes a single '-'.
func normalize(name string) string { return strings.ToLower(separators.ReplaceAllString(name, "-")) }

func parse(text string) map[string]string {
	pins := map[string]string{}
	for _, raw := range strings.Split(text, "\n") {
		line := strings.TrimSpace(raw)
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		name, version, _ := strings.Cut(line, "==")
		pins[normalize(strings.TrimSpace(name))] = strings.TrimSpace(version)
	}
	return pins
}

func sortedNames(pins map[string]string) []string {
	names := make([]string, 0, len(pins))
	for name := range pins {
		names = append(names, name)
	}
	sort.Strings(names)
	return names
}

func canonical(pins map[string]string) string {
	var b strings.Builder
	for _, name := range sortedNames(pins) {
		b.WriteString(name + "==" + pins[name] + "\n")
	}
	return b.String()
}

func fingerprint(pins map[string]string) string {
	sum := sha256.Sum256([]byte(canonical(pins)))
	return hex.EncodeToString(sum[:])[:16]
}

func diff(old, now map[string]string) []string {
	all := map[string]string{}
	for k, v := range old {
		all[k] = v
	}
	for k, v := range now {
		all[k] = v
	}
	var lines []string
	for _, name := range sortedNames(all) {
		before, inOld := old[name]
		after, inNew := now[name]
		switch {
		case !inNew:
			lines = append(lines, fmt.Sprintf("  removed  %s==%s", name, before))
		case !inOld:
			lines = append(lines, fmt.Sprintf("  added    %s==%s", name, after))
		case before != after:
			lines = append(lines, fmt.Sprintf("  changed  %s %s -> %s", name, before, after))
		}
	}
	return lines
}

func py(flag bool) string {
	if flag {
		return "True"
	}
	return "False"
}

func main() {
	names := []string{"laptop", "CI runner", "server"}
	pins := []map[string]string{parse(laptop), parse(ciRunner), parse(server)}
	fmt.Println("canonical form of the laptop's export:")
	fmt.Print(canonical(pins[0]))
	for i, name := range names {
		fmt.Printf("%-10s %d packages  fingerprint %s\n", name, len(pins[i]), fingerprint(pins[i]))
	}
	fmt.Printf("laptop and CI runner have matching pins: %s\n", py(fingerprint(pins[0]) == fingerprint(pins[1])))
	fmt.Printf("laptop and server have matching pins: %s\n", py(fingerprint(pins[0]) == fingerprint(pins[2])))
	fmt.Println("what the server has that the laptop does not:")
	fmt.Println(strings.Join(diff(pins[0], pins[2]), "\n"))
}
```

<!-- slide -->

```csharp
using System;
using System.Collections.Generic;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;

const string Laptop = """

NumPy==2.5.5
scikit_learn==1.9.1
pandas==3.1.1
python-dateutil==4.0.0
""";
const string CiRunner = """

# exported by the CI job
python_dateutil == 4.0.0
pandas==3.1.1
numpy==2.5.5
Scikit-Learn==1.9.1
""";
const string Server = """

numpy==2.5.5
pandas==3.0.2
scikit-learn==1.9.1
python-dateutil==4.0.0
scipy==1.18.1
""";

// PEP 503: lower case, and every run of '.', '-' or '_' becomes a single '-'.
string Normalize(string name) => Regex.Replace(name, "[-_.]+", "-").ToLowerInvariant();

SortedDictionary<string, string> Parse(string text)
{
    var pins = new SortedDictionary<string, string>(StringComparer.Ordinal);
    foreach (var raw in text.Split('\n'))
    {
        var line = raw.Trim();
        if (line.Length == 0 || line.StartsWith('#')) continue;
        var parts = line.Split("==");
        pins[Normalize(parts[0].Trim())] = parts[1].Trim();
    }
    return pins;
}

string Canonical(SortedDictionary<string, string> pins) => string.Concat(pins.Select(p => $"{p.Key}=={p.Value}\n"));

string Fingerprint(SortedDictionary<string, string> pins) =>
    Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(Canonical(pins)))).ToLowerInvariant()[..16];

List<string> Diff(SortedDictionary<string, string> old, SortedDictionary<string, string> now)
{
    var lines = new List<string>();
    foreach (var name in old.Keys.Union(now.Keys).OrderBy(n => n, StringComparer.Ordinal))
    {
        bool inOld = old.TryGetValue(name, out var before), inNew = now.TryGetValue(name, out var after);
        if (!inNew) lines.Add($"  removed  {name}=={before}");
        else if (!inOld) lines.Add($"  added    {name}=={after}");
        else if (before != after) lines.Add($"  changed  {name} {before} -> {after}");
    }
    return lines;
}

string Py(bool flag) => flag ? "True" : "False";

var exports = new (string Name, SortedDictionary<string, string> Pins)[] { ("laptop", Parse(Laptop)), ("CI runner", Parse(CiRunner)), ("server", Parse(Server)) };
Console.WriteLine("canonical form of the laptop's export:");
Console.Write(Canonical(exports[0].Pins));
foreach (var (name, pins) in exports) Console.WriteLine($"{name,-10} {pins.Count} packages  fingerprint {Fingerprint(pins)}");
Console.WriteLine($"laptop and CI runner have matching pins: {Py(Fingerprint(exports[0].Pins) == Fingerprint(exports[1].Pins))}");
Console.WriteLine($"laptop and server have matching pins: {Py(Fingerprint(exports[0].Pins) == Fingerprint(exports[2].Pins))}");
Console.WriteLine("what the server has that the laptop does not:");
Console.WriteLine(string.Join("\n", Diff(exports[0].Pins, exports[2].Pins)));
```
````

**Observed output from the Python example**

```text
canonical form of the laptop's export:
numpy==2.5.5
pandas==3.1.1
python-dateutil==4.0.0
scikit-learn==1.9.1
laptop     4 packages  fingerprint 749be571765470d4
CI runner  4 packages  fingerprint 749be571765470d4
server     5 packages  fingerprint f87035ab6cb2560d
laptop and CI runner have matching pins: True
laptop and server have matching pins: False
what the server has that the laptop does not:
  changed  pandas 3.1.1 -> 3.0.2
  added    scipy==1.18.1
```

A short fingerprint is useful for scanning logs. The full list explains what changed. Here the server contains a different pandas version and an extra SciPy pin. Either is a lead to investigate. The difference alone cannot identify the cause of a changed result.

Even a byte-for-byte match of the normalized lists says nothing about the loaded module paths, interpreter build, native libraries, input or notebook state. The short digest also admits collisions. If exact equality matters, compare the canonical lists themselves. Keep the original lockfile and interpreter information with the run record.

---

## 5. Practical Hands-On Verification Workflows

The examples below were run with **uv 0.12.8 and CPython 3.12.14 on Windows**. The archive includes the tested dependency lock. The separate lock experiment creates its own project, so its transitive versions can differ as packages change. Timings, installation logs, machine paths and kernel startup warnings are omitted from the output excerpts.

### Workflow 1: A Locked Project With uv, and the CI Gate

A colleague adds pandas to the project requirements and leaves the old lockfile in place. Should the automated build repair it? To see why that decision matters, start in a new folder **outside the extracted lab**. Use the same terminal throughout this experiment.

```bash
uv init --bare --no-workspace --python 3.12 --vcs none lock-demo
cd lock-demo
uv add "numpy==2.5.5"
uv run --locked python -c "import numpy; print(numpy.__version__)"
```

```text
2.5.5
```

Here `--bare` gives you a minimal project and `--no-workspace` keeps this demonstration separate from a surrounding uv workspace. You may see a warning that no workspace was found. Check that you are in `lock-demo` before continuing.

Now deliberately make the declarations disagree. On `uv add`, the `--frozen` flag lets us record a new requirement without refreshing the lock. Run the next two commands one at a time. The second is **supposed to fail**.

```bash
uv add --frozen "pandas==3.1.2"
uv sync --locked
```

```text
error: The lockfile at `uv.lock` needs to be updated, but `--locked` was provided.

hint: To update the lockfile, run `uv lock`.
```

The command exited with status 1. This is useful evidence. A reviewer can now ask whether pandas was an intended dependency. If CI had generated a fresh lock, that decision could have happened inside a disposable build environment.

**Predict the next result.** Will pandas be importable if you insist on using the old lock? `find_spec` checks whether the import system can locate a module. The expression prints `True` when pandas is missing.

```bash
uv sync --frozen
uv run --frozen python -c "from importlib.util import find_spec; print(find_spec('pandas') is None)"
```

```text
True
```

`--frozen` tells sync to trust the existing lock without checking whether the declarations changed. `--locked` requires the lock to be current. A successful frozen install can therefore lack a library the project now declares. Both options can change the installed environment.

Assume the dependency was intentional. Resolve it locally, review the change and rerun the gate.

```bash
uv lock
uv sync --locked
uv run --locked python -c "import pandas; print(pandas.__version__)"
uv tree --locked --depth 1
```

```text
3.1.2
lock-demo v0.1.0
├── numpy v2.5.5
└── pandas v3.1.2
```

For a new repository you would put the project and lock under version control together. If the dependency was accidental, undo that declaration instead. The error identifies a disagreement. It cannot tell you which file reflects the team's intention.

**Return to the extracted notebook lab** for the remaining workflows. Do not run its verification commands from `lock-demo`.

### Workflow 2: A Notebook Whose Saved Outputs Lie

Run `uv run --locked python hidden_state.py`. The script creates an exercise file called `stale.ipynb` in the current folder. Running it again replaces that exercise file. The script simulates the following sequence in a Python namespace and then uses a real Jupyter kernel to replay the saved notebook.

1. Run the pricing cells with a 10% rate. The price is 110.0.
2. Define a discount of 5 and subtract it. The final amount displayed is 105.0.
3. Delete the cell that defined the discount. The kernel still holds the name.
4. Edit the rate to 20% and save without rerunning. The output still reflects 10%.

Before looking at the output, decide which cell will produce a **different value** and which will **raise an exception**.

```text
what the saved notebook shows:
  rate = 0.20                          -> (no output)
  price = round(100 * (1 + rate), 2)   -> 110.0
  price - discount                     -> 105.0
what a fresh kernel computes from the same file, top to bottom:
  rate = 0.20                          -> (no output)
  price = round(100 * (1 + rate), 2)   -> 120.0
  price - discount                     -> NameError: name 'discount' is not defined
```

The first disagreement is the price, even though the first exception appears later. Debugging only the exception can leave you with a plausible result calculated using the wrong rate.

<details><summary>Inspect the complete stale-output demonstration</summary>

```python
"""Recreate stale outputs with fixed local examples, then execute the saved notebook."""
import nbformat
from nbclient import NotebookClient

cells = {
    "load": "rate = 0.10",
    "price": "price = round(100 * (1 + rate), 2)\nprice",
    "final": "price - discount",
}
# What the author did, in this order: ran 'load' and 'price'; defined a discount in a cell they later deleted; ran 'final';
# then edited 'load' to 0.20 and saved, without running anything again.
kernel = {}
outputs = {}
exec(cells["load"], kernel)
exec(cells["price"].splitlines()[0], kernel)
outputs["price"] = kernel["price"]
exec("discount = 5", kernel)  # the deleted cell
outputs["final"] = eval(cells["final"], kernel)
cells["load"] = "rate = 0.20"

notebook = nbformat.v4.new_notebook()
for count, (name, source) in enumerate(cells.items(), start=1):
    cell = nbformat.v4.new_code_cell(source, execution_count=count)
    if name in outputs:
        cell.outputs = [nbformat.v4.new_output("execute_result", {"text/plain": repr(outputs[name])}, execution_count=count)]
    notebook.cells.append(cell)
nbformat.write(notebook, "stale.ipynb")

saved = nbformat.read("stale.ipynb", as_version=4)
print("what the saved notebook shows:")
for cell in saved.cells:
    shown = cell.outputs[0]["data"]["text/plain"] if cell.outputs else "(no output)"
    print(f"  {cell.source.splitlines()[0]:36} -> {shown}")

fresh = nbformat.read("stale.ipynb", as_version=4)
NotebookClient(fresh, timeout=60, kernel_name="python3", allow_errors=True).execute()
print("what a fresh kernel computes from the same file, top to bottom:")
for cell in fresh.cells:
    result = cell.outputs[0] if cell.outputs else None
    if result is None:
        shown = "(no output)"
    elif result["output_type"] == "error":
        shown = f"{result['ename']}: {result['evalue']}"
    else:
        shown = result["data"]["text/plain"]
    print(f"  {cell.source.splitlines()[0]:36} -> {shown}")
```

The exercise uses `allow_errors=True` to collect the last cell's exception as an output so you can inspect it. That is a demonstration setting. In a publishing job, stop on execution errors. The code passed to `exec` and `eval` above consists of fixed strings in the exercise. Keep untrusted input out of both calls.

</details>

**Repair the dependency.** Assume the intended rate is 20% and the discount is 5. Write down the expected final amount before executing the repair. In a real review, confirm these inputs with the owner. Reproducing the stale 105.0 would preserve the error.

Run `uv run --locked python repair.py` after the previous script. It inserts the missing definition before use, checks the amount in a fresh kernel and writes the executed notebook to a separate file.

```python
from pathlib import Path
import nbformat
from nbclient import NotebookClient

source = Path("stale.ipynb")
book = nbformat.read(source, as_version=4)
book.cells.insert(2, nbformat.v4.new_code_cell("discount = 5"))
book.cells.append(nbformat.v4.new_code_cell(
    "if price - discount != 115.0:\n    raise ValueError('Unexpected total')"
))
NotebookClient(book, timeout=60, kernel_name="python3", force_raise_errors=True).execute()
nbformat.write(book, "repaired.ipynb")
print("Repaired total:", book.cells[3].outputs[0].data["text/plain"])
```

```text
Repaired total: 115.0
```

This small exercise locates cells by position because the script controls the notebook structure. Once people start editing and rearranging cells, positions become fragile. The orders checker uses a tagged result cell instead.

### Workflow 3: Sources of Nondeterminism in Identical Environments

A seed initializes a stream. Each draw moves the stream forward. Use `uv run --locked python noise.py` to see what happens when the same cell runs twice against an existing generator.

```python
import numpy as np

rng = np.random.default_rng(42)
print("First draw:", rng.integers(0, 100, 3).tolist())
print("Second draw:", rng.integers(0, 100, 3).tolist())
print("Reset:", np.random.default_rng(42).integers(0, 100, 3).tolist())
print("Metric close:", bool(np.isclose(0.80100001, 0.801, rtol=0, atol=1e-7)))
print("Same decision:", (0.80100001 >= 0.801000005) == (0.801 >= 0.801000005))
```

```text
First draw: [8, 77, 65]
Second draw: [43, 43, 85]
Reset: [8, 77, 65]
Metric close: True
Same decision: False
```

The first two draws use the same object. The third creates a new generator with the original seed. If a chart takes a random sample before the train/test split, that extra draw can change which examples the model sees. Give independent steps separate random streams or persist the chosen IDs. NumPy's [stream compatibility guidance](https://numpy.org/doc/stable/reference/random/compatibility.html) explains why the generator, call sequence, build and execution environment also matter.

The last two lines illustrate a separate issue. A difference small enough to pass an absolute tolerance can straddle a decision threshold. Ask what the downstream consumer observes. For a scientific statistic you might justify a tolerance in the units of the measurement. If a threshold determines which rows are retained, compare the resulting decisions as well.

<details><summary>Explore process-level hashing and record the versions used in this run</summary>

Run `uv run --locked python seeds.py`. It starts separate Python processes to vary `PYTHONHASHSEED`. Each process prints the set's iteration order followed by the sorted sequence. The exact order can vary across Python builds. The sorted sequence is the part to rely on.

```python
"""Three things that change a result between two runs of the same code, and how to pin each: the order of a set of strings (Python
randomizes string hashing per process), an unseeded random generator, and the library versions themselves."""
import os
import subprocess
import sys

import numpy as np
import pandas as pd
import sklearn

SNIPPET = "words = {'apple', 'banana', 'cherry', 'date', 'elder'}; print(list(words), sorted(words))"
print("== 1. iterating over a set of strings, in three separate processes ==")
for seed in ("1", "2", "3"):
    out = subprocess.run([sys.executable, "-c", SNIPPET], env={**os.environ, "PYTHONHASHSEED": seed}, capture_output=True, text=True, check=True).stdout.strip()
    print(f"  PYTHONHASHSEED={seed}: {out}")
print("  sorted() gives one order in every process: iterate over sorted(words) when the order can reach a result or a file")

print("\n== 2. random numbers: a generator with a seed, and one without ==")
print("  seeded, run 1:", np.random.default_rng(42).integers(0, 100, 5).tolist())
print("  seeded, run 2:", np.random.default_rng(42).integers(0, 100, 5).tolist())
unseeded = [np.random.default_rng().integers(0, 100, 5).tolist() for _ in range(2)]
print(f"  unseeded runs equal: {unseeded[0] == unseeded[1]}")

print("\n== 3. record what produced the result, next to the result ==")
print(f"  python {sys.version.split()[0]}, numpy {np.__version__}, pandas {pd.__version__}, scikit-learn {sklearn.__version__}, platform {sys.platform}")
```

```text
== 1. iterating over a set of strings, in three separate processes ==
  PYTHONHASHSEED=1: ['elder', 'date', 'cherry', 'apple', 'banana'] ['apple', 'banana', 'cherry', 'date', 'elder']
  PYTHONHASHSEED=2: ['date', 'apple', 'elder', 'cherry', 'banana'] ['apple', 'banana', 'cherry', 'date', 'elder']
  PYTHONHASHSEED=3: ['banana', 'elder', 'date', 'apple', 'cherry'] ['apple', 'banana', 'cherry', 'date', 'elder']
  sorted() gives one order in every process: iterate over sorted(words) when the order can reach a result or a file

== 2. random numbers: a generator with a seed, and one without ==
  seeded, run 1: [8, 77, 65, 43, 43]
  seeded, run 2: [8, 77, 65, 43, 43]
  unseeded runs equal: False

== 3. record what produced the result, next to the result ==
  python 3.12.14, numpy 2.5.5, pandas 3.1.2, scikit-learn 1.10.0, platform win32
```

A fresh unseeded generator can produce a different sample. Two samples could also coincide by chance. One pair of different samples demonstrates a possibility, not a guarantee.

</details>

### Workflow 4. Keep the split stable when the rows move

Suppose the database returns the same orders in a different order. Will the same seed choose the same records? Run `uv run --locked python split.py`.

```python
import hashlib
import numpy as np

ids = ["A01", "A02", "A03", "A04", "A05"]
def sample(rows):
    positions = np.random.default_rng(42).choice(len(rows), size=2, replace=False)
    return [rows[i] for i in positions]

def bucket(key):
    raw = hashlib.sha256(("split-v1:" + key).encode("utf-8")).digest()
    return int.from_bytes(raw[:8], "big") % 5

print("Original order:", sample(ids))
print("Reversed order:", sample(ids[::-1]))
print("Canonical order:", sample(sorted(ids[::-1])))
print("Buckets:", [(key, bucket(key)) for key in ids])
```

```text
Original order: ['A01', 'A04']
Reversed order: ['A05', 'A02']
Canonical order: ['A01', 'A04']
Buckets: [('A01', 2), ('A02', 0), ('A03', 2), ('A04', 0), ('A05', 3)]
```

The generator chooses **positions**. Reversing the input changes the records occupying those positions. Sorting by a unique, stable ID fixes this particular reorder. Inserting another record can still shift positions, and changing the population size can affect the sampling algorithm.

The second approach assigns each key a bucket independently. The example encodes a versioned string as UTF-8, takes the first eight bytes of SHA-256 as an unsigned big-endian integer and uses its remainder modulo five. If bucket zero is the holdout, A02 and A04 are held out. Adding another order leaves the existing assignments unchanged.

This is a policy choice with consequences.

- **Size.** A bucket can have more or fewer records than the fraction you expect. In this tiny example it contains two out of five. Inspect class balance and report the actual counts.
- **Identity.** If multiple orders belong to the same customer and you want to measure generalization to new customers, bucket by a stable customer ID. An order-level split can expose the same customer's history on both sides.
- **Time.** If the question is how a model performs next month, a random bucket can put future events in training. Split by the appropriate cutoff and check when each feature became available.
- **Longevity.** Preserve leading zeros, case rules, normalization, hash algorithm and the `split-v1` prefix. Changing any of these can reassign records. For a benchmark, save the actual membership with the dataset revision.

### Workflow 5. Turn the notebook into an automated acceptance test

Open `orders.ipynb`. The first cell checks the project environment. The load cell requires one row per order, rejects missing fields, checks IDs and refuses unknown cutoff states. Those checks express the contract of **this extract**. A table of payment events could legitimately carry several rows for an order and would need a different aggregation.

The core computation is small.

```python
paid = orders.loc[orders["cutoff_status"].eq("paid")]
report = {
    "order_ids": sorted(paid["order_id"].tolist()),
    "paid_cents": int(paid["amount_cents"].sum()),
}
report
```

The last code cell carries the tag `result`. It publishes both a human-readable representation and a JSON representation of that same object. The verifier can compare structured values without scraping a table, parsing printed prose or comparing browser screenshots.

```python
from IPython.display import display

display({"application/json": report, "text/plain": str(report)}, raw=True)
```

The checker makes four deliberate choices.

1. **Check the input first.** The SHA-256 digest covers the exact bytes. Even a newline change can trip it. This is useful for a fixed test fixture. In a system that permits multiple byte encodings, first define and separately test a canonical representation.
2. **Discard stored evidence.** Remove previous outputs before execution. A skipped cell with an old success value must fail the check.
3. **Control execution.** Start a new kernel with a declared working directory and a per-cell timeout. A long notebook also needs an overall job timeout. Require cell exceptions to fail the run, even if a cell is tagged as allowing errors.
4. **Check the meaning.** Require one tagged cell and one JSON result. Compare sorted IDs and integer cents exactly. Sorting object keys removes differences in dictionary presentation. Array order still matters, so the notebook explicitly sorts the IDs.

<details><summary>Read the complete verifier from the download</summary>

```python
"""Run from the extracted project with uv run --locked python verify.py."""
import hashlib
import json
from pathlib import Path

import nbformat
from nbclient import NotebookClient

ROOT = Path(__file__).resolve().parent


def verify():
    expected = json.loads((ROOT / "expected.json").read_text(encoding="utf-8"))
    digest = hashlib.sha256((ROOT / "orders.csv").read_bytes()).hexdigest()
    if digest != expected["input_sha256"]:
        raise SystemExit("FAIL: input bytes changed before execution")
    print("Input matches the reviewed snapshot")

    book = nbformat.read(ROOT / "orders.ipynb", as_version=4)
    nbformat.validate(book)
    for cell in book.cells:
        if cell.cell_type == "code":
            cell.outputs = []
            cell.execution_count = None
    NotebookClient(
        book, kernel_name="python3", timeout=60, force_raise_errors=True,
        resources={"metadata": {"path": str(ROOT)}},
    ).execute()
    cells = [c for c in book.cells if c.cell_type == "code"
             and "result" in c.metadata.get("tags", [])]
    if len(cells) != 1:
        raise SystemExit("FAIL: expected one code cell tagged result")
    reports = [o.data["application/json"] for o in cells[0].outputs
               if "application/json" in o.get("data", {})]
    if len(reports) != 1:
        raise SystemExit("FAIL: expected one JSON report")
    actual = json.dumps(reports[0], sort_keys=True, allow_nan=False)
    wanted = json.dumps(expected["report"], sort_keys=True, allow_nan=False)
    print("Observed:", actual)
    if actual != wanted:
        raise SystemExit("FAIL: expected " + wanted)
    print("PASS: order IDs and paid cents match")


if __name__ == "__main__":
    verify()
```

The expected answer is a reviewed fixture. Keep it separate from the notebook's calculation. If the test generates its expected IDs using the very filter under review, the same bug can appear on both sides.

</details>

**What should make a build fail?** These are the outcomes from running controlled changes against copies of the lab.

| Change | Observation |
| :--- | :--- |
| Original report | Check passes |
| Filter at checkout | Same total, wrong IDs |
| Append a newline | Input rejected before execution |
| Remove the result tag | Missing output cell |
| Leave a cached result and replace its code with `pass` | No fresh JSON |
| Raise an error in a cell tagged `raises-exception` | Execution fails |

**Use the same commands in continuous integration.** Start with a fresh checkout of the project, the reviewed uv version installed and a clean output directory. The CI job should stop on any unsuccessful command. Run this sequence from the project root.

```bash
uv lock --check
uv sync --locked
uv run --locked python verify.py
```

The first command isolates lock drift from installation errors in the logs. The second installs the selected dependencies. The third tests the actual notebook in its own kernel. Run the same check twice when investigating accidental writes to the input. To detect hidden dependencies on generated files, repeat in a separate clean checkout.

### What to record with a real result

The lab ships a tiny reference dataset. A real training job needs a record that lets someone locate the exact inputs later. Save a manifest next to the report or model artifact. Think about what the next investigator can do with each field.

| Record | Review question |
| :--- | :--- |
| Source revision and local change status | Which implementation was actually used |
| Lock digest, uv version, selected groups and Python build | Which environment was requested |
| Runtime imports and relevant platform details | What the kernel actually loaded |
| Dataset revision, checksum, schema and cutoff | Which observations were available |
| Split IDs or versioned split rule, seeds and parameters | Which examples and settings reached training |
| Metric definition, thresholds and comparison policy | Which differences count as a failure |
| Output location, run ID and verifier result | Where to inspect the artifact and its evidence |

A checksum can tell you whether a candidate file matches the recorded bytes. It cannot recover a deleted file. Keep the snapshot or a durable versioned reference. Avoid copying raw customer identifiers, credentials or personal machine paths into shared reports.

---

## 6. Hands-On Exercises and Independent Challenge

### Practical Exercises

Work in a separate copy of the extracted lab. Change one thing at a time, predict the failing stage and record the first difference. Restore the original file after each experiment.

**1. Test the test.** Replace `cutoff_status` with `checkout_status` only in the paid-order filter. Compare the two sets of IDs. Which of these would have caught the problem on its own — row count, total, input digest or membership?

<details><summary>Check your reasoning</summary>

Only membership changes. The false inclusion is A02, the false exclusion is A03 and the amounts cancel. The input digest stays the same because only the code changed. A good failure report tells the investigator which IDs moved and in which direction.

</details>

**2. Break the input without changing the data.** Append a blank line to `orders.csv`. Predict whether the notebook will reach its schema check when launched by `verify.py`. Would you apply the same rule to a supplier who is allowed to send either Windows or Unix line endings?

<details><summary>Check your reasoning</summary>

The byte digest changes before a kernel starts. For the fixed teaching fixture, restore the reviewed file. For the supplier, retain a digest of the received file for traceability and define a separate comparison of parsed records if the contract allows equivalent encodings. Establish how to handle quoting, embedded newlines, nulls, duplicate keys and sorting before treating two files as equivalent.

</details>

**3. Catch a duplicate that looks harmless.** In a temporary notebook cell, consider adding a second copy of A02 after loading the CSV and before validation. A02 is refunded at the cutoff. Would its duplication change the paid total? Should the notebook accept it?

<details><summary>Check your reasoning</summary>

The cutoff filter excludes both copies, so the paid total stays the same. The input still violates one row per order. The uniqueness check belongs before filtering. Otherwise an upstream duplication bug can hide until a later report uses a different subset.

</details>

**4. Design a better holdout.** Assume A01 and A02 belong to the same customer. The validation question concerns customers who have never appeared in training. Look up their buckets in Workflow 4. What would you change, and what would you test after that change?

<details><summary>Check your reasoning</summary>

A01 lands in bucket 2 and A02 in bucket 0. With bucket 0 reserved for validation, one customer appears on both sides. Use customer identity for the assignment, check that the intersection of training and validation customer IDs is empty, and measure the actual row counts and outcome balance. A customer with many orders can influence those substantially.

</details>

### Independent Challenge

A team has 30 notebooks, a file listing unpinned dependencies and a slide reporting a model score of **0.91** last quarter. Today's run produces a lower score. The original export has since been updated. How would you investigate without making the evidence harder to recover?

Write a one-page handoff containing the metric definition, the strongest evidence still available, a sequence of experiments and a stopping rule. Decide in advance what would justify saying “reproduced”, “explained” or “unresolved”.

<details><summary>Worked investigation and review criteria</summary>

**Preserve what remains.** Keep the old notebooks and outputs, code revision, model artifact, environment export, logs and any archived dataset or split IDs. Record the current state before installing updates. If the notebook ran on a different machine, capture the interpreter and imported modules from that kernel.

**Define the score.** Find the metric, positive class, threshold, averaging rule, evaluation window, eligible rows and any rounding. A value printed to two decimals cannot establish equality of the underlying predictions. Check whether the team scored the training set, a validation set or a held-out test set.

**Separate evaluation from training.** If old predictions and labels survive, recompute the metric on those first. That test needs no retraining. If the old model survives, score it against the original evaluation inputs next. Compare per-record predictions, then features, then the training pipeline. Stop at the earliest observable difference.

1. **Recalculate the metric** with fixed predictions and labels. A change points toward thresholds, weights or the metric implementation.
2. **Score the saved model** on the same rows. Examine preprocessing and inference if the predictions change.
3. **Fit again** with the same code, rows, split and environment. Compare random streams, input order and parallel execution.
4. **Change one dependency** while keeping the known inputs and code fixed. Repeat to isolate a version-sensitive path.

**State what you know.** Call the run reproduced only when the agreed inputs, procedure and comparison policy are satisfied. Call a discrepancy explained when a controlled change repeatedly accounts for it. If the historical labels and membership are missing, report the evidence gap. Publish a new versioned baseline instead of tuning a seed until a rounded number matches the slide.

**Make the repair last.** Extract reusable transformations into tested functions, keep notebooks as readable clients of those functions and add one small reviewed fixture per critical report. Start with the notebook that drives the decision. Roll the pattern out to the rest after proving that a deliberate regression fails the check.

</details>

---

## 7. Common Mistakes and Troubleshooting

Start with the earliest failing stage. Rebuilding everything at once can remove the evidence that would have identified the cause.

<details><summary>The terminal imports pandas, the notebook cannot</summary>

Compare `sys.executable` and `sys.prefix`. Select the project kernel and restart it.

</details>

<details><summary>A package has an unexpected attribute error</summary>

Check the import location and version. Look for a local module shadowing the package or an old object in memory.

</details>

<details><summary>A notebook works only when launched from one folder</summary>

Inspect `Path.cwd()` and the input path. Declare the execution directory and use paths relative to that contract.

</details>

<details><summary>uv sync --locked fails</summary>

Read the first lock or installation error. Distinguish a stale lock from an unavailable artifact, Python incompatibility or network failure.

</details>

<details><summary>A fresh kernel raises NameError</summary>

Find the first use and earliest saved definition. Move the definition above the use or import it explicitly.

</details>

<details><summary>Input verification fails after a spreadsheet save</summary>

Compare raw bytes, encoding and schema. Recover the original snapshot before changing the reference.

</details>

<details><summary>All cells run but the score changes</summary>

Compare IDs, labels and per-record predictions. Inspect the first changed transformation before retraining.

</details>

<details><summary>The same seed produces a different sample</summary>

Compare input order and earlier draws. Stabilize identity and separate random streams.

</details>

<details><summary>The notebook passes locally but fails in a clean checkout</summary>

Check undeclared packages, cached files and ignored inputs. Declare every required input and build intermediate artifacts explicitly.

</details>

### A boundary worth remembering

A virtual environment separates installed packages. It does not isolate your files, credentials, network access or hardware. Use a suitable isolated execution environment for untrusted code. For your own work, inspect the contents of the notebook before sharing it. Saved outputs can include local paths, sample records and configuration values that were never intended for an audience.

---

## 8. Operational Validation Checkpoints and Checkpoint Quiz

<details><summary><strong>Checkpoint 1. Can another person start from the files you handed over?</strong></summary>

Give them the project files, interpreter request, reviewed lock, notebook, input reference and a single verification command. Ask them to work in a fresh directory. If they need a package, cell or file you forgot to include, write that dependency down and repeat the handoff.

</details>

<details><summary><strong>Checkpoint 2. Can you demonstrate that a wrong result fails?</strong></summary>

Keep the input unchanged and introduce the checkout filter. Require the verifier to reject the wrong IDs. Remove the tagged output and require it to fail again. Restore the original notebook and confirm the passing run. A passing check with no negative example gives you little evidence about its sensitivity.

</details>

<details><summary><strong>Checkpoint 3. Can you explain the comparison policy?</strong></summary>

IDs, counts and integer cents have exact meanings in this fixture. For a floating-point score, choose a tolerance justified by the computation and its use. If the score triggers a decision, test the decision too. Record what would make the run unacceptable before seeing the new result.

</details>

### Checkpoint Quiz

<details><summary>1. The shell prompt shows the right environment. What would establish which Python executed the notebook?</summary>

Inspect `sys.executable` and `sys.prefix` inside a running cell, then compare them with the project interpreter. The prompt describes one shell. Jupyter may have launched a kernel elsewhere.

</details>

<details><summary>2. Can a project declare pandas, pass a frozen sync and still fail to import it?</summary>

Yes. A stale lock can omit the new requirement. Frozen sync trusts that lock. A locked sync checks its currency and rejects this situation.

</details>

<details><summary>3. A clean notebook reports 2,150 cents for three orders. What evidence is missing?</summary>

The identities of the three orders and the business definition used to select them. Both the checkout and cutoff reports satisfy those aggregate checks.

</details>

<details><summary>4. Should a rerun compare the whole notebook file byte for byte?</summary>

Usually the reliable comparison is a named result with defined types and ordering. Execution counters, timing metadata and plotting backends can change the file without changing the analysis. If exact file bytes are a delivery requirement, test that as a separate contract.

</details>

<details><summary>5. Why can rerunning only the sampling cell change its output?</summary>

A generator held by the live kernel has already advanced. Executing its initialization cell again resets the stream. A different input order can still assign the same draws to different records.

</details>

<details><summary>6. When would a stable hash bucket be a poor validation design?</summary>

When the real task is forecasting the future, a random assignment can train on information from after the validation period. Choose a time boundary and check feature availability at prediction time.

</details>

<details><summary>7. Why can a very small numeric difference still matter?</summary>

The two values can fall on opposite sides of a cutoff. Check both numerical agreement and any downstream decision that must stay the same.

</details>

<details><summary>8. In the notebook study, what do 61.9% and 5.9% each measure?</summary>

Both use the same 245 matching results. The first divides by the 396 notebooks that completed without errors. The second divides by all 4,169 attempts. State the denominator whenever you report either number.

</details>

---

## 9. Interview Practice

> [!interview]
> You inherit a notebook that feeds a weekly executive report. What would you change before scheduling it?

<details><summary>Example answer</summary>

“I would first agree on one row's meaning, the cutoff and an example of a correct report. I would move reusable transformations into functions and keep the notebook focused on the analysis. Then I would commit the project's lock, pin the interpreter, specify the input snapshot and execute the notebook in a clean job. Before publishing, the job would compare the output schema, membership and totals with a reviewed fixture. I would test the job by introducing a wrong filter that preserves the aggregate. If the run fails, retain the previous report with its timestamp and alert the owner.”

A useful follow-up is how the job handles a late correction. Give the corrected snapshot a new version, link it to the original and record which report it supersedes.

</details>

> [!interview]
> A model's metric moved after a dependency upgrade. How would you establish whether the upgrade caused it?

<details><summary>Example answer</summary>

“I would first reproduce the baseline with the old lock, frozen inputs and a saved split. Then I would run the same code with the new lock and compare per-example predictions. If predictions agree, I would inspect evaluation code and metric defaults. If predictions diverge, I would compare intermediate features, narrow the dependency diff and repeat the experiment using the smallest change I can isolate. If I cannot recover the original data, I would describe that limitation and test both environments on the same new snapshot.”

</details>

---

## Further Reading and Sources

- [uv installation](https://docs.astral.sh/uv/getting-started/installation/) and [project structure](https://docs.astral.sh/uv/concepts/projects/layout/) cover the tools and files in the archive.
- [Locking and syncing](https://docs.astral.sh/uv/concepts/projects/sync/) explains freshness checks, exact installs and upgrade behavior.
- [Using uv with Jupyter](https://docs.astral.sh/uv/guides/integration/jupyter/) and [installing IPython kernels](https://ipython.readthedocs.io/en/stable/install/kernel_install.html) explain the relationship between the interface and the selected interpreter.
- [Python virtual environments](https://docs.python.org/3/library/venv.html) and [module search paths](https://docs.python.org/3/library/sys_path_init.html) explain how Python locates the libraries a notebook imports.
- [Executing notebooks with nbclient](https://nbclient.readthedocs.io/en/latest/client.html) documents the kernel, working directory, timeouts and error handling used in the verifier.
- [NumPy random stream compatibility](https://numpy.org/doc/stable/reference/random/compatibility.html) defines the conditions for repeating a sequence of draws.
- [Samuel and Mietchen, Computational reproducibility of Jupyter notebooks from biomedical publications](https://arxiv.org/abs/2209.04308) is the source for the rerun counts in section 3.

## Cheat Sheet

> [!cheatsheet] Jupyter and uv
> ### Start a reviewed project
> - `uv lock --check` checks whether the lock is current.
> - `uv sync --locked` builds the selected environment.
> - `uv run --locked python verify.py` checks the lab from a fresh kernel.
> - `uv run --locked --group lab jupyter lab orders.ipynb` opens the notebook.
>
> ### Diagnose the running kernel
> - `sys.executable` identifies the interpreter.
> - `sys.prefix` identifies the environment.
> - `Path.cwd()` identifies the working directory.
> - `uv run --locked python diagnose.py` gives you a terminal reference.
>
> ### Choose what must match
> - Compare IDs, counts and cents exactly.
> - Specify tolerances for approximate numbers and test decisions at boundaries.
> - Save split membership when a benchmark must stay fixed.
> - Preserve the input alongside its checksum.
>
> ### Before handing it over
> - [ ] Commit the project requirements, lock and interpreter request.
> - [ ] Replay the saved notebook from a clean checkout.
> - [ ] Check a deliberately wrong answer fails.
> - [ ] Restore the correct code and record the passing run.
> - [ ] Review saved outputs for private data.

## Next

Continue to **[Module 01: NumPy Arrays: ndarray, Shapes, Dtypes, and Contiguous Memory](../01-numpy-ndarrays-dtypes-and-memory-layout/README.md)**. Keep the lab environment available. You have already seen how changing row order changes a sample. Next you will investigate how two different array views can share the same underlying memory.
