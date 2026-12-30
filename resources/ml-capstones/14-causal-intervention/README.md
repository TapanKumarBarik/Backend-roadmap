# Causal intervention: difference in differences

Implement `difference_in_differences(rows)`. Each row has `group` (`"treated"` or `"control"`), `period` (`"pre"` or `"post"`), and numeric `outcome`. Return `(estimate, cell_means)`, where `cell_means` maps `(group, period)` tuples to their mean. The estimate is `(treated_post - treated_pre) - (control_post - control_pre)`. Reject a missing cell. This calculation does not establish causality by itself: the capstone must defend the parallel-trends assumption and check for confounding and spillovers.

Run `python check.py`. Use the longer intervention assignment to write assumptions, a sensitivity analysis, and the launch recommendation.
