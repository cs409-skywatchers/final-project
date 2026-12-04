"""Run from any directory. All outputs are built and validated before publication."""
import argparse
import collections
import csv
import datetime as dt
import hashlib
import io
import json
import os
from pathlib import Path
from urllib.error import URLError
import tempfile
import xml.etree.ElementTree as ET
import urllib.parse

from bortle_raster import build_rasters
from campground_media import add_campground_photos, ridb_photos
from states import contains
from mobile import enrich_mobile
from night_access import observe_access
from nps_snapshot import national_inputs
from geography import add_geography, atlas_year
from logistics import nps_cell, parking_spots, public_cell_pages
from sources import ATLAS, CAMP_REPO, CITY_REPO, STATES, get, layers, nasa_default_date, raw, revision, wiki_parks


def read_json(path):
    return json.loads(path.read_text())


def spot(key, name, state, kind, lon, lat, source):
    return dict(_id=key, name=name, state=state, kind=kind,
                location=dict(type="Point", coordinates=[lon, lat]), source=source,
                overnightParking={"status":"unknown"}, cell={"status":"unknown"})


def make_spots(camps, parks, reports):
    docs = []
    for row in camps:
        if row["state"] not in STATES or not row["lon"] or not row["lat"]:
            continue
        lon, lat = float(row["lon"]), float(row["lat"])
        if not (-180 <= lon <= 180 and 18 <= lat <= 72) or lon == 0:
            continue
        key = row["facility_id"]
        source = f"https://campsiteatlas.com/campgrounds/{key}/"
        doc = spot("atlas:"+key, row["name"], row["state"], "campground", lon, lat, source)
        official = row["nps_url"] or row["book_url"] or None
        doc.update(agency=row["agency"], operatorPage=official, recreationArea=row["rec_area"] or None,
                   booking=row["booking"] or None, feeConfirmedFree=row["confirmed_free"].lower()=="true")
        if key in reports:
            doc["cell"] = reports[key]
        docs.append(doc)
    for park in parks:
        title = park["title"]
        slug = urllib.parse.quote(title.replace(" ", "_"))
        docs.append(spot("enwiki:"+slug, title, park["state"], "state_park_reference",
                         park["lon"], park["lat"], "https://en.wikipedia.org/wiki/"+slug))
    return docs


def validate(docs):
    keys = {s["_id"] for s in docs}
    if len(keys) != len(docs):
        raise ValueError("Duplicate source identifiers")
    counts = collections.Counter(s["state"] for s in docs)
    if set(counts) != STATES:
        raise ValueError(f"State coverage failed: {sorted(STATES-set(counts))}")
    if sum(d["kind"]=="campground" for d in docs) < 3000:
        raise ValueError("Campground input unexpectedly small")
    for s in docs:
        lon, lat = s["location"]["coordinates"]
        if not (-180 <= lon <= 180 and 18 <= lat <= 72) or not s["name"].strip():
            raise ValueError(f"Invalid location/name: {s['_id']}")
        if not (1 <= s["bortleEstimate"] <= 9 and s["skyglowRatio"] >= 0 and s["nearestCity"]["distanceKm"] >= 0):
            raise ValueError(f"Missing geographical evidence: {s['_id']}")
    return dict(sorted(counts.items()))


