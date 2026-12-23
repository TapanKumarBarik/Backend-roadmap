"""The scalar autograd engine of content/neural-networks/00-perceptrons-mlps-and-backpropagation/08-micrograd-building-autograd-from-scratch,
as a module, so the figure script can count and trace what the lesson's engine does. It is the lesson's program, with two additions that
only the figures need: every Value remembers its parents in order, and backward() can return the order it visited.
"""
import math
import random


class Value:
    def __init__(self, data, parents=(), op=""):
        self.data = float(data)
        self.grad = 0.0
        self._parents = parents
        self._op = op
        self._backward = lambda: None

    def __add__(self, other):
        other = other if isinstance(other, Value) else Value(other)
        out = Value(self.data + other.data, (self, other), "+")

        def _backward():
            self.grad += out.grad
            other.grad += out.grad

        out._backward = _backward
        return out

    def __mul__(self, other):
        other = other if isinstance(other, Value) else Value(other)
        out = Value(self.data * other.data, (self, other), "*")

        def _backward():
            self.grad += other.data * out.grad
            other.grad += self.data * out.grad

        out._backward = _backward
        return out

    def tanh(self):
        t = math.tanh(self.data)
        out = Value(t, (self,), "tanh")

        def _backward():
            self.grad += (1 - t * t) * out.grad

        out._backward = _backward
        return out

    def __pow__(self, power):
        out = Value(self.data ** power, (self,), f"**{power}")

        def _backward():
            self.grad += power * self.data ** (power - 1) * out.grad

        out._backward = _backward
        return out

    def __neg__(self): return self * -1
    def __sub__(self, other): return self + (-other)
    def __radd__(self, other): return self + other
    def __rmul__(self, other): return self * other


def topological_order(root):
    order, seen = [], set()

    def visit(node):
        if id(node) not in seen:
            seen.add(id(node))
            for parent in node._parents:
                visit(parent)
            order.append(node)

    visit(root)
    return order


def backward(root, order=None):
    """Run the closures in `order` (default: reverse-topological) and return the list of Values visited."""
    order = order if order is not None else list(reversed(topological_order(root)))
    root.grad = 1.0
    for node in order:
        node._backward()
    return order


class Neuron:
    def __init__(self, n_in, rng):
        self.w = [Value(rng.uniform(-1, 1)) for _ in range(n_in)]
        self.b = Value(0.0)

    def __call__(self, x):
        return sum((wi * xi for wi, xi in zip(self.w, x)), self.b).tanh()

    def parameters(self):
        return self.w + [self.b]


class MLP:
    def __init__(self, sizes, rng):
        self.layers = [[Neuron(sizes[i], rng) for _ in range(sizes[i + 1])] for i in range(len(sizes) - 1)]

    def __call__(self, x):
        for layer in self.layers:
            x = [neuron(x) for neuron in layer]
        return x[0]

    def parameters(self):
        return [p for layer in self.layers for neuron in layer for p in neuron.parameters()]


def train(steps=60, lr=0.08, seed=42):
    """The lesson's training run: returns the loss and the four predictions at every step from 0 to `steps`."""
    xs = [[2.0, 3.0], [-1.0, -1.5], [-2.0, 2.5], [1.5, -2.0]]
    ys = [1.0, -1.0, -1.0, 1.0]
    net = MLP([2, 4, 4, 1], random.Random(seed))
    params = net.parameters()
    history = []
    for _ in range(steps + 1):
        preds = [net(x) for x in xs]
        loss = sum((p - t) ** 2 for p, t in zip(preds, ys))
        for p in params:
            p.grad = 0.0
        backward(loss)
        for p in params:
            p.data -= lr * p.grad
        history.append((loss.data, [p.data for p in preds]))
    return history, ys
