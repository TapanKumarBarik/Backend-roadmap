# Bandits: an auditable policy comparison

Implement `evaluate(logs, target_policy)`. Each logged decision has `context`, `action`, `propensity`, `reward`, and `logging_probabilities`, a map of the probabilities actually used by the logger. `target_policy` maps each context to its proposed action. Return `(ips, overlap)` where `ips` is the inverse-propensity-weighted mean reward and `overlap` is the fraction of rows whose target action had positive probability under the logger. If any target action lacks logging support, return `None` for `ips`. Reject an invalid recorded propensity. Keep the propensity recorded at decision time even when a reward arrives late or the impression expires.

Run `python check.py`. In the capstone, compare the estimate with simulator ground truth and include uncertainty and a rollout decision.
