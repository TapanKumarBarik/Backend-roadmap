"""Run the capstone checker on lab_cleaner.py for every subset of the seven switches and save what it said (128 runs)."""
import itertools
import json
import os
import re
import subprocess
import sys

SWITCHES = ["zip", "codes", "times", "dedup", "text", "outliers", "outcome"]
results = {}
only = int(sys.argv[1]) if len(sys.argv) > 1 else None
for mask in range(1 << len(SWITCHES)):
    if only is not None and mask != only:
        continue
    broken = [s for i, s in enumerate(SWITCHES) if mask >> i & 1]
    env = dict(os.environ, CAP_BREAK=",".join(broken), PYTHONPATH=".")
    proc = subprocess.run([sys.executable, "-I", "-c", "import sys; sys.path.insert(0, '.'); sys.argv = ['check_capstone.py', 'lab_cleaner']; import check_capstone; check_capstone.main()"],
                          capture_output=True, text=True, env=env, encoding="utf-8")
    lines = proc.stdout.splitlines()
    checks = []
    for i, line in enumerate(lines):
        m = re.match(r"\[(PASS|FAIL)\] (.*)", line)
        if m:
            checks.append({"ok": m[1] == "PASS", "title": m[2], "detail": lines[i + 1].strip()})
    if len(checks) != 8:
        print("mask", mask, broken, "gave", len(checks), "checks;", proc.stderr[-300:])
        continue
    results[str(mask)] = {"broken": broken, "passed": sum(c["ok"] for c in checks), "checks": checks}
    print(mask, broken, results[str(mask)]["passed"], "of 8", flush=True)
name = "outcomes.json" if only is None else f"outcome_{only}.json"
json.dump({"switches": SWITCHES, "results": results}, open(name, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
