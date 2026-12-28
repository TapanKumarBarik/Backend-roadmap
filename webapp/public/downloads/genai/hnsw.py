"""BackendRoadmap • Vector Databases and HNSW. Python 3.10+, standard library.
Run without options for the pencil trace, --benchmark for an actual small build.
Implements a teaching variant of Malkov & Yashunin (arXiv 1603.09320).
No concurrent updates, persistence, authorization or optimized vector kernels.
"""
from heapq import heappush, heappop
from math import log, ceil
from random import Random
from statistics import mean
from time import perf_counter
import argparse
import json

points = dict(S=(1,4), F=(3,1), A=(4,4), B=(6,4), C=(7,8), D=(8,6), T=(9,5), E=(10,1))
layers = [
    dict(S="AF", F="SA", A="SFBC", B="A", C="AD", D="CT", T="DE", E="T"),
    dict(S="F", F="SA", A="F"),
    dict(S="F", F="S"),
]


def distance(a, b):
    if len(a) != len(b):
        raise ValueError("dimension")
    return sum((x-y)**2 for x,y in zip(a,b))


def exact(q, vectors, k):
    pairs = [(distance(q, v), key) for key, v in vectors.items()]
    return sorted(pairs)[:k]


def search_layer(q, entries, graph, vectors, ef, trace=None, level=0):
    """Return sorted (squared distance, id) pairs plus distance evaluations."""
    seen = set(entries)
    frontier, best = [], []
    for key in sorted(seen):
        d = distance(q, vectors[key])
        heappush(frontier, (d, key))
        heappush(best, (-d, key))
    if ef < len(best) or ef < 1:
        raise ValueError("insufficient width")

    def snapshot(action):
        if trace is not None:
            trace.append(dict(level=level, action=action, seen=sorted(seen),
                              frontier=sorted(frontier), best=sorted((-d,i) for d,i in best)))

    snapshot("start")
    while frontier:
        score, key = frontier[0]
        if len(best) == ef and score > -best[0][0]:
            break
        heappop(frontier)
        for other in graph[key]:
            if other in seen:
                continue
            seen.add(other)
            d = distance(q, vectors[other])
            if len(best) < ef or d < -best[0][0]:
                heappush(frontier, (d,other))
                heappush(best, (-d,other))
                if len(best) > ef:
                    heappop(best)
        snapshot("expand " + str(key))
    snapshot("stop")
    return sorted((-d,i) for d,i in best), len(seen)


def search(q, vectors, maps, entry, k, ef, trace=None):
    if not 1 <= k <= ef:
        raise ValueError("Use 1 <= k <= ef")
    count = 0
    for level in reversed(range(len(maps))):
        hits, cost = search_layer(q, [entry], maps[level], vectors,
                                  1 if level else ef, trace, level)
        entry = hits[0][1]
        count += cost
    return hits[:k], count


def walk(width=2, cut=False, q=(9,4), k=1):
    maps = [layer.copy() for layer in layers]
    if cut:
        maps[0].update(C="A", D="T")
    trace = []
    hits, n = search(q, points, maps, "S", k, width, trace)
    return dict(trace=trace, hits=hits, scores=n, exact=exact(q,points,k))


