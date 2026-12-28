"""BackendRoadmap • LoRA and QLoRA • Python 3.10+, standard library.
All examples are synthetic. These are tiny linear models, not language models.
Use --help for the experiments. The accompanying gpu_recipe.py is optional.
"""
import argparse
from math import exp, isclose, log1p
import json

# Three features: payment, return, repetition. Class 0 billing, class 1 returns.
W = ((1., 0., 0.), (0., 1., 1.))
train = [[1,0,0,0],[0,1,0,1],[1,0,2,0],[0,0,1,0],[0,2,0,1],[1,2,0,1],[0,1,2,0],[2,0,1,0]]
validation = [[0,0,2,0],[2,0,0,0],[0,3,0,1],[1,3,0,1],[1,1,2,0],[0,2,1,1]]
MAYA = [1, 0, 2]
# Rounded to the published representatives from QLoRA, Appendix E.
NF4 = [-1,-0.6961928009986877,-0.5250730514526367,-0.39491748809814453,-0.28444138169288635,-0.18477343022823334,-0.09105003625154495,0,0.07958029955625534,0.16093020141124725,0.24611230194568634,0.33791524171829224,0.44070982933044434,0.5626170039176941,0.7229568362236023,1]


def dot(a, x):
    return sum(i*j for i, j in zip(a, x, strict=True))


def forward(x, a, b, scale=1., base=W):
    h = dot(a, x)
    return [dot(row, x) + scale * bi * h for row, bi in zip(base, b, strict=True)]


def merge(a, b, scale=1., base=W):
    return [[wij + scale*bi*aj for wij, aj in zip(row, a, strict=True)]
            for row, bi in zip(base, b, strict=True)]


def pencil():
    """Half squared error. Compute both gradients BEFORE modifying either factor."""
    a, b, target = [0., 0., 1.], [0., 0.], [3., 0.]
    y = forward(MAYA, a, b)
    err = [yi-ti for yi, ti in zip(y, target)]
    gb = [g * dot(a, MAYA) for g in err]
    ga = [dot(b, err) * xi for xi in MAYA]
    a = [v - 0.25*g for v, g in zip(a, ga)]
    b = [v - 0.25*g for v, g in zip(b, gb)]
    assert gb == [-4, 4] and ga == [0, 0, 0] and b == [1, -1]
    assert forward(MAYA, a, b) == target
    assert forward([0,1,0], a, b) == [0,1]
    return dict(initial=y, grad_A=ga, grad_B=gb, final=target, merged=merge(a,b))


def sigmoid(z):
    return 1/(1+exp(-z)) if z >= 0 else exp(z)/(1+exp(z))


def prob(x, a, b, scale=1.):
    y = forward(x, a, b, scale)
    return sigmoid(y[0]-y[1])


def route(x, a, b, scale=1.):
    if not any(x):
        return "clarify"  # Explicit application fallback, not a learned third class.
    return "billing" if prob(x, a, b, scale) >= 0.5 else "returns"


def gradients(a, b, scale=1.):
    ga, gb = [0.]*3, [0.]*2
    loss = 0.
    for *x, label in train:
        y = forward(x, a, b, scale)
        margin = y[1-label]-y[label]
        loss += (max(0, margin) + log1p(exp(-abs(margin)))) / len(train)
        # The two score derivatives are e and -e.
        e = sigmoid(y[0]-y[1]) - (1-label)
        for i in range(3):
            ga[i] += scale*e*(b[0]-b[1])*x[i] / len(train)
        gb[0] += scale*e*dot(a, x)/len(train)
        gb[1] -= scale*e*dot(a, x)/len(train)
    return loss, ga, gb


def fit(steps=40, rate=.25, dead=False, scale=1.):
    frozen = tuple(map(tuple, W))
    a, b = ([0.]*3 if dead else [.1, -.1, .5]), [0., 0.]
    history = []
    for step in range(steps+1):
        loss, ga, gb = gradients(a, b, scale)
        pred = [0 if prob(row[:3], a, b, scale) >= .5 else 1 for row in validation]
        history.append(dict(a=a, b=b, loss=loss, pred=pred, maya=prob(MAYA, a, b, scale),
                            correct=sum(v == row[-1] for v, row in zip(pred, validation))))
        if step < steps:
            a = [v-rate*g for v, g in zip(a, ga)]
            b = [v-rate*g for v, g in zip(b, gb)]
    assert frozen == tuple(map(tuple, W))
    assert route([0,0,0], a, b, scale) == "clarify"
    merged = merge(a, b, scale)
    for *x, _ in train+validation:
        attached = forward(x, a, b, scale)
        assert all(isclose(dot(row, x), y, abs_tol=1e-10) for row, y in zip(merged, attached))
    return history


