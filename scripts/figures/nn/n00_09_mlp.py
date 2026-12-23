"""A small neural-network framework in NumPy: layers with a forward and a backward pass, a stable loss, two optimisers, a gradient check.

It trains a 64-H-10 network on the 8x8 digit images of scikit-learn (1,797 images, ten classes).
"""
import numpy as np
from sklearn.datasets import load_digits
from sklearn.model_selection import train_test_split


class Dense:
    """z = x @ W + b. The gradient buffers are allocated once and filled in place, so an optimiser can hold on to them."""

    def __init__(self, n_in, n_out, rng, init="he"):
        scale = {"he": np.sqrt(2.0 / n_in), "xavier": np.sqrt(2.0 / (n_in + n_out)), "small": 0.01, "zero": 0.0}[init]
        self.W = rng.standard_normal((n_in, n_out)) * scale
        self.b = np.zeros(n_out)
        self.dW = np.zeros_like(self.W)
        self.db = np.zeros_like(self.b)

    def forward(self, x):
        self.x = x                                   # kept for the backward pass
        return x @ self.W + self.b

    def backward(self, dz):                          # dz = dL/dz, shape (B, n_out)
        self.dW[:] = self.x.T @ dz                   # (n_in, B) @ (B, n_out)
        self.db[:] = dz.sum(axis=0)                  # a bias is added to every row, so its gradient adds up every row
        return dz @ self.W.T                         # dL/dx, shape (B, n_in)

    def params(self):
        return [(self.W, self.dW), (self.b, self.db)]


class ReLU:
    def forward(self, x):
        self.x = x
        return np.maximum(0.0, x)

    def backward(self, da):
        return da * (self.x > 0.0)

    def params(self):
        return []


class GELU:
    """x * Phi(x), with the tanh approximation of Hendrycks and Gimpel."""

    def forward(self, x):
        self.x = x
        self.t = np.tanh(np.sqrt(2.0 / np.pi) * (x + 0.044715 * x ** 3))
        return 0.5 * x * (1.0 + self.t)

    def backward(self, da):
        x, t = self.x, self.t
        du = np.sqrt(2.0 / np.pi) * (1.0 + 3.0 * 0.044715 * x ** 2)
        return da * (0.5 * (1.0 + t) + 0.5 * x * (1.0 - t ** 2) * du)

    def params(self):
        return []


class SoftmaxCrossEntropy:
    """Mean cross-entropy of softmax(logits) against integer labels, computed with log-sum-exp so that large logits cannot overflow."""

    def forward(self, logits, y):
        self.y = y
        shifted = logits - logits.max(axis=1, keepdims=True)           # the largest entry becomes 0, so exp() cannot overflow
        log_sum = np.log(np.exp(shifted).sum(axis=1, keepdims=True))
        self.log_p = shifted - log_sum                                  # log-probabilities, never log(0)
        return float(-self.log_p[np.arange(len(y)), y].mean())

    def backward(self):
        grad = np.exp(self.log_p)                                       # the probabilities
        grad[np.arange(len(self.y)), self.y] -= 1.0                     # p - one_hot(y)
        return grad / len(self.y)                                       # the loss is a mean over the batch


class Sequential:
    def __init__(self, layers):
        self.layers = layers

    def forward(self, x):
        for layer in self.layers:
            x = layer.forward(x)
        return x

    def backward(self, grad):
        for layer in reversed(self.layers):
            grad = layer.backward(grad)
        return grad

    def params(self):
        return [pair for layer in self.layers for pair in layer.params()]


class SGD:
    def __init__(self, params, lr=0.1, momentum=0.0):
        self.params, self.lr, self.momentum = params, lr, momentum
        self.velocity = [np.zeros_like(p) for p, _ in params]

    def step(self):
        for v, (p, g) in zip(self.velocity, self.params):
            v *= self.momentum
            v += g
            p -= self.lr * v                          # in place: the layers keep seeing the same arrays


class AdamW:
    def __init__(self, params, lr=1e-3, betas=(0.9, 0.999), eps=1e-8, weight_decay=0.01):
        self.params, self.lr, self.betas, self.eps, self.wd = params, lr, betas, eps, weight_decay
        self.m = [np.zeros_like(p) for p, _ in params]
        self.v = [np.zeros_like(p) for p, _ in params]
        self.t = 0

    def step(self):
        self.t += 1
        b1, b2 = self.betas
        for m, v, (p, g) in zip(self.m, self.v, self.params):
            p *= 1.0 - self.lr * self.wd              # the decay acts on the weight itself, not through the gradient
            m *= b1
            m += (1.0 - b1) * g
            v *= b2
            v += (1.0 - b2) * g * g
            m_hat = m / (1.0 - b1 ** self.t)
            v_hat = v / (1.0 - b2 ** self.t)
            p -= self.lr * m_hat / (np.sqrt(v_hat) + self.eps)


def gradient_check(model, loss_fn, x, y, eps=1e-6):
    """Largest relative error between the backward pass and central differences, over every parameter."""
    loss_fn.forward(model.forward(x), y)
    model.backward(loss_fn.backward())
    worst = 0.0
    for p, g in model.params():
        analytic = g.copy()
        numeric = np.zeros_like(p)
        for i in np.ndindex(p.shape):
            old = p[i]
            p[i] = old + eps
            up = loss_fn.forward(model.forward(x), y)
            p[i] = old - eps
            down = loss_fn.forward(model.forward(x), y)
            p[i] = old
            numeric[i] = (up - down) / (2.0 * eps)
        worst = max(worst, np.linalg.norm(analytic - numeric) / (np.linalg.norm(analytic) + np.linalg.norm(numeric) + 1e-12))
    return worst


def load_data(seed=0):
    """The digits as 64 numbers in [0, 1], split 75/25 with every digit in the same proportion in both parts."""
    digits = load_digits()
    return train_test_split(digits.data / 16.0, digits.target, test_size=0.25, stratify=digits.target, random_state=seed)


def evaluate(model, loss_fn, x, y):
    logits = model.forward(x)
    return loss_fn.forward(logits, y), float((logits.argmax(axis=1) == y).mean())


def train(hidden=32, lr=0.1, epochs=40, batch=64, optimizer="sgd", momentum=0.0, init="he", seed=0, data=None, verbose=False):
    """Mini-batch training. Returns the model and one row per epoch: (epoch, train loss, test loss, train accuracy, test accuracy)."""
    x_train, x_test, y_train, y_test = data or load_data()
    rng = np.random.default_rng(seed)
    model = Sequential([Dense(64, hidden, rng, init), ReLU(), Dense(hidden, 10, rng, init)])
    loss_fn = SoftmaxCrossEntropy()
    opt = SGD(model.params(), lr=lr, momentum=momentum) if optimizer == "sgd" else AdamW(model.params(), lr=lr)
    history = []

    def log(epoch):
        tr_loss, tr_acc = evaluate(model, loss_fn, x_train, y_train)
        te_loss, te_acc = evaluate(model, loss_fn, x_test, y_test)
        history.append((epoch, tr_loss, te_loss, tr_acc, te_acc))
        if verbose:
            print(f"epoch {epoch:3d}  loss {tr_loss:.4f} / {te_loss:.4f}  accuracy {tr_acc:.3f} / {te_acc:.3f}")

    log(0)
    for epoch in range(1, epochs + 1):
        order = rng.permutation(len(x_train))                          # a new shuffle every epoch
        for start in range(0, len(order), batch):
            idx = order[start:start + batch]
            loss_fn.forward(model.forward(x_train[idx]), y_train[idx])
            model.backward(loss_fn.backward())
            opt.step()
        log(epoch)
    return model, history
