"""Figures of content/ml/05-feature-engineering-and-feature-stores/03-geospatial-features-distances-grids-and-geohashes.

Needs numpy, matplotlib. The pictures are drawn from the numbers the lesson's programs printed: pass the folder with the captured outputs
(p04_pitfalls.out.txt, p06_nearest_index.out.txt, p08_cell_leak.out.txt, city.out.txt). The map redraws the constructed city (the generator below is the lesson's
city.py, with the geohash code of geohash.py) and checks the number of homes against city.out.txt.

    python scripts/figures/ml/m05_03_geospatial.py <folder with the .out.txt files>
"""
import re
import sys
from math import atan2, cos, radians, sin, sqrt
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import style
from matplotlib.colors import LinearSegmentedColormap
from matplotlib.patches import Rectangle
from style import AMBER, AMBER_TEXT, INK, MUTED, PAPER, RED, SUBTLE, TINT

OUT = style.ROOT / "content/ml/05-feature-engineering-and-feature-stores/03-geospatial-features-distances-grids-and-geohashes/images"
style.setup()
BLUE = "#2b5f8a"
GREY = "#b8c3cf"
R = 6371.0088
ALPHABET = "0123456789bcdefghjkmnpqrstuvwxyz"


def haversine_km(lat1, lon1, lat2, lon2):
    phi1, phi2 = np.radians(lat1), np.radians(lat2)
    a = np.sin((phi2 - phi1) / 2) ** 2 + np.cos(phi1) * np.cos(phi2) * np.sin(np.radians(lon2 - lon1) / 2) ** 2
    return R * 2 * np.arctan2(np.sqrt(a), np.sqrt(1 - a))


def geohash_encode(lat, lon, length):
    """The lesson's geohash.py: alternate halving of the longitude range and the latitude range, five bits a character."""
    lat_range, lon_range, bits, chars, use_lon = [-90.0, 90.0], [-180.0, 180.0], [], [], True
    while len(chars) < length:
        rng, value = (lon_range, lon) if use_lon else (lat_range, lat)
        mid = (rng[0] + rng[1]) / 2
        if value >= mid:
            bits.append(1)
            rng[0] = mid
        else:
            bits.append(0)
            rng[1] = mid
        use_lon = not use_lon
        if len(bits) == 5:
            chars.append(ALPHABET[int("".join(map(str, bits)), 2)])
            bits = []
    return "".join(chars)


def geohash_bounds(code):
    lat_range, lon_range, use_lon = [-90.0, 90.0], [-180.0, 180.0], True
    for char in code:
        for shift in (4, 3, 2, 1, 0):
            rng = lon_range if use_lon else lat_range
            mid = (rng[0] + rng[1]) / 2
            rng[0 if (ALPHABET.index(char) >> shift) & 1 else 1] = mid
            use_lon = not use_lon
    return lat_range[0], lat_range[1], lon_range[0], lon_range[1]


CENTRE = (40.00, -100.00)
DISTRICTS = np.array([[40.00, -100.00], [40.06, -99.92], [39.94, -100.10], [40.10, -100.12], [39.90, -99.90], [40.02, -99.80]])
DISTRICT_EFFECT = np.array([25.0, -15.0, 10.0, -30.0, 20.0, -5.0])


def make_stops(n=300, seed=7):
    rng = np.random.default_rng(seed)
    return rng.uniform(39.85, 40.15, n), rng.uniform(-100.20, -99.75, n)


def make_city(n=8000, seed=0):
    """The lesson's city.py, unchanged: a constructed (synthetic) city."""
    rng = np.random.default_rng(seed)
    district = rng.choice(6, n, p=[0.30, 0.15, 0.20, 0.10, 0.10, 0.15])
    lat = DISTRICTS[district, 0] + rng.normal(0, 0.025, n)
    lon = DISTRICTS[district, 1] + rng.normal(0, 0.03, n)
    area = rng.gamma(9, 10, n).round()
    s_lat, s_lon = make_stops()
    to_stop = np.min(haversine_km(lat[:, None], lon[:, None], s_lat[None, :], s_lon[None, :]), axis=1)
    to_centre = haversine_km(lat, lon, *CENTRE)
    price = 150 + 1.2 * area - 6.0 * to_centre + 80 * np.exp(-to_stop / 0.5) + DISTRICT_EFFECT[district] + rng.normal(0, 20, n)
    return lat, lon, price.round(1)


