"""Verify named observing lots against published park policies and source coordinates."""
import re
from urllib.parse import urljoin, urlsplit
from lxml import html

from sources import get

# Source pages are configuration. The lot name, hours, coordinates and evidence
# must still match on each refresh. No site is granted access from this list.
GUIDES = {"indu": ("https://www.nps.gov/indu/stargazing.htm",
                   "https://www.nps.gov/indu/planyourvisit/kemil-beach.htm")}


def official_media(items):
    photos = []
    for item in items or []:
        url = item.get("url", "")
        if urlsplit(url).scheme != "https" or urlsplit(url).hostname not in ("www.nps.gov", "nps.gov", "home.nps.gov"):
            continue
        photos.append({"url":url, "caption":item.get("caption") or item.get("altText") or item.get("title") or "",
                       "credit":item.get("credit") or "", "kind":"operator_photo"})
    return photos[:4]


def guide_photos(tree, source, name, kind):
    out = []
    for figure in tree.xpath("//figure[.//img]"):
        image = figure.xpath(".//img")[0]
        alt = image.get("alt", "")
        cap = " ".join(figure.xpath("string(figcaption)").split())
        if name.lower() not in (alt+" "+cap).lower():
            continue
        url = urljoin(source, image.get("src", ""))
        if urlsplit(url).hostname != "www.nps.gov":
            continue
        out.append({"url":url, "caption":alt, "credit":cap, "kind":kind, "source":source})
    return out[:1]


def observe_access(docs, captured=None):
    from urllib.error import URLError
    errors = []
    for code, (guide, detail) in GUIDES.items():
        try:
            raw = get(guide, attempts=2) if captured is None else captured[guide]
            tree = html.fromstring(raw)
        except (URLError, TimeoutError, KeyError, ValueError) as exc:
            errors.append({"source":guide, "reason":str(exc)})
            continue
        policy = " ".join(tree.text_content().split())
        for d in docs:
            if d.get("kind") != "parking_lot" or code not in d.get("parkCodes", []):
                continue
            name = re.escape(d["name"])
            named = re.search(name+r" and parking lot is open 24 hours a day to allow for experiencing night",policy,re.I)
            if not named or not d["overnightParking"].get("standardHours24h") or d["overnightParking"]["status"] == "operator_restriction":
                continue
            d["observingAccess"] = {"status":"operator_24h_observing","source":guide,
                                    "scope":"Visitors actively observing the night sky. Parking-lot camping is prohibited."}
            images = guide_photos(tree,guide,d["name"],"night_reference")
            try:
                page = get(detail, attempts=2) if captured is None else captured[detail]
                images = guide_photos(html.fromstring(page),detail,d["name"],"location_reference")+images
            except (URLError, TimeoutError, KeyError, ValueError) as exc:
                errors.append({"source":detail, "reason":str(exc)})
            d["photos"] = images+d.get("photos", [])
    return errors
