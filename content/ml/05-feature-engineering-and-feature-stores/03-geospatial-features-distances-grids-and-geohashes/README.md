# Geospatial Features: Distances, Grids and Geohashes

## What You Will Learn

- Compute the great-circle (haversine) distance between two points by hand and in code, and check it against a published worked example (6161.6 km) and against two independent implementations.
- Turn latitude and longitude into features a model can use: a distance to a place, a distance to the nearest of many places, and a grid or geohash cell, with the gain of each measured (a linear model went from 0.405 to 0.866 held-out R-squared).
- Compute a neighbourhood average of the target inside the folds, and measure the leak when you do not: at the finest grid the leaky score was 0.895 while the truth was 0.408.

## Before You Start

- [Scikit-learn pipelines and ColumnTransformer](../05-sklearn-pipelines-and-column-transformers/README.md) for why every step that learns from data lives inside one pipeline. Section 9 uses it.
- [High-cardinality categoricals and interaction features](../02-high-cardinality-categoricals-and-interaction-features/README.md) for target encoding inside folds. A grid cell is a high-cardinality category, and Section 8 repeats that lesson's measurement with places.
- [Track 01, Module 03: Cross-Validation](../../01-ml-foundations-and-evaluation/03-cross-validation-k-fold-stratified-and-time-based/README.md) for folds, and for what a fold is meant to imitate.
- [Ordinary least squares](../../03-linear-models-and-svm/00-ordinary-least-squares-and-normal-equation/README.md) for a linear model and R-squared (1 is perfect, 0 is no better than the mean).
- You need sine, cosine and an angle in radians. Section 1 shows each step with numbers. The first four programs use the standard library only.

## How to Read This Lesson

| Level | Sections | Reading time | You will be able to |
|---|---|---:|---|
| Core | In 60 Seconds, Why This Matters, and sections 1 to 4 | about 13 minutes | Compute a great-circle distance by hand, know why degrees are not kilometres, add a distance feature, and halve a map into a geohash by hand |
| Hands-on | 5 to 10 and the Practice block | about 16 minutes of reading, plus the programs and exercises | Check a distance function against independent ones, find the nearest of many places fast, write a geohash encoder, average the target by cell without a leak, and serve it |
| Advanced | 11 and 12 and the advanced practice | optional, about 4 minutes | Explain why the law of cosines fails for short distances, and why random folds overstate how well a model does in a place it has not seen |

Reading time counts the prose at 210 words a minute (the figure the site uses), with code and its output left out; running the programs and doing the practice takes longer.

## In 60 Seconds

Latitude and longitude are two numbers, and they are not ordinary ones. A degree of longitude is a different length at every latitude, longitude wraps around at 180 degrees, and the useful question is almost never "what is the latitude" but "how far, and from what". So you turn the pair into something a model can use: the **great-circle distance** to a place that matters (the centre, a station), the distance to the nearest of many places, or a **grid cell** (a geohash is a grid cell written as a short string) whose average outcome you learn from the training rows. The distance is a formula you can write in six lines and check against a published value. The cell average is a target encoding, with the same danger as in the previous lesson: if a cell's average includes the rows it is then used to score, the result is fiction. The number that tells you it worked: in the constructed city below, a linear model on latitude, longitude and floor area scores 0.405 on held-out homes, and 0.866 with a distance to the centre and to the nearest transit stop added.

| Columns given to the model (constructed city, 5 seeds) | Linear, R-squared | Boosted trees, R-squared |
|---|---:|---:|
| latitude, longitude, floor area | 0.405 | 0.858 |
| plus distance to the centre | 0.832 | 0.862 |
| plus distance to the nearest stop | 0.866 | 0.886 |

![A map of a constructed city: geohash cells shaded from pale to dark amber by mean price, 500 homes as dots, 300 transit stops as blue triangles and the centre as a red star.](images/city-geohash-map.svg)

*The constructed city this lesson uses. Darker cells have a higher mean price.*

> [!TIP]
> **The Golden Rule of Spatial Features:** **Turn coordinates into distances and cells with a formula you have checked against a known value, never subtract raw degrees, and learn any average of the target by cell inside the folds.** A coordinate pair is a point on a sphere. Treating it as two flat numbers is right only for a few kilometres and nowhere near the 180th meridian or the poles.

---

## Why This Matters (Core)

A constructed scenario, not a documented incident: a team predicts delivery times from the latitude and longitude of the address. A linear model gets two numbers per order and fits a tilted plane through the city; the plane says delivery gets slower as you go north, which is not what a city looks like. A boosted-tree model does better, because trees can cut the map into rectangles, and then someone adds a "neighbourhood average delivery time" by cutting the map into very small squares, and the cross-validated score jumps. The first model lacks a way to say "far from the depot". The second reports a score made of each order's own delivery time. Both problems are common in tables with an address, a store, a sensor or a vehicle, and both can be measured.

Three published pages give the facts the lesson relies on. Wikipedia's Haversine formula page says the result cannot be guaranteed correct to better than 0.5%, because the Earth is not a sphere, and it works one example from the White House to the Eiffel Tower to 6161.6 km on a sphere against a geodesic distance on the WGS84 ellipsoid of about 6177.45 km (Section 1 reproduces both). Wikipedia's Geohash page says that a longer shared prefix means the points are closer together, and that the reverse is not guaranteed: two points can be very close and share a short prefix or none (Section 7 measures it).

The city in this lesson is **synthetic**: generated from a seed around latitude 40.0 and longitude -100.0, with invented prices. It is not a real place. The previous lesson was about columns with many values; this one is about the column pair that looks numeric and is not. The lesson after it covers text and time.

---

## 1. By Hand: Distance Between Two Points (Core)

**The problem.** How far apart are two places given as latitude and longitude? Start with the easy case. Two points on the same meridian (the same longitude) differ only in latitude, and the distance is an arc of a circle: radius times the angle in **radians**. One degree is $\pi/180$ radians, so with the mean Earth radius $R = 6371.0088$ km, one degree of latitude is $6371.0088 \times \pi/180 = 111.2$ km. That number is worth remembering.

When both coordinates differ, the **haversine formula** gives the angle $\theta$ between the two points as seen from the centre of the Earth. Wikipedia's page works it for the White House and the Eiffel Tower, with its average radius of 6371.2 km:

| Place | Latitude $\varphi$ | Longitude $\lambda$ |
|---|---:|---:|
| White House (point 1) | 38.898 N | 77.037 W (that is, -77.037) |
| Eiffel Tower (point 2) | 48.858 N | 2.294 E |

$$\text{hav}(\theta) = \sin^2\!\left(\frac{\Delta\varphi}{2}\right) + \cos\varphi_1 \cos\varphi_2 \,\sin^2\!\left(\frac{\Delta\lambda}{2}\right), \qquad d = R\,\theta, \quad \theta = 2\arcsin\sqrt{\text{hav}(\theta)}$$

| Symbol | Meaning | Here |
|---|---|---|
| $\varphi_1, \varphi_2$ | latitudes of the two points, in radians | 38.898 and 48.858 degrees |
| $\Delta\varphi$ | difference of the latitudes | $9.960$ degrees $= 0.17383$ rad |
| $\Delta\lambda$ | difference of the longitudes | $79.331$ degrees $= 1.38459$ rad |
| $\text{hav}(\theta)$ | haversine of the angle, $\sin^2(\theta/2)$ | $a = 0.21616$ |
| $\theta$ | the angle between the two points, seen from the centre | $0.96711$ rad $= 55.411$ degrees |
| $R$ | radius of the sphere | 6371.2 km |
| $d$ | the distance along the surface | the answer |

Substitute. The north-south term is $\sin^2(0.17383 / 2) = 0.00754$. The east-west term is $\cos 38.898^\circ \times \cos 48.858^\circ \times \sin^2(1.38459 / 2) = 0.7783 \times 0.6579 \times 0.4074 = 0.20862$. Their sum is $a = 0.21616$, so $\theta = 2\arcsin\sqrt{0.21616} = 0.96711$ rad and $d = 0.96711 \times 6371.2 = 6161.6$ km.

Questions to work through before you read on:

