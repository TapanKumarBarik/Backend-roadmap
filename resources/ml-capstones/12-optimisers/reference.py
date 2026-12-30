def run_optimizer(start, learning_rate, momentum, steps):
    if steps < 0:
        raise ValueError("Steps must not be negative")
    weight = start
    velocity = 0.0
    losses = [(weight - 3) ** 2]
    for _ in range(steps):
        gradient = 2 * (weight - 3)
        velocity = momentum * velocity + gradient
        weight -= learning_rate * velocity
        losses.append((weight - 3) ** 2)
    return losses
