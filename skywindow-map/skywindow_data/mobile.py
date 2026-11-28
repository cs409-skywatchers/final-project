"""Match provider filings and observed mobile tests to each spot's containing cells."""
import datetime as dt
import hashlib
import json
import math
import os
import re
import shutil
import tempfile
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import h3
import pyarrow as pa
import pyarrow.compute as pc
import pyarrow.parquet as pq

from sources import get

FCC = ("https://services.arcgis.com/jIL9msH9OI208GCb/arcgis/rest/services/"
       "FCC_Mobile_Broadband_Data_Collection/FeatureServer/1")
OOKLA = "https://ookla-open-data.s3.amazonaws.com"
OOKLA_SOURCE = "https://registry.opendata.aws/speedtest-global-performance/"
TECH = {"4GLTE": "4G LTE", "5GNR": "5G"}
NS = {"s": "http://s3.amazonaws.com/doc/2006-03-01/"}


def quadkey(lon, lat):
    n = 2**16
    x = min(n-1, max(0, math.floor((lon+180)/360*n)))
    y = min(n-1, max(0, math.floor((1-math.asinh(math.tan(math.radians(lat)))/math.pi)*n/2)))
    return "".join(str(((x >> i) & 1) + 2*((y >> i) & 1)) for i in reversed(range(16)))


def save_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=path.parent, mode="w", delete=False) as f:
        json.dump(value, f, separators=(",", ":"), sort_keys=True)
    os.replace(f.name, path)


def query_fcc(cells):
    where = "h3_res9_id IN (" + ",".join(f"'{c}'" for c in cells) + ")"
    params = dict(f="json", where=where, outFields="h3_res9_id,brandname,technology,environment",
                  returnGeometry="false")
    page = json.loads(get(FCC + "/query?" + urllib.parse.urlencode(params)))
    if page.get("error") or not isinstance(page.get("features"), list):
        raise ValueError(f"FCC provider query failed: {page.get('error')}")
    if page.get("exceededTransferLimit"):
        if len(cells) == 1:
            raise ValueError("Truncated FCC response for one hexagon")
        mid = len(cells)//2
        return {**query_fcc(cells[:mid]), **query_fcc(cells[mid:])}
    providers = {c: {} for c in cells}
    for feature in page["features"]:
        a = feature["attributes"]
        name = (a["brandname"] or "").strip()
        tech = TECH.get(a["technology"])
        # Both FCC codes include outdoor stationary use. Roaming is not inferred.
        if name and tech and a["environment"] in (0, 1):
            providers[a["h3_res9_id"]].setdefault(name, set()).add(tech)
    return {c: {n: sorted(ts) for n, ts in sorted(networks.items())} for c, networks in providers.items()}


def provider_coverage(cells, cache):
    def revision():
        meta = json.loads(get(FCC + "?f=json"))
        return int(meta["editingInfo"]["dataLastEditDate"])
    version = revision()
    path = cache/f"fcc-{version}.json"
    known = json.loads(path.read_text()) if path.exists() else {}
    missing = sorted(set(cells)-known.keys())
    if missing:
        batches = [missing[i:i+40] for i in range(0, len(missing), 40)]
        with ThreadPoolExecutor(max_workers=4) as pool:
            for result in pool.map(query_fcc, batches):
                known.update(result)
        if revision() != version:
            raise ValueError("FCC layer changed during the download. Retry the refresh.")
        save_json(path, known)
    return known, dt.datetime.fromtimestamp(version/1000, dt.timezone.utc).date().isoformat()


def latest_quarters():
    params = {"list-type":"2", "prefix":"parquet/performance/type=mobile/"}
    catalog = {}
    while True:
        doc = ET.fromstring(get(OOKLA + "/?" + urllib.parse.urlencode(params)))
        for item in doc.findall("s:Contents", NS):
            key = item.findtext("s:Key", namespaces=NS)
            match = re.fullmatch(r"parquet/performance/type=mobile/year=(\d{4})/quarter=([1-4])/"
                                 r"(\d{4}-\d\d-\d\d)_performance_mobile_tiles\.parquet", key)
            if match:
                year, q, date = match.groups()
                if date != f"{year}-{3*int(q)-2:02d}-01":
                    raise ValueError("Invalid Ookla quarter")
                catalog[int(year)*4+int(q)-1] = dict(quarter=f"{year} Q{q}", key=key,
                    etag=item.findtext("s:ETag", namespaces=NS).strip('"'),
                    size=int(item.findtext("s:Size", namespaces=NS)))
        if doc.findtext("s:IsTruncated", namespaces=NS) != "true":
            break
        params["continuation-token"] = doc.findtext("s:NextContinuationToken", namespaces=NS)
        if not params["continuation-token"]:
            raise ValueError("Incomplete Ookla source catalog")
    last = max(catalog)
    return [catalog[i] for i in range(last-3, last+1)]


