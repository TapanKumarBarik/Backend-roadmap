# Model Cards and Documentation

<!-- hero: hld -->
**Track 13: Explainability & Fairness · Lesson 7 of 8** · Prerequisites: [Measuring and Reducing Bias](../05-measuring-and-reducing-bias/README.md)

> [!sixty]
> 1. **A Model Card is a standardized safety & performance spec sheet (Mitchell et al., 2019).** Just as Datasheets for Datasets document training data provenance, Model Cards document *intended use, out-of-scope uses, disaggregated metrics, and ethical trade-offs*.
> 2. **Aggregate metrics hide failure modes; Model Cards mandate disaggregated evaluation.** Every card must report performance and error rates sliced by relevant demographic, geographic, and intersectional cohorts.
> 3. **Out-of-scope uses prevent silent misuse.** Explicitly stating where the model must *not* be used (e.g., pediatric patients, non-US credit applicants) stops downstream teams from repurposing an endpoint blindly.
> 4. **Machine-readable cards turn documentation into CI/CD gates.** Storing Model Cards as structured JSON/YAML alongside model artifacts lets release pipelines block deployment if worst-slice TPR or calibration ECE regresses.
> 5. **Regulatory alignment (EU AI Act, NIST AI RMF, SR 11-7).** Living Model Cards linked to retraining runs satisfy auditability, human-oversight, and model-risk-management requirements.

## Roadmap

An ML team ships a clinical risk classifier trained on adult inpatient records from three urban hospitals. Six months later, an outpatient clinic integrates the API for pediatric triage—where vital-sign baselines and disease prevalence are completely different—triggering dangerous under-triaging. Nobody noticed because the model's documentation consisted of a Slack message saying *"v2 is live, AUC 0.91!"*

After this lecture you will be able to:
- Structure a production Model Card covering all nine canonical sections (details, intended use, factors, metrics, evaluation data, training data, quantitative analyses, ethical considerations, caveats).
- Pair Model Cards with Datasheets for Datasets to trace end-to-end data-to-deployment lineage.
- Automate Model Card generation and release-gate validation in CI/CD using structured schemas.
- Implement a pure-Python Model Card builder and automated slice-threshold release gate.

> [!key]
> A Model Card is not static prose written once at launch; it is a **versioned, machine-verifiable engineering contract** tying every model artifact to its intended scope, disaggregated evaluation slices, and known failure boundaries.

<!-- play: ml-fairness-tradeoff-lab -->

---

## Why This Matters

As ML systems move from single-team experiments to shared internal platforms and regulated products, undocumented models become operational liabilities:

1. **Preventing Scope Creep & Silent Misuse:** When a model is published to an internal feature store or model registry, other teams will call it on new populations unless **intended use** and **out-of-scope uses** are documented and enforced.
2. **Regulatory & Model Risk Management (MRM):** Banking (Fed SR 11-7), healthcare (FDA SaMD), and the EU AI Act require traceable documentation of training data representativeness, subgroup performance, bias mitigation choices, and monitoring thresholds.
3. **Faster Incident Triage:** When a model drifts in production, a Model Card that records the exact training window, feature schema version, calibration baseline, and worst-performing slices cuts root-cause investigation from days to minutes.

---

## 1. Architectural & Mathematical Foundations

### Anatomy of a Production Model Card

```mermaid
flowchart TD
    Data["Training & Eval Data\n(Datasheet for Datasets)"] --> Card["Versioned Model Card\n(JSON/YAML + Markdown)"]
    Model["Trained Artifact\n(SHA, Hyperparams, Commit)"] --> Card
    Slices["Disaggregated Audit\n(AUC, TPR, FPR, ECE per Slice)"] --> Card
    Card --> Gate{"CI/CD Release Gate"}
    Gate -->|"All Slices >= Thresholds"| Prod["Deploy + Monitor Drift"]
    Gate -->|"Slice Regression / Missing Docs"| Block["Block Release & Alert"]
```