class MiniHNSW:
    """Multilayer graph with local pruning. IDs must be unique and comparable."""
    def __init__(self, m=6, build_width=40, seed=7):
        if not 2 <= m <= build_width:
            raise ValueError("Use 2 <= M <= construction width")
        self.m, self.build_width = m, build_width
        self.rng = Random(seed)
        self.vectors, self.maps, self.entry = {}, [], None

    def select(self, center, candidates, limit):
        """Diversity heuristic, with no expansion or backfill."""
        chosen = []
        for d, key in exact(self.vectors[center], {i:self.vectors[i] for i in candidates}, len(candidates)):
            if all(distance(self.vectors[key], self.vectors[kept]) > d for kept in chosen):
                chosen.append(key)
                if len(chosen) == limit:
                    break
        return chosen

    def insert(self, key, vector):
        if key in self.vectors:
            raise ValueError("duplicate id")
        if self.entry is not None and len(vector) != len(self.vectors[self.entry]):
            raise ValueError("dimension")
        old_top = len(self.maps)-1
        height = int(-log(1-self.rng.random())/log(self.m))
        self.vectors[key] = tuple(vector)
        while len(self.maps) <= height:
            self.maps.append({})
        for level in range(height+1):
            self.maps[level][key] = []
        seeds = [self.entry]
        for level in range(old_top, -1, -1):
            graph = self.maps[level]
            width = 1 if level > height else self.build_width
            found, _ = search_layer(vector, seeds, graph, self.vectors, width)
            seeds = [i for _,i in found]
            if level > height:
                continue
            links = self.select(key, seeds, self.m)
            graph[key] = links
            cap = self.m if level else 2*self.m
            for other in links:
                graph[other].append(key)
                if len(graph[other]) > cap:
                    graph[other] = self.select(other, graph[other], cap)
        if height > old_top:
            self.entry = key

    def query(self, q, k, ef):
        if not self.maps:
            return [], 0
        return search(q, self.vectors, self.maps, self.entry, k, ef)


def benchmark(n=800, m=6, build_width=40, seed=7):
    rng = Random(seed)
    def vector():
        return tuple(rng.random() for _ in range(12))
    corpus = [vector() for _ in range(n)]
    queries = [vector() for _ in range(60)]
    k = 10
    graph = MiniHNSW(m,build_width,seed)
    start = perf_counter()
    for key, v in enumerate(corpus):
        graph.insert(key, v)
    print("Build seconds", round(perf_counter()-start,3), "layer sizes", [len(g) for g in graph.maps])
    for level, g in enumerate(graph.maps):
        assert all(len(adj) <= (m if level else 2*m) and i not in adj
                   and len(set(adj)) == len(adj) and all(j in g for j in adj) for i,adj in g.items())
    def ids(hits):
        return {i for _,i in hits}
    truth = [ids(exact(q, graph.vectors, k)) for q in queries]
    print("method      recall@10   mean scores   mean ms   p95 ms")
    for ef in [0,10,20,40,80]:
        scores, timings, recalls = [], [], []
        for idx,q in enumerate(queries):
            start = perf_counter()
            hits, work = graph.query(q,k,ef) if ef else (exact(q,graph.vectors,k),n)
            timings.append(1000*(perf_counter()-start))
            scores.append(work)
            recalls.append(len(ids(hits) & truth[idx])/len(truth[idx]))
        p95 = sorted(timings)[ceil(.95*len(timings))-1]
        label = f"ef={ef}" if ef else "scan"
        print(f"{label:10} {mean(recalls):10.3f} {mean(scores):12.1f} {mean(timings):9.3f} {p95:8.3f}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--benchmark", action="store_true")
    parser.add_argument("--json", action="store_true", help="Export the fixed walk cases")
    parser.add_argument("--n", type=int, default=800)
    parser.add_argument("--m", type=int, default=6)
    parser.add_argument("--build-width", type=int, default=40)
    parser.add_argument("--seed", type=int, default=7)
    args = parser.parse_args()
    assert exact((6,4),points,1) == [(0,"B")]
    assert exact((9,4),points,3) == [(1,"T"),(5,"D"),(9,"B")]
    assert walk(1)["hits"] == [(9,"B")] and walk(1)["scores"] == 10
    assert walk(2)["hits"] == [(1,"T")] and walk(2)["scores"] == 13
    assert walk(8,True)["hits"] == [(9,"B")]
    if args.benchmark:
        if args.n < 10:
            parser.error("Use at least 10 records")
        benchmark(args.n,args.m,args.build_width,args.seed)
    elif args.json:
        print(json.dumps([walk(w,cut,q) for q in [(9,4),(6,4),(7,8),(10,1)]
                          for cut in (False,True) for w in (1,2,3,8)]))
    else:
        for width in (1,2):
            result = walk(width)
            print("Width",width)
            for step in result["trace"]:
                print(step["level"], step["action"], "pending", step["frontier"], "kept", step["best"])
            print("Winner",result["hits"],"total scores",result["scores"],"exact",result["exact"])
        print("With C-D removed at width 8:", walk(8,True)["hits"])
