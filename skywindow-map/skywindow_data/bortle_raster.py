"""Build Web Mercator class overlays from the same numerical atlas as the map pins."""
import math

import numpy as np
from PIL import Image, ImageDraw

from geography import BANDS, BREAKS, cached_grid
from states import polygons

# Bounds are south, west, north, east. Alaska uses continuous longitudes at the dateline.
REGIONS = {
    "lower48": (24, -125.5, 50, -66, 1500),
    "alaska": (50.5, -190, 72, -129, 1100),
    "hawaii": (18.5, -161, 22.6, -154.4, 420),
}
COLORS = ["141f44","343b78","16649a","158684","55a16a","b1ad4c","e5a349","df7151","d35c89","f2e8f0"]


def mercator(lat):
    return math.asinh(math.tan(math.radians(lat)))


def build_rasters(out, cache, year, offline=False):
    images = []
    for name, (south, west, north, east, width) in REGIONS.items():
        top, bottom = mercator(north), mercator(south)
        height = round(width * (top-bottom) / math.radians(east-west))
        def project(lon, lat):
            return (width*(lon-west)/(east-west), height*(top-mercator(lat))/(top-bottom))
        land = Image.new("1", (width, height))
        draw = ImageDraw.Draw(land)
        for rings in polygons().values():
            for (w,s,e,n), ring in rings:
                if e >= west and w <= east and n >= south and s <= north:
                    draw.polygon([project(*point) for point in ring], fill=1)
        iy, ix = np.nonzero(np.asarray(land))
        lon = west+(ix+.5)/width*(east-west)
        lat = np.degrees(np.arctan(np.sinh(top-(iy+.5)/height*(top-bottom))))
        tx, col = np.divmod(np.floor(((lon+180)%360)*120).astype(int), 600)
        ty, row = np.divmod(np.floor((lat+65)*120).astype(int), 600)
        tiles = ty*72+tx
        values = np.zeros((height, width), dtype=np.uint8)
        for tile in np.unique(tiles):
            use = tiles == tile
            grid = cached_grid(cache, year, int(tile%72)+1, int(tile//72)+1, offline)
            encoded = grid[row[use], col[use]]
            valid = encoded >= 0
            ratios = 5/195*np.expm1(.0195*encoded[valid])
            values[iy[use][valid], ix[use][valid]] = 1+np.searchsorted(BREAKS, ratios, side="right")
        image = Image.frombytes("P", (width, height), values.tobytes())
        image.putpalette([0,0,0]+[v for color in COLORS for v in bytes.fromhex(color)])
        filename = f"bortle-{name}.png"
        image.save(out/filename, transparency=0, optimize=True)
        images.append(dict(file=filename, bounds=[[south,west],[north,east]], width=width, height=height))
    return dict(year=year, bands=list(BANDS), colors=["#"+c for c in COLORS], images=images)