> [!model]
> Think of a **Model Card** like the **nutritional label and drug-interaction insert** on a prescription medication: it tells you *who* it was tested on, *what* dosage/threshold was validated, *which* populations have side-effect risks, and *when* you must not prescribe it.

### The Nine Canonical Model Card Sections (Mitchell et al., 2019)

1. **Model Details:** Owner, version, model family, license, commit/artifact hash, training date.
2. **Intended Use:** Primary task, target users, and **explicit out-of-scope uses**.
3. **Factors:** Demographic, environmental, hardware, or temporal factors expected to affect performance.
4. **Metrics:** Chosen performance and fairness metrics (e.g., ROC-AUC, ECE, Equal Opportunity TPR gap) with justification for why they match domain harms.
5. **Evaluation Data:** Source, time window, sampling method, and preprocessing of the held-out audit set.
6. **Training Data:** Summary of training distribution, known gaps, and link to its **Datasheet for Datasets**.
7. **Quantitative Analyses:** Unitary and **intersectional** disaggregated results with confidence intervals.
8. **Ethical Considerations:** Sensitive data usage, proxy risks, human-in-the-loop requirements, and mitigation trade-offs.
9. **Caveats & Recommendations:** Known failure modes, drift triggers, and retraining cadence.

### Hand-Worked Numeric Example: Release-Gate Policy Check

Suppose a production lending model card defines the following automated release policy:
- Overall $\text{ROC-AUC} \ge 0.82$
- Every slice with $n_g \ge 100$ must have $\text{TPR}_g \ge 0.72$
- Inter-group $|\text{TPR}_0 - \text{TPR}_1| \le 0.05$
- Calibration $\text{ECE}_g \le 0.04$ for every group

Candidate `v2.4` reports:
- Overall $\text{AUC} = 0.86$ (PASS)
- Group A ($n=1,200$): $\text{TPR}_A = 0.81$, $\text{ECE}_A = 0.021$ (PASS)
- Group B ($n=420$): $\text{TPR}_B = 0.74$, $\text{ECE}_B = 0.035$ (PASS individually, **but** $|\text{TPR}_A - \text{TPR}_B| = 0.07 > 0.05$ -> **FAIL**)
- Group C ($n=45$, small slice): $\text{TPR}_C = 0.68$ (below $n_g \ge 100$ hard gate -> flag for **data collection / bootstrap CI review** rather than silent pass).

The CI/CD gate blocks `v2.4` automatically and attaches the exact slice failure to the pull request.

> [!pitfall]
> **Treating Model Cards as static wiki pages written once at launch.** A Model Card that lives in a disconnected Google Doc immediately goes stale on the first retrain. Generate the quantitative sections automatically from your evaluation pipeline and store the card in Git/MLflow alongside the model binary.

### Comparison Table: Governance Artifacts

| Artifact | Primary Focus | Key Owner | When Updated |
| :--- | :--- | :--- | :--- |
| **Datasheet for Datasets** | Data collection, consent, labeling, skew, PII | Data Engineering / Domain | Whenever dataset schema or source changes |
| **Model Card** | Model scope, disaggregated metrics, fairness, limits | ML Engineering / MRM | Every model version / retrain |
| **FactSheet / System Card** | End-to-end multi-model system, APIs, UX guardrails | Product + Platform | Every major system release |

---

## 2. Production Implementation & Try It Live

In production, represent the Model Card as a **typed JSON/YAML schema** validated in CI, and render a human-readable Markdown report from that exact JSON so numbers never drift between the artifact and the docs.

### Try It Live (Browser Python)

This pure-Python script defines a structured **Model Card generator** and an automated **CI/CD release gate** that validates overall AUC, minimum slice TPR, maximum TPR gap, and calibration ECE, then renders a Markdown summary.

