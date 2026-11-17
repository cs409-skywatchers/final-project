"""Coarse US state geometry for rejecting bad provider points and resolving national park boundaries."""
import json
from functools import lru_cache
from pathlib import Path

FIPS = dict(zip("01 02 04 05 06 08 09 10 12 13 15 16 17 18 19 20 21 22 23 24 25 26 27 28 29 30 31 32 33 34 35 36 37 38 39 40 41 42 44 45 46 47 48 49 50 51 53 54 55 56".split(),
                "AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY".split()))


@lru_cache
def polygons():
    features = json.loads(Path(__file__).with_name("us-states.geojson").read_text())["features"]
    out = {}
    for f in features:
        state = FIPS.get(f["id"])
        if not state:
            continue
        geom = f["geometry"]
        shapes = geom["coordinates"] if geom["type"] == "MultiPolygon" else [geom["coordinates"]]
        rings = []
        for shape in shapes:
            ring = shape[0]
            xs, ys = zip(*ring)
            rings.append(((min(xs),min(ys),max(xs),max(ys)),ring))
        out[state] = rings
    return out


def contains(state, lon, lat, tolerance=0.0):
    for (west,south,east,north),ring in polygons().get(state, ()):
        if not south-tolerance <= lat <= north+tolerance:
            continue
        for x in (lon,lon-360,lon+360):
            if not west-tolerance <= x <= east+tolerance:
                continue
            inside = False
            for (a,b),(c,d) in zip(ring,ring[1:]):
                if (b>lat) != (d>lat) and x < (c-a)*(lat-b)/(d-b)+a:
                    inside = not inside
                if tolerance:
                    dx,dy=c-a,d-b
                    t=max(0,min(1,((x-a)*dx+(lat-b)*dy)/(dx*dx+dy*dy))) if dx or dy else 0
                    if (x-a-t*dx)**2+(lat-b-t*dy)**2 <= tolerance**2:
                        return True
            if inside:
                return True
    return False


def eligible_state(candidates, lon, lat):
    inside = [s for s in candidates if contains(s,lon,lat)]
    if len(inside)==1:
        return inside[0]
    near = [s for s in candidates if contains(s,lon,lat,tolerance=.12)]
    return near[0] if len(near)==1 else None