def pack(block):
    """Single absmax block. Two zero-based NF4 indices per byte, high nibble first.
    This teaching layout is independent of any inference engine's serialization.
    It uses an uncompressed scale. Double quantization is covered in the player.
    """
    if len(block) % 2:
        raise ValueError("Supply a positive even number of weights")
    scale = max(map(abs, block)) or 1.
    ids = [min(range(16), key=lambda i:abs(NF4[i]-v/scale)) for v in block]
    return scale, bytes((a << 4) + b for a, b in zip(ids[::2], ids[1::2]))


def unpack(scale, data):
    return [scale * NF4[i] for byte in data for i in (byte >> 4, byte & 15)]


def quantized_experiment():
    """Train one tiny rank-one adapter on a frozen packed projection."""
    w = [-2., -.6, .3, 1.8]
    x = [0., 1., 1., 0.]
    packed = pack(w)
    before = unpack(*packed)
    a, b = [0., .5, .5, 0.], [0.]
    target = dot(w, x)
    losses = []
    for t in range(21):
        base = [unpack(*packed)]
        err = forward(x, a, b, base=base)[0] - target
        losses.append(err*err/2)
        if t == 20:
            break
        gb, ga = err*dot(a,x), [err*b[0]*v for v in x]
        a = [v-.2*g for v,g in zip(a,ga)]
        b = [b[0]-.2*gb]
    assert packed == pack(w) and losses[-1] < losses[0]
    decoded = unpack(*pack([1.,.03]))
    assert decoded == [1.,0.]
    return dict(raw=w, scale=packed[0], packed_hex=packed[1].hex(), reconstructed=before,
                original_output=target, loaded_output=dot(before,x), initial_loss=losses[0],
                final_loss=losses[-1], adapted_output=forward(x,a,b,base=[before])[0],
                requantized_003=decoded[1])


def gradient_check():
    """Compare analytical derivatives with symmetric finite differences."""
    x = [.3,-.12,.4,.2,-.6]
    _, ga, gb = gradients(x[:3],x[3:],1.4)
    def objective(values):
        return gradients(values[:3],values[3:],1.4)[0]
    for i, g in enumerate(ga+gb):
        left, right = x[:], x[:]
        left[i] -= 1e-5
        right[i] += 1e-5
        approx = (objective(right)-objective(left))/2e-5
        assert isclose(g, approx, rel_tol=1e-5, abs_tol=1e-7), (g, approx)


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--steps", type=int, default=40)
    p.add_argument("--rate", type=float, default=.25)
    p.add_argument("--scale", type=float, default=1.)
    p.add_argument("--dead", action="store_true", help="Start both factors at zero")
    p.add_argument("--json", action="store_true", help="Machine-readable regression cases")
    args = p.parse_args()
    if not (0 <= args.steps <= 500 and 0 <= args.rate <= .5 and 0 <= args.scale <= 2):
        p.error("Choose 0-500 steps, 0-0.5 rate, 0-2 scale.")
    gradient_check()
    if args.json:
        print(json.dumps(dict(runs=[fit(40, rate, dead, scale)
              for rate in [.1,.25] for dead in [False, True] for scale in [.5,1.,2.]],
              quant=quantized_experiment(), pencil=pencil())))
    else:
        print("Pencil step", pencil())
        print("Step   mean loss   validation   P(billing for Maya)")
        history = fit(args.steps,args.rate,args.dead,args.scale)
        for step, state in enumerate(history):
            if step in (0,1,5,10,args.steps):
                print(f"{step:4}   {state['loss']:.6f}      {state['correct']}/6          {state['maya']:.6f}")
        print("Adapter", state["a"], state["b"])
        for x in [MAYA,[0,1,0],[0,0,0]]:
            print(x,route(x,state["a"],state["b"],args.scale))
        print("Packed NF4 exercise",quantized_experiment())
