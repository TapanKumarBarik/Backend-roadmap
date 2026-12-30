# Optimisation: compare updates on one objective

Implement `run_optimizer(start, learning_rate, momentum, steps)` for `loss(w) = (w - 3)²`. At each step, compute gradient `2 * (w - 3)`, update velocity as `momentum * velocity + gradient`, and update weight as `w - learning_rate * velocity`. Start velocity at zero. Return the list of losses including the initial loss, so it has `steps + 1` values. Reject a negative number of steps.

Run `python check.py`. In the capstone, compare plain gradient descent (`momentum = 0`) and momentum on the same objective and budget. Explain convergence and instability rather than choosing the smallest final number alone.
