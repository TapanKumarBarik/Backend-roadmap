# Experiment: ordered launch gates

Implement `decide(report)` to return `(passed, gate_number)`. Check the six gates in order: 1 randomization integrity (`srm_ok` and `invariants_ok`); 2 primary metric (`lower_effect` at least `minimum_effect`); 3 all guardrails (`guardrails_ok`); 4 segment review (`segments_ok`); 5 Bayesian expected loss (`expected_loss` no greater than `maximum_loss`); 6 a signed decision (`owner_signed`). Stop at the first failing gate. If all pass, return `(True, 6)`.

Run `python check.py`. The capstone memo must also report effect size, uncertainty, data quality, practical value and the owner who authorized the decision. A gate table alone is insufficient for a real launch.
