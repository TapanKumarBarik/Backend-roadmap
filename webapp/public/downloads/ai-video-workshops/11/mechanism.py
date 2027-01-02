"""Train a 1-D conditional-flow-matching regressor. Requires NumPy.

The source is N(0, 1), the target is N(2, 0.7**2), and the endpoints
are sampled independently. The regressor learns the conditional mean
velocity from noisy pairwise targets using least squares.
"""
import numpy as np

MU, SIGMA = 2.0, 0.7

def features(x, t):
    # Chebyshev polynomials in time, with affine dependence on position.
    basis = np.polynomial.chebyshev.chebvander(2 * t - 1, 5)
    return np.concatenate([basis, x[:, None] * basis], axis=1)

def reference_velocity(x, t):
    variance = (1 - t) ** 2 + (t * SIGMA) ** 2
    covariance = t * SIGMA ** 2 - (1 - t)
    return MU + covariance / variance * (x - t * MU)

def train(rng, n=100_000):
    z = rng.normal(size=n)
    y = rng.normal(MU, SIGMA, size=n)
    t = rng.uniform(size=n)
    x = (1 - t) * z + t * y
    target = y - z
    weights, *_ = np.linalg.lstsq(features(x, t), target, rcond=None)
    return weights

def sample(weights, z, steps):
    x = z.copy()
    for k in range(steps):
        t = np.full_like(x, k / steps)
        x += features(x, t) @ weights / steps
    return x

if __name__ == "__main__":
    rng = np.random.default_rng(42)
    weights = train(rng)
    x = rng.normal(size=20_000)
    t = rng.uniform(size=x.size)
    predicted = features(x, t) @ weights
    print("Reference field RMSE:", round(float(np.mean(
        (predicted - reference_velocity(x, t)) ** 2) ** 0.5), 4))
    for steps in (1, 4, 16, 64):
        samples = sample(weights, x, steps)
        print(f"{steps:2} steps: mean={samples.mean():.3f}, std={samples.std():.3f}")
    print(f"Target distribution: mean={MU}, std={SIGMA}")
