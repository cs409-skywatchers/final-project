"""Attach a report only to the specific place it describes."""
from collections import defaultdict
from html import unescape
import re
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode, urlparse

from sources import NPS, STATES, get
from night_access import official_media
from states import eligible_state


def norm(text):
    return " ".join(re.findall(r"\w+", text.casefold()))


def cell_status(raw):
    value = norm(raw)
    if value == "yes" or value in {"yes year round", "yes yearround"}:
        return "reported_yes"
    if value.startswith("yes "):
        return "reported_conditional"
    if value == "no":
        return "reported_no"
    if "limited" in value or "spotty" in value or "unreliable" in value:
        return "reported_limited"
    return "unknown"


def public_cell_pages(rows, cached=None):
    pages = defaultdict(list)
    for row in rows:
        url = row["nps_url"]
        parsed = urlparse(url)
        if parsed.scheme == "https" and parsed.hostname in {"www.nps.gov", "home.nps.gov"}:
            pages[url].append(row)
    results, failures, seen = {}, [], 0
    for url, members in sorted(pages.items()):
        if len(members) < 2:
            continue
        if cached is None:
            try:
                body = get(url, attempts=2).decode("utf-8", errors="replace")
            except (HTTPError, URLError, TimeoutError) as exc:
                failures.append({"url": url, "reason": str(exc)})
                continue
        else:
            if url not in cached:
                continue
            body = cached[url]
        seen += 1
        plain = " ".join(unescape(re.sub(r"<[^>]+>", " ", body)).split())
        for row in members:
            name = re.sub(r"\s+campground$", "", row["name"], flags=re.I).strip()
            # Require an explicit statement about this named place on the operator page.
            pattern = (r"\bcell(?:ular| phone)? (?:service|reception) is "
                       r"(?:not (?:necessarily )?reliable|unreliable|limited|spotty) at "
                       + re.escape(name) + r"\b")
            if re.search(pattern, plain, re.I):
                results[row["facility_id"]] = dict(status="reported_limited", source=url)
    return results, {"pagesRead": seen, "unavailable": failures}


def nps_cell(camps, spots):
    numeric = {s["_id"].split(":", 1)[1]:s for s in spots if s["_id"].startswith("atlas:")}
    by_name = defaultdict(list)
    for s in numeric.values():
        if s.get("agency") == "NPS":
            by_name[norm(s["name"])].append(s)
    matches = defaultdict(list)
    for c in camps:
        amenities = c.get("amenities") or {}
        raw = amenities.get("cellPhoneReception") or ""
        status = cell_status(raw)
        note = (c.get("accessibility") or {}).get("cellPhoneInfo") or ""
        if status != "reported_no" and re.search(
                r"\b(?:limited|intermittent|unreliable|spotty|patchy|weak|poor|varies|not reliable)\b", note, re.I):
            status = "reported_limited"
        elif status == "reported_yes" and re.search(r"\b(?:no (?:cell|service|coverage)|only|depending|dependent on|carrier dependent)\b", note, re.I):
            status = "reported_conditional"
        ids = set(re.findall(r"recreation\.gov/camping/campgrounds/(\d+)\b", c.get("reservationUrl") or "", re.I))
        site = numeric.get(next(iter(ids))) if len(ids) == 1 else None
        if site is None:
            try:
                lat, lon = float(c["latitude"]), float(c["longitude"])
            except (KeyError, TypeError, ValueError):
                continue
            candidates = [s for s in by_name[norm(c["name"])] if
                          abs(s["location"]["coordinates"][0]-lon) < 0.003 and
                          abs(s["location"]["coordinates"][1]-lat) < 0.003]
            site = candidates[0] if len(candidates) == 1 else None
        if site is None and len(ids) <= 1 and not by_name[norm(c["name"])]:
            states = {a.get("stateCode") for a in (c.get("addresses") or [])
                      if a.get("type") == "Physical" and a.get("countryCode", "US") in ("", "US")}
            if len(states) == 1 and states <= STATES and -180 <= lon <= 180 and 18 <= lat <= 72:
                site = dict(_id=f"nps-camp:{c['id']}", kind="campground", name=c["name"], state=states.pop(),
                            agency="NPS", location=dict(type="Point",coordinates=[lon,lat]),
                            source=c.get("url") or f"{NPS}/campgrounds?"+urlencode({"parkCode":c["parkCode"]}),
                            operatorPage=c.get("url") or None, overnightParking={"status":"unknown"}, cell={"status":"unknown"})
                spots.append(site)
        if site:
            site["photos"] = official_media(c.get("images"))
            site["fees"] = c.get("fees") or []
            if status == "unknown":
                continue
            matches[site["_id"]].append(dict(status=status, operatorValue=raw, operatorNote=note or None,
                source=f"{NPS}/campgrounds?" + urlencode({"parkCode": c["parkCode"]}),
                sourceRecordId=c["id"], operatorPage=c.get("url") or None,
                lastIndexedDate=c.get("lastIndexedDate") or None))
    for s in spots:
        reports = matches.get(s["_id"], [])
        if len(reports) == 1:
            report = reports[0]
            if s["cell"]["status"] == "reported_limited" and report["status"] == "reported_yes":
                report = {**report, "status": "reported_limited", "additionalSource": s["cell"]["source"]}
            s["cell"] = report


