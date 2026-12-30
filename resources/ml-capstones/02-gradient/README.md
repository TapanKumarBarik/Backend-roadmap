# Gradient descent: one transparent update

Implement `step(weight, inputs, targets, learning_rate)` for a no-intercept model `prediction = weight * input`. Use mean squared error `sum((prediction - target)^2) / n`. Return `(new_weight, loss_before, loss_after)` after exactly one full-batch gradient step. Reject an empty dataset or mismatched lengths.

Run `python check.py`. In the capstone, compare multiple learning rates and check your analytic gradient numerically on an independent example.