def read(folder, name):
    return (Path(folder) / name).read_text(encoding="utf-8")


# ---------------------------------------------------------------------------------------------------------------------------------------------------------
def figure_degrees(folder):
    text = read(folder, "p04_pitfalls.out.txt")
    rows = re.findall(r"from latitude\s+(\d+), d =\s+([\d.]+): haversine\s+[\d.]+ km, flat map\s+[\d.]+ km, error ([+-][\d.]+)%", text)
    assert len(rows) == 8, rows
    fig = style.new_figure(7.4, 7.2)
    style.heading(fig, "A degree is not a fixed number of kilometres", "East-west, a degree shrinks with the cosine of the latitude.")
    ax = fig.add_axes([0.12, 0.54, 0.84, 0.30])
    lats = np.linspace(0, 85, 200)
    km = haversine_km(lats, 0, lats, 1)
    ax.fill_between(lats, km, 111.2, color=TINT, zorder=1)
    ax.axhline(111.2, color=RED, linewidth=2.2, zorder=3)
    ax.plot(lats, km, color=BLUE, linewidth=2.6, zorder=3)
    ax.text(3, 117, "a degree of latitude: 111.2 km", color=RED, fontsize=12, va="bottom")
    ax.text(60, 78, "a degree of longitude", color=BLUE, fontsize=12, ha="left")
    for lat in (0, 40, 60, 80):
        value = float(haversine_km(lat, 0, lat, 1))
        ax.scatter([lat], [value], s=44, color=BLUE, zorder=4, linewidths=0)
        ax.text(lat + (2 if lat == 0 else 0), value - (4 if lat == 0 else 9), f"{value:.1f}", ha="left" if lat == 0 else "center", va="top", fontsize=11, color=INK)
    ax.set_xlim(0, 85)
    ax.set_ylim(0, 135)
    ax.set_xlabel("latitude (degrees)")
    ax.set_ylabel("km in one degree")

    ax2 = fig.add_axes([0.12, 0.10, 0.84, 0.25])
    for start, colour, label in (("0", BLUE, "starting at latitude 0"), ("60", AMBER, "starting at latitude 60")):
        pts = [(float(d), float(e)) for s, d, e in rows if s == start]
        ax2.plot(range(len(pts)), [e for _, e in pts], color=colour, linewidth=2.4, marker="o", markersize=7, zorder=3, label=label)
        for k, (_, e) in enumerate(pts):
            if k >= 2:
                ax2.text(k + 0.07, e + (0.22 if start == "60" else -0.35), f"{e:+.2f}%", fontsize=11, color=AMBER_TEXT if start == "60" else BLUE, va="center")
    ax2.set_xticks(range(4))
    ax2.set_xticklabels(["0.1", "1", "10", "30"])
    ax2.set_xlim(-0.2, 3.6)
    ax2.set_ylim(-0.5, 4)
    ax2.set_xlabel("d: degrees of latitude and of longitude travelled north-east")
    ax2.set_ylabel("flat-map error (%)")
    ax2.legend(loc="upper left", frameon=False, fontsize=11)
    fig.text(0.04, 0.42, "The flat-map formula against haversine", fontsize=13, fontweight="bold", color=INK)
    style.save(fig, OUT / "degrees-are-not-kilometres.svg", "A degree of longitude shrinks with latitude, and a flat-map formula drifts on long distances",
               "Top: kilometres in one degree of longitude against latitude, falling from 111.2 km at the equator to 85.2 km at 40 degrees, 55.6 km at 60 and 19.3 km at 80, "
               "against a constant 111.2 km for a degree of latitude. Bottom: the error of the equirectangular flat-map formula against haversine for a north-east journey of "
               "0.1, 1, 10 and 30 degrees, from latitude 0 and from latitude 60; it is under 0.01 percent up to 1 degree and reaches 0.73 and 3.3 percent at 30 degrees.")