DAYS = "monday tuesday wednesday thursday friday saturday sunday".split()


def parking_policy(lot):
    desc = " ".join((lot.get("description") or "").split())
    fees = lot.get("fees") or []
    paragraphs = [desc, *(f.get("description") or "" for f in fees)]
    hours = lot.get("operatingHours") or []
    text = " ".join([*paragraphs, *(h.get("description") or "" for h in hours)]).lower()
    codes = ",".join(sorted({p["parkCode"] for p in lot.get("relatedParks", []) if p.get("parkCode")}))
    source = f"{NPS}/parkinglots?" + urlencode({"parkCode": codes})
    result = dict(status="unknown", source=source, sourceRecordId=lot["id"])
    always = len(hours) == 1 and not hours[0].get("exceptions") and all(
        (hours[0].get("standardHours", {}).get(day) or "").strip().lower() in {"all day", "24 hours", "open 24 hours"}
        for day in DAYS)
    result["standardHours24h"] = always if hours else None
    forbid = (r"\bno overnight parking\b|\bovernight parking(?: or camping)? (?:is )?"
              r"(?:not (?:allowed|permitted)|prohibited)\b|"
              r"\b(?:cars|vehicles) (?:cannot|may not) be (?:left|parked)[^.]{0,60}overnight\b")
    if re.search(forbid, text):
        result["status"] = "operator_restriction"
        return result
    if re.search(r"\bovernight parking (?:is )?(?:only |allowed only |permitted only )", text):
        result["status"] = "operator_restriction"
        return result
    # A 24/7 schedule, by itself, says nothing about leaving a vehicle overnight.
    simple_allow = re.search(r"(?:^|[.!?]\s+)overnight parking is (?:allowed|permitted)\.(?:\s|$)",
                             desc.lower().rstrip(".") + ".")
    note = " ".join([text, str(lot.get("liveStatus") or "")]).lower()
    if simple_allow and always and not re.search(
            r"\b(?:closure|closed|closings|seasonal|permits?|reservations?|except|only|restricted|prohibited|required|unless|however)\b", note):
        result["status"] = "operator_allowed_24h"
    return result


def parking_spots(lots):
    rows = []
    for lot in lots:
        states = {s.strip() for p in lot.get("relatedParks", []) for s in p["states"].split(",") if s.strip()}
        try:
            lon, lat = float(lot["longitude"]), float(lot["latitude"])
        except (ValueError, TypeError, KeyError):
            continue
        if not (-180 <= lon <= 180 and 18 <= lat <= 72) or lon == 0:
            continue
        state = eligible_state(states & STATES, lon, lat)
        if not state:
            continue
        policy = parking_policy(lot)
        rows.append(dict(_id=f"nps-lot:{lot['id']}", name=lot["name"], state=state, kind="parking_lot",
                         agency="NPS", location=dict(type="Point", coordinates=[lon, lat]), source=policy["source"],
                         cell={"status":"unknown"}, overnightParking=policy, operatorPage=next(
                             (p["url"] for p in lot["relatedParks"] if p.get("url")), None),
                         operatorNotes=lot.get("description") or None, operatingHours=lot.get("operatingHours") or [],
                         parkCodes=[p["parkCode"] for p in lot["relatedParks"] if p.get("parkCode")],
                         photos=official_media(lot.get("images")),
                         parkingCapacity=(lot.get("accessibility") or {}).get("totalSpaces"),
                         fees=lot.get("fees") or []))
    return rows
