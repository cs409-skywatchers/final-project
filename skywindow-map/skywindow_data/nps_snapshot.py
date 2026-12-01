"""Keep a dated, complete NPS input for days when the public API is unavailable."""
import datetime as dt
import gzip
import json
import os
import tempfile
from pathlib import Path
from urllib.error import HTTPError, URLError

from sources import nps_pages

BOOTSTRAP = Path(__file__).with_name("nps-inputs.json.gz")
CAMP_FIELDS = ("id", "name", "parkCode", "latitude", "longitude", "reservationUrl", "url",
               "lastIndexedDate", "fees", "images")
LOT_FIELDS = ("id", "name", "latitude", "longitude", "description", "liveStatus", "operatingHours",
              "relatedParks", "fees", "images")


def compact(record, fields):
    return {key: record[key] for key in fields if key in record}


def save_snapshot(path, day, camps, lots):
    payload = {
        "fetchedDate": day,
        "campgrounds": [dict(compact(c, CAMP_FIELDS),
                             addresses=[compact(a, ("type", "countryCode", "stateCode")) for a in c.get("addresses") or []],
                             amenities=compact(c.get("amenities") or {}, ("cellPhoneReception",)),
                             accessibility=compact(c.get("accessibility") or {}, ("cellPhoneInfo",))) for c in camps],
        "parkinglots": [dict(compact(p, LOT_FIELDS),
                             accessibility=compact(p.get("accessibility") or {}, ("totalSpaces",))) for p in lots],
    }
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as temp:
        temp.write(gzip.compress(json.dumps(payload, separators=(",", ":")).encode(), mtime=0))
    os.replace(temp.name, path)


def national_inputs(key, cache):
    try:
        camps = nps_pages("campgrounds", key)
        lots = nps_pages("parkinglots", key)
    except (HTTPError, URLError, TimeoutError) as error:
        if isinstance(error, HTTPError) and error.code not in (429, 500, 502, 503, 504):
            raise
        reason = f"HTTP {error.code}" if isinstance(error, HTTPError) else type(error).__name__
        candidates = []
        for path in (cache, BOOTSTRAP):
            if path.is_file():
                try:
                    data = json.loads(gzip.decompress(path.read_bytes()))
                    dt.date.fromisoformat(data["fetchedDate"])
                    if data["campgrounds"] and data["parkinglots"]:
                        candidates.append(data)
                except (OSError, EOFError, ValueError, KeyError):
                    continue
        if not candidates:
            raise
        saved = max(candidates, key=lambda item: item["fetchedDate"])
        print(f"NPS {reason}. Using complete NPS input from {saved['fetchedDate']}.")
        return saved["campgrounds"], saved["parkinglots"], saved["fetchedDate"], reason
    day = dt.datetime.now(dt.timezone.utc).date().isoformat()
    save_snapshot(cache, day, camps, lots)
    return camps, lots, day, None