# ---------------------------------------------------------------------------------------------------------------------------------------------------------
def figure_map(folder):
    lat, lon, price = make_city()
    assert f"homes: {len(lat)}" in read(folder, "city.out.txt"), "the figure no longer matches city.out.txt"
    cells = np.array([geohash_encode(a, b, 5) for a, b in zip(lat, lon)])
    means = {c: price[cells == c].mean() for c in set(cells)}
    counts = {c: int((cells == c).sum()) for c in set(cells)}
    s_lat, s_lon = make_stops()
    cmap = LinearSegmentedColormap.from_list("price", ["#f3ece1", AMBER, "#7a3b04"])
    lo, hi = min(means.values()), max(means.values())
    fig = style.new_figure(7.4, 6.6)
    style.heading(fig, "A constructed city on a geohash grid", "Each cell is shaded by the mean price of its homes. Dots: 500 of the 8,000 homes.")
    ax = fig.add_axes([0.11, 0.15, 0.85, 0.70])
    for c, m in means.items():
        south, north, west, east = geohash_bounds(c)
        ax.add_patch(Rectangle((west, south), east - west, north - south, facecolor=cmap((m - lo) / (hi - lo)), edgecolor=PAPER, linewidth=1.0, zorder=1))
    rng = np.random.default_rng(1)
    pick = rng.choice(len(lat), 500, replace=False)
    ax.scatter(lon[pick], lat[pick], s=7, color=INK, alpha=0.55, linewidths=0, zorder=3)
    ax.scatter(s_lon, s_lat, s=22, marker="^", color=BLUE, zorder=4, linewidths=0, label="transit stop")
    ax.scatter([CENTRE[1]], [CENTRE[0]], s=150, marker="*", color=RED, zorder=5, linewidths=0, label="the centre")
    ax.set_xlim(-100.25, -99.70)
    ax.set_ylim(39.80, 40.20)
    ax.set_aspect(1 / cos(radians(40)))
    ax.set_xlabel("longitude")
    ax.set_ylabel("latitude")
    ax.legend(loc="upper right", frameon=True, facecolor=PAPER, edgecolor="none", fontsize=11)
    sparse = sum(1 for c in counts.values() if c <= 3)
    fig.text(0.04, 0.012, f"{len(means)} cells of about 5 km by 4 km, {min(counts.values())} to {max(counts.values())} homes each", fontsize=12, color=MUTED)
    style.save(fig, OUT / "city-geohash-map.svg", "A constructed city: homes, transit stops and the centre on a grid of geohash cells shaded by mean price",
               f"A map of latitude against longitude for the synthetic city. {len(means)} rectangular geohash cells of length 5 are shaded from pale to dark amber by the mean price of the homes inside. "
               "500 sample homes are black dots, 300 transit stops are blue triangles and the city centre is a red star. The darkest cells are the districts with the highest hidden effect.")


