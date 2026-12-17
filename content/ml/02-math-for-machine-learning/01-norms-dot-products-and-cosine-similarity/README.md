# Module 01: Norms, Dot Products, Projections, and Cosine Similarity

> **Prerequisites:** [Track 02, Module 00: Vectors, Matrices, and Linear Transformations](../00-vectors-matrices-and-linear-transformations/README.md). Basic vector algebra and NumPy broadcasting.  
> **Estimated Time:** 100-120 minutes with the lab and the programs  
> **Target Audience:** Engineers and practitioners who build search, recommendation, embedding or nearest-neighbour systems, or write loss functions, and need to know which vector measure fits which job

> [!TIP]
> **The Golden Rule of Vector Measures:** A distance and a similarity answer different questions. **Euclidean distance** asks how far apart two points are, so it reacts to length; **cosine similarity** asks whether two vectors point the same way, so it ignores length; the **dot product** rewards both. Choose from what the length of your vectors *means* (a size, or an arbitrary scale), **normalize** once if it means nothing, guard every division by a length that can be zero, and expect nearest-neighbour search to lose contrast as the number of dimensions grows.

---

## Why This Matters

Almost every retrieval, recommendation and nearest-neighbour system ends in the same step: score a query vector against many stored vectors and keep the best few. Which score you choose decides what "best" means. A catalogue photo and a dim phone photo of the same product have the same pattern and different brightness; two documents about the same topic have the same words in different amounts. Whether a system calls them alike depends on whether it measures a distance, an angle or a dot product.

A second problem arrives with the dimensions. In 1999 Beyer, Goldstein, Ramakrishnan and Shaft published "When Is 'Nearest Neighbor' Meaningful?", showing that under a broad set of conditions, as the number of dimensions grows, the distance to the nearest point approaches the distance to the farthest one: asking for the nearest neighbour stops being a sharp question. Two years later Aggarwal, Hinneburg and Keim examined the same problem from the point of view of the distance measure used. Section 5 measures it, on simulated points and on real handwritten digits.

This module builds the toolbox from three real flowers: norms, the dot product, projections, cosine and its relation to Euclidean distance, and the two numerical traps that turn a correct formula into a wrong ranking.

---

## Build It Up: From Three Flowers to 22,350 Comparisons

### By Hand: Three Flowers, Three Questions

Real data: Fisher's iris measurements (1936), the 150 flowers of the UCI repository's iris data set as bundled with scikit-learn. Each flower is a vector of four lengths in cm: sepal length, sepal width, petal length, petal width. Three of them, the first of each species:

| Flower | Sepal length | Sepal width | Petal length | Petal width |
| :--- | ---: | ---: | ---: | ---: |
| setosa | 5.1 | 3.5 | 1.4 | 0.2 |
| versicolor | 7.0 | 3.2 | 4.7 | 1.4 |
| virginica | 6.3 | 3.3 | 6.0 | 2.5 |

1. Find the $L_1$, $L_2$ and $L_\infty$ norms of the versicolor.
2. Find the dot product, the cosine of the angle and the Euclidean distance for the pair versicolor and virginica, and for the pair versicolor and setosa. (Cosine is the dot product divided by the two lengths.)
3. Now double every measurement of the setosa (a flower of the same shape and twice the size). What happens to its cosine with the versicolor, and to its distance from the versicolor?

**Pause here.** On paper, before you open the answer.

<details><summary>Check your answer</summary>