def run(out, cache, capture=None):
    today = dt.datetime.now(dt.timezone.utc).date()
    if capture:
        inputs = read_json(capture/"provenance.json")
        camp_text = (capture/"campgrounds.csv").read_text()
        city_text = (capture/"cities.csv").read_text()
        park_rows = read_json(capture/"wiki.json")
        html = (capture/"atlas.html").read_text()
        snapshot = (capture/"SNAPSHOT.txt").read_text()
        public_pages = read_json(capture/"nps-public.json")
        nasa_date = inputs["nasaDefaultDate"]
    else:
        camp_rev, city_rev = revision(CAMP_REPO), revision(CITY_REPO)
        inputs = dict(campgroundsRevision=camp_rev, citiesRevision=city_rev, mode="live")
        camp_text = raw(CAMP_REPO, camp_rev, "campgrounds.csv")
        snapshot = raw(CAMP_REPO, camp_rev, "SNAPSHOT.txt")
        city_text = raw(CITY_REPO, city_rev, "world_cities_15000.csv")
        park_rows = wiki_parks()
        html = get(ATLAS+"/lp/overlay/dark.html").decode()
        public_pages = None
        try:
            nasa_date = nasa_default_date()
            inputs["nasaDateStatus"] = "verified"
        except (URLError, TimeoutError, ValueError, OSError, ET.ParseError) as exc:
            nasa_date = None
            inputs["nasaDateStatus"] = "unavailable"
            print(f"NASA date metadata unavailable. The WMS link still uses the NASA default: {exc}")
    source_day = dt.datetime.strptime(snapshot.strip(), "%B %d, %Y").date()
    if not capture and source_day > today:
        raise ValueError(f"Campground source has a future release date: {source_day}")
    if not capture and (today - source_day).days > 4:
        print(f"Using the latest available campground release ({source_day}); other sources refresh independently.")
    year = atlas_year(html)
    camps = list(csv.DictReader(io.StringIO(camp_text)))
    reports, public_status = public_cell_pages(camps, public_pages)
    docs = make_spots(camps, park_rows, reports)
    nps_mode = "no_key"
    key = os.getenv("NPS_API_KEY")
    if capture and (capture/"nps-campgrounds.json").is_file():
        nps_camps, lots = read_json(capture/"nps-campgrounds.json"), read_json(capture/"nps-parkinglots.json")
    elif not capture and key:
        nps_camps, lots, day, reason = national_inputs(key, cache/"nps-inputs.json.gz")
        inputs["npsFetchedDate"] = day
        if reason:
            inputs["npsFallbackReason"] = reason
    else:
        nps_camps, lots = [], []
    if nps_camps and lots:
        nps_cell(nps_camps, docs)
        docs.extend(parking_spots(lots))
        sources_html = read_json(capture/"nps-guides.json") if capture else None
        inputs["observingGuideErrors"] = observe_access(docs, sources_html)
        inputs["npsCampgroundRecords"] = len(nps_camps)
        inputs["npsParkingLotRecords"] = len(lots)
        nps_mode = "cached_api" if inputs.get("npsFallbackReason") else "live_api"
    existing = out/"manifest.json"
    if existing.is_file() and read_json(existing).get("npsApi") in ("live_api", "cached_api") and nps_mode == "no_key":
        raise ValueError("Restore NPS_API_KEY to avoid replacing enriched data with an unkeyed run")
    located = [d for d in docs if contains(d["state"], *d["location"]["coordinates"], tolerance=.12)]
    inputs["excludedOutsideReportedStateAfterJoin"] = len(docs) - len(located)
    docs = located
    photo_index, photo_day, photo_mode = ridb_photos(cache/"ridb-photos.json.gz", offline=bool(capture))
    photo_counts = add_campground_photos(docs, photo_index)
    photo_meta = dict(**photo_counts, ridbCheckedDate=photo_day, ridbMode=photo_mode)
    city_count = add_geography(docs, city_text, year, cache/f"atlas-{year}", bool(capture))
    counts = validate(docs)
    mobile = enrich_mobile(docs, cache/"mobile")
    duplicates = collections.Counter(tuple(s["location"]["coordinates"]) for s in docs)
    for s in docs:
        s["sharedSourceCoordinate"] = duplicates[tuple(s["location"]["coordinates"])] > 1
    docs.sort(key=lambda s:s["_id"])
    out.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=out.parent) as temp:
        stage = Path(temp)
        with (stage/"spots.ndjson").open("w", encoding="utf-8") as f:
            for doc in docs:
                f.write(json.dumps(doc, ensure_ascii=False, separators=(",",":"), allow_nan=False)+"\n")
        preview = []
        for s in docs:
            props = {key:s[key] for key in ("name", "state", "kind", "bortleEstimate", "skyglowRatio", "sharedSourceCoordinate")}
            props.update(cell=s["cell"]["status"], carriers=sorted(s["cellEvidence"]["carriers"]),
                         mobileTestCount=sum(s["cellEvidence"]["mobileTests"].values()), overnightParking=s["overnightParking"]["status"],
                         standardHours24h=s["overnightParking"].get("standardHours24h"),
                         observingParking=(s.get("observingAccess") or {}).get("status") == "operator_24h_observing"
                         or s["overnightParking"]["status"] == "operator_allowed_24h")
            preview.append(dict(type="Feature", id=s["_id"], geometry=s["location"], properties=props))
        (stage/"spots.geojson").write_text(json.dumps(dict(type="FeatureCollection", features=preview),
                                                     ensure_ascii=False, allow_nan=False, separators=(",", ":"))+"\n")
        layer_doc = layers(year, nasa_date)
        layer_doc["estimatedBortle"] = build_rasters(stage, cache/f"atlas-{year}", year, bool(capture))
        (stage/"layers.json").write_text(json.dumps(layer_doc, indent=2)+"\n")
        hashes = {f.name: hashlib.sha256(f.read_bytes()).hexdigest() for f in sorted(stage.iterdir())}
        manifest = dict(schemaVersion=3, campgroundPhotos=photo_meta, cellEvidence=mobile, builtAt=dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
                        campgroundSourceDate=source_day.isoformat(), skyglowAtlasYear=year, npsApi=nps_mode,
                        nasaProviderDefaultDate=nasa_date, sources=inputs, publicNpsPages=public_status,
                        locationCount=len(docs), stateCount=len(counts), locationsByState=counts, cityReferenceCount=city_count,
                        byType=dict(collections.Counter(s["kind"] for s in docs)),
                        cellByStatus=dict(collections.Counter(s["cell"]["status"] for s in docs)),
                        parkingByStatus=dict(collections.Counter(s["overnightParking"]["status"] for s in docs)),
                        observingParkingCount=sum(f["properties"]["observingParking"] for f in preview),
                        sha256=hashes)
        (stage/"manifest.json").write_text(json.dumps(manifest, indent=2)+"\n")
        for name in [*hashes, "manifest.json"]:
            os.replace(stage/name, out/name)
    print(f"{len(docs):,} locations, {len(counts)} states; campground source {source_day}, skyglow {year}.")


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--out", type=Path, default=Path(__file__).resolve().parents[1]/"data")
    p.add_argument("--cache", type=Path, default=Path(__file__).resolve().parents[1]/".cache")
    args = p.parse_args()
    run(args.out, args.cache)
