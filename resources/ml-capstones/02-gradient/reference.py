def step(weight, inputs, targets, learning_rate):
    if not inputs or len(inputs) != len(targets):
        raise ValueError("Dataset must be nonempty and aligned")
    if learning_rate <= 0:
        raise ValueError("Learning rate must be positive")
    loss = lambda w: sum((w * x - y) ** 2 for x, y in zip(inputs, targets)) / len(inputs)
    gradient = 2 * sum(x * (weight * x - y) for x, y in zip(inputs, targets)) / len(inputs)
    updated = weight - learning_rate * gradient
    return updated, loss(weight), loss(updated)