1. $L_1 = 7.0 + 3.2 + 4.7 + 1.4 = 16.3$; $L_2 = \sqrt{49 + 10.24 + 22.09 + 1.96} = \sqrt{83.29} = 9.126$; $L_\infty = 7.0$ (the largest entry).
2. Versicolor and virginica: dot product $7.0 \cdot 6.3 + 3.2 \cdot 3.3 + 4.7 \cdot 6.0 + 1.4 \cdot 2.5 = 86.36$, lengths 9.126 and 9.635 (the virginica's squares add to 92.83), cosine $86.36 / (9.126 \cdot 9.635) = 0.982$, distance $\sqrt{0.49 + 0.01 + 1.69 + 1.21} = 1.844$. Versicolor and setosa: dot product 53.76, cosine 0.928, distance 4.004. So the versicolor is nearer to the virginica by both measures, but note how high both cosines are: every measurement is positive, so all the vectors point into the same corner of the space.
3. The cosine stays **0.928**: doubling a vector does not change its direction. The distance changes from 4.004 to **5.412**, because the doubled flower moved. A distance reacts to size; a cosine does not.

</details>

### The Slow Way: Measure All 149 Others, for Every Flower

To check how well "nearest" finds the same species, take each of the 150 flowers, measure its distance to the 149 others and keep the nearest: 150 x 149 = **22,350 comparisons** for a table that fits on a page. Written the direct way, a Euclidean comparison takes a square root each time (22,350 of them) and a cosine takes two more to find the two lengths (44,700 square roots), although the length of each flower never changes.

### One Change at a Time: Work Out Each Length Once

The one change: divide every flower by its own length once (150 square roots), so that every flower is a **unit vector**. Then the cosine of two flowers is just their dot product, and for the Euclidean ranking a square root is not needed at all: the nearest flower by squared distance is the nearest by distance. The two ways must give the same neighbours, and for unit vectors the squared distance must equal $2 - 2\cos\theta$; the program checks both. It uses the standard library only, so you can run it here.

```python
"""Norms, dot products and cosine on real data. The 150 irises of Fisher (1936), as in the UCI repository and scikit-learn: (sepal length, sepal width, petal length,
petal width) in cm, 50 flowers per species in the order setosa, versicolor, virginica. First the by-hand numbers of the lesson, then leave-one-out nearest neighbour
with four ways to measure "near", the slow way and the one-change way. Standard library only."""
import math

FLOWERS = [
    (5.1, 3.5, 1.4, 0.2), (4.9, 3.0, 1.4, 0.2), (4.7, 3.2, 1.3, 0.2), (4.6, 3.1, 1.5, 0.2), (5.0, 3.6, 1.4, 0.2), (5.4, 3.9, 1.7, 0.4), (4.6, 3.4, 1.4,
    0.3), (5.0, 3.4, 1.5, 0.2), (4.4, 2.9, 1.4, 0.2), (4.9, 3.1, 1.5, 0.1), (5.4, 3.7, 1.5, 0.2), (4.8, 3.4, 1.6, 0.2), (4.8, 3.0, 1.4, 0.1), (4.3, 3.0,
    1.1, 0.1), (5.8, 4.0, 1.2, 0.2), (5.7, 4.4, 1.5, 0.4), (5.4, 3.9, 1.3, 0.4), (5.1, 3.5, 1.4, 0.3), (5.7, 3.8, 1.7, 0.3), (5.1, 3.8, 1.5, 0.3), (5.4,
    3.4, 1.7, 0.2), (5.1, 3.7, 1.5, 0.4), (4.6, 3.6, 1.0, 0.2), (5.1, 3.3, 1.7, 0.5), (4.8, 3.4, 1.9, 0.2), (5.0, 3.0, 1.6, 0.2), (5.0, 3.4, 1.6, 0.4),
    (5.2, 3.5, 1.5, 0.2), (5.2, 3.4, 1.4, 0.2), (4.7, 3.2, 1.6, 0.2), (4.8, 3.1, 1.6, 0.2), (5.4, 3.4, 1.5, 0.4), (5.2, 4.1, 1.5, 0.1), (5.5, 4.2, 1.4,
    0.2), (4.9, 3.1, 1.5, 0.2), (5.0, 3.2, 1.2, 0.2), (5.5, 3.5, 1.3, 0.2), (4.9, 3.6, 1.4, 0.1), (4.4, 3.0, 1.3, 0.2), (5.1, 3.4, 1.5, 0.2), (5.0, 3.5,
    1.3, 0.3), (4.5, 2.3, 1.3, 0.3), (4.4, 3.2, 1.3, 0.2), (5.0, 3.5, 1.6, 0.6), (5.1, 3.8, 1.9, 0.4), (4.8, 3.0, 1.4, 0.3), (5.1, 3.8, 1.6, 0.2), (4.6,
    3.2, 1.4, 0.2), (5.3, 3.7, 1.5, 0.2), (5.0, 3.3, 1.4, 0.2), (7.0, 3.2, 4.7, 1.4), (6.4, 3.2, 4.5, 1.5), (6.9, 3.1, 4.9, 1.5), (5.5, 2.3, 4.0, 1.3),
    (6.5, 2.8, 4.6, 1.5), (5.7, 2.8, 4.5, 1.3), (6.3, 3.3, 4.7, 1.6), (4.9, 2.4, 3.3, 1.0), (6.6, 2.9, 4.6, 1.3), (5.2, 2.7, 3.9, 1.4), (5.0, 2.0, 3.5,
    1.0), (5.9, 3.0, 4.2, 1.5), (6.0, 2.2, 4.0, 1.0), (6.1, 2.9, 4.7, 1.4), (5.6, 2.9, 3.6, 1.3), (6.7, 3.1, 4.4, 1.4), (5.6, 3.0, 4.5, 1.5), (5.8, 2.7,
    4.1, 1.0), (6.2, 2.2, 4.5, 1.5), (5.6, 2.5, 3.9, 1.1), (5.9, 3.2, 4.8, 1.8), (6.1, 2.8, 4.0, 1.3), (6.3, 2.5, 4.9, 1.5), (6.1, 2.8, 4.7, 1.2), (6.4,
    2.9, 4.3, 1.3), (6.6, 3.0, 4.4, 1.4), (6.8, 2.8, 4.8, 1.4), (6.7, 3.0, 5.0, 1.7), (6.0, 2.9, 4.5, 1.5), (5.7, 2.6, 3.5, 1.0), (5.5, 2.4, 3.8, 1.1),
    (5.5, 2.4, 3.7, 1.0), (5.8, 2.7, 3.9, 1.2), (6.0, 2.7, 5.1, 1.6), (5.4, 3.0, 4.5, 1.5), (6.0, 3.4, 4.5, 1.6), (6.7, 3.1, 4.7, 1.5), (6.3, 2.3, 4.4,
    1.3), (5.6, 3.0, 4.1, 1.3), (5.5, 2.5, 4.0, 1.3), (5.5, 2.6, 4.4, 1.2), (6.1, 3.0, 4.6, 1.4), (5.8, 2.6, 4.0, 1.2), (5.0, 2.3, 3.3, 1.0), (5.6, 2.7,
    4.2, 1.3), (5.7, 3.0, 4.2, 1.2), (5.7, 2.9, 4.2, 1.3), (6.2, 2.9, 4.3, 1.3), (5.1, 2.5, 3.0, 1.1), (5.7, 2.8, 4.1, 1.3), (6.3, 3.3, 6.0, 2.5), (5.8,
    2.7, 5.1, 1.9), (7.1, 3.0, 5.9, 2.1), (6.3, 2.9, 5.6, 1.8), (6.5, 3.0, 5.8, 2.2), (7.6, 3.0, 6.6, 2.1), (4.9, 2.5, 4.5, 1.7), (7.3, 2.9, 6.3, 1.8),
    (6.7, 2.5, 5.8, 1.8), (7.2, 3.6, 6.1, 2.5), (6.5, 3.2, 5.1, 2.0), (6.4, 2.7, 5.3, 1.9), (6.8, 3.0, 5.5, 2.1), (5.7, 2.5, 5.0, 2.0), (5.8, 2.8, 5.1,
    2.4), (6.4, 3.2, 5.3, 2.3), (6.5, 3.0, 5.5, 1.8), (7.7, 3.8, 6.7, 2.2), (7.7, 2.6, 6.9, 2.3), (6.0, 2.2, 5.0, 1.5), (6.9, 3.2, 5.7, 2.3), (5.6, 2.8,
    4.9, 2.0), (7.7, 2.8, 6.7, 2.0), (6.3, 2.7, 4.9, 1.8), (6.7, 3.3, 5.7, 2.1), (7.2, 3.2, 6.0, 1.8), (6.2, 2.8, 4.8, 1.8), (6.1, 3.0, 4.9, 1.8), (6.4,
    2.8, 5.6, 2.1), (7.2, 3.0, 5.8, 1.6), (7.4, 2.8, 6.1, 1.9), (7.9, 3.8, 6.4, 2.0), (6.4, 2.8, 5.6, 2.2), (6.3, 2.8, 5.1, 1.5), (6.1, 2.6, 5.6, 1.4),
    (7.7, 3.0, 6.1, 2.3), (6.3, 3.4, 5.6, 2.4), (6.4, 3.1, 5.5, 1.8), (6.0, 3.0, 4.8, 1.8), (6.9, 3.1, 5.4, 2.1), (6.7, 3.1, 5.6, 2.4), (6.9, 3.1, 5.1,
    2.3), (5.8, 2.7, 5.1, 1.9), (6.8, 3.2, 5.9, 2.3), (6.7, 3.3, 5.7, 2.5), (6.7, 3.0, 5.2, 2.3), (6.3, 2.5, 5.0, 1.9), (6.5, 3.0, 5.2, 2.0), (6.2, 3.4,
    5.4, 2.3), (5.9, 3.0, 5.1, 1.8)
]
SPECIES = [i // 50 for i in range(150)]
NAMES = ["setosa", "versicolor", "virginica"]


def l1(v):
    return sum(abs(t) for t in v)


def l2(v):
    return math.sqrt(sum(t * t for t in v))


def linf(v):
    return max(abs(t) for t in v)


def dot(u, v):
    return sum(a * b for a, b in zip(u, v))


def cosine(u, v):
    return dot(u, v) / (l2(u) * l2(v))


def sub(u, v):
    return [a - b for a, b in zip(u, v)]


setosa, versicolor, virginica = FLOWERS[0], FLOWERS[50], FLOWERS[100]
print("== by hand: three flowers ==")
for name, f in (("setosa", setosa), ("versicolor", versicolor), ("virginica", virginica)):
    print(f"  {name:<10} {f}  L1 {l1(f):.3f}  L2 {l2(f):.4f}  Linf {linf(f):.1f}")
print(f"  versicolor . virginica = {dot(versicolor, virginica):.2f}, cosine {cosine(versicolor, virginica):.4f}, distance {l2(sub(versicolor, virginica)):.4f}")
print(f"  versicolor . setosa    = {dot(versicolor, setosa):.2f}, cosine {cosine(versicolor, setosa):.4f}, distance {l2(sub(versicolor, setosa)):.4f}")
print(f"  virginica  . setosa    = {dot(virginica, setosa):.2f}, cosine {cosine(virginica, setosa):.4f}, distance {l2(sub(virginica, setosa)):.4f}")
big = [2 * t for t in setosa]
print(f"  the setosa doubled (same shape, twice the size): cosine with versicolor {cosine(versicolor, big):.4f}, distance {l2(sub(versicolor, big)):.4f}")

print("== the slow way: for every flower, measure the other 149 and keep the nearest ==")
sqrt_calls = 0


def counted_sqrt(x):
    global sqrt_calls
    sqrt_calls += 1
    return math.sqrt(x)


def nearest(i, measure):
    best, best_j = None, None
    for j in range(150):
        if j != i:
            d = measure(FLOWERS[i], FLOWERS[j])
            if best is None or d < best:
                best, best_j = d, j
    return best_j


def slow_l2(u, v):
    return counted_sqrt(sum((a - b) ** 2 for a, b in zip(u, v)))


def slow_cos_distance(u, v):
    global sqrt_calls
    sqrt_calls += 2
    return 1 - dot(u, v) / (l2(u) * l2(v))


measures = {
    "Euclidean (L2)": slow_l2,
    "Manhattan (L1)": lambda u, v: l1(sub(u, v)),
    "Chebyshev (Linf)": lambda u, v: linf(sub(u, v)),
    "cosine distance": slow_cos_distance,
}
slow = {}
for name, measure in measures.items():
    sqrt_calls = 0
    picks = [nearest(i, measure) for i in range(150)]
    slow[name] = picks
    right = sum(SPECIES[p] == SPECIES[i] for i, p in enumerate(picks))
    print(f"  {name:<17} nearest neighbour has the right species for {right} of 150 flowers  (square roots: {sqrt_calls})")

print("== one change: work out each flower's length once, and compare squared distances ==")
sqrt_calls = 0
UNIT = []
for f in FLOWERS:
    n = counted_sqrt(sum(t * t for t in f))
    UNIT.append([t / n for t in f])
picks_cos = []
for i in range(150):
    best, best_j = None, None
    for j in range(150):
        if j != i:
            s = dot(UNIT[i], UNIT[j])
            if best is None or s > best:
                best, best_j = s, j
    picks_cos.append(best_j)
picks_l2 = []
for i in range(150):
    best, best_j = None, None
    for j in range(150):
        if j != i:
            d = sum((a - b) ** 2 for a, b in zip(FLOWERS[i], FLOWERS[j]))
            if best is None or d < best:
                best, best_j = d, j
    picks_l2.append(best_j)
print(f"  square roots in total: {sqrt_calls} (one per flower)")
print(f"  cosine neighbours same as before: {picks_cos == slow['cosine distance']}; Euclidean neighbours same as before: {picks_l2 == slow['Euclidean (L2)']}")
worst = max(abs(sum((a - b) ** 2 for a, b in zip(UNIT[i], UNIT[j])) - (2 - 2 * dot(UNIT[i], UNIT[j]))) for i in range(0, 150, 7) for j in range(0, 150, 11))
print(f"  for unit vectors the squared distance is 2 - 2 * cosine; largest gap over 300 pairs: {worst:.1e}")
smallest = min(dot(UNIT[i], UNIT[j]) for i in range(150) for j in range(150) if i != j)
print(f"  the smallest cosine between any two of the 150 flowers: {smallest:.4f} (every measurement is positive)")
```

Observed output:

```text
== by hand: three flowers ==
  setosa     (5.1, 3.5, 1.4, 0.2)  L1 10.200  L2 6.3451  Linf 5.1
  versicolor (7.0, 3.2, 4.7, 1.4)  L1 16.300  L2 9.1263  Linf 7.0
  virginica  (6.3, 3.3, 6.0, 2.5)  L1 18.100  L2 9.6348  Linf 6.3
  versicolor . virginica = 86.36, cosine 0.9821, distance 1.8439
  versicolor . setosa    = 53.76, cosine 0.9284, distance 4.0037
  virginica  . setosa    = 52.58, cosine 0.8601, distance 5.2849
  the setosa doubled (same shape, twice the size): cosine with versicolor 0.9284, distance 5.4120
== the slow way: for every flower, measure the other 149 and keep the nearest ==
  Euclidean (L2)    nearest neighbour has the right species for 144 of 150 flowers  (square roots: 22350)
  Manhattan (L1)    nearest neighbour has the right species for 143 of 150 flowers  (square roots: 0)
  Chebyshev (Linf)  nearest neighbour has the right species for 145 of 150 flowers  (square roots: 0)
  cosine distance   nearest neighbour has the right species for 144 of 150 flowers  (square roots: 44700)
== one change: work out each flower's length once, and compare squared distances ==
  square roots in total: 150 (one per flower)
  cosine neighbours same as before: True; Euclidean neighbours same as before: True
  for unit vectors the squared distance is 2 - 2 * cosine; largest gap over 300 pairs: 6.1e-16
  the smallest cosine between any two of the 150 flowers: 0.8062 (every measurement is positive)
```

What to notice: the four ways to measure "near" find a neighbour of the right species for 143 to 145 flowers of 150, so on this data they are interchangeable; they are not when the lengths mean different things, as Workflow 1 shows. The cosine neighbours and the Euclidean neighbours are the same flowers after the change, with 150 square roots instead of 22,350 or 44,700.

![A 150 by 150 heat map of the cosine similarity between irises, grouped by species. Every value lies between 0.8062 and 1; the species form only faint blocks.](images/iris-cosine-heatmap.svg)

*Cosine between every pair of flowers: with only positive measurements, the smallest value is still 0.8062. An angle alone separates the species weakly here, because the species differ more in size than in shape.*

### Try It: Distance or Angle?

One query $\mathbf{q} = (4, 3)$ and three candidates. $A = (8, 6)$ points exactly where $\mathbf{q}$ points but is twice as long, $B = (4, 2)$ is close but points slightly elsewhere, and $C$ is yours to place by angle and length.

<!-- play: m2-norm-cosine-lab -->

Things to try:

- Read the first row of the ranking table. Which of $A$ and $B$ does the Euclidean distance rank first, and which does the cosine? The disagreement is the whole lesson in one picture.
- Set $C$'s angle equal to $\mathbf{q}$'s (about 37 degrees) and slide its length from 0.5 to 12. The cosine stays at 1.00 and the dot product grows with the length. Which distance is smallest, and where?
- Put $C$ at 150 degrees. The cosine goes negative. What does the dot product do, and what rank does $C$ get by distance?

---

## 1. Architectural Mental Model: Length and Direction

Every vector has two properties that a measure can look at: its **length** (how large it is) and its **direction** (what it points at). Each way of comparing two vectors keeps one, the other or both:

| Measure | Formula | Sees length? | Sees direction? | Use when |
| :--- | :--- | :---: | :---: | :--- |
| Euclidean distance | $\lVert \mathbf{u} - \mathbf{v} \rVert_2$ | yes | yes | length is a real quantity (sizes, prices, coordinates) |
| Manhattan distance | $\lVert \mathbf{u} - \mathbf{v} \rVert_1$ | yes | yes | many coordinates, a few of which can be wildly off |
| Chebyshev distance | $\lVert \mathbf{u} - \mathbf{v} \rVert_\infty$ | yes | yes | the worst single coordinate is what matters |
| Dot product | $\mathbf{u}^\top \mathbf{v}$ | yes | yes | a model learned to use length as confidence (some recommenders) |
| Cosine similarity | $\dfrac{\mathbf{u}^\top \mathbf{v}}{\lVert \mathbf{u} \rVert_2 \lVert \mathbf{v} \rVert_2}$ | no | yes | length is an artefact (brightness, document length) |

### Norms: What "Length" Can Mean

A **norm** assigns a vector a length and must satisfy three rules: it is never negative and is zero only for the zero vector; scaling a vector by $c$ scales its norm by $|c|$; and the **triangle inequality** holds, $\lVert \mathbf{u} + \mathbf{v} \rVert \le \lVert \mathbf{u} \rVert + \lVert \mathbf{v} \rVert$ (the direct road is never longer than the detour). The family used in machine learning is

$$\lVert \mathbf{x} \rVert_p = \Big( \sum_i |x_i|^p \Big)^{1/p}, \qquad \lVert \mathbf{x} \rVert_\infty = \max_i |x_i|$$

$p = 1$ adds the absolute values (Manhattan, or taxicab), $p = 2$ is the straight-line length, and $p = \infty$ takes the largest entry. They are always ordered $\lVert \mathbf{x} \rVert_\infty \le \lVert \mathbf{x} \rVert_2 \le \lVert \mathbf{x} \rVert_1$: the largest entry is part of the sum of squares, and $\lVert \mathbf{x} \rVert_1^2 = \lVert \mathbf{x} \rVert_2^2 + \sum_{i \ne j} |x_i||x_j|$ with the cross terms non-negative. The versicolor of the build-up had 7.0, 9.126 and 16.3, in that order.

![The unit balls of the L1 norm (a diamond), the L2 norm (a circle) and the infinity norm (a square), with the dashed curve for p = 0.5, which is not a norm.](images/unit-balls.svg)

*Every point on a curve is at length 1 in that norm. The dashed curve bends inwards: for $p < 1$ the triangle inequality fails. With $\mathbf{e}_1 = (1, 0)$ and $\mathbf{e}_2 = (0, 1)$ and $p = 0.5$, $\lVert \mathbf{e}_1 + \mathbf{e}_2 \rVert_{0.5} = (1 + 1)^2 = 4$, which is larger than $\lVert \mathbf{e}_1 \rVert + \lVert \mathbf{e}_2 \rVert = 2$.*

### The Dot Product and the Angle

The dot product of two vectors is $\mathbf{u}^\top \mathbf{v} = \sum_i u_i v_i$. Expanding $\lVert \mathbf{u} - \mathbf{v} \rVert_2^2$ gives $\lVert \mathbf{u} \rVert^2 + \lVert \mathbf{v} \rVert^2 - 2\,\mathbf{u}^\top \mathbf{v}$; the law of cosines for the triangle with sides $\mathbf{u}$, $\mathbf{v}$ and $\mathbf{u} - \mathbf{v}$ says the same quantity is $\lVert \mathbf{u} \rVert^2 + \lVert \mathbf{v} \rVert^2 - 2 \lVert \mathbf{u} \rVert \lVert \mathbf{v} \rVert \cos\theta$. Comparing the two,

$$\mathbf{u}^\top \mathbf{v} = \lVert \mathbf{u} \rVert_2 \, \lVert \mathbf{v} \rVert_2 \cos\theta$$

The dot product is a length times a length times an alignment. Perpendicular vectors have dot product 0. Because $|\cos\theta| \le 1$, we get the **Cauchy-Schwarz inequality** $|\mathbf{u}^\top \mathbf{v}| \le \lVert \mathbf{u} \rVert \lVert \mathbf{v} \rVert$, which is what keeps cosine similarity between $-1$ and $1$. A proof that does not need an angle: for any number $t$, $0 \le \lVert \mathbf{u} - t\mathbf{v} \rVert^2 = \lVert \mathbf{u} \rVert^2 - 2t\,\mathbf{u}^\top\mathbf{v} + t^2 \lVert \mathbf{v} \rVert^2$; choosing $t = \mathbf{u}^\top\mathbf{v} / \lVert \mathbf{v} \rVert^2$ leaves $\lVert \mathbf{u} \rVert^2 - (\mathbf{u}^\top \mathbf{v})^2 / \lVert \mathbf{v} \rVert^2 \ge 0$.

### Projection: Splitting a Vector Along Another

The part of $\mathbf{u}$ that lies along $\mathbf{v}$ is

$$\mathbf{u}_\parallel = \frac{\mathbf{u}^\top \mathbf{v}}{\mathbf{v}^\top \mathbf{v}}\,\mathbf{v}, \qquad \mathbf{u}_\perp = \mathbf{u} - \mathbf{u}_\parallel$$

and the leftover $\mathbf{u}_\perp$ is perpendicular to $\mathbf{v}$: $\mathbf{u}_\perp^\top \mathbf{v} = \mathbf{u}^\top \mathbf{v} - \frac{\mathbf{u}^\top\mathbf{v}}{\mathbf{v}^\top\mathbf{v}}\mathbf{v}^\top\mathbf{v} = 0$. This is the matrix $P = \mathbf{v}\mathbf{v}^\top / \mathbf{v}^\top\mathbf{v}$ of Module 00. Least squares (Track 03) is exactly this: the fitted values are the projection of the targets onto the columns of the data matrix, and the residual is what is left, perpendicular to them.

### Cosine Against Euclidean Distance

If both vectors are normalized to length 1, the expansion above gives

$$\lVert \hat{\mathbf{u}} - \hat{\mathbf{v}} \rVert_2^2 = 2 - 2\cos\theta$$

so after normalizing, ranking by Euclidean distance, by cosine and by the dot product are **the same ranking**. This is why many vector indexes ask you to normalize your embeddings and then use whichever of the three is fastest. The program of the build-up checked it (largest gap $6.1 \times 10^{-16}$ over 300 pairs), and Workflow 1 checks it on 450 test images.

Cosine *distance*, $1 - \cos\theta$, is not a true metric: it can break the triangle inequality. Three unit vectors at 0, 45 and 90 degrees have $d(x, z) = 1$ but $d(x, y) + d(y, z) = 0.5858$ (the exercise program prints both). The angle itself, $\arccos(\cos\theta)$, does satisfy it: 1.5708 on both sides. Algorithms that rely on the triangle inequality (some tree indexes, some clustering bounds) should use the angle or the Euclidean distance of the normalized vectors.

### The Curse of Dimensionality for Distances

Draw 1,000 points uniformly in the unit cube and one query. Define the **relative contrast** as (farthest distance minus nearest distance) divided by the nearest. In 2 dimensions the farthest point is tens of times as far as the nearest; in many dimensions all the points sit at almost the same distance. The reason is that a distance is a sum of $d$ independent-ish terms: its mean grows like $d$, its spread only like $\sqrt{d}$, so the spread shrinks relative to the mean. Beyer et al. proved a general version of this under a condition on how the distances vary. Workflow 2 measures it.

![Relative contrast against dimension on log-log axes: for simulated uniform points it falls from about 76 at 2 dimensions to 0.117 at 1,000 for L2, with L1 above and L-infinity below; for real digit pixels it falls more slowly, from 12.5 at 8 pixels to 3.2 at 64.](images/distance-concentration.svg)

*Contrast of distances against dimension. L1 keeps the most contrast and L-infinity the least. The real digit images, whose pixels are strongly correlated, lose contrast much more slowly than random points: what matters is the number of independent directions in the data, not the number of columns.*

---

## 2. Systematic Reference and Comparison Grids

### Choosing the Measure

| Situation | Reach for | Because |
| :--- | :--- | :--- |
| Embeddings from a trained model | Cosine, or normalize then dot product | length is usually an artefact of training |
| Text counts or TF-IDF | Cosine | a longer document has bigger counts but the same topic |
| Physical measurements in one unit each (and scaled) | Euclidean | length is a real size |
| Features with outliers or many irrelevant columns | Manhattan | one huge coordinate dominates a squared sum |
| "No feature may be off by more than $\varepsilon$" | Chebyshev | the worst coordinate is the constraint |
| A recommender trained with dot-product scores | Dot product (do not normalize) | the model uses length as popularity or confidence |
| Features on different scales | Standardize first, then any of the above | otherwise the big-unit column decides |

### The Calls

| Task | Call |
| :--- | :--- |
| A norm | `np.linalg.norm(x, ord=1)`, `ord=2` (default), `ord=np.inf`; `axis=1` for each row |
| Dot product of every row pair | `A @ B.T` |
| Normalize rows | `A / np.linalg.norm(A, axis=1, keepdims=True)` (guard the zero rows) |
| Pairwise distances | `sklearn.metrics.pairwise_distances(A, B, metric="euclidean")` (also `"manhattan"`, `"chebyshev"`, `"cosine"`) |
| Pairwise cosine similarity | `sklearn.metrics.pairwise.cosine_similarity(A, B)` (a zero row scores 0) |
| Length without overflow | `math.hypot(*x)` |

---

## 3. Real Case Study: "When Is Nearest Neighbor Meaningful?"

This case is documented in two papers and is not an outage. It is a result that changed how nearest-neighbour methods are used.

| What the papers say | Detail |
| :--- | :--- |
| The question | Beyer, Goldstein, Ramakrishnan and Shaft, "When Is 'Nearest Neighbor' Meaningful?", International Conference on Database Theory (ICDT), 1999 |
| The result | Under a broad set of conditions, much broader than independent and identically distributed dimensions, the distance to the nearest data point approaches the distance to the farthest one as the dimensionality increases (the paper's abstract) |
| The follow-up | Aggarwal, Hinneburg and Keim, "On the Surprising Behavior of Distance Metrics in High Dimensional Space", ICDT 2001. Its abstract notes that "in high dimensional space, the concept of proximity, distance or nearest neighbor may not even be qualitatively meaningful", and it examines the problem from the point of view of the distance metric used |

**What the simulation and the digits add.** Workflow 2 shows the effect and its limits: the median relative contrast of $L_2$ on uniform points falls from 75.743 at 2 dimensions to 0.117 at 1,000, and $L_1$ keeps more contrast than $L_2$, which keeps more than $L_\infty$ (0.145, 0.117, 0.089 at 1,000). On real digit images it falls from 12.548 at 8 pixels to 3.179 at all 64, a mild decline, because the 64 pixels are far from independent.

### What to Take From It

1. **The number of columns is not the dimension that matters.** Correlated features carry fewer independent directions, and contrast depends on those. Measure it on your own data before assuming the worst.
2. **Mind the norm.** In the simulation, $L_1$ held contrast better than $L_2$, and $L_\infty$ worst; if you do use a distance in many dimensions, it is a choice worth a test.
3. **A nearest-neighbour answer needs a contrast check.** If the ratio of the farthest to the nearest distance is close to 1, the "nearest" item is barely nearer than a random one, and a small change of metric will reorder the list.
4. **Reduce first.** Projecting to the few directions that carry the variation (Module 02) restores contrast and speeds the search.

---

## 4. Practical Hands-On Verification Workflows (Python 3.13 + NumPy 2.5 + scikit-learn 1.10)

The workflows were run locally; the library programs show what they printed.

### Workflow 1: Euclidean, Manhattan, Chebyshev and Cosine on Real Images

The 1,797 handwritten digits of scikit-learn (the UCI optical recognition set), 8 by 8 pixels. One-nearest-neighbour accuracy on 450 test images, then again after each test image is scaled by a random factor between 0.25 and 4, as if scanned with a different ink density:

```python
"""Euclidean distance against cosine on real images. Data: the 1,797 handwritten digits of scikit-learn (the UCI optical recognition set, Alpaydin and Kaynak), 8 by 8
pixels with 16 grey levels. One-nearest-neighbour classification with a fixed 75/25 split. Then the test images are scaled by a random factor between 0.25 and 4, as if
they were scanned with a different ink density or brightness: a scale change that cosine ignores and Euclidean distance does not."""
import numpy as np
from sklearn.datasets import load_digits
from sklearn.metrics import pairwise_distances
from sklearn.model_selection import train_test_split

X, y = load_digits(return_X_y=True)
Xtr, Xte, ytr, yte = train_test_split(X, y, test_size=0.25, stratify=y, random_state=0)
rng = np.random.default_rng(0)
factors = rng.uniform(0.25, 4.0, size=len(Xte))
Xte_scaled = Xte * factors[:, None]
print(f"images {X.shape}, grey levels {X.min():.0f} to {X.max():.0f}; train {len(Xtr)}, test {len(Xte)}; any all-zero image: {bool((np.linalg.norm(X, axis=1) == 0).any())}")
print(f"test images scaled by factors from {factors.min():.2f} to {factors.max():.2f}")


def accuracy(metric, test):
    d = pairwise_distances(test, Xtr, metric=metric)
    return (ytr[d.argmin(axis=1)] == yte).mean()


print("== 1-nearest-neighbour accuracy on the test images ==")
print(f"{'metric':<12}{'as scanned':>12}{'rescaled':>12}")
for metric in ("euclidean", "manhattan", "chebyshev", "cosine"):
    print(f"{metric:<12}{accuracy(metric, Xte):>12.4f}{accuracy(metric, Xte_scaled):>12.4f}")

print("== normalise first, then use Euclidean distance ==")
unit = lambda A: A / np.linalg.norm(A, axis=1, keepdims=True)
d_cos = pairwise_distances(Xte_scaled, Xtr, metric="cosine")
d_unit = pairwise_distances(unit(Xte_scaled), unit(Xtr))
print(f"same nearest neighbour for every test image: {bool((d_cos.argmin(axis=1) == d_unit.argmin(axis=1)).all())}")
print(f"largest gap between squared unit-vector distance and 2 * cosine distance: {np.abs(d_unit ** 2 - 2 * d_cos).max():.1e}")

print("== what the length of an image is ==")
norms = np.linalg.norm(X, axis=1)
print(f"length of the 1,797 images: smallest {norms.min():.2f}, median {np.median(norms):.2f}, largest {norms.max():.2f}")
for digit in (0, 1, 8):
    print(f"  mean length of the {digit}s: {norms[y == digit].mean():.2f}")
```

Observed output:

```text
images (1797, 64), grey levels 0 to 16; train 1347, test 450; any all-zero image: False
test images scaled by factors from 0.25 to 3.99
== 1-nearest-neighbour accuracy on the test images ==
metric        as scanned    rescaled
euclidean         0.9822      0.9022
manhattan         0.9822      0.9333
chebyshev         0.9667      0.9000
cosine            0.9800      0.9800
== normalise first, then use Euclidean distance ==
same nearest neighbour for every test image: True
largest gap between squared unit-vector distance and 2 * cosine distance: 1.7e-15
== what the length of an image is ==
length of the 1,797 images: smallest 46.83, median 62.14, largest 76.90
  mean length of the 0s: 60.33
  mean length of the 1s: 64.30
  mean length of the 8s: 63.23
```

![Grouped bars of nearest-neighbour accuracy for four distance measures on digits, as scanned and after rescaling. Cosine stays at 0.980; Euclidean falls from 0.982 to 0.902.](images/digits-rescaled.svg)

*A change of brightness costs Euclidean distance 8 points of accuracy and costs cosine nothing: cosine is unchanged by construction.*

What to notice: as scanned, Euclidean and Manhattan (0.9822) and cosine (0.9800) are about equal. After rescaling, cosine is exactly as accurate as before (0.9800) while Euclidean falls to 0.9022, Chebyshev to 0.9000 and Manhattan to 0.9333. Normalizing first and using Euclidean distance gave the same nearest neighbour as cosine for every test image. As scanned, the lengths of the images vary only between 46.83 and 76.90 (the 1s average 64.30 and the 0s 60.33), a narrow range, and Euclidean distance did as well as cosine. A factor of 16 between the largest and smallest rescaling is not narrow, and that is what broke it.

### Workflow 2: How Fast Distances Lose Contrast

```python
"""Distance concentration. Relative contrast = (farthest distance - nearest distance) / nearest distance, from one query to 1,000 points. Part 1 is a SIMULATION:
points drawn uniformly from the unit cube in d dimensions, 50 repeats per d. Part 2 is REAL data: the 64 pixels of scikit-learn's handwritten digits, using k randomly
chosen pixels (the 1,797 images, 50 random queries and pixel sets per k, each query against the other images; queries whose nearest image is identical on those pixels are skipped)."""
import numpy as np
from sklearn.datasets import load_digits

rng = np.random.default_rng(0)


def contrast(points, query, p):
    diff = np.abs(points - query)
    d = diff.max(axis=1) if p == np.inf else (diff ** p).sum(axis=1) ** (1 / p)
    return (d.max() - d.min()) / d.min()


print("== simulated: 1,000 uniform points, median relative contrast over 50 repeats ==")
print(f"{'d':>6}{'L1':>10}{'L2':>10}{'Linf':>10}")
for d in (2, 10, 100, 1000):
    rows = {p: [] for p in (1, 2, np.inf)}
    for _ in range(50):
        pts, q = rng.random((1000, d)), rng.random(d)
        for p in rows:
            rows[p].append(contrast(pts, q, p))
    print(f"{d:>6}" + "".join(f"{np.median(rows[p]):>10.3f}" for p in (1, 2, np.inf)))

print("== real: digit images, k random pixels, L2, median over queries ==")
X = load_digits().data
print(f"{'k':>6}{'contrast':>10}")
for k in (8, 16, 32, 64):
    vals = []
    for _ in range(50):
        cols = rng.choice(64, size=k, replace=False)
        i = rng.integers(len(X))
        others = np.delete(X[:, cols], i, axis=0)
        d = np.sqrt(((others - X[i, cols]) ** 2).sum(axis=1))
        if d.min() > 0:
            vals.append((d.max() - d.min()) / d.min())
    print(f"{k:>6}{np.median(vals):>10.3f}  ({len(vals)} usable queries)")
```

Observed output:

```text
== simulated: 1,000 uniform points, median relative contrast over 50 repeats ==
     d        L1        L2      Linf
     2    79.776    75.743    72.646
    10     3.573     2.940     2.313
   100     0.551     0.435     0.345
  1000     0.145     0.117     0.089
== real: digit images, k random pixels, L2, median over queries ==
     k  contrast
     8    12.548  (40 usable queries)
    16     5.741  (50 usable queries)
    32     4.001  (50 usable queries)
    64     3.179  (50 usable queries)
```

The first table is a **simulation**: uniform random points, chosen to show the mechanism. The second is **real**: random subsets of the digit pixels. Compare the two columns' trends, not their levels.

### Workflow 3: The Two Guards: A Zero Vector and a Tiny or Huge One

```python
"""Two numerical guards, shown on the machine. First, a zero vector in a cosine ranking: 0 / 0 is NaN, and NumPy's argmax treats NaN as the largest value, so the
NaN item is returned as the best match. Second, the length of a float32 vector whose entries are tiny or huge: np.linalg.norm squares the entries, math.hypot rescales."""
import math
import warnings

import numpy as np
from sklearn.metrics.pairwise import cosine_similarity

query = np.array([1.0, 2.0, 2.0])
items = np.array([[1.0, 2.0, 1.9], [0.0, 0.0, 0.0], [2.0, 0.0, -1.0]])

print("== a zero vector among the items ==")
with warnings.catch_warnings(record=True) as caught:
    warnings.simplefilter("always")
    naive = items @ query / (np.linalg.norm(items, axis=1) * np.linalg.norm(query))
print(f"naive cosine:     {naive}   warning: {caught[0].message if caught else 'none'}")
print(f"argmax of naive:  item {naive.argmax()}  (the zero vector wins)")
print(f"sorted, largest first: {sorted(naive.tolist(), reverse=True)}")
EPS = 1e-12
guarded = items @ query / (np.maximum(np.linalg.norm(items, axis=1), EPS) * np.linalg.norm(query))
print(f"guarded (norm at least {EPS}): {guarded.round(4)}   argmax: item {guarded.argmax()}")
print(f"scikit-learn cosine_similarity: {(cosine_similarity(query[None, :], items)[0].round(4) + 0.0)}   (a zero vector scores 0)")

print("== the length of a float32 vector ==")
for value in (1e-20, 1e-25, 1e25):
    x = np.array([value, value], dtype=np.float32)
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        print(f"entries {value:g}: np.linalg.norm {np.linalg.norm(x)!s:>12}   math.hypot {math.hypot(*x.astype(float)):.4e}   exact {math.sqrt(2) * value:.4e}")
```

Observed output:

```text
== a zero vector among the items ==
naive cosine:     [0.99967733        nan 0.        ]   warning: invalid value encountered in divide
argmax of naive:  item 1  (the zero vector wins)
sorted, largest first: [0.9996773256667957, nan, 0.0]
guarded (norm at least 1e-12): [0.9997 0.     0.    ]   argmax: item 0
scikit-learn cosine_similarity: [0.9997 0.     0.    ]   (a zero vector scores 0)
== the length of a float32 vector ==
entries 1e-20: np.linalg.norm 1.4142097e-20   math.hypot 1.4142e-20   exact 1.4142e-20
entries 1e-25: np.linalg.norm          0.0   math.hypot 1.4142e-25   exact 1.4142e-25
entries 1e+25: np.linalg.norm          inf   math.hypot 1.4142e+25   exact 1.4142e+25
```

What to notice: with a zero vector among the items, the naive cosine is `nan` and **`argmax` returns the zero vector as the best match**, because NumPy treats NaN as the largest value; sorting a list that holds a NaN gave an order in which the NaN sits between real scores, not at either end. The guard (a floor on the length) and scikit-learn's convention (a zero vector scores 0) both rank correctly. And `np.linalg.norm` squares the entries, so in float32 a vector of two 1e-25 entries has length **0.0** and one of two 1e25 entries has length **inf**; at 1e-20 the squares are subnormal and the length is right to only about 6 digits (1.4142097e-20 against 1.4142135e-20). `math.hypot` rescales and is right in all three cases.

---

## 5. Hands-On Exercises and Independent Challenge

### Practical Exercises

1. **Norm calculation and ordering.** For $\mathbf{v} = [2, -3, 6]^\top$ find $\lVert \mathbf{v} \rVert_1$, $\lVert \mathbf{v} \rVert_2$ and $\lVert \mathbf{v} \rVert_\infty$. Does $\lVert \mathbf{v} \rVert_\infty \le \lVert \mathbf{v} \rVert_2 \le \lVert \mathbf{v} \rVert_1$ hold for every vector, and why?
2. **Orthogonal decomposition.** For $\mathbf{u} = [4, 7]^\top$ and $\mathbf{v} = [2, 1]^\top$ compute the scalar projection of $\mathbf{u}$ on $\mathbf{v}$, the parallel part, the perpendicular part, and check that the perpendicular part is orthogonal to $\mathbf{v}$.
3. **Distance on the sphere.** Two unit vectors have cosine similarity $-0.5$. What is the angle, the Euclidean distance between them, and the largest possible distance between two unit vectors?
4. **Underflow.** A float32 vector has two entries of $10^{-25}$. What does `np.linalg.norm` return, why, and what does `math.hypot` do differently?
5. **Which document is nearest?** Word-count vectors $\mathbf{a} = (3, 0, 1)$, $\mathbf{b} = (6, 0, 2)$ (the same text repeated twice) and $\mathbf{d} = (1, 2, 0)$. Which of $\mathbf{b}$ and $\mathbf{d}$ is nearer to $\mathbf{a}$ by Euclidean distance, and which by cosine? Which answer would you want for a search engine?
6. **A distance that is not a metric.** Three unit vectors at 0, 45 and 90 degrees: compute the cosine distance $1 - \cos\theta$ for the pairs and test the triangle inequality. Then do it with the angle.

<details><summary>Answers</summary>

1. $\lVert \mathbf{v} \rVert_1 = 11$, $\lVert \mathbf{v} \rVert_2 = \sqrt{49} = 7$, $\lVert \mathbf{v} \rVert_\infty = 6$, so $6 \le 7 \le 11$. It holds for every vector: the largest entry's square is one term of the sum of squares, so $\lVert \mathbf{v} \rVert_\infty \le \lVert \mathbf{v} \rVert_2$; and $\lVert \mathbf{v} \rVert_1^2 = \lVert \mathbf{v} \rVert_2^2 + \sum_{i \ne j}|v_i||v_j| \ge \lVert \mathbf{v} \rVert_2^2$.
2. $\mathbf{u}^\top\mathbf{v} = 15$, $\mathbf{v}^\top\mathbf{v} = 5$. Scalar projection $15/\sqrt{5} = 6.7082$. Parallel part $3\,(2, 1) = (6, 3)$. Perpendicular part $(4, 7) - (6, 3) = (-2, 4)$, and $(-2)(2) + (4)(1) = 0$.
3. $\theta = \arccos(-0.5) = 120^\circ$; distance $\sqrt{2(1 - (-0.5))} = \sqrt{3} = 1.73205$; the largest distance occurs at cosine $-1$ (opposite vectors): $\sqrt{4} = 2$, in any dimension.
4. `np.linalg.norm` returned `0.0`: it squares each entry, $(10^{-25})^2 = 10^{-50}$ is below the smallest float32 number (about $1.4 \times 10^{-45}$), so the sum is 0. The true length is $1.4142 \times 10^{-25}$. `math.hypot` divides by the largest entry before squaring, so it never forms the tiny square. (At $10^{-20}$ the square, $10^{-40}$, is a subnormal float32, which still exists but with fewer digits: the program printed 1.4142097e-20.) A guard that treats a computed length of 0 as "no direction" would here treat a real, non-zero vector as the zero vector.
5. Euclidean distances: $\mathbf{b}$ is 3.1623 from $\mathbf{a}$ and $\mathbf{d}$ is 3.0000, so by distance **$\mathbf{d}$** is nearer, although it is about a different topic. Cosines: $\mathbf{b}$ 1.0000 and $\mathbf{d}$ 0.4243, so by cosine **$\mathbf{b}$** is nearer. A search engine wants $\mathbf{b}$: the same words in the same proportions.
6. $d(x, z) = 1.0000$ but $d(x, y) + d(y, z) = 0.5858$, so the triangle inequality fails. The angle gives 1.5708 on both sides, so it passes.

```python
"""The numbers behind the exercise answers of the lesson."""
import numpy as np

print("== exercise 1: v = (2, -3, 6) ==")
v = np.array([2.0, -3.0, 6.0])
print(f"L1 {np.abs(v).sum():.0f}, L2 {np.linalg.norm(v):.0f}, Linf {np.abs(v).max():.0f}")

print("== exercise 2: project u = (4, 7) on v = (2, 1) ==")
u, w = np.array([4.0, 7.0]), np.array([2.0, 1.0])
parallel = (u @ w) / (w @ w) * w
perp = u - parallel
print(f"u . v = {u @ w:.0f}, scalar projection {u @ w / np.linalg.norm(w):.4f}, parallel {parallel}, perpendicular {perp}, perpendicular . v = {perp @ w:.0f}")

print("== exercise 3: two unit vectors with cosine -0.5 ==")
c = -0.5
print(f"angle {np.degrees(np.arccos(c)):.0f} degrees, distance {np.sqrt(2 * (1 - c)):.5f}, largest possible distance {np.sqrt(2 * (1 - (-1))):.1f}")

print("== exercise 5: word counts of three documents ==")
a, b, d = np.array([3.0, 0.0, 1.0]), np.array([6.0, 0.0, 2.0]), np.array([1.0, 2.0, 0.0])
cos = lambda p, q: p @ q / (np.linalg.norm(p) * np.linalg.norm(q))
print(f"a = {a}, b = 2a = {b}, d = {d}")
print(f"cosine(a, b) {cos(a, b):.4f}, distance {np.linalg.norm(a - b):.4f}")
print(f"cosine(a, d) {cos(a, d):.4f}, distance {np.linalg.norm(a - d):.4f}")

print("== exercise 6: cosine distance and the triangle inequality ==")
x, y, z = (np.array([np.cos(t), np.sin(t)]) for t in np.radians([0, 45, 90]))
cd = lambda p, q: 1 - cos(p, q)
print(f"cosine distance: d(x, z) = {cd(x, z):.4f}, d(x, y) + d(y, z) = {cd(x, y) + cd(y, z):.4f}")
ad = lambda p, q: np.arccos(np.clip(cos(p, q), -1, 1))
print(f"angle (radians): d(x, z) = {ad(x, z):.4f}, d(x, y) + d(y, z) = {ad(x, y) + ad(y, z):.4f}")
```

```text
== exercise 1: v = (2, -3, 6) ==
L1 11, L2 7, Linf 6
== exercise 2: project u = (4, 7) on v = (2, 1) ==
u . v = 15, scalar projection 6.7082, parallel [6. 3.], perpendicular [-2.  4.], perpendicular . v = 0
== exercise 3: two unit vectors with cosine -0.5 ==
angle 120 degrees, distance 1.73205, largest possible distance 2.0
== exercise 5: word counts of three documents ==
a = [3. 0. 1.], b = 2a = [6. 0. 2.], d = [1. 2. 0.]
cosine(a, b) 1.0000, distance 3.1623
cosine(a, d) 0.4243, distance 3.0000
== exercise 6: cosine distance and the triangle inequality ==
cosine distance: d(x, z) = 1.0000, d(x, y) + d(y, z) = 0.5858
angle (radians): d(x, z) = 1.5708, d(x, y) + d(y, z) = 1.5708
```

</details>

### Independent Challenge

A recommender stores user and item embeddings and ranks items for a user by the dot product. After a retraining, popular items appear in nearly every list and niche items disappear, although offline accuracy is unchanged. A colleague proposes switching to cosine similarity. Using the ideas of this module, explain what may have changed, whether cosine is the right fix, and what you would check before choosing.

<details><summary>Architectural Discussion</summary>

**What may have changed.** The dot product is $\lVert \mathbf{u} \rVert \lVert \mathbf{v} \rVert \cos\theta$, so an item with a large embedding length is boosted for every user. Training with a dot-product objective often makes popular items longer; a retraining with a different regularization strength or number of steps can change how much length varies, and with it how much the ranking is a popularity ranking.

**Is cosine the fix?** It removes length from the ranking entirely, which removes the popularity boost but also any useful signal that the model stored in the length (confidence, quality). It is a change of the model's scoring rule, not a bug fix, and it should be tested against the metric that matters (for example a held-out ranking metric), not chosen to make the lists look more varied.

**What to check first.** The distribution of embedding lengths before and after the retraining; the correlation of item length with item popularity; the ranking metric under both rules on a held-out set; and, if cosine wins, normalize the vectors once at index time so the nearest-neighbour index can use the dot product, which equals cosine for unit vectors. Guard the normalization against zero vectors (Workflow 3).

</details>

---

## 6. Common Mistakes and Troubleshooting

- **Euclidean distance on unnormalized text or embedding vectors.** Length decides the ranking; normalize or use cosine (Workflow 1: 0.9022 against 0.9800 after a rescale).
- **Cosine on data that has not been centred.** With only positive measurements every cosine is high (the iris minimum was 0.8062), so small differences carry the signal; consider centring or standardizing first.
- **An unguarded division by a length.** A zero vector gives `nan`, and `argmax` returns it as the best match. Floor the length, or filter zero vectors at ingestion.
- **Trusting `np.linalg.norm` on float32 values of extreme size.** It squares first and can return 0.0 or inf; use float64 or `math.hypot`.
- **Using cosine distance where the triangle inequality is needed.** Use the angle or the Euclidean distance of the normalized vectors.
- **Assuming the metric you tuned in 50 dimensions works in 1,500.** Check the relative contrast of your own data; reduce dimensions first if it is near zero.
- **Mixing features of different scales.** The column in the largest unit decides a Euclidean distance. Standardize first.
- **Normalizing a dot-product model's vectors.** If the model was trained with the dot product, length may carry information. Test before removing it.

---

## 7. Operational Validation Checkpoints and Checkpoint Quiz

<details><summary><strong>Checkpoint 1: A semantic search returns the same few long documents for every query. What do you check?</strong></summary>

Whether the score is a raw dot product or a Euclidean distance on unnormalized vectors, so that length (a long document with big counts or a long embedding) wins regardless of direction. Compare the ranking with cosine or after normalizing, and look at the distribution of vector lengths.

</details>

<details><summary><strong>Checkpoint 2: Your top-k results contain a document with score <code>nan</code> at rank 1. What happened and how do you stop it?</strong></summary>

A zero vector (an empty document, a failed embedding) produced 0 / 0. NumPy's `argmax` treats NaN as the largest value, so it wins. Floor the length with a small epsilon or drop zero vectors when they are indexed, and alert on NaNs in scores.

</details>

<details><summary><strong>Checkpoint 3: Nearest-neighbour accuracy fell when you moved from 64 to 1,536 dimensions with the same metric. Is it a bug?</strong></summary>

Not necessarily: distances concentrate as dimensions grow. Measure the relative contrast on a sample of your data, compare $L_1$ and $L_2$, and try reducing the dimensions (PCA, Module 02) before the search.

</details>

### Checkpoint Quiz

1. What are the three rules every norm must obey?
2. Which ordering do $L_1$, $L_2$ and $L_\infty$ always satisfy?
3. For unit vectors, how does the Euclidean distance relate to the cosine?
4. Why is $1 - \cos\theta$ not a metric, and what can you use instead?
5. What does the dot product add to cosine, and when is that useful?
6. What is the relative contrast of distances, and what happens to it as the number of dimensions grows?

<details><summary>Answers</summary>

1. Non-negative and zero only for the zero vector; scaled by $|c|$ when the vector is scaled by $c$; the triangle inequality.
2. $\lVert \mathbf{x} \rVert_\infty \le \lVert \mathbf{x} \rVert_2 \le \lVert \mathbf{x} \rVert_1$.
3. $\lVert \hat{\mathbf{u}} - \hat{\mathbf{v}} \rVert^2 = 2 - 2\cos\theta$, so the three rankings agree.
4. It can break the triangle inequality (0, 45, 90 degrees: 1.0 against 0.5858). The angle $\arccos\cos\theta$, or the Euclidean distance of the normalized vectors, satisfies it.
5. Length: the product of the two lengths times the cosine. Useful when a model has learned to use length as confidence or popularity.
6. (Farthest minus nearest) / nearest distance from a query. It shrinks towards 0 as dimensions grow (0.117 at 1,000 dimensions for $L_2$ on uniform points), more slowly when the features are correlated.

</details>

---

## 8. Interview Practice

> [!interview]
> When would you use cosine similarity instead of Euclidean distance, and how are they related?

<details><summary>What a strong answer covers</summary>

- Cosine compares direction and ignores length; Euclidean distance reacts to both. Use cosine when length is an artefact (document length, image brightness, embedding norm), Euclidean when it is a real size.
- For unit vectors $\lVert \hat{\mathbf{u}} - \hat{\mathbf{v}} \rVert^2 = 2 - 2\cos\theta$, so after normalizing the two give the same ranking and the dot product too: normalize once at index time.
- A measured example: after rescaling test digits by 0.25 to 4, nearest-neighbour accuracy fell from 0.982 to 0.902 for Euclidean and stayed at 0.980 for cosine.

</details>

> [!interview]
> Your vector search returns nonsense for a small set of queries and a NaN score shows up in the logs. Walk me through it.

<details><summary>What a strong answer covers</summary>

- Suspect a zero (or near-zero) vector: cosine divides by a length, giving 0 / 0. NaN comparisons are false, so ranking code misbehaves (`argmax` returns the NaN item).
- Fix at the source (reject or flag empty embeddings at ingestion) and in the scorer (floor the length with an epsilon), and add a monitor on NaN or inf scores.
- Mention the float32 trap: `np.linalg.norm` squares entries, so extreme magnitudes give 0.0 or inf; `math.hypot` or float64 avoids it.

</details>

> [!interview]
> Why does k-nearest-neighbours get worse in very high dimensions, and what do you do about it?

<details><summary>What a strong answer covers</summary>

- Distance concentration: the relative gap between the nearest and the farthest point shrinks, so "nearest" is barely nearer than random (Beyer et al., 1999).
- It depends on the number of independent directions, not on the number of columns: correlated features lose contrast more slowly (the digit pixels did).
- Remedies: reduce dimensions (PCA or learned embeddings), try $L_1$ or a normalized dot product, learn a metric, and measure the contrast on your data before choosing.

</details>

---

## Further Reading and Sources

- [Beyer, Goldstein, Ramakrishnan and Shaft, "When Is 'Nearest Neighbor' Meaningful?" (ICDT 1999)](https://link.springer.com/chapter/10.1007/3-540-49257-7_15) — the result behind section 3.
- [Aggarwal, Hinneburg and Keim, "On the Surprising Behavior of Distance Metrics in High Dimensional Space" (ICDT 2001)](https://link.springer.com/chapter/10.1007/3-540-44503-X_27) — the effect of the choice of $L_p$ norm.
- [UCI Machine Learning Repository: Iris](https://archive.ics.uci.edu/dataset/53/iris) — the 150 flowers of the build-up (Fisher, 1936).
- [UCI Machine Learning Repository: Optical Recognition of Handwritten Digits](https://archive.ics.uci.edu/dataset/80/optical+recognition+of+handwritten+digits) — the digit images of Workflow 1, with `load_digits` in [scikit-learn](https://scikit-learn.org/stable/modules/generated/sklearn.datasets.load_digits.html).
- [scikit-learn: pairwise metrics, affinities and kernels](https://scikit-learn.org/stable/modules/metrics.html) — the distances and similarities the lesson calls, and how zero vectors are handled.
- [NumPy: `numpy.linalg.norm`](https://numpy.org/doc/stable/reference/generated/numpy.linalg.norm.html) — the `ord` argument and the formulas it uses.
- [Python: `math.hypot`](https://docs.python.org/3/library/math.html#math.hypot) — the length of a vector of any number of coordinates, computed without squaring tiny or huge entries.
- [Deisenroth, Faisal and Ong, *Mathematics for Machine Learning*](https://mml-book.github.io/) — chapter 3 covers norms, inner products, angles and projections.

## Cheat Sheet

> [!cheatsheet] Norms, dot products and cosine
> ### The moves
> - `np.linalg.norm(x, ord=1)`, `ord=2`, `ord=np.inf`: the three lengths; `axis=1` per row.
> - `A @ B.T`: every dot product at once.
> - `A / np.linalg.norm(A, axis=1, keepdims=True)`: unit rows (guard the zero rows).
> - `pairwise_distances(A, B, metric="cosine")` or `"euclidean"`, `"manhattan"`, `"chebyshev"`.
> - `cosine_similarity(A, B)`: a zero row scores 0 instead of NaN.
> - `math.hypot(*x)`: a length that does not overflow or underflow.
>
> ### Decide
> - Length is a real size: Euclidean. Length is an artefact (brightness, text length): cosine.
> - Normalize once at index time; then dot product, cosine and Euclidean give the same ranking.
> - A model trained with dot products: keep the lengths, test before normalizing.
> - Many correlated columns: measure the relative contrast on your own data before fearing the curse.
> - A bound that needs the triangle inequality: use the angle, not $1 - \cos\theta$.
>
> ### Numbers worth remembering
> - Versicolor (7.0, 3.2, 4.7, 1.4): L1 16.3, L2 9.126, Linf 7.0.
> - Doubling a flower: cosine stays 0.928, distance 4.004 became 5.412.
> - 150 flowers: 22,350 pair comparisons; 150 square roots once instead of 44,700.
> - Digits rescaled by 0.25 to 4: Euclidean 0.9822 to 0.9022; cosine 0.9800 unchanged.
> - Contrast at 1,000 dimensions (uniform points): L1 0.145, L2 0.117, Linf 0.089.
> - Unit vectors: squared distance = 2 - 2 cos (gap 6.1e-16).
>
> ### Traps
> - Zero vector: `0 / 0` is `nan`, and `argmax` returns it as the best match.
> - float32 `np.linalg.norm` of two 1e-25 entries: 0.0; of two 1e25: inf.
> - Cosine of positive-only data is high everywhere (iris minimum 0.8062).
> - Cosine distance fails the triangle inequality (1.0000 against 0.5858).
> - A column in big units decides a Euclidean distance.
>
> ### Before you ship
> - [ ] Decide whether length means something, and write the answer next to the metric.
> - [ ] Floor every length you divide by, and alert on NaN or inf scores.
> - [ ] Standardize features before a Euclidean distance.
> - [ ] Check the relative contrast of a sample of your data.
> - [ ] Test the metric on a held-out ranking, not on how the lists look.

## Next

Continue to **[Module 02: Eigenvalues, Eigenvectors, and Singular Value Decomposition (SVD)](../02-eigenvalues-eigenvectors-and-svd/README.md)**, where the directions a matrix stretches most give a way to reduce dimensions (PCA) and to rebuild data from a few directions.
