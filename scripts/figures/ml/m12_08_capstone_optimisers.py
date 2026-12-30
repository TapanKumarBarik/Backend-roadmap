"""Figures of content/ml/12-optimisation-for-ml/08-capstone-compare-optimisers-on-one-objective.

Needs numpy, scikit-learn and matplotlib. The capstone's own files (problem.py, reference_solution.py) are written by the lesson, so this script takes them from the
lesson's code blocks, runs the reference methods on the same two objectives and draws what it computed:

    python scripts/figures/ml/m12_08_capstone_optimisers.py WORKDIR     # WORKDIR is created; writes images/*.svg into the module

Nothing here is random: the data and the quadratic are seeded, so a figure drawn twice is the same file.
"""
import re
import sys
import warnings
from pathlib import Path

import numpy as np
from matplotlib.ticker import NullFormatter

sys.path.insert(0, str(Path(__file__).resolve().parent))
import style
from style import AMBER, AMBER_TEXT, INK, MUTED, RED, SUBTLE

MODULE = style.ROOT / "content/ml/12-optimisation-for-ml/08-capstone-compare-optimisers-on-one-objective"
OUT = MODULE / "images"
style.setup()
TEAL = "#1d7f72"
BLUE = "#2b5f8a"
warnings.simplefilter("ignore")


def extract_files(work):
    """Write problem.py and reference_solution.py from the python blocks of the lesson, found by the docstring on their first line."""
    work.mkdir(parents=True, exist_ok=True)
    text = (MODULE / "README.md").read_text(encoding="utf-8")
    wanted = {"problem.py": None, "reference_solution.py": None}
    for block in re.findall(r"```python\n(.*?)```", text, flags=re.S):
        for name in wanted:
            if block.startswith(f'"""{name}'):
                wanted[name] = block
    for name, code in wanted.items():
        if code is None:
            raise SystemExit(f"{name} is not in the lesson")
        (work / name).write_text(code, encoding="utf-8", newline="\n")


def by_hand_paths():
    """f(x, y) = (x^2 + 10 y^2) / 2 from (1, 1): gradient descent with step 0.1, 0.18 and 0.21."""
    fig = style.new_figure(7.0, 4.9)
    style.heading(fig, "Gradient descent on one valley, three step sizes", "f(x, y) = (x\u00b2 + 10 y\u00b2) / 2, start (1, 1), the minimum is (0, 0)")
    ax = fig.add_axes([0.12, 0.13, 0.84, 0.66])
    gx, gy = np.meshgrid(np.linspace(-0.1, 1.15, 200), np.linspace(-2.15, 1.65, 200))
    ax.contour(gx, gy, (gx ** 2 + 10 * gy ** 2) / 2, levels=[0.05, 0.2, 0.5, 1.0, 2.0, 4.0, 8.0, 14.0], colors=style.RULE, linewidths=1.0)
    for step, color, marker, label, steps in ((0.1, BLUE, "o", "step 0.1 = 1/L: 63 steps", 8), (0.18, TEAL, "s", "step 0.18: 36 steps", 8), (0.21, RED, "^", "step 0.21 > 2/L: blows up", 5)):
        x, y, xs, ys = 1.0, 1.0, [1.0], [1.0]
        for _ in range(steps):
            x, y = x - step * x, y - 10 * step * y
            xs.append(x)
            ys.append(y)
        ax.plot(xs, ys, color=color, marker=marker, markersize=6, linewidth=1.8, label=label)
    ax.plot([0], [0], "*", color=INK, markersize=13, zorder=5)
    ax.set_xlim(-0.1, 1.15)
    ax.set_ylim(-2.15, 1.65)
    ax.set_xlabel("x (curvature 1: gentle)")
    ax.set_ylabel("y (curvature 10: steep)")
    ax.legend(loc="lower right", frameon=False, fontsize=12, ncols=1)
    style.save(fig, OUT / "by-hand-paths.svg", "Gradient descent on an elongated valley with three step sizes",
               "Contour lines of a valley that is gentle along x and ten times steeper along y. With step 0.1 the iterate drops to y = 0 at once and then creeps along x. "
               "With step 0.18 it zigzags across the valley with shrinking swings and arrives sooner. With step 0.21 each swing across the valley is 10 percent larger than the last.")