# ---------------------------------------------------------------------------------------------------------------------------------------------------------
def figure_nearest(folder):
    text = read(folder, "p06_nearest_index.out.txt")
    rows = [(int(a.replace(",", "")), int(b.replace(",", "")), int(c.replace(",", ""))) for a, b, c in
            re.findall(r"^\s*(\d[\d,]*)\s+[\d.]+\s+(\d[\d,]*)\s+(\d[\d,]*)\s+\d+x", text, flags=re.M)]
    assert len(rows) == 3, rows
    fig = style.new_figure(7.4, 5.0)
    style.heading(fig, "Nearest of many places: brute force against a grid", "Distance evaluations to find the nearest stop for 8,000 homes (a count, not a timing).")
    ax = fig.add_axes([0.14, 0.17, 0.82, 0.62])
    xs = np.arange(3)
    ax.bar(xs - 0.2, [r[1] for r in rows], width=0.38, color=GREY, zorder=3, label="brute force: every home against every stop")
    ax.bar(xs + 0.2, [r[2] for r in rows], width=0.38, color=AMBER, zorder=3, label="grid index: nearby cells only")
    for x, (n, brute, grid) in zip(xs, rows):
        ax.text(x - 0.2, brute * 1.25, f"{brute:,}", ha="center", fontsize=11, color=MUTED)
        ax.text(x + 0.2, grid * 1.25, f"{grid:,}", ha="center", fontsize=11, color=AMBER_TEXT)
    ax.set_yscale("log")
    ax.set_ylim(5e4, 6e9)
    ax.set_xticks(xs)
    ax.set_xticklabels([f"{r[0]:,} stops" for r in rows])
    ax.set_ylabel("haversine evaluations")
    ax.legend(loc="upper left", frameon=False, fontsize=11)
    style.save(fig, OUT / "nearest-search-cost.svg", "A grid index needs about the same number of distance evaluations however many stops there are; brute force grows with them",
               f"A bar chart on a log scale of distance evaluations to find the nearest stop for 8,000 homes. Brute force needs {rows[0][1]:,}, {rows[1][1]:,} and {rows[2][1]:,} for 300, 3,000 and 30,000 stops; "
               f"the grid index needs {rows[0][2]:,}, {rows[1][2]:,} and {rows[2][2]:,} and returns the same answers.")


# ---------------------------------------------------------------------------------------------------------------------------------------------------------
def figure_cell_leak(folder):
    text = read(folder, "p08_cell_leak.out.txt")
    rows = [tuple(float(v) for v in m.groups()) for m in re.finditer(r"^\s*(\d)\s+(\d+)\s+([\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)$", text, flags=re.M)]
    assert len(rows) == 4, rows
    fig = style.new_figure(7.4, 5.6)
    style.heading(fig, "A neighbourhood mean, fitted on all rows or inside the folds", "Held-out R-squared of price from floor area and the cell's mean price.")
    ax = fig.add_axes([0.13, 0.23, 0.82, 0.57])
    xs = np.arange(4)
    for x, (length, cells, per, naive, honest, truth) in zip(xs, rows):
        ax.plot([x, x], [honest, naive], color=RED, linewidth=2.2, alpha=0.5, zorder=2)
        ax.scatter([x], [naive], s=110, color=RED, zorder=4, linewidths=0, label="encoded from all rows first" if x == 0 else None)
        ax.scatter([x], [honest], s=110, color=BLUE, zorder=4, linewidths=0, label="encoded inside the folds" if x == 0 else None)
        ax.scatter([x], [truth], s=100, marker="D", color=INK, zorder=5, linewidths=0, label="test homes: the truth" if x == 0 else None)
    ax.set_xticks(xs)
    ax.set_xticklabels([f"length {int(r[0])}\n{int(r[1]):,} cells\n{r[2]:.1f} homes each" for r in rows], fontsize=11)
    ax.set_ylim(0.3, 1.0)
    ax.set_xlim(-0.5, 3.5)
    ax.set_ylabel("R-squared")
    ax.set_xlabel("geohash length")
    ax.legend(loc="lower left", frameon=False, fontsize=11)
    style.save(fig, OUT / "cell-mean-leak.svg", "A cell's mean price fitted on all rows first looks best at the finest grid, while the honest score falls",
               "For geohash lengths 4 to 7 (8, 80, 1,318 and 5,313 cells), three scores of a linear model on floor area and the cell's smoothed mean price. "
               f"Encoded from all rows first the cross-validated R-squared is {rows[0][3]:.2f}, {rows[1][3]:.2f}, {rows[2][3]:.2f} and {rows[3][3]:.2f}; inside the folds {rows[0][4]:.2f}, {rows[1][4]:.2f}, "
               f"{rows[2][4]:.2f} and {rows[3][4]:.2f}; on test homes {rows[0][5]:.2f}, {rows[1][5]:.2f}, {rows[2][5]:.2f} and {rows[3][5]:.2f}. At length 7 the gap between the two is about 0.5.")


if __name__ == "__main__":
    folder = sys.argv[1]
    OUT.mkdir(parents=True, exist_ok=True)
    figure_degrees(folder)
    figure_map(folder)
    figure_nearest(folder)
    figure_cell_leak(folder)
