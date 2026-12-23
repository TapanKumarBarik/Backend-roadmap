# Neural networks 00.09 (Capstone, an MLP from scratch): the AdamW update, the backward pass of layer normalisation, and the initial scale of the weights.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/nn-00-09-capstone.py
LECTURE = 'neural-networks/00-perceptrons-mlps-and-backpropagation/09-capstone-mlp-from-scratch-in-numpy/README.md'

PROBLEMS = [
P(
    slug='nn00-09-adamw-step', title='AdamW Update Rule with Decoupled Weight Decay', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write the AdamW optimiser for a list of parameters: bias-corrected first and second moments, an epsilon outside the root, and weight decay applied to the weight itself.',
    related=[
        {'slug': 'linear-regression-gradient-descent', 'why': 'Plain gradient descent, the update that AdamW rescales.'},
        {'slug': 'nn00-06-gradient-checker', 'why': 'Checking the gradients that the optimiser then consumes.'},
    ],
    statement=r'''Write the class `AdamW` for parameters kept in a plain list of floats. It must give the same numbers as `torch.optim.AdamW`.

- `AdamW(lr=0.001, betas=(0.9, 0.999), eps=1e-8, weight_decay=0.01)` stores the settings. `lr` and `eps` must be greater than 0, each beta must be at least 0 and below 1, and `weight_decay` must not be negative; otherwise raise `ValueError`. The attribute `t` counts the steps taken and starts at 0.
- `step(params, grads)` changes the list `params` **in place** and returns `None`. `grads` holds one gradient per parameter; a different length raises `ValueError`. The length of `params` must stay the same on every call (the first call fixes it); a different length later raises `ValueError`. A call that raises changes nothing, and does not count as a step.
- One step, for step number `t` (1 for the first step), applies to each parameter `p` with gradient `g`, in this order:
  1. weight decay on the weight itself: `p = p * (1 - lr * weight_decay)`
  2. `m = beta1 * m + (1 - beta1) * g` and `v = beta2 * v + (1 - beta2) * g * g`, where `m` and `v` start at 0 for every parameter and are kept between calls
  3. bias correction: `m_hat = m / (1 - beta1 ** t)` and `v_hat = v / (1 - beta2 ** t)`
  4. `p = p - lr * m_hat / (sqrt(v_hat) + eps)`

The decay is not part of the gradient: a weight with a huge gradient is decayed by exactly as much as one with a gradient of zero.

**Example**

```python
opt = AdamW()
params = [1.0]
opt.step(params, [1.0])
params          # [0.99899000001]
```''',
    starter=r'''import math


class AdamW:
    def __init__(self, lr=0.001, betas=(0.9, 0.999), eps=1e-8, weight_decay=0.01):
        ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

def close(a, b, tol=1e-12):
    return len(a) == len(b) and all(abs(x - y) <= tol for x, y in zip(a, b))

def steps(params, grad_list, **settings):
    opt = AdamW(**settings)
    p = list(params)
    history = []
    for g in grad_list:
        opt.step(p, list(g))
        history.append(list(p))
    return opt, p, history

# the numbers of torch.optim.AdamW(lr=0.1, betas=(0.9, 0.99), eps=1e-8, weight_decay=0.1), three steps
mix = steps([1.0, -2.0, 0.5], [[0.5, -1.0, 0.0], [0.2, 0.3, -0.4], [-0.1, 0.0, 0.6]], lr=0.1, betas=(0.9, 0.99), eps=1e-8, weight_decay=0.1)[2]
assert close(mix[0], [0.890000002, -1.880000001, 0.495])
assert close(mix[1], [0.7910948524084916, -1.8183340657021498, 0.5642959762219258])
assert close(mix[2], [0.7263610329882612, -1.7669398344035374, 0.5374550119651375])
assert close(steps([1.0], [[1.0]])[1], [0.99899000001])
assert close(steps([1.0], [[1.0]] * 3)[1], [0.9969700303298988])
assert close(steps([2.0], [[0.0]], lr=0.5, weight_decay=0.2)[1], [1.8])
assert close(steps([3.0, -3.0], [[4.0, -4.0]] * 2, lr=0.01, betas=(0.0, 0.0), weight_decay=0.0)[1], [2.9800000000500004, -2.9800000000500004])
assert close(steps([1.0, 1.0], [[100.0, 0.001]] * 5, lr=0.01, weight_decay=0.0)[1], [0.9500000000050001, 0.9500004999950002])
decayed = steps([1.0, 1.0], [[0.0, 1000.0]], lr=0.1, weight_decay=0.1)[1]
assert decayed[0] == 0.99 and abs(decayed[1] - 0.89) < 1e-9
opt = AdamW()
params = [1.0, 2.0]
result = opt.step(params, [0.1, 0.2])
assert result is None and opt.t == 1
same = params
opt.step(params, [0.1, 0.2])
assert params is same and opt.t == 2
assert AdamW().t == 0
settings = AdamW(lr=0.5, betas=(0.8, 0.9), eps=1e-6, weight_decay=0.3)
assert (settings.lr, settings.eps, settings.weight_decay) == (0.5, 1e-6, 0.3)
assert raises(ValueError, AdamW, 0)
assert raises(ValueError, AdamW, -0.1)
assert raises(ValueError, AdamW, 0.001, (1.0, 0.999))
assert raises(ValueError, AdamW, 0.001, (0.9, 1.0))
assert raises(ValueError, AdamW, 0.001, (-0.1, 0.999))
assert raises(ValueError, AdamW, 0.001, (0.9, -0.5))
assert raises(ValueError, AdamW, 0.001, (0.9, 0.999), 0.0)
assert raises(ValueError, AdamW, 0.001, (0.9, 0.999), -1e-8)
assert raises(ValueError, AdamW, 0.001, (0.9, 0.999), 1e-8, -0.01)
assert AdamW(weight_decay=0.0).weight_decay == 0.0 and AdamW(betas=(0.0, 0.0)).beta1 == 0.0
bad = AdamW()
assert raises(ValueError, bad.step, [1.0, 2.0], [1.0])
assert bad.t == 0
bad.step([1.0, 2.0], [0.5, 0.5])
assert raises(ValueError, bad.step, [1.0, 2.0, 3.0], [0.5, 0.5, 0.5])
assert bad.t == 1
untouched = [1.0, 2.0, 3.0]
raises(ValueError, bad.step, untouched, [0.5, 0.5, 0.5])
assert untouched == [1.0, 2.0, 3.0]
assert close(steps([1.0], [[1.0]] * 2, lr=0.1, betas=(0.9, 0.99), weight_decay=0.0)[1], steps([1.0], [[1.0], [1.0]], lr=0.1, betas=(0.9, 0.99), weight_decay=0.0)[1])
''',
    solution=r'''import math


class AdamW:
    def __init__(self, lr=0.001, betas=(0.9, 0.999), eps=1e-8, weight_decay=0.01):
        if not lr > 0:
            raise ValueError("lr must be positive")
        beta1, beta2 = betas
        if not (0 <= beta1 < 1 and 0 <= beta2 < 1):
            raise ValueError("each beta must be at least 0 and below 1")
        if not eps > 0:
            raise ValueError("eps must be positive")
        if weight_decay < 0:
            raise ValueError("weight_decay must not be negative")
        self.lr, self.beta1, self.beta2 = lr, beta1, beta2
        self.eps, self.weight_decay = eps, weight_decay
        self.t = 0
        self.m = None
        self.v = None

    def step(self, params, grads):
        if len(params) != len(grads):
            raise ValueError("one gradient for each parameter")
        if self.m is None:
            self.m = [0.0] * len(params)
            self.v = [0.0] * len(params)
        elif len(params) != len(self.m):
            raise ValueError("the number of parameters changed")
        self.t += 1
        c1 = 1 - self.beta1 ** self.t
        c2 = 1 - self.beta2 ** self.t
        for i, g in enumerate(grads):
            params[i] *= 1 - self.lr * self.weight_decay
            self.m[i] = self.beta1 * self.m[i] + (1 - self.beta1) * g
            self.v[i] = self.beta2 * self.v[i] + (1 - self.beta2) * g * g
            m_hat = self.m[i] / c1
            v_hat = self.v[i] / c2
            params[i] -= self.lr * m_hat / (math.sqrt(v_hat) + self.eps)
''',
    explanation=r'''Adam keeps two running averages per parameter: `m`, the mean of the gradients, and `v`, the mean of their squares. Both start at zero, so early on they are too small; dividing by `1 - beta ** t` undoes that, and is why the first step moves every weight by almost exactly `lr` whatever the size of its gradient (`m_hat / sqrt(v_hat)` is then the sign of `g`). The update divides by `sqrt(v_hat) + eps`, so `eps` guards the division and must be added after the root.

The difference between Adam and AdamW is one line: AdamW shrinks the weight directly, `p *= 1 - lr * weight_decay`, before the Adam step. Adding `weight_decay * p` to the gradient instead (L2 regularisation) sends the decay through the division by `sqrt(v_hat)`, so a weight with large gradients would be decayed less than one with small gradients. The checks also pin down the bookkeeping: `step` validates before it changes anything, so a rejected call neither counts as a step nor moves a weight.''',
    hints=[
        r'''Keep `m`, `v` and the step counter `t` on the object. Create the two lists of zeros on the first call, when the number of parameters is known.''',
        r'''Compute `1 - beta1 ** t` and `1 - beta2 ** t` once per step, after `t` has been increased. Divide `m` and `v` by them before using them.''',
        r'''Do all the checks first (lengths, then the length of the first call), and only then add 1 to `t` and touch the lists.''',
    ],
),
P(
    slug='nn00-09-layernorm-backward', title='Layer Normalisation Backward Pass for One Row', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Write layer normalisation of one feature vector and its backward pass: the gradient with respect to the input, the scale and the shift, without building any Jacobian.',
    related=[
        {'slug': 'nn00-06-dense-layer-backward', 'why': 'The matrix layer whose input gradient this layer passes on.'},
        {'slug': 'nn00-08-gradient-check', 'why': 'The finite-difference check that tests a backward pass like this one.'},
    ],
    statement=r'''Write two functions for one row `x` of `D` numbers.

`layer_norm(x, gamma, beta, eps=1e-5)` returns the list `y` with `y[j] = gamma[j] * xhat[j] + beta[j]`, where `xhat[j] = (x[j] - mean) / sqrt(var + eps)`, `mean` is the mean of `x` and `var` is its variance (the mean of the squared differences, dividing by `D`, not `D - 1`).

`layer_norm_backward(x, gamma, dy, eps=1e-5)` takes `dy[j]`, the gradient of a loss with respect to `y[j]`, and returns the tuple `(dx, dgamma, dbeta)` of lists:

- `dbeta[j] = dy[j]`
- `dgamma[j] = dy[j] * xhat[j]`
- with `delta[j] = gamma[j] * dy[j]` and `s = sqrt(var + eps)`: `dx[j] = (D * delta[j] - sum(delta) - xhat[j] * sum(delta[k] * xhat[k])) / (D * s)`

An empty row, lists of different lengths, or an `eps` that is not greater than 0 raise `ValueError`.

**Example**

```python
x, gamma, beta = [1.0, 2.0, 3.0, 4.0], [1.0] * 4, [0.0] * 4
y = layer_norm(x, gamma, beta)          # about [-1.3416, -0.4472, 0.4472, 1.3416]
dx, dgamma, dbeta = layer_norm_backward(x, gamma, [1.0, 0.0, 0.0, 0.0])
sum(dx)                                  # about 0: a shift of the whole row changes nothing
```''',
    starter=r'''import math


def layer_norm(x, gamma, beta, eps=1e-5):
    ...


def layer_norm_backward(x, gamma, dy, eps=1e-5):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

def close(a, b, tol=1e-9):
    return len(a) == len(b) and all(abs(x - y) <= tol * max(1.0, abs(y)) for x, y in zip(a, b))

def all_three(x, gamma, beta, dy, eps=1e-5):
    dx, dgamma, dbeta = layer_norm_backward(x, gamma, dy, eps)
    return layer_norm(x, gamma, beta, eps), dx, dgamma, dbeta

# reference numbers from torch.nn.functional.layer_norm and its autograd
y, dx, dgamma, dbeta = all_three([1.0, 2.0, 3.0, 4.0], [1.0, 0.5, 2.0, -1.0], [0.0, 0.1, -0.1, 0.2], [0.3, -0.2, 0.5, 0.1])
assert close(y, [-1.34163541997, -0.123605903328, 0.794423613313, -1.14163541997])
assert close(dx, [0.0089443434631, -0.339880937282, 0.652929201942, -0.321992608123])
assert close(dgamma, [-0.402490625991, 0.0894423613313, 0.223605903328, 0.134163541997])
assert close(dbeta, [0.3, -0.2, 0.5, 0.1])
y, dx, dgamma, dbeta = all_three([-2.0, 0.0, 2.0], [1.0, 1.0, 1.0], [0.0, 0.0, 0.0], [1.0, 0.0, 0.0])
assert close(y, [-1.224742575, 0.0, 1.224742575]) and close(dx, [0.102063029442, -0.2041237625, 0.102060733058])
assert close(dgamma, [-1.224742575, 0.0, 0.0]) and dbeta == [1.0, 0.0, 0.0]
y, dx, dgamma, dbeta = all_three([3.0, -1.0], [2.0, 3.0], [0.0, 0.0], [1.0, 1.0])
assert close(y, [1.9999975, -2.99999625001]) and close(dx, [-6.24997656296e-07, 6.24997656296e-07], 1e-6)
assert close(dgamma, [0.999998750002, -0.999998750002])
y, dx, dgamma, dbeta = all_three([5.0, 5.0, 5.0], [1.0, 2.0, 3.0], [0.5, 0.5, 0.5], [1.0, -1.0, 2.0])
assert y == [0.5, 0.5, 0.5] and close(dx, [-210.818510678, -1159.50180873, 1370.32031941]) and dgamma == [0.0, 0.0, 0.0]
y, dx, _, _ = all_three([1000.0, 1001.0, 1003.0], [1.0, 1.0, 1.0], [0.0, 0.0, 0.0], [0.1, 0.2, -0.3])
assert close(y, [-1.06904153145, -0.267260382863, 1.33630191431], 1e-7) and close(dx, [-0.0801770840039, 0.120267430002, -0.040090345998], 1e-6)
y, dx, dgamma, dbeta = all_three([0.5, -1.5, 2.5, 3.5, 0.0], [1.0, 2.0, 0.5, 1.5, -1.0], [0.1, 0.2, 0.3, 0.4, 0.5], [1.0, -1.0, 0.5, 0.25, 2.0], 1e-3)
assert close(y, [-0.179464834218, -2.59464834218, 0.719197251327, 2.49598625664, 1.05892966844])
assert close(dx, [0.960836069898, -0.170293699589, -0.00402041724953, -0.206983826605, -0.579538126455])
assert close(dgamma, [-0.279464834218, 1.39732417109, 0.419197251327, 0.349331042773, -1.11785933687])
# the output has mean beta and, with gamma 1, spread 1 (up to eps)
z = layer_norm([2.0, 4.0, 6.0, 8.0, 10.0], [1.0] * 5, [0.0] * 5, eps=1e-12)
assert abs(sum(z)) < 1e-9 and abs(sum(v * v for v in z) / 5 - 1.0) < 1e-9
# a finite-difference check of dx, dgamma and dbeta on a loss L = sum(w * y)
x, gamma, beta, w = [0.3, -1.2, 2.2, 0.7, -0.4], [1.1, 0.9, -0.5, 2.0, 0.3], [0.0, 0.2, -0.1, 0.4, 0.0], [0.5, -1.0, 0.25, 2.0, -0.75]
dx, dgamma, dbeta = layer_norm_backward(x, gamma, w)
def loss(x, gamma, beta):
    return sum(a * b for a, b in zip(w, layer_norm(x, gamma, beta)))
def slope(which, j):
    args = [list(x), list(gamma), list(beta)]
    args[which][j] += 1e-6
    up = loss(*args)
    args[which][j] -= 2e-6
    return (up - loss(*args)) / 2e-6
assert all(abs(dx[j] - slope(0, j)) < 1e-7 for j in range(5))
assert all(abs(dgamma[j] - slope(1, j)) < 1e-7 for j in range(5))
assert all(abs(dbeta[j] - slope(2, j)) < 1e-7 for j in range(5))
assert abs(sum(dx)) < 1e-12
assert all(type(v) is float for v in dx + dgamma)
assert raises(ValueError, layer_norm, [], [], [])
assert raises(ValueError, layer_norm_backward, [], [], [])
assert raises(ValueError, layer_norm, [1.0, 2.0], [1.0], [0.0, 0.0])
assert raises(ValueError, layer_norm, [1.0, 2.0], [1.0, 1.0], [0.0])
assert raises(ValueError, layer_norm_backward, [1.0, 2.0], [1.0], [1.0, 1.0])
assert raises(ValueError, layer_norm_backward, [1.0, 2.0], [1.0, 1.0], [1.0])
assert raises(ValueError, layer_norm, [1.0, 2.0], [1.0, 1.0], [0.0, 0.0], 0.0)
assert raises(ValueError, layer_norm_backward, [1.0, 2.0], [1.0, 1.0], [1.0, 1.0], -1e-5)
assert raises(ValueError, layer_norm, [1.0, 2.0], [1.0, 1.0], [0.0, 0.0], 0.0) and layer_norm([1.0], [1.0], [0.25]) == [0.25]
''',
    solution=r'''import math


def _validate(x, others, eps):
    d = len(x)
    if d == 0 or any(len(o) != d for o in others):
        raise ValueError("the row and the other lists need the same, non-zero length")
    if not eps > 0:
        raise ValueError("eps must be positive")


def _normalise(x, eps):
    d = len(x)
    mean = sum(x) / d
    var = sum((v - mean) ** 2 for v in x) / d
    s = math.sqrt(var + eps)
    return [(v - mean) / s for v in x], s


def layer_norm(x, gamma, beta, eps=1e-5):
    _validate(x, (gamma, beta), eps)
    xhat, _ = _normalise(x, eps)
    return [g * h + b for g, h, b in zip(gamma, xhat, beta)]


def layer_norm_backward(x, gamma, dy, eps=1e-5):
    _validate(x, (gamma, dy), eps)
    d = len(x)
    xhat, s = _normalise(x, eps)
    delta = [g * u for g, u in zip(gamma, dy)]
    sum_delta = sum(delta)
    sum_delta_xhat = sum(a * h for a, h in zip(delta, xhat))
    dx = [(d * a - sum_delta - h * sum_delta_xhat) / (d * s) for a, h in zip(delta, xhat)]
    dgamma = [u * h for u, h in zip(dy, xhat)]
    dbeta = list(dy)
    return dx, dgamma, dbeta
''',
    explanation=r'''The forward pass is the mean, the variance, and the scaled difference. The backward pass is the chain rule through all three: `xhat` depends on `x[j]` directly, through the mean (every element moves it by `1/D`) and through the variance. Collecting the three paths gives `dx = (D * delta - sum(delta) - xhat * sum(delta * xhat)) / (D * s)`, which needs only two sums over the row, so no `D` by `D` matrix is ever built. The result adds up to zero, because adding a constant to the whole row changes nothing, and it is checked here against central differences.

`dgamma` and `dbeta` are the gradients of a per-feature scale and shift: `y[j]` is linear in them, so each gets `dy[j]` times the thing it multiplies (`xhat[j]` and 1). The validation lives in one helper, and `eps` is added inside the root, so a constant row (variance 0) gives `xhat = 0` instead of a division by zero.''',
    hints=[
        r'''Write one helper that returns `xhat` and `s = sqrt(var + eps)` so that the forward and the backward pass cannot disagree on the variance.''',
        r'''In the backward pass compute `delta = gamma * dy` first, then the two sums `sum(delta)` and `sum(delta * xhat)`, and only then each `dx[j]`.''',
        r'''Check the result with the fact that `sum(dx)` is 0, and with a central difference on one input.''',
    ],
),
P(
    slug='nn00-09-init-scale', title='Weight Initialisation: He, Xavier and Friends', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Compute the standard deviation that He, Xavier, LeCun, small and zero initialisation give a weight matrix, and draw the matrix from a given random generator.',
    related=[
        {'slug': 'mlp-forward-pass', 'why': 'The forward pass of the layers whose weights are initialised here.'},
        {'slug': 'nn00-03-layer-cost', 'why': 'Counting the parameters that this function fills in.'},
    ],
    statement=r'''A layer with `n_in` inputs and `n_out` outputs has a weight matrix of `n_in` rows and `n_out` columns. Write two functions.

`expected_std(n_in, n_out, kind)` returns the standard deviation of the weights, as a `float`:

| `kind` | standard deviation |
|---|---|
| `'he'` | `sqrt(2 / n_in)` |
| `'xavier'` | `sqrt(2 / (n_in + n_out))` |
| `'lecun'` | `sqrt(1 / n_in)` |
| `'small'` | `0.01` |
| `'zero'` | `0.0` |

`init_weights(n_in, n_out, kind, rng)` returns the matrix as a list of `n_in` rows of `n_out` floats. Every entry is `rng.gauss(0.0, std)` for the standard deviation of that kind, drawn row by row, left to right, so the same seed gives the same matrix. For `'zero'` every entry is `0.0` and `rng` is not used at all.

`n_in` and `n_out` must be integers of at least 1 (a `bool` is not accepted), and `kind` one of the five names above; otherwise raise `ValueError`.

**Example**

```python
import random
expected_std(64, 32, 'he')                                   # 0.1767766952966369
W = init_weights(3, 2, 'he', random.Random(0))
len(W), len(W[0])                                            # (3, 2)
```''',
    starter=r'''import math


def expected_std(n_in, n_out, kind):
    ...


def init_weights(n_in, n_out, kind, rng):
    ...''',
    tests=r'''import random
import math

def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

def stats(W):
    values = [v for row in W for v in row]
    mean = sum(values) / len(values)
    return mean, math.sqrt(sum((v - mean) ** 2 for v in values) / len(values))

assert abs(expected_std(64, 32, 'he') - 0.1767766952966369) < 1e-15
assert abs(expected_std(64, 32, 'xavier') - math.sqrt(2 / 96)) < 1e-15
assert abs(expected_std(64, 32, 'lecun') - 0.125) < 1e-15
assert expected_std(64, 32, 'small') == 0.01 and expected_std(64, 32, 'zero') == 0.0
assert abs(expected_std(10, 40, 'he') - math.sqrt(0.2)) < 1e-15 and abs(expected_std(10, 40, 'xavier') - math.sqrt(2 / 50)) < 1e-15
assert abs(expected_std(1, 1, 'he') - math.sqrt(2)) < 1e-15 and abs(expected_std(1, 1, 'lecun') - 1.0) < 1e-15
assert all(type(expected_std(8, 4, k)) is float for k in ('he', 'xavier', 'lecun', 'small', 'zero'))
W = init_weights(3, 2, 'he', random.Random(0))
assert len(W) == 3 and all(len(row) == 2 for row in W)
r = random.Random(7)
by_hand = [[r.gauss(0.0, math.sqrt(2 / 3)) for _ in range(5)] for _ in range(3)]
assert init_weights(3, 5, 'he', random.Random(7)) == by_hand
assert init_weights(4, 4, 'xavier', random.Random(1)) == init_weights(4, 4, 'xavier', random.Random(1))
assert init_weights(4, 4, 'xavier', random.Random(1)) != init_weights(4, 4, 'xavier', random.Random(2))
assert init_weights(2, 3, 'zero', random.Random(0)) == [[0.0, 0.0, 0.0], [0.0, 0.0, 0.0]]
spent = random.Random(5)
init_weights(10, 10, 'zero', spent)
assert spent.random() == random.Random(5).random()
rows = init_weights(2, 3, 'small', random.Random(3))
assert len(rows) == 2 and len(rows[0]) == 3 and rows[0] != rows[1]
for kind, n_in, n_out in (('he', 200, 100), ('xavier', 100, 300), ('lecun', 400, 50), ('small', 100, 200)):
    mean, std = stats(init_weights(n_in, n_out, kind, random.Random(0)))
    want = expected_std(n_in, n_out, kind)
    assert abs(std / want - 1) < 0.05, (kind, std, want)
    assert abs(mean) < 5 * want / math.sqrt(n_in * n_out), (kind, mean)
he, lecun = init_weights(30, 7, 'he', random.Random(1)), init_weights(30, 7, 'lecun', random.Random(1))
assert all(abs(a - b * math.sqrt(2)) < 1e-12 for ra, rb in zip(he, lecun) for a, b in zip(ra, rb))
assert len(set(v for row in init_weights(20, 20, 'he', random.Random(2)) for v in row)) == 400
assert raises(ValueError, expected_std, 4, 4, 'glorot')
assert raises(ValueError, init_weights, 4, 4, 'glorot', random.Random(0))
assert raises(ValueError, init_weights, 0, 4, 'he', random.Random(0))
assert raises(ValueError, init_weights, 4, 0, 'he', random.Random(0))
assert raises(ValueError, init_weights, -3, 4, 'he', random.Random(0))
assert raises(ValueError, init_weights, 4.0, 4, 'he', random.Random(0))
assert raises(ValueError, init_weights, True, 4, 'he', random.Random(0))
assert raises(ValueError, expected_std, 0, 4, 'he')
assert raises(ValueError, expected_std, 4, 4.5, 'xavier')
assert raises(ValueError, expected_std, 4, True, 'xavier')
''',
    solution=r'''import math


def _check(n_in, n_out, kind):
    for n in (n_in, n_out):
        if isinstance(n, bool) or not isinstance(n, int) or n < 1:
            raise ValueError("n_in and n_out must be integers of at least 1")
    if kind not in ("he", "xavier", "lecun", "small", "zero"):
        raise ValueError("unknown kind of initialisation")


def expected_std(n_in, n_out, kind):
    _check(n_in, n_out, kind)
    if kind == "he":
        return math.sqrt(2.0 / n_in)
    if kind == "xavier":
        return math.sqrt(2.0 / (n_in + n_out))
    if kind == "lecun":
        return math.sqrt(1.0 / n_in)
    if kind == "small":
        return 0.01
    return 0.0


def init_weights(n_in, n_out, kind, rng):
    std = expected_std(n_in, n_out, kind)
    if kind == "zero":
        return [[0.0] * n_out for _ in range(n_in)]
    return [[rng.gauss(0.0, std) for _ in range(n_out)] for _ in range(n_in)]
''',
    explanation=r'''Each rule keeps the size of the signal steady through a layer. For a ReLU layer, half of the pre-activations are cut to zero, so the second moment of the output is `n_in / 2` times `Var(w)` times that of the input, and `Var(w) = 2 / n_in` keeps it at 1: that is He initialisation. Xavier (Glorot) averages the fan-in and the fan-out, `2 / (n_in + n_out)`, to keep both the forward signal and the backward gradient steady for roughly linear units; LeCun uses `1 / n_in`. `'small'` is the fixed 0.01 of older code, and `'zero'` is the symmetric start that never learns.

The matrix is a list of `n_in` rows of `n_out` draws, row by row, which is what makes the same seed give the same matrix. The statistical checks use large matrices, so the sample standard deviation lands within a few percent of the target: a wrong formula (fan-out instead of fan-in, a missing factor 2, the variance instead of its root) is off by far more than that. `'zero'` skips the generator entirely, so a layer of zeros does not disturb the random numbers drawn for the next layer.''',
    hints=[
        r'''Put the argument checks in one helper that both functions call, so the two cannot disagree about what is allowed. A `bool` is an `int` in Python, so test for it first.''',
        r'''He: `sqrt(2 / n_in)`. Xavier: `sqrt(2 / (n_in + n_out))`. Remember the square root: those formulas are variances.''',
        r'''Build the matrix with the rows as the outer loop, `[[rng.gauss(0.0, std) for _ in range(n_out)] for _ in range(n_in)]`, and return the zeros without touching `rng`.''',
    ],
),
]