def convergence(m, X, y):
    """f - f* against iteration, for the five methods at their tuned step, on both objectives."""
    from problem import LAM, MAX_ITER, TOL, quadratic_problem
    A, b = quadratic_problem()
    problems = (("regularised logistic regression", m.make_logistic(X, y, LAM), np.zeros(X.shape[1])), ("quadratic, condition number 1,000", m.make_quadratic(A, b), np.zeros(len(b))))
    styles = {"gradient descent": (MUTED, "o"), "momentum": (BLUE, "s"), "nesterov": (TEAL, "^"), "adam": (AMBER_TEXT, "D"), "newton": (RED, "*")}
    fig = style.new_figure(7.0, 7.4)
    style.heading(fig, "How fast each method closes the gap", "Gap f - f* at the best step on the grid; dotted line: the 1e-6 tolerance")
    summary = []
    for index, (title, obj, w0) in enumerate(problems):
        ax = fig.add_axes([0.13, 0.54 - 0.45 * index, 0.82, 0.31])
        f_star = m.optimum(obj, w0)[1]
        for name, optimiser, grid in (("gradient descent", m.gradient_descent, m.STEPS / obj.L), ("momentum", m.momentum, m.STEPS / obj.L), ("nesterov", m.nesterov, m.STEPS / obj.L),
                                      ("adam", m.adam, m.ADAM_STEPS), ("newton", None, None)):
            if optimiser is None:
                history = m.newton(obj, w0, stop=m.stopper(f_star))[1]
            else:
                history = optimiser(obj, w0, m.tuned(optimiser, obj, w0, f_star, grid), MAX_ITER, stop=m.stopper(f_star))[1]
            gap = np.maximum(history - f_star, 1e-9)
            k = np.arange(len(gap))
            color, marker = styles[name]
            ax.plot(k[1:], gap[1:], color=color, linewidth=2.0, marker=marker, markevery=max(1, len(gap) // 6), markersize=9 if name == "newton" else 6,
                    label=f"{name}: {m.iterations_to_tolerance(history, f_star):,}")
            summary.append(f"{title}: {name} {m.iterations_to_tolerance(history, f_star)} iterations")
        ax.axhline(TOL, color=SUBTLE, linewidth=1.3, linestyle=(0, (2, 3)))
        ax.set_xscale("log")
        ax.set_yscale("log")
        ax.set_ylim(3e-9, 3)
        ax.set_xlim(0.9, 6000)
        ax.set_title(title, fontsize=12, loc="left", color=INK)
        ax.set_xlabel("iteration" if index else "")
        ax.set_ylabel("f - f*")
        ax.grid(True, axis="y")
        ax.legend(loc="lower left", frameon=False, fontsize=11, title="iterations to 1e-6", title_fontsize=11, ncols=1, borderaxespad=0.2, labelspacing=0.25)
    style.save(fig, OUT / "convergence-curves.svg", "Convergence curves of five optimisers on two objectives",
               "Two panels on log scales, f minus f-star against iteration. On both objectives Newton reaches the tolerance in 8 and 1 iterations. Momentum, Nesterov and Adam need a few hundred "
               "iterations on both. Gradient descent needs 210 on the logistic loss and 3,293 on the quadratic of condition number 1,000.")
    return summary


def step_cliff(m):
    """Gap after 3,000 iterations against the step, in units of 1/L, with the predicted stability edge of each method."""
    from problem import quadratic_problem
    A, b = quadratic_problem()
    obj, w0 = m.make_quadratic(A, b), np.zeros(len(b))
    f_star = m.optimum(obj, w0)[1]
    beta = 0.9
    ratios = np.geomspace(0.1, 6.0, 90)
    series = (("gradient descent", m.gradient_descent, {}, 2.0, MUTED), ("momentum, beta 0.9", m.momentum, {"beta": beta}, 2 * (1 + beta), BLUE),
              ("nesterov, beta 0.9", m.nesterov, {"beta": beta}, (2 + 2 * beta) / (1 + 2 * beta), TEAL))
    fig = style.new_figure(7.0, 4.7)
    style.heading(fig, "The cliff at the divergence edge", "Quadratic, condition number 1,000: gap f - f* after 3,000 iterations")
    ax = fig.add_axes([0.14, 0.15, 0.81, 0.62])
    for name, optimiser, kwargs, edge, color in series:
        gaps = []
        for ratio in ratios:
            with np.errstate(all="ignore"):
                history = optimiser(obj, w0, ratio / obj.L, 3000, **kwargs)[1]
            value = history[-1] - f_star
            gaps.append(1e12 if not np.isfinite(value) else float(np.clip(value, 1e-12, 1e12)))
        ax.plot(ratios, gaps, color=color, linewidth=2.2, label=name, linestyle=(0, (5, 2)) if name.startswith("nesterov") else "-")
        ax.axvline(edge, color=color, linewidth=1.3, linestyle=(0, (4, 3)))
        ax.text(edge * 1.02, 2e-10, f"{edge:.2f}", color=color, fontsize=12, rotation=90, va="bottom", ha="left")
    ax.set_xscale("log")
    ax.set_yscale("log")
    ax.set_xlim(0.1, 6.0)
    ax.set_ylim(1e-12, 1e12)
    ax.set_xticks([0.1, 0.3, 1, 2, 4])
    ax.set_xticklabels(["0.1", "0.3", "1", "2", "4"])
    ax.xaxis.set_minor_formatter(NullFormatter())
    ax.set_xlabel("step size in units of 1/L (L = largest eigenvalue)")
    ax.set_ylabel("gap after 3,000 iterations")
    ax.grid(True, axis="y")
    ax.legend(loc="upper left", frameon=False, fontsize=12)
    style.save(fig, OUT / "step-size-cliff.svg", "Gap after 3,000 iterations against step size, for three methods",
               "On log scales, the gap after 3,000 iterations falls as the step grows (a small step is too slow to arrive), reaches a floor, then shoots up by many orders of magnitude at a sharp edge. "
               "The dashed vertical lines mark the edges from the formulas: 2 over L for gradient descent, 3.80 over L for momentum with beta 0.9 and 1.36 over L for Nesterov with beta 0.9. "
               "The curves turn upward exactly at their lines.")


def kappa_scan(m):
    """Iterations to tolerance against the condition number, for gradient descent, Nesterov (beta from kappa) and Newton."""
    from problem import MAX_ITER, quadratic_problem
    kappas = [10, 30, 100, 300, 1_000, 3_000, 10_000]
    rows = []
    for kappa in kappas:
        A, b = quadratic_problem(kappa=float(kappa))
        obj, w0 = m.make_quadratic(A, b), np.zeros(len(b))
        f_star = m.optimum(obj, w0)[1]
        beta = (np.sqrt(kappa) - 1) / (np.sqrt(kappa) + 1)
        count = lambda history: m.iterations_to_tolerance(history, f_star)
        rows.append((count(m.gradient_descent(obj, w0, 1 / obj.L, MAX_ITER * 5, stop=m.stopper(f_star))[1]), count(m.nesterov(obj, w0, 1 / obj.L, MAX_ITER, beta=beta, stop=m.stopper(f_star))[1]),
                     count(m.newton(obj, w0, stop=m.stopper(f_star))[1])))
    gd, nag, nt = (np.array(column, dtype=float) for column in zip(*rows))
    fig = style.new_figure(7.0, 4.7)
    style.heading(fig, "Iterations against the condition number", "Quadratics with 20 unknowns, eigenvalues from 1 to kappa, tolerance 1e-6")
    ax = fig.add_axes([0.14, 0.15, 0.81, 0.62])
    ax.plot(kappas, gd, color=MUTED, linewidth=2.2, marker="o", markersize=6, label="gradient descent, step 1/L")
    ax.plot(kappas, nag, color=TEAL, linewidth=2.2, marker="^", markersize=7, label="Nesterov, beta from kappa")
    ax.plot(kappas, nt, color=RED, linewidth=2.2, marker="*", markersize=10, label="Newton")
    guide = np.array(kappas, dtype=float)
    ax.plot(kappas, gd[0] * guide / guide[0], color=SUBTLE, linewidth=1.3, linestyle=(0, (4, 3)), label="guide: grows like kappa")
    ax.plot(kappas, nag[0] * np.sqrt(guide / guide[0]), color=SUBTLE, linewidth=1.3, linestyle=(0, (1, 2)), label="guide: grows like sqrt(kappa)")
    ax.set_xscale("log")
    ax.set_yscale("log")
    ax.set_xlabel("condition number kappa")
    ax.set_ylabel("iterations to f - f* <= 1e-6")
    ax.set_ylim(0.8, 3e6)
    ax.grid(True, axis="y")
    ax.legend(loc="upper left", frameon=False, fontsize=12)
    style.save(fig, OUT / "condition-number-scan.svg", "Iterations to the tolerance against the condition number",
               "On log scales, gradient descent needs 55 iterations at condition number 10 and 46,503 at 10,000, a line that rises with slope close to 1. Nesterov with its tuned momentum rises with slope close to one half, "
               "from 21 to 827. Newton needs one iteration at every condition number.")
    return list(zip(kappas, gd, nag, nt))


def main(work):
    extract_files(work)
    sys.path.insert(0, str(work))
    import reference_solution as m
    from problem import load_data
    X, y = load_data()
    by_hand_paths()
    for line in convergence(m, X, y):
        print(line)
    step_cliff(m)
    for row in kappa_scan(m):
        print(row)


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    main(Path(sys.argv[1]).resolve())