- **Why radians?** `sin` and `cos` in every language take radians. Passing degrees gives a number that looks like a distance and is wrong; the debugging program of Section 10 shows it.
- **Which radius?** A sphere has one, the Earth does not. 6371.2 km and 6371.0088 km (the WGS84 mean radius, the value on Wikipedia's Great-circle distance page) differ by 0.003%, and the pair changes from 6161.6 to 6161.4 km.
- **How wrong is a sphere?** The same pair on the WGS84 ellipsoid is 6177.45 km, so the sphere is 16 km short: 0.26%. Section 5 measures the error over thousands of pairs.
- **What does the formula do at 0 and at the far side of the Earth?** The same point gives 0; opposite points give half the circumference, $\pi R$.

The program does all of it with the standard library only, and checks the published value:

```python
"""Great-circle distance by hand: the haversine formula, checked against a published worked example.

Standard library only, so it runs in the page. Points are in degrees; the code converts them to radians.
"""
from math import asin, atan2, cos, pi, radians, sin, sqrt


def haversine_km(lat1, lon1, lat2, lon2, radius_km=6371.0088):
    """Distance along the surface of a sphere between two points given as (latitude, longitude) in degrees."""
    phi1, phi2 = radians(lat1), radians(lat2)
    d_phi, d_lambda = phi2 - phi1, radians(lon2 - lon1)
    a = sin(d_phi / 2) ** 2 + cos(phi1) * cos(phi2) * sin(d_lambda / 2) ** 2     # a = hav(central angle)
    return radius_km * 2 * atan2(sqrt(a), sqrt(1 - a))                            # 2 * asin(sqrt(a)), written to stay stable near a = 1


# The worked example on Wikipedia's "Haversine formula" page: the White House and the Eiffel Tower, with the average radius 6371.2 km.
white_house, eiffel = (38.898, -77.037), (48.858, 2.294)
print("White House to Eiffel Tower, R = 6371.2 km:", round(haversine_km(*white_house, *eiffel, radius_km=6371.2), 1), "km (the page: 6161.6)")
print("same pair, R = 6371.0088 km (mean radius):  ", round(haversine_km(*white_house, *eiffel), 1), "km")

# Sanity checks that need no table: a point to itself, one degree of latitude, one degree of longitude at three latitudes, half the globe.
print("\nsame point twice:", haversine_km(40, -100, 40, -100), "km")
print("one degree of latitude:", round(haversine_km(40, -100, 41, -100), 2), "km")
print("one degree of longitude at latitude 0, 40, 60:", [round(haversine_km(lat, -100, lat, -99), 2) for lat in (0, 40, 60)], "km")
print(f"opposite sides of the Earth: {haversine_km(0, 0, 0, 180):.1f} km (pi x R = {pi * 6371.0088:.1f})")

# The same distance for the published pair, one term at a time, so each symbol of the formula can be seen (R = 6371.2 km).
phi1, phi2 = radians(white_house[0]), radians(eiffel[0])
d_phi, d_lambda = phi2 - phi1, radians(eiffel[1] - white_house[1])
term_north_south = sin(d_phi / 2) ** 2
term_east_west = cos(phi1) * cos(phi2) * sin(d_lambda / 2) ** 2
a = term_north_south + term_east_west
theta = 2 * asin(sqrt(a))
print(f"\ndelta phi = {d_phi:.5f} rad ({d_phi * 180 / pi:.3f} degrees), delta lambda = {d_lambda:.5f} rad ({d_lambda * 180 / pi:.3f} degrees)")
print(f"sin^2(delta phi / 2) = {term_north_south:.5f}")
print(f"cos(phi1) cos(phi2) sin^2(delta lambda / 2) = {cos(phi1):.4f} x {cos(phi2):.4f} x {sin(d_lambda / 2) ** 2:.4f} = {term_east_west:.5f}")
print(f"hav(theta) = a = {a:.5f}; theta = 2 asin(sqrt(a)) = {theta:.5f} rad = {theta * 180 / pi:.3f} degrees")
print(f"distance = {theta:.5f} x 6371.2 = {theta * 6371.2:.1f} km")
```

**Observed output (Python 3.13.14; the Run button in the page prints the same text):**

```text
White House to Eiffel Tower, R = 6371.2 km: 6161.6 km (the page: 6161.6)
same pair, R = 6371.0088 km (mean radius):   6161.4 km

same point twice: 0.0 km
one degree of latitude: 111.2 km
one degree of longitude at latitude 0, 40, 60: [111.2, 85.18, 55.6] km
opposite sides of the Earth: 20015.1 km (pi x R = 20015.1)

delta phi = 0.17383 rad (9.960 degrees), delta lambda = 1.38459 rad (79.331 degrees)
sin^2(delta phi / 2) = 0.00754
cos(phi1) cos(phi2) sin^2(delta lambda / 2) = 0.7783 x 0.6579 x 0.4074 = 0.20862
hav(theta) = a = 0.21616; theta = 2 asin(sqrt(a)) = 0.96711 rad = 55.411 degrees
distance = 0.96711 x 6371.2 = 6161.6 km
```

What to notice:

- **The published value is reproduced.** 6161.6 km with R = 6371.2, exactly the number on the page, and 6161.4 km with the mean radius.
- **The hand steps match.** 0.00754 and 0.20862 add to 0.21616; the angle is 0.96711 radians, 55.411 degrees.
- **The sanity checks need no table.** A point to itself is 0 km, one degree of latitude is 111.2 km, and opposite sides of the Earth are 20015.1 km, which is $\pi R$.
- **One degree of longitude is not 111.2 km.** It is 111.2 km at the equator, 85.18 at latitude 40 and 55.6 at latitude 60. The next section is about that.

---

## 2. Degrees Are Not Kilometres (Core)

Coordinates in degrees invite arithmetic that is wrong in three ways. All three are measured here with the standard library only.

![Top: kilometres in one degree of longitude against latitude, 111.2 at the equator, 85.2 at 40, 55.6 at 60 and 19.3 at 80, against a constant 111.2 for latitude. Bottom: the flat-map error against haversine for a north-east journey from latitude 0 and from latitude 60.](images/degrees-are-not-kilometres.svg)

*A degree of latitude is always 111.2 km. A degree of longitude shrinks to nothing at the pole.*

```python
"""Three ways latitude and longitude are not ordinary numbers. Standard library only.

1. Longitude wraps: -179.9 and +179.9 are 0.2 degrees apart, not 359.8.
2. A degree is not a fixed number of kilometres: east-west it shrinks with the cosine of the latitude.
3. A flat map formula (equirectangular) is fine for short distances and drifts for long ones.
"""
from math import atan2, cos, radians, sin, sqrt

R = 6371.0088
KM_PER_DEGREE = R * radians(1)                       # the length of one degree of latitude, or of longitude at the equator


def haversine_km(lat1, lon1, lat2, lon2):
    phi1, phi2 = radians(lat1), radians(lat2)
    a = sin((phi2 - phi1) / 2) ** 2 + cos(phi1) * cos(phi2) * sin(radians(lon2 - lon1) / 2) ** 2
    return R * 2 * atan2(sqrt(a), sqrt(1 - a))


def equirectangular_km(lat1, lon1, lat2, lon2):
    """Pythagoras on a flat map: x = (difference in longitude) * cos(mean latitude), y = difference in latitude, both in radians."""
    x = radians(lon2 - lon1) * cos(radians((lat1 + lat2) / 2))
    y = radians(lat2 - lat1)
    return R * sqrt(x * x + y * y)


print(f"one degree of latitude = {KM_PER_DEGREE:.1f} km")
a, b = (-16.0, 179.9), (-16.0, -179.9)                # two points either side of the 180th meridian
print("\n1. across the 180th meridian (latitude -16, longitude 179.9 and -179.9)")
print("   difference of the two longitudes as numbers:", round(b[1] - a[1], 1), "degrees")
print("   'distance' in km with the numbers as they are:", round(abs(b[1] - a[1]) * KM_PER_DEGREE * cos(radians(-16)), 1))
print("   haversine:", round(haversine_km(*a, *b), 1), "km")

print("\n2. a step of one degree east, and one degree north, at four latitudes (km)")
print(f"   {'latitude':>8}{'east-west, haversine':>22}{'north-south, haversine':>24}{'east-west at 111.2 km a degree':>32}")
for lat in (0, 40, 60, 80):
    print(f"   {lat:>8}{haversine_km(lat, 0, lat, 1):>22.2f}{haversine_km(lat, 0, lat + 1, 0):>24.2f}{KM_PER_DEGREE:>32.2f}")

print("\n3. the flat-map formula against haversine, going north-east by d degrees of latitude AND d degrees of longitude")
for start in (0, 60):
    for d in (0.1, 1, 10, 30):
        flat, true = equirectangular_km(start, 0, start + d, d), haversine_km(start, 0, start + d, d)
        print(f"   from latitude {start:>2}, d = {d:>4}: haversine {true:>8.2f} km, flat map {flat:>8.2f} km, error {100 * (flat - true) / true:+.3f}%")
```

**Observed output (Python 3.13.14; the Run button in the page prints the same text):**

```text
one degree of latitude = 111.2 km

1. across the 180th meridian (latitude -16, longitude 179.9 and -179.9)
   difference of the two longitudes as numbers: -359.8 degrees
   'distance' in km with the numbers as they are: 38458.1
   haversine: 21.4 km

2. a step of one degree east, and one degree north, at four latitudes (km)
   latitude  east-west, haversine  north-south, haversine  east-west at 111.2 km a degree
          0                111.20                  111.20                          111.20
         40                 85.18                  111.20                          111.20
         60                 55.60                  111.20                          111.20
         80                 19.31                  111.20                          111.20

3. the flat-map formula against haversine, going north-east by d degrees of latitude AND d degrees of longitude
   from latitude  0, d =  0.1: haversine    15.73 km, flat map    15.73 km, error +0.000%
   from latitude  0, d =    1: haversine   157.25 km, flat map   157.25 km, error +0.001%
   from latitude  0, d =   10: haversine  1568.52 km, flat map  1569.55 km, error +0.065%
   from latitude  0, d =   30: haversine  4604.55 km, flat map  4637.93 km, error +0.725%
   from latitude 60, d =  0.1: haversine    12.43 km, flat map    12.43 km, error +0.000%
   from latitude 60, d =    1: haversine   123.94 km, flat map   123.95 km, error +0.003%
   from latitude 60, d =   10: haversine  1203.54 km, flat map  1207.17 km, error +0.302%
   from latitude 60, d =   30: haversine  3335.85 km, flat map  3445.77 km, error +3.295%
```

What to notice:

- **Longitude wraps.** Two points at latitude -16, longitude 179.9 and -179.9, are 21.4 km apart. As numbers their longitudes are 359.8 degrees apart, and multiplying that by the length of a degree gives "38458.1 km", twice the distance round the Earth. A model that gets the raw longitude sees these two homes as the two ends of the map. (Haversine needs no fix: the sine of half the difference is the same either way round.)
- **A degree is not a fixed length.** One degree east is 111.20 km at the equator, 85.18 at 40, 55.60 at 60 and 19.31 at 80, while a degree north is 111.20 everywhere. Using 111.2 km for both at latitude 60 doubles the distance.
- **A flat map is fine for a city and not for a continent.** The flat-map formula (Pythagoras on longitude scaled by the cosine of the middle latitude) is within 0.01% for a journey of up to 1 degree, from latitude 0 or latitude 60. At 30 degrees it is 0.73% off from latitude 0 and 3.29% off from latitude 60. Movable Type's page gives the same formula and offers it as a cheaper approximation for small distances.
- **The consequence for a model.** A tree on raw latitude and longitude can cut the map into rectangles but treats a degree of each as the same step; a k-nearest-neighbour model on raw degrees uses the same wrong metric at every latitude; a linear model fits a tilted plane. Distances in kilometres fix all three.

---

## 3. A Distance to a Place Is a Feature (Core)

The table of this lesson is a constructed city of 8,000 homes for sale, generated by the program below. The price falls with the distance to the centre, rises close to a transit stop, depends on a hidden effect of the district the home is in, on the floor area, and on noise. Three small files make it, shown here so each step can be read. First the distance function for a whole column at once (`geo.py`), then two feature functions (`spatial.py`), then the city (`city.py`):

```python
"""geo.py: great-circle distance, written with NumPy so a whole column can be measured at once."""
import numpy as np

EARTH_RADIUS_KM = 6371.0088          # the mean radius of the WGS84 ellipsoid, the value Wikipedia's Great-circle distance page uses


def haversine_km(lat1, lon1, lat2, lon2):
    """Great-circle distance in kilometres between points given in DEGREES. Arguments broadcast like NumPy arrays."""
    phi1, phi2 = np.radians(lat1), np.radians(lat2)
    a = np.sin((phi2 - phi1) / 2) ** 2 + np.cos(phi1) * np.cos(phi2) * np.sin(np.radians(lon2 - lon1) / 2) ** 2
    return EARTH_RADIUS_KM * 2 * np.arctan2(np.sqrt(a), np.sqrt(1 - a))
```

```python
"""spatial.py: the distance features of the lesson, as plain functions of the coordinates and a place (or a table of places)."""
import numpy as np

from geo import haversine_km


def distance_to_point(lat, lon, point):
    """Kilometres from every home to one fixed place (latitude, longitude)."""
    return haversine_km(np.asarray(lat), np.asarray(lon), point[0], point[1])


def distance_to_nearest(lat, lon, places):
    """Kilometres from every home to the nearest of many places (a table with columns lat and lon). Brute force: every home against every place."""
    d = haversine_km(np.asarray(lat)[:, None], np.asarray(lon)[:, None], places["lat"].to_numpy()[None, :], places["lon"].to_numpy()[None, :])
    return d.min(axis=1)
```

```python
"""city.py: a constructed (synthetic) city of 8,000 homes for sale, placed around latitude 40.0, longitude -100.0.

Nothing here is a real place or real price. Homes cluster in six districts. The price (in thousands of an invented currency) falls with the distance
to the centre, rises close to a transit stop, depends on a hidden effect of the district, on the floor area, and on noise.
"""
import numpy as np
import pandas as pd

from geo import haversine_km

CENTRE = (40.00, -100.00)
DISTRICTS = np.array([[40.00, -100.00], [40.06, -99.92], [39.94, -100.10], [40.10, -100.12], [39.90, -99.90], [40.02, -99.80]])
DISTRICT_EFFECT = np.array([25.0, -15.0, 10.0, -30.0, 20.0, -5.0])          # hidden: not a column of the table


def make_stops(n=300, seed=7):
    """Transit stops scattered over the city's bounding box (a separate table: latitude, longitude)."""
    rng = np.random.default_rng(seed)
    return pd.DataFrame({"lat": rng.uniform(39.85, 40.15, n), "lon": rng.uniform(-100.20, -99.75, n)})


def make_city(n=8000, seed=0):
    rng = np.random.default_rng(seed)
    district = rng.choice(6, n, p=[0.30, 0.15, 0.20, 0.10, 0.10, 0.15])
    lat = DISTRICTS[district, 0] + rng.normal(0, 0.025, n)
    lon = DISTRICTS[district, 1] + rng.normal(0, 0.03, n)
    area = rng.gamma(9, 10, n).round()                                       # floor area, square metres
    stops = make_stops()
    to_stop = np.min(haversine_km(lat[:, None], lon[:, None], stops["lat"].to_numpy()[None, :], stops["lon"].to_numpy()[None, :]), axis=1)
    to_centre = haversine_km(lat, lon, *CENTRE)
    price = 150 + 1.2 * area - 6.0 * to_centre + 80 * np.exp(-to_stop / 0.5) + DISTRICT_EFFECT[district] + rng.normal(0, 20, n)
    return pd.DataFrame({"lat": lat, "lon": lon, "area_m2": area}), pd.Series(price.round(1), name="price")


if __name__ == "__main__":
    X, y = make_city()
    print(X.head(5).to_string())
    print("\nhomes:", len(X), " price: mean", round(y.mean(), 1), " sd", round(y.std(), 1))
    print("latitude range", round(X.lat.min(), 3), "to", round(X.lat.max(), 3), "; longitude range", round(X.lon.min(), 3), "to", round(X.lon.max(), 3))
```

**Observed output of `python city.py` (pandas 3.1.2, numpy 2.6.0):**

```text
         lat         lon  area_m2
0  39.950233 -100.137918     80.0
1  39.981825  -99.970888    156.0
2  39.976567  -99.967707     72.0
3  39.993335  -99.937004    153.0
4  39.923986  -99.904716     75.0

homes: 8000  price: mean 216.7  sd 63.4
latitude range 39.815 to 40.174 ; longitude range -100.235 to -99.706
```

Now the question: what does a model gain from a distance? Two models, a linear regression and gradient-boosted trees, each tried with the raw columns only, then with the distance to the centre, then with the distance to the nearest stop. Held-out R-squared, on five freshly generated cities (data seeds 0 to 4):

```python
"""Does a distance feature help? Held-out R-squared of two models, with and without the distances, on five freshly generated cities (data seeds 0 to 4)."""
import numpy as np
import sklearn
from sklearn.ensemble import HistGradientBoostingRegressor
from sklearn.linear_model import LinearRegression
from sklearn.metrics import r2_score
from sklearn.model_selection import train_test_split

from city import CENTRE, make_city, make_stops
from spatial import distance_to_nearest, distance_to_point

print("scikit-learn", sklearn.__version__)
stops = make_stops()
sets = {"lat, lon, area": [], "+ distance to the centre": [], "+ distance to the nearest stop": []}
results = {(m, s): [] for m in ("linear", "boosted trees") for s in sets}
for seed in range(5):
    X, y = make_city(seed=seed)
    X["to_centre"] = distance_to_point(X["lat"], X["lon"], CENTRE)
    X["to_stop"] = distance_to_nearest(X["lat"], X["lon"], stops)
    columns = {"lat, lon, area": ["lat", "lon", "area_m2"], "+ distance to the centre": ["lat", "lon", "area_m2", "to_centre"],
               "+ distance to the nearest stop": ["lat", "lon", "area_m2", "to_centre", "to_stop"]}
    train, test, y_train, y_test = train_test_split(X, y, test_size=0.25, random_state=0)
    for name, cols in columns.items():
        for label, model in (("linear", LinearRegression()), ("boosted trees", HistGradientBoostingRegressor(random_state=0))):
            results[(label, name)].append(r2_score(y_test, model.fit(train[cols], y_train).predict(test[cols])))

print(f"\n{'columns given to the model':<34}{'linear':>20}{'boosted trees':>24}     (mean held-out R-squared of 5 cities; range in brackets)")
for name in sets:
    cells = []
    for label in ("linear", "boosted trees"):
        v = results[(label, name)]
        cells.append(f"{np.mean(v):.3f} ({min(v):.2f}-{max(v):.2f})")
    print(f"{name:<34}{cells[0]:>20}{cells[1]:>24}")
```

**Observed output (Python 3.13.14, scikit-learn 1.10.0):**

```text
scikit-learn 1.10.0

columns given to the model                      linear           boosted trees     (mean held-out R-squared of 5 cities; range in brackets)
lat, lon, area                       0.405 (0.38-0.42)       0.858 (0.85-0.87)
+ distance to the centre             0.832 (0.83-0.84)       0.862 (0.86-0.87)
+ distance to the nearest stop       0.866 (0.86-0.87)       0.886 (0.88-0.89)
```

What to notice:

- **The linear model needs the distance.** On latitude, longitude and area it scored 0.405; adding the distance to the centre took it to 0.832, and the nearest stop to 0.866. A linear model gives each coordinate a slope, so it cannot say "falls with distance from the middle", which is a circle on a map.
- **Trees already find most of the geography.** Boosted trees on the raw columns scored 0.858: they cut the map into rectangles and approximate the circles. The distance to the centre adds only 0.004.
- **The nearest-stop distance helps both.** It adds 0.034 for the linear model and 0.024 for the trees (0.862 to 0.886): the price depends on a stop 100 or 500 metres away, and rectangles of the whole map cannot see that without the stop table.
- **The distance is a stateless feature.** It is a function of one row and a fixed table of places; nothing is learned from the labels, so it cannot leak them and needs no fold. A place table that changes over time (a new station) is a different question, taken up in the lessons on feature stores.

---

## 4. Grid Cells by Hand: Halving the Map (Core)

A distance needs a place to measure from. A **grid cell** needs none: cut the map into squares and give each square a name. A **geohash** is a clever way to do it: halve the longitude range, then the latitude range, then the longitude range again, alternating, and write down one bit for each halving (1 if the point is in the upper half). Every five bits become one character of the string. The more characters, the smaller the cell, and a cell's name begins with the name of the bigger cell around it.

Wikipedia's Geohash page gives one example: the point 57.64911 N, 10.40744 E encodes to `u4pruydqqvj`. Fifteen halvings give its first three characters. The program prints each one:

```python
"""A geohash by hand: halve the longitude range, halve the latitude range, alternate, and write each answer as one bit. Standard library only.

The point is the one on Wikipedia's Geohash page, (57.64911 N, 10.40744 E). Fifteen bits make three characters.
"""
ALPHABET = "0123456789bcdefghjkmnpqrstuvwxyz"
lat, lon = 57.64911, 10.40744
lat_range, lon_range = [-90.0, 90.0], [-180.0, 180.0]
bits = []
print("step  axis  range before          middle   point is   bit")
for step in range(1, 16):
    axis, rng, value = ("lon", lon_range, lon) if step % 2 == 1 else ("lat", lat_range, lat)      # longitude first, then latitude, alternating
    mid = (rng[0] + rng[1]) / 2
    bit = 1 if value >= mid else 0                                                               # 1 = the upper half, 0 = the lower half
    print(f"{step:>4}  {axis}   [{rng[0]:>8.3f}, {rng[1]:>8.3f}] {mid:>8.3f}   {'>=' if bit else '< '} mid     {bit}")
    rng[0 if bit else 1] = mid
    bits.append(bit)

print("\nbits:", "".join(map(str, bits)))
for k in range(3):
    group = bits[5 * k: 5 * k + 5]
    number = int("".join(map(str, group)), 2)
    print(f"  group {k + 1}: {''.join(map(str, group))} = {number:>2} -> {ALPHABET[number]!r}")
print("geohash of length 3:", "".join(ALPHABET[int("".join(map(str, bits[5 * k: 5 * k + 5])), 2)] for k in range(3)), "(Wikipedia: u4pruydqqvj starts with u4p)")
print(f"the cell it names: latitude {lat_range[0]:.3f} to {lat_range[1]:.3f}, longitude {lon_range[0]:.3f} to {lon_range[1]:.3f}")
```

**Observed output (Python 3.13.14; the Run button in the page prints the same text):**

```text
step  axis  range before          middle   point is   bit
   1  lon   [-180.000,  180.000]    0.000   >= mid     1
   2  lat   [ -90.000,   90.000]    0.000   >= mid     1
   3  lon   [   0.000,  180.000]   90.000   <  mid     0
   4  lat   [   0.000,   90.000]   45.000   >= mid     1
   5  lon   [   0.000,   90.000]   45.000   <  mid     0
   6  lat   [  45.000,   90.000]   67.500   <  mid     0
   7  lon   [   0.000,   45.000]   22.500   <  mid     0
   8  lat   [  45.000,   67.500]   56.250   >= mid     1
   9  lon   [   0.000,   22.500]   11.250   <  mid     0
  10  lat   [  56.250,   67.500]   61.875   <  mid     0
  11  lon   [   0.000,   11.250]    5.625   >= mid     1
  12  lat   [  56.250,   61.875]   59.062   <  mid     0
  13  lon   [   5.625,   11.250]    8.438   >= mid     1
  14  lat   [  56.250,   59.062]   57.656   <  mid     0
  15  lon   [   8.438,   11.250]    9.844   >= mid     1

bits: 110100010010101
  group 1: 11010 = 26 -> 'u'
  group 2: 00100 =  4 -> '4'
  group 3: 10101 = 21 -> 'p'
geohash of length 3: u4p (Wikipedia: u4pruydqqvj starts with u4p)
the cell it names: latitude 56.250 to 57.656, longitude 9.844 to 11.250
```

What to notice:

- **Step 1 asks which half of the world.** The longitude 10.40744 is at least 0, so the bit is 1 and the range is now 0 to 180. Step 2 asks the same of the latitude 57.64911 against 0.
- **Each step halves one range.** The longitude range goes 360, 180, 90, 45, 22.5, 11.25, 5.625 degrees wide as the steps go by; the latitude range goes 180, 90, 45, 22.5, 11.25, 5.625, 2.8 degrees.
- **Five bits make a character.** `11010` is 26, the 27th symbol of the geohash alphabet (the digits and the lower-case letters except a, i, l and o), which is `u`. The next two groups give `4` and `p`: `u4p`, the beginning of Wikipedia's `u4pruydqqvj`.
- **The cell is a rectangle.** After 15 bits the point is known to be between latitudes 56.250 and 57.656 and longitudes 9.844 and 11.250 degrees: about 156 km tall.
- **This is the Core of the lesson.** A distance is a formula you can check; a cell is a few halvings; and both turn two awkward numbers into something a model can use. The next sections check the code against independent implementations, make the search fast, and show the one thing that goes wrong with cells: their averages.

---

## 5. Checking the Distance Function (Hands-on)

The vectorised version in `geo.py` is what every later program calls, so it is worth checking against two implementations that share no code with it: scikit-learn's `haversine_distances` (latitude first and longitude second, in radians) and `pyproj`'s `Geod`, which computes on the WGS84 ellipsoid and takes longitude before latitude.

```python
"""Check geo.py against two independent implementations: scikit-learn's haversine_distances, and pyproj's WGS84 ellipsoid (geodesic) distance."""
import numpy as np
import pyproj
import sklearn
from sklearn.metrics.pairwise import haversine_distances

from geo import EARTH_RADIUS_KM, haversine_km

print("scikit-learn", sklearn.__version__, " pyproj", pyproj.__version__, " numpy", np.__version__)
rng = np.random.default_rng(0)

# 1. Against scikit-learn on 10,000 random pairs anywhere on the globe (scikit-learn takes radians, returns the angle; multiply by the radius).
lat1, lat2 = rng.uniform(-90, 90, 10000), rng.uniform(-90, 90, 10000)
lon1, lon2 = rng.uniform(-180, 180, 10000), rng.uniform(-180, 180, 10000)
mine = haversine_km(lat1, lon1, lat2, lon2)
theirs = np.array([haversine_distances(np.radians([[a, b]]), np.radians([[c, d]]))[0, 0] for a, b, c, d in zip(lat1, lon1, lat2, lon2)]) * EARTH_RADIUS_KM
print(f"\n10,000 random pairs: largest difference from scikit-learn {np.abs(mine - theirs).max():.2e} km")

# 2. Against the ellipsoid, on the published pair.
geod = pyproj.Geod(ellps="WGS84")
_, _, metres = geod.inv(-77.037, 38.898, 2.294, 48.858)               # pyproj wants longitude first
print(f"\nWhite House to Eiffel Tower: haversine {haversine_km(38.898, -77.037, 48.858, 2.294):.1f} km, WGS84 geodesic {metres / 1000:.2f} km (Wikipedia: 6177.45)")

# 3. How wrong is the sphere? Relative difference from the ellipsoid, for pairs inside a 50 km city and for pairs anywhere on the globe.
def worst(lat1, lon1, lat2, lon2):
    _, _, m = geod.inv(lon1, lat1, lon2, lat2)
    error = 100 * (haversine_km(lat1, lon1, lat2, lon2) - m / 1000) / (m / 1000)
    return error.min(), np.median(np.abs(error)), error.max()

lat0, lon0 = rng.uniform(-60, 60, 10000), rng.uniform(-180, 180, 10000)
city = worst(lat0, lon0, lat0 + rng.uniform(-0.2, 0.2, 10000), lon0 + rng.uniform(-0.2, 0.2, 10000))
globe = worst(lat1, lon1, lat2, lon2)
print(f"\nerror of the sphere against the ellipsoid, in percent: lowest, median size, highest")
print(f"  pairs within about 30 km, latitudes -60 to 60: {city[0]:+.3f}  {city[1]:.3f}  {city[2]:+.3f}")
print(f"  10,000 pairs anywhere on the globe           : {globe[0]:+.3f}  {globe[1]:.3f}  {globe[2]:+.3f}")
```

**Observed output (Python 3.13.14, scikit-learn 1.10.0, pyproj 3.8.0, numpy 2.6.0):**

```text
scikit-learn 1.10.0  pyproj 3.8.0  numpy 2.6.0

10,000 random pairs: largest difference from scikit-learn 3.17e-10 km

White House to Eiffel Tower: haversine 6161.4 km, WGS84 geodesic 6177.45 km (Wikipedia: 6177.45)

error of the sphere against the ellipsoid, in percent: lowest, median size, highest
  pairs within about 30 km, latitudes -60 to 60: -0.362  0.157  +0.561
  10,000 pairs anywhere on the globe           : -0.446  0.138  +0.526
```

What to notice:

- **The code agrees with scikit-learn to rounding.** The largest difference over 10,000 random pairs anywhere on the globe was 3.17e-10 km, which is a third of a micrometre.
- **The ellipsoid reproduces the published geodesic.** `pyproj` gave 6177.45 km for the White House and the Eiffel Tower, the number on Wikipedia's page, and the sphere gave 6161.4 km.
- **The sphere is off by a few tenths of a percent, in both directions.** Within a city (pairs about 30 km apart at latitudes between -60 and 60) the sphere was between 0.36% too short and 0.56% too long, with a typical error of 0.157%; over the whole globe the range was -0.446% to +0.526%. That is the 0.5% of Wikipedia's Haversine page and the "up to 0.3%" order of error Movable Type gives for spherical formulas, measured on this sample. For a feature in a model, 0.2% of a distance is usually small next to the noise in a price or a delivery time. For a legal boundary, a survey or a billing distance, use an ellipsoid library.
- **Argument order is a trap in every library.** scikit-learn takes latitude first and in radians, `pyproj` takes longitude first and in degrees, and `geo.py` takes latitude first and in degrees. Section 10 shows what a swap does.

---

## 6. Nearest of Many Places (Hands-on)

"Distance to the nearest transit stop" compares every home with every stop. With 8,000 homes and 300 stops that is 2.4 million haversine evaluations, with 30,000 stops 240 million, and with a few million stops and a few million homes it cannot be done that way. The standard remedy is an **index**: a structure that lets you look only at places that could be the nearest. The simplest one is a grid. Put each stop in its cell; for a home, look in its own cell, then the ring of cells around it, then the next ring, and stop when the best distance so far is smaller than the distance to the nearest cell not yet looked at.

![A bar chart on a log scale of distance evaluations to find the nearest stop for 8,000 homes. Brute force: 2.4 million, 24 million and 240 million for 300, 3,000 and 30,000 stops. Grid index: about 150,000 each time.](images/nearest-search-cost.svg)

*Brute force grows with the number of stops. The grid index looks at about the same number of places however many there are.*

```python
"""grid_index.py: nearest place by looking only at nearby grid cells, written out so the stopping rule can be checked."""
from collections import defaultdict
from math import cos, radians

import numpy as np

from geo import haversine_km

KM_PER_DEGREE = 111.195


class GridIndex:
    """Cut the map into square-ish cells of about cell_km on a side and keep, for each cell, the list of places inside it."""

    def __init__(self, lat, lon, cell_km):
        self.lat, self.lon = np.asarray(lat), np.asarray(lon)
        self.dlat = cell_km / KM_PER_DEGREE
        self.dlon = self.dlat / cos(radians(np.abs(self.lat).max()))                  # wider in degrees so a cell is as wide in km as it is tall
        self.safe_km = 0.99 * cell_km                                                 # a place outside the scanned rings is at least this far per ring (1% margin)
        self.cells = defaultdict(list)
        for k, (a, b) in enumerate(zip(self.lat, self.lon)):
            self.cells[(int(a // self.dlat), int(b // self.dlon))].append(k)
        self.evaluations = 0

    def nearest_km(self, lat, lon):
        """Distance to the nearest place. Scan the query's cell, then ring after ring of cells around it; stop when no unscanned cell can hold a closer place."""
        i, j = int(lat // self.dlat), int(lon // self.dlon)
        best, ring = np.inf, 0
        while True:
            cells = [(i + di, j + dj) for di in range(-ring, ring + 1) for dj in range(-ring, ring + 1) if max(abs(di), abs(dj)) == ring]
            found = [k for c in cells for k in self.cells.get(c, ())]
            if found:
                d = haversine_km(lat, lon, self.lat[found], self.lon[found])
                self.evaluations += len(found)
                best = min(best, float(d.min()))
            if best <= ring * self.safe_km:                      # every place in a cell we have not scanned is at least ring cells away
                return best
            ring += 1
            if ring > 10_000:
                return best
```

The program counts **distance evaluations** instead of seconds, so the output is the same on every machine, and checks the answers against the brute-force table and against scikit-learn's `BallTree` with the haversine metric.

```python
"""Nearest of many places: brute force against a grid index, counted in distance evaluations (a count, not a stopwatch), with answers checked.

Queries: the 8,000 homes of the constructed city. Places: 300, 3,000 and 30,000 random points in the city's bounding box.
"""
import numpy as np
import pandas as pd
from sklearn.neighbors import BallTree

from city import make_city
from geo import EARTH_RADIUS_KM
from grid_index import KM_PER_DEGREE, GridIndex
from spatial import distance_to_nearest

X, _ = make_city()
rng = np.random.default_rng(3)
area_km2 = (0.30 * KM_PER_DEGREE) * (0.45 * KM_PER_DEGREE * 0.766)                    # the box of latitudes 39.85-40.15 and longitudes -100.20 to -99.75
print(f"{'places':>7}{'cell km':>9}{'brute force':>14}{'grid index':>12}{'fewer by':>10}{'largest difference, grid vs brute':>36}{'vs BallTree':>14}")
for n_places in (300, 3000, 30000):
    places = pd.DataFrame({"lat": rng.uniform(39.85, 40.15, n_places), "lon": rng.uniform(-100.20, -99.75, n_places)})
    cell_km = float(np.sqrt(2 * area_km2 / n_places))                                    # about two places per cell
    index = GridIndex(places["lat"], places["lon"], cell_km)
    grid = np.array([index.nearest_km(a, b) for a, b in zip(X["lat"], X["lon"])])
    brute = distance_to_nearest(X["lat"], X["lon"], places) if n_places <= 3000 else np.concatenate(
        [distance_to_nearest(X["lat"].iloc[k:k + 500], X["lon"].iloc[k:k + 500], places) for k in range(0, len(X), 500)])
    tree = BallTree(np.radians(places[["lat", "lon"]].to_numpy()), metric="haversine")
    tree_km = tree.query(np.radians(X[["lat", "lon"]].to_numpy()), k=1)[0][:, 0] * EARTH_RADIUS_KM
    brute_evals = len(X) * n_places
    print(f"{n_places:>7}{cell_km:>9.2f}{brute_evals:>14,}{index.evaluations:>12,}{brute_evals / index.evaluations:>9.0f}x{np.abs(grid - brute).max():>36.2e}{np.abs(brute - tree_km).max():>14.2e}")
```

**Observed output (Python 3.13.14, scikit-learn 1.10.0):**

```text
 places  cell km   brute force  grid index  fewer by   largest difference, grid vs brute   vs BallTree
    300     2.92     2,400,000     152,799       16x                            0.00e+00      1.08e-12
   3000     0.92    24,000,000     140,096      171x                            0.00e+00      1.04e-12
  30000     0.29   240,000,000     144,173     1665x                            0.00e+00      1.04e-12
```

What to notice:

- **The answers are exact.** The largest difference between the grid index and brute force is 0.00e+00 in all three runs, and the difference from `BallTree` about 1e-12 km. In these three runs the stopping rule never missed a closer place (the program keeps a margin of 1% on the cell size).
- **The grid needs about the same work however many stops there are.** 152,799, 140,096 and 144,173 evaluations for 300, 3,000 and 30,000 stops, against 2.4 million, 24 million and 240 million for brute force: 16, 171 and 1,665 times fewer.
- **The cell size is a setting.** The program picks cells with about two stops each. Too small and a query scans many empty cells; too large and each cell holds too many stops. This lesson did not time the choice, so treat "about two per cell" as the setting used here, not as a recommendation.
- **In production, use a library structure.** scikit-learn's `BallTree` and `KDTree` do the same job with a tree instead of a grid. The grid is shown because every line of it can be read.

---

## 7. A Geohash Encoder From Scratch (Hands-on)

Section 4 halved a map by hand. `geohash.py` is the same algorithm as functions: `encode` for a point, `decode_bounds` for the cell a string names. The program checks it against both Wikipedia examples and against the `pygeohash` package, prints how big a cell is at each length, and shows the one catch.

```python
"""geohash.py: encode and decode geohashes from first principles (halve the longitude range, halve the latitude range, alternate, five bits a character)."""

ALPHABET = "0123456789bcdefghjkmnpqrstuvwxyz"       # 32 characters: the digits and the lower-case letters except a, i, l, o


def encode(lat, lon, length=9):
    """Geohash of a point. Bits alternate longitude, latitude, longitude, ...; each bit says which half of the current range the point is in."""
    lat_range, lon_range = [-90.0, 90.0], [-180.0, 180.0]
    bits, chars, use_lon = [], [], True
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


def decode_bounds(code):
    """The cell a geohash names: (south, north, west, east) in degrees."""
    lat_range, lon_range, use_lon = [-90.0, 90.0], [-180.0, 180.0], True
    for char in code:
        for shift in (4, 3, 2, 1, 0):
            bit = (ALPHABET.index(char) >> shift) & 1
            rng = lon_range if use_lon else lat_range
            mid = (rng[0] + rng[1]) / 2
            if bit:
                rng[0] = mid
            else:
                rng[1] = mid
            use_lon = not use_lon
    return lat_range[0], lat_range[1], lon_range[0], lon_range[1]


def decode(code):
    """The centre of the cell."""
    south, north, west, east = decode_bounds(code)
    return (south + north) / 2, (west + east) / 2
```

```python
"""A geohash encoder from scratch, checked against the Wikipedia examples and against the pygeohash package."""
import os
from importlib.metadata import version

import numpy as np
import pygeohash

from geo import haversine_km
from geohash import decode, decode_bounds, encode

# 1. The two examples on Wikipedia's Geohash page: 57.64911, 10.40744 encodes to u4pruydqqvj, and ezs42 decodes to about 42.605, -5.603.
print("encode(57.64911, 10.40744, 11) =", encode(57.64911, 10.40744, 11), "(Wikipedia: u4pruydqqvj)")
print("decode('ezs42')                =", tuple(round(v, 3) for v in decode("ezs42")), "(Wikipedia: 42.605, -5.603)")

# 2. Against an independent implementation, on 5,000 random points and every length from 1 to 12.
rng = np.random.default_rng(0)
lat, lon = rng.uniform(-89.9, 89.9, 5000), rng.uniform(-179.9, 179.9, 5000)
same = sum(encode(a, b, 12)[:n] == pygeohash.encode(a, b, precision=n) for a, b in zip(lat, lon) for n in (1, 4, 6, 8, 12))
print(f"\nagrees with pygeohash {version('pygeohash')}: {same} of {5000 * 5} (point, length) pairs")

# 3. How big is a cell? Height and width of the cell around 40 N, 100 W, in km, from the bounds of the decoded cell.
print(f"\n{'length':>6}{'bits (lon, lat)':>17}{'cell height, km':>17}{'cell width, km':>16}")
for length in range(1, 9):
    south, north, west, east = decode_bounds(encode(40.0, -100.0, length))
    lon_bits, lat_bits = (5 * length + 1) // 2, 5 * length // 2
    print(f"{length:>6}{f'({lon_bits}, {lat_bits})':>17}{haversine_km(south, west, north, west):>17.2f}{haversine_km((south + north) / 2, west, (south + north) / 2, east):>16.2f}")

# 4. The catch: two points 14 m apart, either side of the Greenwich meridian, share no prefix at all; two points 850 m apart inside one region share five of six characters.
a, b = (51.5, -0.0001), (51.5, 0.0001)
print(f"\npoints {haversine_km(*a, *b) * 1000:.0f} m apart across longitude 0: {encode(*a, 8)} and {encode(*b, 8)}")
c, d = (40.0, -100.0), (40.0, -99.99)
shared = len(os.path.commonprefix([encode(*c, 6), encode(*d, 6)]))
print(f"points {haversine_km(*c, *d) * 1000:.0f} m apart: {encode(*c, 6)} and {encode(*d, 6)} (share {shared} of 6 characters)")
```

**Observed output (Python 3.13.14, pygeohash 3.6.0, numpy 2.6.0):**

```text
encode(57.64911, 10.40744, 11) = u4pruydqqvj (Wikipedia: u4pruydqqvj)
decode('ezs42')                = (42.605, -5.603) (Wikipedia: 42.605, -5.603)

agrees with pygeohash 3.6.0: 25000 of 25000 (point, length) pairs

length  bits (lon, lat)  cell height, km  cell width, km
     1           (3, 2)          5003.78         4604.55
     2           (5, 5)           625.47          926.22
     3           (8, 7)           156.37          119.65
     4         (10, 10)            19.55           29.95
     5         (13, 12)             4.89            3.74
     6         (15, 15)             0.61            0.94
     7         (18, 17)             0.15            0.12
     8         (20, 20)             0.02            0.03

points 14 m apart across longitude 0: gcpuzzrc and u10hbp21
points 852 m apart: 9z0gs3 and 9z0gs9 (share 5 of 6 characters)
```

What to notice:

- **Both published examples are reproduced.** `u4pruydqqvj` for 57.64911, 10.40744, and (42.605, -5.603) for the centre of `ezs42`.
- **An independent implementation agrees on every point.** 25,000 of 25,000 (point, length) pairs matched `pygeohash`, on 5,000 random points at five lengths.
- **A cell's size is set by the length.** At length 5 a cell is 4.89 km tall and, at latitude 40, 3.74 km wide: the 12 latitude bits halve 180 degrees 12 times, which leaves 0.0439 degrees, and 0.0439 degrees is 4.89 km. Length 6 is about 0.6 by 0.9 km and length 7 about 150 by 120 metres.
- **A cell is a rectangle, and its width depends on the latitude.** The same length is narrower in kilometres near the poles (Section 2's cosine again).
- **The catch: a shared prefix means close, and a different prefix does not mean far.** Two points 14 metres apart on either side of the Greenwich meridian had hashes `gcpuzzrc` and `u10hbp21`, no character in common. Two points 852 metres apart inside one region shared five of six characters. Wikipedia warns of both. A feature built on the geohash string alone gives such neighbours unrelated cells, so a model that must know about neighbours needs the neighbouring cells as well, or the distance.

---

## 8. A Neighbourhood Average, Inside the Folds (Hands-on)

A cell is a categorical column, and a very natural feature is the average price in the cell: "what do homes round here cost?" It is a target encoding, and everything in the [previous lesson](../02-high-cardinality-categoricals-and-interaction-features/README.md) applies. The cell mean, smoothed toward the overall mean with $m = 5$ imaginary homes, learned from training homes only, and the training homes encoded from the other folds. Here is the leak, for four cell sizes: geohash lengths 4 to 7.

![For geohash lengths 4 to 7, three scores of a linear model on floor area and the cell's mean price: encoded from all rows first (red), inside the folds (blue) and on test homes (black diamonds). They agree at lengths 4 and 5 and part at length 6 and 7.](images/cell-mean-leak.svg)

*Red: the cell means were computed on every training home. Blue: inside the folds. Black diamond: the test homes.*

```python
"""cell_encoding.py: the smoothed mean of a number (the price) over the homes of a grid cell, learned from some rows and applied to others."""
import numpy as np
import pandas as pd
from sklearn.model_selection import KFold


def fit_cell_means(cell, y, m):
    """Per cell: (sum of prices + m x overall mean) / (homes + m). Returns the overall mean and the table."""
    prior = float(y.mean())
    stats = pd.DataFrame({"c": cell.to_numpy(), "y": y.to_numpy()}).groupby("c")["y"].agg(["sum", "count"])
    return prior, (stats["sum"] + m * prior) / (stats["count"] + m)


def apply_cell_means(cell, prior, table):
    """A cell the table has never seen (no home in it when it was learned) gets the overall mean."""
    return cell.map(table).fillna(prior).to_numpy()


def cell_means_in_folds(cell, y, m, folds=5, seed=0):
    """Encode the training rows from the other folds only, so no home sees its own price."""
    out = np.zeros(len(cell))
    for learn, encode in KFold(folds, shuffle=True, random_state=seed).split(cell):
        prior, table = fit_cell_means(cell.iloc[learn], y.iloc[learn], m)
        out[encode] = apply_cell_means(cell.iloc[encode], prior, table)
    return out
```

```python
"""A neighbourhood average of the price, by geohash cell: fitted on all rows first, or inside the folds. Four cell sizes.

The model is a linear regression on the floor area and the cell's smoothed mean price (m = 5). Held-out R-squared: five-fold cross-validation on the 6,000
training homes, then the 2,000 test homes (the truth).
"""
import numpy as np
from sklearn.ensemble import HistGradientBoostingRegressor
from sklearn.linear_model import LinearRegression
from sklearn.metrics import r2_score
from sklearn.model_selection import KFold, train_test_split

from cell_encoding import apply_cell_means, cell_means_in_folds, fit_cell_means
from city import make_city
from geohash import encode

M = 5
X, y = make_city()
train, test, y_train, y_test = train_test_split(X, y, test_size=0.25, random_state=0)
print("boosted trees on lat, lon, area (no cells at all), test R-squared:",
      round(r2_score(y_test, HistGradientBoostingRegressor(random_state=0).fit(train, y_train).predict(test)), 3))
for frame in (train, test):
    for length in (4, 5, 6, 7):
        frame[f"cell{length}"] = [encode(a, b, length) for a, b in zip(frame["lat"], frame["lon"])]


def score(rows_fit, y_fit, cell_fit, rows_check, y_check, cell_check):
    """R-squared on the rows to check of a linear model on floor area and the cell's mean price."""
    model = LinearRegression().fit(np.c_[rows_fit["area_m2"], cell_fit], y_fit)
    return r2_score(y_check, model.predict(np.c_[rows_check["area_m2"], cell_check]))


print(f"\n{'geohash length':>14}{'cells':>7}{'homes per cell':>16}{'encoded from all rows first':>29}{'encoded inside the folds':>26}{'test homes':>12}")
for length in (4, 5, 6, 7):
    col = f"cell{length}"
    prior, table = fit_cell_means(train[col], y_train, M)
    everyone = apply_cell_means(train[col], prior, table)                      # every training home encoded from all training homes, its own price included
    naive, honest = [], []
    for learn, check in KFold(5, shuffle=True, random_state=1).split(train):
        a, b = train.iloc[learn], train.iloc[check]
        naive.append(score(a, y_train.iloc[learn], everyone[learn], b, y_train.iloc[check], everyone[check]))
        p, t = fit_cell_means(a[col], y_train.iloc[learn], M)                     # inside the fold: only the fold's own training homes are looked at
        honest.append(score(a, y_train.iloc[learn], cell_means_in_folds(a[col], y_train.iloc[learn], M),
                            b, y_train.iloc[check], apply_cell_means(b[col], p, t)))
    truth = score(train, y_train, cell_means_in_folds(train[col], y_train, M), test, y_test, apply_cell_means(test[col], prior, table))
    print(f"{length:>14}{train[col].nunique():>7}{len(train) / train[col].nunique():>16.1f}{np.mean(naive):>29.3f}{np.mean(honest):>26.3f}{truth:>12.3f}")
```

**Observed output (Python 3.13.14, scikit-learn 1.10.0):**

```text
boosted trees on lat, lon, area (no cells at all), test R-squared: 0.852

geohash length  cells  homes per cell  encoded from all rows first  encoded inside the folds  test homes
             4      8           750.0                        0.625                     0.624       0.630
             5     80            75.0                        0.826                     0.820       0.824
             6   1318             4.6                        0.824                     0.730       0.756
             7   5313             1.1                        0.895                     0.388       0.408
```

What to notice:

- **The leak grows as the cells get smaller.** At length 4 (8 cells of 750 homes) and length 5 (80 cells of 75 homes) the three scores agree to within 0.006. At length 6 (1,318 cells of 4.6 homes) the leaky cross-validated score is 0.824, the honest one 0.730 and the test homes 0.756. At length 7 (5,313 cells of 1.1 homes) the leaky score is 0.895 and the truth is 0.408.
- **The leaky score hides that finer is not better.** Honestly the best grid is length 5, with 0.824 on test homes. The leaky scores of lengths 5, 6 and 7 are 0.826, 0.824 and 0.895: a reader would pick length 7 and ship a model that scores 0.408.
- **A coarse grid is simply less informative.** At length 4 the cell mean scores 0.630: eight cells of 20 by 30 km cannot say much about a city of about 1,300 square kilometres.
- **The reference without any cell:** boosted trees on latitude, longitude and area score 0.852 on the same test homes. The cell mean at the right size (0.824, with a linear model) is in the same range, and does not need the trees.
- **The rule is the one of the previous lesson.** Choose the cell size with cross-validation inside the pipeline, count the homes per cell, and compare the cross-validated score with the test score: an honest encoder agrees with the test rows.

---

## 9. Inside a Pipeline, and in Service (Hands-on)

Put the pieces into one pipeline: the floor area passed through, the two stateless distances, and a geohash cell of length 5 passed to `TargetEncoder` (which cross-fits during `fit`, as in the previous lesson). The two spatial steps are small classes: `Distances` and `GeohashCell` learn nothing, so they hold only their settings. The program also adds a **coordinate check**, because a service gets coordinates from outside and a bad one produces a silent, plausible-looking answer.

```python
"""Spatial features inside a Pipeline: stateless distances, a geohash cell with a target-encoded mean, a coordinate check, and a request served from a saved file."""
import io

import joblib
import numpy as np
import pandas as pd
import sklearn
from sklearn.base import BaseEstimator, TransformerMixin
from sklearn.compose import ColumnTransformer
from sklearn.linear_model import LinearRegression
from sklearn.metrics import r2_score
from sklearn.model_selection import KFold, cross_val_score, train_test_split
from sklearn.pipeline import Pipeline, make_pipeline
from sklearn.preprocessing import TargetEncoder

from city import CENTRE, make_city, make_stops
from geohash import encode
from spatial import distance_to_nearest, distance_to_point


class Distances(TransformerMixin, BaseEstimator):
    """Stateless: the distance to the centre and to the nearest stop. Nothing is learned from the rows, so it is safe before the split too."""

    def __init__(self, stops=None, centre=CENTRE):
        self.stops, self.centre = stops, centre

    def fit(self, X, y=None):
        return self

    def transform(self, X):
        X = np.asarray(X)                                  # a ColumnTransformer hands over a DataFrame; the first column is the latitude
        lat, lon = X[:, 0].astype(float), X[:, 1].astype(float)
        return np.c_[distance_to_point(lat, lon, self.centre), distance_to_nearest(lat, lon, self.stops)]


class GeohashCell(TransformerMixin, BaseEstimator):
    """Stateless: the geohash of each (latitude, longitude) as a string, for the target encoder that comes next."""

    def __init__(self, length=5):
        self.length = length

    def fit(self, X, y=None):
        return self

    def transform(self, X):
        return np.array([[encode(float(a), float(b), self.length)] for a, b in np.asarray(X)], dtype=object)


def check_coordinates(row, max_km_from_centre=30.0):
    """Reject a request that cannot be a coordinate, and one so far from the homes the model was fitted on that its distances are outside what it has seen."""
    if not (-90 <= row["lat"] <= 90 and -180 <= row["lon"] <= 180):
        raise ValueError(f"not a coordinate: lat {row['lat']}, lon {row['lon']}")
    km = float(distance_to_point(row["lat"], row["lon"], CENTRE))
    if km > max_km_from_centre:
        raise ValueError(f"{km:.0f} km from the centre; the homes it was fitted on are within 26 km")


print("scikit-learn", sklearn.__version__, " pandas", pd.__version__)
X, y = make_city()
stops = make_stops()
pipe = Pipeline([
    ("prep", ColumnTransformer([
        ("area", "passthrough", ["area_m2"]),
        ("distance", Distances(stops=stops), ["lat", "lon"]),
        ("cell", make_pipeline(GeohashCell(5), TargetEncoder(smooth=5, cv=KFold(5, shuffle=True, random_state=0))), ["lat", "lon"]),
    ])),
    ("model", LinearRegression()),
])
train, test, y_train, y_test = train_test_split(X, y, test_size=0.25, random_state=0)
scores = cross_val_score(pipe, train, y_train, cv=KFold(5, shuffle=True, random_state=1), scoring="r2")
pipe.fit(train, y_train)
print("5-fold R-squared, the cell means refitted inside every fold:", scores.round(3), "mean", scores.mean().round(3))
print("test R-squared:", round(r2_score(y_test, pipe.predict(test)), 3))

buffer = io.BytesIO()
joblib.dump(pipe, buffer)
buffer.seek(0)
served = joblib.load(buffer)
requests = pd.DataFrame({"name": ["inside the city", "far from any home", "latitude and longitude swapped", "not a coordinate"],
                         "lat": [40.00, 40.45, -100.00, 140.0], "lon": [-100.00, -99.45, 40.00, -100.0], "area_m2": [90.0] * 4})
print("\nrequests for the same flat of 90 square metres")
for k, row in requests.iterrows():
    try:
        check_coordinates(row)
        verdict = "accepted"
    except ValueError as error:
        verdict = f"rejected: {error}"
    says = f"{served.predict(requests.loc[[k], ['lat', 'lon', 'area_m2']])[0]:.1f}" if abs(row["lat"]) <= 90 else "(not asked)"
    print(f"  {row['name']:<31} model says {says:>11}   {verdict}")
print("same predictions after save and load:", bool(np.allclose(pipe.predict(test), served.predict(test))))
```

**Observed output (Python 3.13.14, scikit-learn 1.10.0, pandas 3.1.2):**

```text
scikit-learn 1.10.0  pandas 3.1.2
5-fold R-squared, the cell means refitted inside every fold: [0.861 0.86  0.864 0.865 0.862] mean 0.862
test R-squared: 0.867

requests for the same flat of 90 square metres
  inside the city                 model says       265.3   accepted
  far from any home               model says      -818.9   rejected: 68 km from the centre; the homes it was fitted on are within 26 km
  latitude and longitude swapped  model says (not asked)   rejected: not a coordinate: lat -100.0, lon 40.0
  not a coordinate                model says (not asked)   rejected: not a coordinate: lat 140.0, lon -100.0
same predictions after save and load: True
```

What to notice:

- **The cross-validated and the test score agree.** Five folds gave a mean R-squared of 0.862 with the cell means refitted inside every fold, and the test homes 0.867. The cell encoder inside a pipeline is honest.
- **A linear model extrapolates.** A flat at latitude 40.45 and longitude -99.45 is 68 km from the centre; every home the model was fitted on is within 26 km. The model said -818.9, a negative price, with no warning. The distance features are linear in kilometres and the line was extended about 42 km past the data.
- **A coordinate check is part of the model.** The check rejects the request that is far outside the fitted area and the two that cannot be coordinates. A pair of swapped coordinates, latitude -100 and longitude 40, is rejected as "not a coordinate" only because -100 is outside the range of a latitude. Swapped values that are both between -90 and 90 pass a range check, and are caught by the distance-from-centre rule only if they land far away: check the area, not just the range.
- **The saved file gives the same predictions** on all 2,000 test homes.

---

## 10. Common Mistakes and How to Fix Them (Hands-on)

Find the bug. The two functions below are meant to give the same answer. One of them, used with the published pair, prints 18225.3 km, three times the right answer.

```python
"""Find the bug: a distance function that returns plausible-looking numbers that are wrong. Compared with the published pair (6161.6 km with R = 6371.2).

Two versions of the same one-line job. Only one of them is right.
"""
import numpy as np


def distance_a(lat1, lon1, lat2, lon2, radius_km=6371.2):
    a = np.sin((lat2 - lat1) / 2) ** 2 + np.cos(lat1) * np.cos(lat2) * np.sin((lon2 - lon1) / 2) ** 2     # the suspicious function: look at what goes into np.sin
    return radius_km * 2 * np.arcsin(np.sqrt(a))


def distance_b(lat1, lon1, lat2, lon2, radius_km=6371.2):
    lat1, lon1, lat2, lon2 = map(np.radians, (lat1, lon1, lat2, lon2))
    a = np.sin((lat2 - lat1) / 2) ** 2 + np.cos(lat1) * np.cos(lat2) * np.sin((lon2 - lon1) / 2) ** 2
    return radius_km * 2 * np.arcsin(np.sqrt(a))


white_house, eiffel = (38.898, -77.037), (48.858, 2.294)
print("published pair, latitude first , degrees given:", round(float(distance_a(*white_house, *eiffel)), 1), "(a)", round(float(distance_b(*white_house, *eiffel)), 1), "(b)")
print("published pair, LONGITUDE first, degrees given:", round(float(distance_b(white_house[1], white_house[0], eiffel[1], eiffel[0])), 1), "(b, arguments swapped)")
print("one degree of latitude, (a) and (b):", round(float(distance_a(40, -100, 41, -100)), 1), round(float(distance_b(40, -100, 41, -100)), 1))
print("one degree of latitude, (a) with radians given:", round(float(distance_a(*np.radians((40, -100, 41, -100)))), 1))
```

**Observed output (Python 3.13.14, numpy 2.6.0):**

```text
published pair, latitude first , degrees given: 18225.3 (a) 6161.6 (b)
published pair, LONGITUDE first, degrees given: 8843.4 (b, arguments swapped)
one degree of latitude, (a) and (b): 6371.2 111.2
one degree of latitude, (a) with radians given: 111.2
```

`distance_a` hands degrees to `np.sin` and `np.cos`, which take radians, and gives 18225.3 km for a pair that is 6161.6 km apart. It does not raise an error, and one degree of latitude comes out as 6371.2 km, because a degree is read as one radian. `distance_b` converts first and gives 6161.6. Swapping the arguments (longitude first) gave 8843.4 km, also silently. **A distance of the wrong size for a pair you know is the symptom**: check every distance function against one published pair, as Section 1 does.

| Mistake | What you see | Fix |
|---|---|---|
| **Degrees passed to `sin` and `cos`** | 18225.3 km for a pair 6161.6 km apart, no error. | Convert with `np.radians` or `math.radians` first; test against a published pair. |
| **Latitude and longitude swapped** | 8843.4 km for the same pair; a model that sees every home in the wrong hemisphere. | Name the arguments, order them latitude then longitude everywhere, and check ranges (|lat| <= 90) and the service area. |
| **Raw longitude near 180** | Two homes 21.4 km apart look 359.8 degrees apart. | Use haversine, which is wrap-safe, or add sine and cosine of the longitude as features. |
| **One kilometre per degree for both axes** | East-west distances at latitude 60 doubled. | Scale longitude by the cosine of the latitude, or use haversine. |
| **A cell mean fitted on all rows** | A finer grid looks better: 0.895 leaky against 0.408 on test homes. | Encode inside the folds; count homes per cell; compare cross-validated and test scores. |
| **The geohash string alone as a category** | Two homes 14 m apart have unrelated codes. | Add the distance, or the neighbouring cells, for locations near a boundary. |
| **A linear model far from its training area** | A price of -818.9 for a flat 68 km out. | Reject or flag requests outside the fitted area. |

---

## Practice (Hands-on, then Advanced)

Try each question before you open its answer. The advanced practice at the end needs sections 11 and 12.

### Practice questions

**Conceptual**

<details><summary><strong>1. Why is it a mistake to give latitude and longitude to a linear model, a k-nearest-neighbour model or a tree as two ordinary numbers? Name one problem for each.</strong></summary>

A linear model fits a tilted plane and cannot say "far from the middle", which is a circle on a map (0.405 against 0.832 with the distance to the centre, Section 3). A k-nearest-neighbour model measures straight differences in degrees, and a degree of longitude is 55.6 km at latitude 60 against 111.2 km of latitude (Section 2). A tree can cut the map into rectangles, but a longitude of 179.9 and one of -179.9 are at opposite ends of the range, 21.4 km apart in fact.

</details>

<details><summary><strong>2. Two points 14 m apart have geohashes with no character in common, and two points 852 m apart share five of six characters. What does a shared prefix tell you, and what does it not?</strong></summary>

A long shared prefix means the two points are in the same large cell, so they are close. A short or empty prefix does not mean far: a cell boundary, such as the Greenwich meridian or the equator, separates neighbours at any level. The 14 m pair were on either side of longitude 0.

</details>

<details><summary><strong>3. Why does a neighbourhood mean leak more as the grid gets finer?</strong></summary>

A finer grid has fewer homes per cell, so each home's own price is a larger share of its cell's mean. At 1.1 homes per cell the cell mean is almost the home's own price: 0.895 leaky against 0.408 honest (Section 8). At 75 homes per cell one price is 1/75 of the mean and the leak is 0.006.

</details>

**Numerical**

<details><summary><strong>4. How far apart are the points (40.0 N, 100 W) and (40.5 N, 100 W)? How far is half a degree of longitude at latitude 60?</strong></summary>

North-south, half a degree of latitude is $0.5 \times 111.2 = 55.6$ km. East-west at latitude 60 a degree is 55.6 km (Section 2), so half a degree is 27.8 km.

</details>

<details><summary><strong>5. A geohash of length 5 has 13 longitude bits and 12 latitude bits. How many cells does it cut the world into, and how tall is one in degrees and kilometres?</strong></summary>

$2^{13} \times 2^{12} = 2^{25} = 33{,}554{,}432$ cells. The height is $180 / 2^{12} = 0.0439$ degrees, and $0.0439 \times 111.2 = 4.88$ km, the 4.89 km of the table in Section 7 (the small difference is rounding of 0.0439).

</details>

**Implementation and debugging**

<details><summary><strong>6. Find the bug in the program of Section 10 and say what you would see after fixing it.</strong></summary>

`distance_a` passes degrees to `np.sin` and `np.cos`. After the fix (`np.radians` first, as in `distance_b`) the published pair gives 6161.6 km and one degree of latitude gives 111.2 km.

</details>

<details><summary><strong>7. Predict, run, explain. Write a function that counts the stops within r km of each home. The 300 stops are spread over about 1,279 km2. Predict the mean count for r = 0.5, 1 and 2 km from the density, then run it.</strong></summary>

The density is $300 / 1279 = 0.235$ stops per km2 and the expected count is the area of the circle times the density: $\pi r^2 \times 0.235$.

```python
"""Solution to implementation exercise 7: how many transit stops are within r km of each home? Predict the mean from the density of stops, then check."""
import numpy as np

from city import make_city, make_stops
from geo import haversine_km

X, _ = make_city()
stops = make_stops()


def stops_within(lat, lon, places, radius_km):
    """For each home, the number of places within radius_km (a count of the entries of the home-by-place distance table that are small enough)."""
    d = haversine_km(np.asarray(lat)[:, None], np.asarray(lon)[:, None], places["lat"].to_numpy()[None, :], places["lon"].to_numpy()[None, :])
    return (d <= radius_km).sum(axis=1)


area_km2 = (0.30 * 111.195) * (0.45 * 111.195 * np.cos(np.radians(40)))      # the box the stops were scattered over
density = len(stops) / area_km2
print(f"{len(stops)} stops over about {area_km2:.0f} km2: {density:.3f} stops per km2")
print(f"{'radius km':>10}{'predicted: pi r^2 x density':>29}{'measured mean':>15}{'homes with none':>17}")
for r in (0.5, 1.0, 2.0):
    counts = stops_within(X["lat"], X["lon"], stops, r)
    print(f"{r:>10}{np.pi * r * r * density:>29.2f}{counts.mean():>15.2f}{(counts == 0).mean():>16.1%}")
```

```text
300 stops over about 1279 km2: 0.235 stops per km2
 radius km  predicted: pi r^2 x density  measured mean  homes with none
       0.5                         0.18           0.18           83.5%
       1.0                         0.74           0.72           50.8%
       2.0                         2.95           2.86            8.2%
```

The prediction 0.18, 0.74 and 2.95 is close to the measured means 0.18, 0.72 and 2.86; the measured values are a little lower, probably because homes near the edge of the city have part of their circle outside the area. For 83.5% of homes there is no stop within 500 m: a "stops within 500 m" feature is zero for most homes.

</details>

**A decision scenario**

<details><summary><strong>8. A colleague proposes a geohash of length 7 as a categorical feature, target-encoded, because "the finer the grid the more local the information". What do you ask before you agree?</strong></summary>

How many homes fall in each cell (1.1 in this lesson's city), and what the score is when the encoder is fitted inside the folds and scored on test homes: 0.408 at length 7 against 0.824 at length 5. Ask whether cross-validated and test scores agree, and for the same measurement with block folds (Section 12) to see how the model does in a neighbourhood it has not seen. Offer the alternatives measured in the lesson: a distance to a few places that matter, and a coarser cell.

</details>

**Independent exercise**

<details><summary><strong>9. From the same stops table, build two more features, the number of stops within 500 m and the distance to the third-nearest stop. Measure what each adds to the model of Section 3, on the same five cities.</strong></summary>

```python
"""Solution to the independent exercise: two more distance features from the same stops table, and what they add. Five cities, held-out R-squared."""
import numpy as np
from sklearn.ensemble import HistGradientBoostingRegressor
from sklearn.linear_model import LinearRegression
from sklearn.metrics import r2_score
from sklearn.model_selection import train_test_split

from city import CENTRE, make_city, make_stops
from geo import haversine_km
from spatial import distance_to_point

stops = make_stops()
results = {}
for seed in range(5):
    X, y = make_city(seed=seed)
    d = haversine_km(X["lat"].to_numpy()[:, None], X["lon"].to_numpy()[:, None], stops["lat"].to_numpy()[None, :], stops["lon"].to_numpy()[None, :])   # homes x stops
    X["to_centre"] = distance_to_point(X["lat"], X["lon"], CENTRE)
    X["to_stop"] = d.min(axis=1)
    X["stops_within_500m"] = (d <= 0.5).sum(axis=1)                            # how many stops are within 500 m
    X["to_third_stop"] = np.partition(d, 2, axis=1)[:, 2]                      # distance to the third-nearest stop
    sets = {"base: lat, lon, area, centre, nearest stop": ["lat", "lon", "area_m2", "to_centre", "to_stop"],
            "+ stops within 500 m": ["lat", "lon", "area_m2", "to_centre", "to_stop", "stops_within_500m"],
            "+ distance to the third-nearest stop": ["lat", "lon", "area_m2", "to_centre", "to_stop", "to_third_stop"]}
    train, test, y_train, y_test = train_test_split(X, y, test_size=0.25, random_state=0)
    for name, cols in sets.items():
        for label, model in (("linear", LinearRegression()), ("boosted trees", HistGradientBoostingRegressor(random_state=0))):
            results.setdefault((name, label), []).append(r2_score(y_test, model.fit(train[cols], y_train).predict(test[cols])))

print(f"{'columns':<44}{'linear':>10}{'boosted trees':>15}   (mean held-out R-squared, 5 cities)")
for name in sets:
    print(f"{name:<44}{np.mean(results[(name, 'linear')]):>10.3f}{np.mean(results[(name, 'boosted trees')]):>15.3f}")
```

```text
columns                                         linear  boosted trees   (mean held-out R-squared, 5 cities)
base: lat, lon, area, centre, nearest stop       0.866          0.886
+ stops within 500 m                             0.875          0.886
+ distance to the third-nearest stop             0.868          0.885
```

Neither adds much: stops within 500 m moves the linear model from 0.866 to 0.875 and the trees not at all (0.886), and the third-nearest distance changes nothing (0.868 and 0.885). That is what the constructed city predicts, because its price depends on the nearest stop only. A feature is worth what the real process gives it, and the only way to know is to measure it inside the pipeline.

</details>

### Interview questions

#### Beginner

> [!interview]
> Why is "distance to the city centre" often a better feature than latitude and longitude?

<details><summary>What a strong answer covers</summary>

- Models treat the two numbers as flat axes; effects that depend on distance from a place are circles, and a linear model cannot represent them (0.405 against 0.832 in the constructed city).
- Trees cut rectangles and approximate circles with many splits; the distance gives them the shape directly, and the nearest-stop distance added 0.024 to the trees.
- It is stateless (no label is used), so it needs no fold.

</details>

> [!interview]
> What is the haversine formula, and why not subtract the coordinates and use Pythagoras?

<details><summary>What a strong answer covers</summary>

- It gives the great-circle distance between two (latitude, longitude) points on a sphere, in the unit of the radius: $d = 2R\arcsin\sqrt{\sin^2(\Delta\varphi/2) + \cos\varphi_1\cos\varphi_2\sin^2(\Delta\lambda/2)}$ with the angles in radians.
- A degree of longitude is 111.2 km at the equator and 55.6 km at latitude 60, and longitude wraps at 180 degrees (21.4 km looked like 359.8 degrees).
- Quote the check: 6161.6 km for the White House and the Eiffel Tower with R = 6371.2.

</details>

#### Intermediate

> [!interview]
> You need the nearest of five million places for each of ten million requests. How do you do it?

<details><summary>What a strong answer covers</summary>

- Brute force is $5 \times 10^6 \times 10^7 = 5 \times 10^{13}$ evaluations: not feasible. Use an index: a grid, a `BallTree` or `KDTree` with the haversine metric, or a geohash lookup of the cell and its neighbours.
- The grid of this lesson used about 144,000 evaluations for 8,000 queries whatever the number of stops (30,000 or 300), and gave answers identical to brute force.
- Say what makes the stopping rule correct (the unscanned cells are at least one ring away) and that you would check the index against brute force on a sample.

</details>

> [!interview]
> What are the weak points of a geohash as a feature?

<details><summary>What a strong answer covers</summary>

- The boundary problem: 14 m apart, no common prefix; so neighbours across a cell edge look unrelated.
- A cell is a rectangle whose width in km shrinks with latitude.
- A cell-level average is a high-cardinality target encoding and leaks unless fitted inside the folds (0.895 leaky against 0.408 on test homes at length 7).

</details>

#### Advanced practice

<details><summary><strong>Drill 1. (Advanced) Why does the law of cosines give 0 for two points a centimetre apart, and why does haversine not?</strong></summary>

The law of cosines computes $\arccos(\sin\varphi_1\sin\varphi_2 + \cos\varphi_1\cos\varphi_2\cos\Delta\lambda)$, and for close points the argument is a number just under 1: for a centimetre, about $1 - 10^{-18}$, which a 64-bit float, with about 16 decimal digits, cannot tell from 1.0, and $\arccos(1) = 0$. Haversine computes $\sin^2(\Delta\varphi/2)$ and a similar term directly, so the small quantity is itself the number that is stored. Section 11 prints the failure: 0.0000 m at a true gap of 0.01 m, and 34% too large at 0.1 m.

</details>

<details><summary><strong>Drill 2. (Advanced) A model scores 0.855 with random five-fold cross-validation on the constructed city and 0.385 with folds cut by geohash length 4. Which number do you report, and what does the gap mean?</strong></summary>

It depends on what the model is for. If it will only be asked about homes in neighbourhoods it has seen, random folds imitate that and 0.855 is a fair number; if it must price homes in a district it has never seen, only whole-district folds imitate that, and the honest number is 0.385. The gap is how much of the score came from having neighbours in the training folds. Say which question you answered.

</details>

<details><summary><strong>Drill 3. (Advanced) The sphere is up to 0.56% off the ellipsoid in a city (Section 5). When is that acceptable for a feature, and when not?</strong></summary>

For a feature in a model it is almost always acceptable: the error is a smooth, small distortion of a distance, far below the noise in prices or delivery times, and a tree or a linear model absorbs a constant factor. It is not acceptable when the distance is the product (a billing distance, a legal boundary, a survey, an aviation or marine calculation) or when it is compared with a threshold exactly. Then use an ellipsoidal library such as `pyproj`, as in Section 5, and say which one.

</details>

The 16 quiz questions for this lesson are in the [Geospatial features quiz](/practice/quiz/ml-fe-geospatial-features/).

---

## 11. Why Haversine, Not the Law of Cosines (Advanced)

An older formula for the angle between two points is the spherical law of cosines: $\theta = \arccos(\sin\varphi_1\sin\varphi_2 + \cos\varphi_1\cos\varphi_2\cos\Delta\lambda)$. It is exact in algebra and fragile in floating point, because for points close together the cosine of the angle is a number just below 1, and a 64-bit float has no digits left to tell $0.99999999$ from $1.0$. Wikipedia's Great-circle distance page mentions the rounding problem of this formula for short distances. The program measures it, with the standard library only:

```python
"""Why haversine and not the law of cosines: precision at short distances. Standard library only.

Law of cosines: central angle = arccos(sin a sin b + cos a cos b cos(dL)). For two points close together the cosine of the angle is a number just under 1,
and a float has no digits left to tell 0.99999999 from 1.0. The haversine form works with the small quantity itself.
"""
from math import acos, asin, cos, radians, sin, sqrt

R = 6371.0088


def haversine_m(lat1, lon1, lat2, lon2):
    a = sin(radians(lat2 - lat1) / 2) ** 2 + cos(radians(lat1)) * cos(radians(lat2)) * sin(radians(lon2 - lon1) / 2) ** 2
    return 1000 * R * 2 * asin(sqrt(a))


def cosines_m(lat1, lon1, lat2, lon2):
    c = sin(radians(lat1)) * sin(radians(lat2)) + cos(radians(lat1)) * cos(radians(lat2)) * cos(radians(lon2 - lon1))
    return 1000 * R * acos(min(1.0, c))


print(f"{'true gap, metres (north-south at 40 N)':>40}{'haversine':>14}{'law of cosines':>17}")
for metres in (100000, 1000, 10, 1, 0.1, 0.01):
    d_lat = metres / 1000 / (R * 3.141592653589793 / 180)                  # the latitude step that is this many metres
    print(f"{metres:>40}{haversine_m(40, -100, 40 + d_lat, -100):>14.4f}{cosines_m(40, -100, 40 + d_lat, -100):>17.4f}")
```

**Observed output (Python 3.13.14; the Run button in the page prints the same text):**

```text
  true gap, metres (north-south at 40 N)     haversine   law of cosines
                                  100000   100000.0000      100000.0000
                                    1000     1000.0000        1000.0000
                                      10       10.0000          10.0003
                                       1        1.0000           1.0047
                                     0.1        0.1000           0.1343
                                    0.01        0.0100           0.0000
```

Down to 1,000 metres both formulas agree to four decimals. At 10 metres the law of cosines is 10.0003 (0.003% too large), at 1 metre 1.0047, at 0.1 metre 0.1343 (34% too large), and at 0.01 metre it returns 0.0000: the two points are the same point as far as it can tell. Haversine stays right to four decimals throughout. For a feature that is measured in kilometres the difference does not matter; for "is this vehicle at the depot" or for de-duplicating nearby addresses it does. The law of cosines is also what a hurried implementation reaches for, so it is a good thing to be able to recognise and replace.

---

## 12. Random Folds Overstate Spatial Skill (Advanced)

Homes close together have similar prices. In a random five-fold split, a home in the validation fold has neighbours in the training folds, and a model that has learned the neighbourhood scores well. Whether that is the right question depends on how the model will be used. If it will price homes in a district it has never seen, the honest validation keeps whole blocks of the map out of the training folds. The program compares them on boosted trees with latitude, longitude and area only:

```python
"""Random folds against block folds. Homes close together have similar prices, so a random fold scores a home whose neighbours were in the training folds.

Model: boosted trees on latitude, longitude and area. Block folds keep every home of a geohash cell (length 4 = about 20 by 30 km, length 5 = about 5 by 4 km) in one fold.
"""
import numpy as np
from sklearn.ensemble import HistGradientBoostingRegressor
from sklearn.model_selection import GroupKFold, KFold, cross_val_score

from city import make_city
from geohash import encode

X, y = make_city()
model = HistGradientBoostingRegressor(random_state=0)
print("scores are R-squared on the held-out fold, mean of 5 folds")
print("  random folds                       :", round(cross_val_score(model, X, y, cv=KFold(5, shuffle=True, random_state=0)).mean(), 3))
for length in (5, 4):
    cells = np.array([encode(a, b, length) for a, b in zip(X["lat"], X["lon"])])
    print(f"  block folds, geohash length {length} ({len(set(cells)):>3} cells):", round(cross_val_score(model, X, y, cv=GroupKFold(5), groups=cells).mean(), 3))
```

**Observed output (Python 3.13.14, scikit-learn 1.10.0):**

```text
scores are R-squared on the held-out fold, mean of 5 folds
  random folds                       : 0.855
  block folds, geohash length 5 ( 82 cells): 0.796
  block folds, geohash length 4 (  8 cells): 0.385
```

Random folds gave 0.855. Blocks of geohash length 5 (82 cells of about 5 km) gave 0.796, and blocks of length 4 (8 cells of about 20 by 30 km, so that whole districts are left out) gave 0.385. The model is the same; only the question changed. This lesson's constructed city has a hidden effect per district, and a district that is absent from the training folds cannot be learned from its neighbours; the drop is consistent with that, though this lesson did not isolate the cause. Report the validation that matches the deployment, and say which it is.

---

## Cheat Sheet

> [!cheatsheet] Geospatial features
> ### The moves
> - `haversine_km(lat1, lon1, lat2, lon2)`: degrees in, kilometres out; `np.radians` inside; latitude first.
> - `distance_to_point(lat, lon, (lat0, lon0))`: a stateless feature, no fold needed.
> - `distance_to_nearest(lat, lon, places)`: brute force for hundreds of places; a grid index, `BallTree(metric="haversine")` or a geohash lookup for thousands and up.
> - `encode(lat, lon, length)` and `decode_bounds(code)`: a geohash and its cell.
> - `TargetEncoder(smooth=5, cv=KFold(5, shuffle=True, random_state=0))` on the cell string, inside a pipeline.
> - `GroupKFold(5)` with the cell as the group: block folds.
>
> ### Decide
> - Circles around a place matter: add the distance. A rectangle-cutting tree is not a substitute for a linear model.
> - Many places to search: an index; check it against brute force on a sample.
> - Cell size: choose by cross-validation, and count homes per cell (75 was good, 1.1 was a leak).
> - A model for unseen areas: validate with block folds, and report which question you answered.
> - A distance that is the product (billing, legal): an ellipsoid library, not a sphere.
>
> ### Numbers worth remembering
> - One degree of latitude: 111.2 km. One degree of longitude: 111.2 km at the equator, 85.18 at 40, 55.6 at 60, 19.31 at 80.
> - White House to Eiffel Tower: 6161.6 km (R = 6371.2), 6177.45 km on the ellipsoid.
> - Sphere against ellipsoid: -0.362% to +0.561% within a city; -0.446% to +0.526% across the globe.
> - Constructed city, linear model: 0.405 raw, 0.832 with the centre, 0.866 with the nearest stop too.
> - Cell mean at length 7: 0.895 leaky, 0.408 honest. At length 5: 0.826 and 0.824.
> - Grid index: 144,173 evaluations for 30,000 stops against 240,000,000 brute force.
>
> ### Traps
> - Degrees given to `sin`: 18225.3 km for a 6161.6 km pair, no error.
> - Latitude and longitude swapped: 8843.4 km, no error.
> - Longitude difference near 180: 359.8 degrees for 21.4 km.
> - A geohash prefix: different prefixes for neighbours 14 m apart.
> - The law of cosines: 0.0000 m for two points 1 cm apart.
> - A linear model 68 km outside its training area: a price of -818.9.
>
> ### Before you ship
> - [ ] The distance function reproduces a published pair (6161.6 km) and agrees with an independent implementation.
> - [ ] Coordinates are validated: range, order and service area.
> - [ ] Every cell average is learned inside the folds, and the cross-validated and test scores agree.
> - [ ] The validation split matches how the model will be used (random or by block).
> - [ ] The index returns the same answers as brute force on a sample.

## Further Reading and Sources

- [Wikipedia: Haversine formula](https://en.wikipedia.org/wiki/Haversine_formula): the worked example of Section 1 (White House to Eiffel Tower, 6161.6 km with R = 6371.2, geodesic 6177.45 km) and the statement that the formula cannot be guaranteed better than 0.5%.
- [Wikipedia: Great-circle distance](https://en.wikipedia.org/wiki/Great-circle_distance): the mean radius of about 6371.009 km, the error of about 0.5% for a spherical Earth and the rounding problem of the law of cosines at short distances.
- [Movable Type Scripts: Calculate distance, bearing and more between latitude/longitude points](https://www.movable-type.co.uk/scripts/latlong.html): the haversine formula as written, a mean radius of 6,371 km, the size of the error of spherical formulas, and the equirectangular approximation of Section 2.
- [Wikipedia: Geohash](https://en.wikipedia.org/wiki/Geohash): the example `u4pruydqqvj`, the alphabet, the bit interleaving (longitude first), the table of cell sizes and the warning about shared prefixes of Section 7.
- [scikit-learn: `haversine_distances`](https://scikit-learn.org/stable/modules/generated/sklearn.metrics.pairwise.haversine_distances.html): latitude first, longitude second, in radians; used as the independent check of Section 5.
- [pyproj: `Geod`](https://pyproj4.github.io/pyproj/stable/api/geod.html): geodetic computations on an ellipsoid, longitude before latitude, distances in metres; used for the 6177.45 km of Section 5.

## Next

Continue to **[Module 03: Text and Temporal Features: TF-IDF, Lags, and Cyclical Transforms](../03-text-and-temporal-features-tfidf-lags-cyclical/README.md)**, where the other column that is not an ordinary number, the timestamp, gets lags, windows and cyclical encodings.

[← Previous Module](../02-high-cardinality-categoricals-and-interaction-features/README.md) | [Track Overview](../README.md) | [Next Module →](../03-text-and-temporal-features-tfidf-lags-cyclical/README.md)
