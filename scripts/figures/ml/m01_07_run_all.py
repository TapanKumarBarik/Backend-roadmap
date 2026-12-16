"""Runs the lab pipeline for every subset of its six switches (64 runs), each through the capstone's own checker, and keeps what the checker said.

    python m01_07_run_all.py WORKDIR     # WORKDIR holds churn_data.py, check_capstone.py, churn_train.csv and m01_07_lab_pipeline.py; writes WORKDIR/outcomes.json
"""
import json
import os
import re
import shutil
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

work = Path(sys.argv[1]).resolve()
SWITCHES = ["ticket", "dedup", "random", "forest", "nocal", "half"]
FILES = ["churn_data.py", "check_capstone.py", "churn_train.csv", "m01_07_lab_pipeline.py"]


def one(mask):
    folder = work / f"run_{mask}"
    folder.mkdir(exist_ok=True)
    for name in FILES:
        shutil.copy(work / name, folder / name)
    env = dict(os.environ, LAB_MASK=str(mask), OMP_NUM_THREADS="1")
    subprocess.run([sys.executable, "-W", "ignore", "-I", "m01_07_lab_pipeline.py"], cwd=folder, env=env, check=True)
    out = subprocess.run([sys.executable, "-W", "ignore", "check_capstone.py", "m01_07_lab_pipeline"], cwd=folder, env=env, check=True, capture_output=True, text=True).stdout
    checks = []
    for m in re.finditer(r"\[(PASS|FAIL)\] (.*)\n        (.*)", out):
        checks.append({"ok": m[1] == "PASS", "title": m[2], "detail": m[3]})
    report = json.loads((folder / "report_m01_07_lab_pipeline.json").read_text(encoding="utf-8"))
    shutil.rmtree(folder)
    print("done", mask, sum(c["ok"] for c in checks), flush=True)
    return str(mask), {"checks": checks, "reported": report["cv_average_precision"]["mean"], "threshold": report["threshold"]}


with ThreadPoolExecutor(3) as pool:
    results = dict(pool.map(one, range(1 << len(SWITCHES))))
(work / "outcomes.json").write_text(json.dumps({"switches": SWITCHES, "results": results}, indent=1), encoding="utf-8")
