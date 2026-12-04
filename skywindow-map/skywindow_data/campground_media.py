"""One Recreation.gov photo per campground. Images stay on the provider's CDN."""
import csv
import datetime as dt
import gzip
import io
import json
from pathlib import Path
import re
import shutil
import tempfile
from urllib.error import HTTPError
from urllib.parse import urlsplit
from urllib.request import Request, urlopen
from zipfile import BadZipFile, ZipFile

EXPORT = "https://ridb.recreation.gov/downloads/RIDBFullExport_V1_CSV.zip"
BUNDLE = Path(__file__).resolve().parents[1] / "data"
NON_PHOTO = re.compile(r"\b(map|maps|logo|brochure|qr code|site plan|floor plan|placeholder)\b|\bno (image|photo) available", re.I)


def rows(archive, name):
    with archive.open(name + "_API_v1.csv") as binary:
        yield from csv.DictReader(io.TextIOWrapper(binary, encoding="utf-8-sig"))


def select_photos(archive):
    facilities = {r["FacilityID"] for r in rows(archive, "Facilities")}
    parent = {r["CampsiteID"]: r["FacilityID"] for r in rows(archive, "Campsites")}
    best = {}
    for r in rows(archive, "Media"):
        url = r["URL"].strip()
        if r["MediaType"] != "Image" or urlsplit(url).netloc != "cdn.recreation.gov" or not url.startswith("https://"):
            continue
        kind, entity = r["EntityType"], r["EntityID"]
        if kind == "Campsite":
            facility = parent.get(entity)
        elif kind in {"Facility", "Asset"}:
            facility = entity
        else:
            continue
        if facility not in facilities:
            continue
        title = " ".join((r["Title"] or r["Subtitle"] or "").split())
        if NON_PHOTO.search(title):
            continue
        # Prefer the facility's own primary photo, then an identified site within it.
        # The URL breaks ties consistently when the upstream CSV changes row order.
        rank = (kind == "Campsite", r["IsPrimary"].lower() != "true", r["IsPreview"].lower() != "true", url)
        if facility in best and rank >= best[facility][0]:
            continue
        author = " ".join((r["Credits"] or "").split())
        best[facility] = (rank, dict(url=url, caption=title or "Campground photo",
                                    credit=" · ".join(filter(None, ("Recreation.gov", author))),
                                    kind="operator_photo", provider="RIDB",
                                    entityType="campsite" if kind == "Campsite" else "facility", entityId=entity))
    if not best:
        raise ValueError("RIDB export contains no campground or facility photos")
    return {key: value[1] for key, value in best.items()}


def bundled_photos():
    manifest = json.loads((BUNDLE / "manifest.json").read_text())
    meta = manifest.get("campgroundPhotos", {})
    links = {}
    with (BUNDLE / "spots.ndjson").open() as records:
        for line in records:
            s = json.loads(line)
            for p in s.get("photos", []):
                if s["_id"].startswith("atlas:") and p.get("provider") == "RIDB":
                    links[s["_id"][6:]] = p
    if not links or not meta.get("ridbCheckedDate"):
        raise ValueError("No previously verified RIDB campground photo index")
    return {"photos": links, "date": meta["ridbCheckedDate"]}


def ridb_photos(cache, offline=False):
    cache.parent.mkdir(parents=True, exist_ok=True)
    try:
        with gzip.open(cache, "rt") as f:
            saved = json.load(f)
        if not saved.get("date") or not saved.get("photos"):
            saved = None
    except (OSError, EOFError, ValueError):
        saved = None
    if offline:
        data = saved or bundled_photos()
        return data["photos"], data["date"], "snapshot"
    headers = {"User-Agent": "SkyWindow campground previews"}
    if saved and saved.get("etag"):
        headers["If-None-Match"] = saved["etag"]
    today = dt.datetime.now(dt.timezone.utc).date().isoformat()
    try:
        with urlopen(Request(EXPORT, headers=headers), timeout=90) as response, tempfile.TemporaryFile() as tmp:
            shutil.copyfileobj(response, tmp)
            with ZipFile(tmp) as archive:
                photos = select_photos(archive)
            data = {"photos": photos, "date": today, "etag": response.headers.get("ETag")}
    except (OSError, BadZipFile, ValueError, KeyError, csv.Error) as exc:
        if isinstance(exc, HTTPError) and exc.code == 304 and saved:
            data = {**saved, "date": today}
        else:
            data = saved or bundled_photos()
            print(f"Using RIDB photo links from {data['date']} ({exc}).")
            return data["photos"], data["date"], "snapshot"
    with tempfile.NamedTemporaryFile(dir=cache.parent, delete=False) as tmp:
        path = Path(tmp.name)
    try:
        with gzip.open(path, "wt") as f:
            json.dump(data, f, separators=(",", ":"))
        path.replace(cache)
    finally:
        path.unlink(missing_ok=True)
    return data["photos"], today, "verified"


def add_campground_photos(spots, index):
    counts = dict(nps=0, ridbFacility=0, ridbCampsite=0, aerial=0)
    for spot in spots:
        if spot["kind"] != "campground":
            continue
        if any(p["kind"] == "operator_photo" and p.get("provider") != "RIDB" for p in spot.get("photos", [])):
            counts["nps"] += 1
            continue
        photo = index.get(spot["_id"][6:]) if spot["_id"].startswith("atlas:") else None
        if photo:
            spot["photos"] = [photo]
            counts["ridbCampsite" if photo["entityType"] == "campsite" else "ridbFacility"] += 1
        else:
            counts["aerial"] += 1
    return counts
