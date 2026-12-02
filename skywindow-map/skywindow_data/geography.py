"""Numerical atlas sampling and geodesic distance to a catalogued city."""
import array
import bisect
import csv
import gzip
import io
import json
import math
import re
from collections import defaultdict
from pathlib import Path

import numpy as np

from sources import ATLAS, get

_scale = json.loads(Path(__file__).with_name("bortle-scale.json").read_text())
BREAKS, BANDS = _scale["breaks"], _scale["bands"]


def atlas_year(html):
    years = re.findall(r"image_tiles/tiles(20\d\d)/tile_", html)
    if not years:
        raise ValueError("Numerical atlas release not found")
    return max(map(int, years))


def decode(raw):
    delta = array.array("b", gzip.decompress(raw))
    if len(delta) != 360001:
        raise ValueError("Invalid numerical atlas tile")
    values = np.asarray(delta[1:], dtype=np.int32).reshape(600, 600).copy()
    values[0, 0] += 128 * delta[0]
    values[:, 0] = np.cumsum(values[:, 0])
    return np.cumsum(values, axis=1)


def cached_grid(cache, year, x, y, offline):
    cache.mkdir(exist_ok=True, parents=True)
    path = cache / f"{x}_{y}.gz"
    if path.is_file():
        try:
            return decode(path.read_bytes())
        except (OSError, EOFError, ValueError):
            if offline:
                raise
    if offline:
        raise FileNotFoundError(path)
    raw = get(f"{ATLAS}/binary_tiles/{year}/binary_tile_{x}_{y}.dat.gz")
    arr = decode(raw)
    tmp = path.with_suffix(".tmp")
    tmp.write_bytes(raw)
    tmp.replace(path)
    return arr


def add_geography(spots, city_csv, year, cache, offline=False):
    cities = [x for x in csv.DictReader(io.StringIO(city_csv)) if x["country"] == "US"]
    if len(cities) < 1000:
        raise ValueError("Incomplete US city catalogue")
    coords = np.array([(float(x["lng"]), float(x["lat"])) for x in cities])
    lon, lat = np.radians(coords).T
    xyz = np.column_stack((np.cos(lat)*np.cos(lon), np.cos(lat)*np.sin(lon), np.sin(lat)))
    tiles = defaultdict(list)
    for s in spots:
        lon, lat = s["location"]["coordinates"]
        lo, la = map(math.radians, (lon, lat))
        vector = [math.cos(la)*math.cos(lo), math.cos(la)*math.sin(lo), math.sin(la)]
        index = int(np.argmax(np.einsum("ij,j->i", xyz, vector)))
        city_lon, city_lat = coords[index]
        dx, dy = map(math.radians, (city_lon-lon, city_lat-lat))
        h = math.sin(dy/2)**2 + math.cos(la)*math.cos(math.radians(city_lat))*math.sin(dx/2)**2
        s["nearestCity"] = dict(name=cities[index]["name"], coordinates=[city_lon, city_lat],
                                distanceKm=round(12742.0176*math.asin(math.sqrt(min(h, 1))), 2))
        if not -65 <= lat < 75:
            s.update(skyglowRatio=None, zenithMagArcsec2=None, bortleEstimate=None)
            continue
        x, col = divmod(math.floor(((lon+180) % 360)*120), 600)
        y, row = divmod(math.floor((lat+65)*120), 600)
        tiles[x+1, y+1].append((s, row, col))
    for (x, y), points in tiles.items():
        grid = cached_grid(cache, year, x, y, offline)
        for s, row, col in points:
            ratio = 5/195 * math.expm1(0.0195 * grid[row, col])
            if ratio < 0:
                raise ValueError(f"Invalid brightness at {s['_id']}")
            s.update(skyglowRatio=round(ratio, 5), zenithMagArcsec2=round(22-2.5*math.log10(1+ratio), 3),
                     bortleEstimate=BANDS[bisect.bisect_right(BREAKS, ratio)])
    return len(cities)
