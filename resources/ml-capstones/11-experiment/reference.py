def decide(report):
    checks = [
        report["srm_ok"] and report["invariants_ok"],
        report["lower_effect"] >= report["minimum_effect"],
        report["guardrails_ok"],
        report["segments_ok"],
        report["expected_loss"] <= report["maximum_loss"],
        report["owner_signed"],
    ]
    for gate, passed in enumerate(checks, 1):
        if not passed:
            return False, gate
    return True, 6