def read_tests(path, wanted):
    keys = pa.array(sorted(wanted), type=pa.string())
    matched = {}
    for batch in pq.ParquetFile(path).iter_batches(columns=["quadkey", "tests"], batch_size=131072):
        rows = batch.filter(pc.is_in(batch.column("quadkey"), value_set=keys))
        for row in rows.to_pylist():
            tile, tests = row["quadkey"], row["tests"]
            if tile in matched or not isinstance(tests, int) or tests < 1:
                raise ValueError("Invalid Ookla mobile tile record")
            matched[tile] = tests
    return matched


def quarter_tests(entry, tiles, cache):
    stamp = hashlib.sha256(entry["etag"].encode()).hexdigest()[:16]
    path = cache/f"tests-{entry['quarter'].replace(' ','-')}-{stamp}.json"
    known = json.loads(path.read_text()) if path.exists() else {}
    wanted = set(tiles)-known.keys()
    if wanted:
        cache.mkdir(parents=True, exist_ok=True)
        with tempfile.TemporaryDirectory(dir=cache) as tmp:
            local = Path(tmp)/"mobile.parquet"
            url = OOKLA + "/" + urllib.parse.quote(entry["key"], safe="/=")
            request = urllib.request.Request(url, headers={"If-Match": '"'+entry["etag"]+'"'})
            with urllib.request.urlopen(request, timeout=120) as response, local.open("wb") as stream:
                if response.headers["ETag"].strip('"') != entry["etag"]:
                    raise ValueError("Ookla source changed during the download")
                shutil.copyfileobj(response, stream)
            if local.stat().st_size != entry["size"]:
                raise ValueError("Incomplete Ookla mobile tile download")
            matched = read_tests(local, wanted)
        known.update({tile: matched.get(tile, 0) for tile in wanted})
        save_json(path, known)
    return known


def enrich_mobile(spots, cache):
    hexes, tiles = {}, {}
    for s in spots:
        lon, lat = s["location"]["coordinates"]
        hexes[s["_id"]] = h3.latlng_to_cell(lat, lon, 9)
        tiles[s["_id"]] = quadkey(lon, lat)
    carriers, edited = provider_coverage(set(hexes.values()), cache)
    releases = latest_quarters()
    quarter_maps = [(q["quarter"], quarter_tests(q, set(tiles.values()), cache)) for q in releases]
    for s in spots:
        hx, tile = hexes[s["_id"]], tiles[s["_id"]]
        tests = {q: values[tile] for q, values in quarter_maps if values[tile]}
        s["cellEvidence"] = dict(fccHex=hx, carriers=carriers[hx], ooklaTile=tile, mobileTests=tests)
    return dict(fccSource=FCC, fccLayerEdited=edited, h3Resolution=9,
                sourcesChecked=dt.datetime.now(dt.timezone.utc).date().isoformat(),
                ooklaSource=OOKLA_SOURCE, ooklaZoom=16, ooklaLicense="CC BY-NC-SA 4.0",
                ooklaQuarters=[q["quarter"] for q in releases],
                ooklaFiles=[dict(key=q["key"], etag=q["etag"]) for q in releases],
                **coverage_counts(spots))


def coverage_counts(spots):
    counts = Counter()
    modeled = measured = either = all_sources = 0
    for s in spots:
        e = s["cellEvidence"]
        counts.update(e["carriers"].keys())
        modeled += bool(e["carriers"])
        measured += bool(e["mobileTests"])
        either += bool(e["carriers"] or e["mobileTests"])
        all_sources += bool(e["carriers"] or e["mobileTests"] or s["cell"]["status"] == "reported_yes")
    return dict(modeledSpots=modeled, measuredSpots=measured, modeledOrMeasuredSpots=either,
                anyPositiveEvidenceSpots=all_sources, spotsByCarrier=dict(sorted(counts.items())))