```python
import json

def build_model_card(model_name, version, intended_use, out_of_scope, slice_metrics):
    return {
        "model_details": {"name": model_name, "version": version, "owner": "ml-risk-platform"},
        "intended_use": {"primary": intended_use, "out_of_scope": out_of_scope},
        "quantitative_analyses": slice_metrics,
    }

def evaluate_release_gate(card, policy):
    failures = []
    warnings = []
    slices = card["quantitative_analyses"]
    if slices["overall"]["auc"] < policy["min_overall_auc"]:
        failures.append(f"Overall AUC {slices['overall']['auc']:.3f} < {policy['min_overall_auc']:.3f}")

    eligible_tprs = {}
    for name, m in slices["groups"].items():
        if m["ece"] > policy["max_group_ece"]:
            failures.append(f"Slice '{name}' ECE {m['ece']:.3f} > {policy['max_group_ece']:.3f}")
        if m["n"] < policy["min_slice_n"]:
            warnings.append(f"Slice '{name}' has n={m['n']} < {policy['min_slice_n']} (low power; inspect CI)")
        else:
            eligible_tprs[name] = m["tpr"]
            if m["tpr"] < policy["min_group_tpr"]:
                failures.append(f"Slice '{name}' TPR {m['tpr']:.3f} < {policy['min_group_tpr']:.3f}")

    if len(eligible_tprs) >= 2:
        tpr_gap = max(eligible_tprs.values()) - min(eligible_tprs.values())
        if tpr_gap > policy["max_tpr_gap"]:
            failures.append(f"Max TPR gap {tpr_gap:.3f} > {policy['max_tpr_gap']:.3f}")

    return {"passed": len(failures) == 0, "failures": failures, "warnings": warnings}

card = build_model_card(
    model_name="credit-underwriting-gbdt",
    version="2.4.0",
    intended_use="Pre-qualification scoring for US adult consumer installment loans",
    out_of_scope=["Commercial/business loans", "Non-US jurisdictions", "Automated rejection without adverse-action codes"],
    slice_metrics={
        "overall": {"auc": 0.86, "n": 1665},
        "groups": {
            "group_a": {"n": 1200, "tpr": 0.81, "fpr": 0.08, "ece": 0.021},
            "group_b": {"n": 420,  "tpr": 0.74, "fpr": 0.11, "ece": 0.035},
            "group_c": {"n": 45,   "tpr": 0.68, "fpr": 0.14, "ece": 0.038},
        },
    },
)

policy = {"min_overall_auc": 0.82, "min_group_tpr": 0.72, "max_tpr_gap": 0.05, "max_group_ece": 0.04, "min_slice_n": 100}
result = evaluate_release_gate(card, policy)
print("Release Gate Result:", json.dumps(result, indent=2))
```

---

## 3. Common Pitfalls & Case Study

### Common Pitfalls

1. **Vague "Out-of-Scope" Sections:** Writing *"not for harmful use"* is useless. Name concrete populations, geographies, and decision types that are unsupported.
2. **Omitting Small-Sample Warnings:** Reporting `TPR = 0.50` on a slice of $n=6$ without sample count $n$ or confidence intervals causes panic or hides real issues.
3. **Zero Versioning:** Always bind the Model Card to an immutable model artifact hash, training data snapshot ID, and Git commit SHA.

### Case Study: Turning Model Cards into Automated Deployment Gates

A healthcare analytics company struggled with inconsistent documentation across 14 clinical risk models. They introduced a standard `model_card.json` schema generated automatically at the end of every training DAG. Any pull request promoting a model to `production` ran a lightweight gate checking: (1) all required narrative fields (`intended_use`, `out_of_scope`, `caveats`) were non-empty, (2) disaggregated metrics were present for age, sex, and site slices, and (3) no slice regressed beyond $\Delta \text{TPR} > 0.04$. Audit preparation time for hospital partners dropped from 3 weeks to 15 minutes.

---

> [!cheatsheet] Model Cards & Documentation — Master Cheat Sheet
> ### 1. Nine Canonical Sections
> - Details · Intended & Out-of-Scope Use · Factors · Metrics · Evaluation Data · Training Data · Quantitative Analyses (sliced) · Ethical Considerations · Caveats
>
> ### 2. Model Card CI/CD Checklist
> - [ ] Store machine-readable `model_card.json` alongside model artifact & commit SHA
> - [ ] Document explicit out-of-scope uses and link to the training Datasheet
> - [ ] Report disaggregated metrics with sample counts $n_g$ and confidence intervals
> - [ ] Enforce automated slice-fairness and calibration gates in CI/CD before promotion

