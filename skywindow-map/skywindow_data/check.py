"""Check the delivered file set with only Python's standard library."""
import datetime as dt
import hashlib
import json
import re
import sys
from collections import Counter
from pathlib import Path


def check_mobile(rows, geo, summary):
    quarters = summary["ooklaQuarters"]
    if len(quarters) != 4 or sorted(set(quarters)) != quarters:
        raise ValueError("Invalid mobile measurement window")
    carriers = Counter()
    modeled = tested = either = any_positive = 0
    for row in rows:
        e = row["cellEvidence"]
        p = geo[row["_id"]]["properties"]
        networks, tests = e["carriers"], e["mobileTests"]
        if (not re.fullmatch(r"89[0-9a-f]{13}", e["fccHex"])
                or not re.fullmatch(r"[0-3]{16}", e["ooklaTile"])
                or any(not name or not tech or not set(tech) <= {"4G LTE", "5G"} for name, tech in networks.items())
                or any(q not in quarters or type(n) is not int or n < 1 for q, n in tests.items())
                or p["cell"] != row["cell"]["status"] or p["carriers"] != sorted(networks)
                or p["mobileTestCount"] != sum(tests.values())):
            raise ValueError(f"Invalid or inconsistent cell-service evidence at {row['_id']}")
        carriers.update(networks.keys())
        modeled += bool(networks)
        tested += bool(tests)
        either += bool(networks or tests)
        any_positive += bool(networks or tests or p["cell"] == "reported_yes")
    if ((summary["modeledSpots"], summary["measuredSpots"], summary["modeledOrMeasuredSpots"],
         summary["anyPositiveEvidenceSpots"]) != (modeled, tested, either, any_positive)
            or summary["spotsByCarrier"] != dict(carriers)):
        raise ValueError("Cell-service coverage counts disagree")


def check(path):
    manifest = json.loads((path/"manifest.json").read_text())
    if manifest.get("npsApi") == "cached_api":
        sources = manifest["sources"]
        fetched = dt.date.fromisoformat(sources["npsFetchedDate"])
        built = dt.datetime.fromisoformat(manifest["builtAt"]).date()
        if fetched > built or not sources.get("npsFallbackReason"):
            raise ValueError("Invalid cached NPS provenance")
    layers = json.loads((path/"layers.json").read_text())
    expected = {"spots.ndjson", "spots.geojson", "layers.json"} | {i["file"] for i in layers["estimatedBortle"]["images"]}
    if set(manifest["sha256"]) != expected:
        raise ValueError("Release file list differs from manifest")
    for name in expected:
        actual = hashlib.sha256((path/name).read_bytes()).hexdigest()
        if actual != manifest["sha256"][name]:
            raise ValueError(f"Checksum mismatch for {name}")
    rows = [json.loads(line) for line in (path/"spots.ndjson").read_text().splitlines()]
    features = json.loads((path/"spots.geojson").read_text())["features"]
    geo = {f["id"]: f for f in features}
    states = Counter(r["state"] for r in rows)
    if len(rows) != manifest["locationCount"] or len(rows) != len(geo) or len(rows) != len(features):
        raise ValueError("Inconsistent row counts")
    if len(states) != 50 or dict(states) != manifest["locationsByState"] or not {"AK", "HI"} <= states.keys():
        raise ValueError("Incomplete US coverage")
    if len({r["_id"] for r in rows}) != len(rows):
        raise ValueError("Duplicate ID")
    for r in rows:
        feature = geo[r["_id"]]
        if feature["geometry"] != r["location"] or feature["properties"]["bortleEstimate"] != r["bortleEstimate"]:
            raise ValueError(f"Formats disagree at {r['_id']}")
        if not 1 <= r["bortleEstimate"] <= 9 or not r["skyglowRatio"] >= 0:
            raise ValueError(f"Invalid skyglow at {r['_id']}")
        for name in ("cell", "overnightParking"):
            if r[name]["status"] != "unknown" and not r[name].get("source"):
                raise ValueError(f"Missing source at {r['_id']}")
    if manifest.get("schemaVersion", 1) >= 3:
        counts = Counter()
        for r in rows:
            if r["kind"] != "campground":
                continue
            photos = [p for p in r.get("photos", []) if p.get("kind") == "operator_photo"]
            if not photos:
                counts["aerial"] += 1
                continue
            p = photos[0]
            if not p["url"].startswith("https://"):
                raise ValueError(f"Invalid preview URL at {r['_id']}")
            if p.get("provider") == "RIDB":
                if not p["url"].startswith("https://cdn.recreation.gov/") or p.get("entityType") not in ("facility", "campsite"):
                    raise ValueError(f"Invalid RIDB preview at {r['_id']}")
                counts["ridbFacility" if p["entityType"] == "facility" else "ridbCampsite"] += 1
            else:
                counts["nps"] += 1
        if any(counts[k] != manifest["campgroundPhotos"][k] for k in ("nps", "ridbFacility", "ridbCampsite", "aerial")):
            raise ValueError("Campground photo counts differ")
        print(f"Campground previews: {dict(counts)}")
    for name, field in (("parkingByStatus", "overnightParking"), ("cellByStatus", "cell")):
        if dict(Counter(r[field]["status"] for r in rows)) != manifest[name]:
            raise ValueError(f"{field} counts disagree")
    if manifest.get("schemaVersion", 1) >= 2:
        check_mobile(rows, geo, manifest["cellEvidence"])
    print(f"Verified {len(rows):,} IDs and geometries across all 50 states, plus all file hashes.")


if __name__ == "__main__":
    check(Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parents[1]/"data")
