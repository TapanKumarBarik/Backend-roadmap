from collections import defaultdict


def audit(rows, limits):
    groups = defaultdict(list)
    for row in rows:
        groups[row["group"]].append(row)
    if len(groups) != 2:
        raise ValueError("The audit requires exactly two groups")
    rates = []
    for cohort in groups.values():
        positives = [r for r in cohort if r["label"] == 1]
        negatives = [r for r in cohort if r["label"] == 0]
        if not positives or not negatives:
            raise ValueError("Each group needs positive and negative outcomes")
        tpr = sum(r["prediction"] for r in positives) / len(positives)
        fpr = sum(r["prediction"] for r in negatives) / len(negatives)
        calibration = abs(sum(r["score"] for r in cohort) / len(cohort)
                          - sum(r["label"] for r in cohort) / len(cohort))
        rates.append((tpr, fpr, calibration))
    rejected = [row for row in rows if row["prediction"] == 0]
    if not rejected:
        raise ValueError("Recourse share is undefined without rejected cases")
    report = {
        "tpr_gap": abs(rates[0][0] - rates[1][0]),
        "fpr_gap": abs(rates[0][1] - rates[1][1]),
        "calibration_gap": max(rates[0][2], rates[1][2]),
        "recourse_share": sum(r["recourse_feasible"] for r in rejected) / len(rejected),
    }
    passed = (report["tpr_gap"] <= limits["max_tpr_gap"]
              and report["fpr_gap"] <= limits["max_fpr_gap"]
              and report["calibration_gap"] <= limits["max_calibration_gap"]
              and report["recourse_share"] >= limits["min_recourse_share"])
    report["verdict"] = "go" if passed else "no-go"
    return report