---

## Interview questions

> [!interview]
> **What is a Model Card, and how does it differ from a Datasheet for Datasets?**  
> A Model Card (Mitchell et al.) documents a trained model's intended use, out-of-scope uses, disaggregated performance/fairness metrics across slices, and ethical caveats. A Datasheet for Datasets (Gebru et al.) documents the upstream dataset's collection process, consent, labeling protocol, and known biases. Together they provide end-to-end ML lineage.

> [!interview]
> **Why should Model Cards be machine-readable and generated in CI/CD rather than written manually in a wiki?**  
> Manual wiki docs quickly go out of sync with retrained models. Generating a structured JSON/YAML Model Card from the evaluation pipeline guarantees numbers match the exact artifact hash and enables automated release gates that block deployment on slice regressions.

> [!interview]
> **What is the most important purpose of the "Out-of-Scope Uses" section?**  
> It prevents silent misuse when other teams discover a model in a registry and apply it to populations, geographies, or high-stakes decisions (e.g., pediatric triage or automated firing) for which it was never validated.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Model Cards & Documentation Quiz](/practice/quiz/ml-xai-model-cards-documentation/).

<details>
<summary><strong>1. Who introduced the Model Card framework, and what core problem does it solve?</strong></summary>

Mitchell et al. (2019); it standardizes transparent reporting of a model's intended scope, disaggregated subgroup performance, and limitations so stakeholders do not rely on misleading aggregate metrics.
</details>

<details>
<summary><strong>2. Why must Quantitative Analyses in a Model Card be disaggregated by factors and intersections?</strong></summary>

Aggregate metrics like overall AUC can look strong while masking severe accuracy or fairness failures on specific demographic, geographic, or intersectional subgroups.
</details>

<details>
<summary><strong>3. What should happen when an evaluation slice has very small sample size (e.g., n = 25)?</strong></summary>

Report the exact sample count $n_g$ and wide confidence intervals, and flag it for targeted data collection or bootstrap review rather than treating noisy point estimates as conclusive.
</details>

<details>
<summary><strong>4. True or False: A Model Card replaces the need for Datasheets for Datasets.</strong></summary>

False. Datasheets document upstream data provenance, collection, and labeling, while Model Cards document the trained model's behavior and evaluation.
</details>

<details>
<summary><strong>5. How do automated release gates use Model Cards in MLOps?</strong></summary>

CI/CD pipelines parse the structured Model Card JSON and block model promotion if overall AUC, worst-slice TPR, group TPR gap, or calibration ECE violate policy thresholds.
</details>

<details>
<summary><strong>6. What identifiers should bind a Model Card to its production deployment?</strong></summary>

The model version, immutable artifact hash/SHA, Git commit SHA, and training/evaluation dataset snapshot IDs.
</details>

## Summary

- **Standardized Transparency:** Model Cards document intended use, out-of-scope uses, metrics, data provenance, disaggregated slice results, and caveats.
- **Disaggregated by Design:** Reporting per-group and intersectional metrics prevents aggregate AUC from hiding subgroup failures.
- **Executable Governance:** Machine-readable JSON/YAML cards integrate directly into CI/CD release gates and regulatory audits.
- **Up Next:** [Capstone: Audit a Model for Explainability and Fairness](../07-capstone-audit-a-model-for-explainability-and-fairness/README.md) puts every tool from Track 13 together in a full end-to-end audit.

---

Previous: [Measuring and Reducing Bias](../05-measuring-and-reducing-bias/README.md) · Next: [Capstone: Audit a Model for Explainability and Fairness](../07-capstone-audit-a-model-for-explainability-and-fairness/README.md) · Track overview: [Track: Explainability and Fairness](../README.md)
