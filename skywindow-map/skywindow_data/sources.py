"""Live data adapters. Only the US state codes and source schemas are configuration."""
import datetime as dt
import json
import os
import re
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET

STATES = set("AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY".split())
CAMP_REPO = "kirkwood-justin/campsite-atlas-data"
CITY_REPO = "joelacus/world-cities"
ATLAS = "https://djlorenz.github.io/astronomy"
GIBS = "https://gibs.earthdata.nasa.gov"
NASA_LAYER = "VIIRS_NOAA20_DayNightBand_At_Sensor_Radiance"
WIKI = "https://en.wikipedia.org/w/api.php"
NPS = "https://developer.nps.gov/api/v1"
PARK_TITLE = re.compile(r"(?:State Park(?: \([^)]+\))?|State Campground)$", re.I)


def get(url, headers=None, attempts=4):
    headers = {"User-Agent": "SkyWindow-CS409/1.0 (educational stargazing catalogue; source sync)", **(headers or {})}
    for attempt in range(attempts):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=90) as response:
                return response.read()
        except urllib.error.HTTPError as exc:
            if exc.code not in (429, 500, 502, 503, 504) or attempt + 1 == attempts:
                raise
            wait = exc.headers.get("Retry-After", "")
            time.sleep(min(60, int(wait)) if wait.isdigit() else 2 ** (attempt + 1))
        except (urllib.error.URLError, TimeoutError):
            if attempt + 1 == attempts:
                raise
            time.sleep(2 ** (attempt + 1))


def revision(repo):
    token = os.environ.get("GITHUB_TOKEN")
    headers = {"Authorization": f"Bearer {token}"} if token else {}
    url = f"https://api.github.com/repos/{repo}/commits/HEAD"
    try:
        result = get(url, headers)
    except urllib.error.HTTPError as exc:
        if not token or exc.code not in (403, 404):
            raise
        result = get(url)
    rev = json.loads(result)["sha"]
    if not re.fullmatch(r"[0-9a-f]{40}", rev):
        raise ValueError("Invalid upstream commit")
    return rev


def raw(repo, rev, path):
    return get(f"https://raw.githubusercontent.com/{repo}/{rev}/{path}").decode("utf-8-sig")


def wiki_parks():
    rows = []
    for state, full_name in [("CT", "Connecticut"), ("DE", "Delaware"), ("HI", "Hawaii"),
                             ("MA", "Massachusetts"), ("RI", "Rhode Island")]:
        params = dict(action="query", generator="categorymembers", gcmtitle=f"Category:State parks of {full_name}",
                      gcmnamespace=0, gcmlimit=500, prop="coordinates", coprimary="primary", colimit="max",
                      format="json", formatversion=2, maxlag=5)
        found = {}
        while True:
            response = json.loads(get(WIKI + "?" + urllib.parse.urlencode(params)))
            if "error" in response:
                raise RuntimeError(f"MediaWiki: {response['error']}")
            for page in response.get("query", {}).get("pages", []):
                coords = page.get("coordinates") or []
                if coords and PARK_TITLE.search(page["title"]):
                    p = coords[0]
                    found[page["pageid"]] = dict(title=page["title"], state=state, lat=p["lat"], lon=p["lon"])
            if "continue" not in response:
                break
            params.update(response["continue"])
        if not found:
            raise ValueError(f"MediaWiki returned no park coordinates for {state}")
        rows.extend(found.values())
    return rows


def nps_pages(endpoint, key):
    start, page_size, small_until = 0, 50, 0
    rows = []
    expected = None
    while expected is None or start < expected:
        url = f"{NPS}/{endpoint}?start={start}&limit={page_size}"
        try:
            page = json.loads(get(url, {"X-Api-Key": key}, attempts=2))
        except (urllib.error.URLError, TimeoutError) as exc:
            if isinstance(exc, urllib.error.HTTPError) and exc.code not in (500, 502, 503, 504):
                raise
            if page_size <= 10:
                raise
            small_until, page_size = start + page_size, 10
            continue
        total = int(page["total"])
        if (expected is not None and total != expected) or int(page.get("start", start)) != start:
            raise ValueError(f"NPS {endpoint} pagination changed during fetch")
        expected = total
        batch = page["data"]
        if not batch or len(batch) > page_size:
            raise ValueError(f"Incomplete NPS {endpoint} page at {start}")
        rows.extend(batch)
        start += len(batch)
        if start >= small_until:
            page_size = 50
    if len(rows) != expected or not rows or len({r["id"] for r in rows}) != len(rows):
        raise ValueError(f"Incomplete or duplicated NPS {endpoint} response")
    return rows


def layers(year, nasa_date=None):
    wmts = f"{GIBS}/wmts/epsg3857/best/1.0.0/WMTSCapabilities.xml"
    wms = f"{GIBS}/wms/epsg3857/best/wms.cgi"
    return {
        "cloudForecast": {
            "source": "Open-Meteo", "units": "percent cloud cover", "cadence": "hourly forecast, requested per point",
            "url": "https://api.open-meteo.com/v1/forecast?latitude={lat}&longitude={lon}&hourly=cloud_cover,is_day&timezone=auto&forecast_days=3",
            "timeZone": "Site-local time, as returned by the API", "documentation": "https://open-meteo.com/en/docs"
        },
        "nighttimeSatellite": {
            "source": "NASA GIBS / NOAA-20 VIIRS Black Marble (VJ146A1)",
            "measurement": "Daily top-of-atmosphere nighttime radiance, satellite view",
            "cadence": "daily", "providerDefaultDate": nasa_date, "layer": NASA_LAYER,
            "capabilities": wmts,
            "wmsGetMap": f"{wms}?SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap&LAYERS={NASA_LAYER}&STYLES=&SRS=EPSG:3857&FORMAT=image/png&TRANSPARENT=TRUE&WIDTH=256&HEIGHT=256&BBOX={{bbox-epsg-3857}}",
            "timeParameter": "Omit TIME for the provider default, or append &TIME=YYYY-MM-DD."
        },
        "modeledZenithSkyglow": {
            "source": "David Lorenz, Light Pollution Atlas, derived from EOG annual VIIRS composites",
            "year": year, "cadence": "atlas releases", "metric": "artificial / natural zenith brightness",
            "tiles": f"{ATLAS}/image_tiles/tiles{year}/tile_{{z}}_{{x}}_{{y}}.png",
            "leafletOptions": {"tileSize": 1024, "zoomOffset": -2, "minZoom": 2, "maxNativeZoom": 8},
            "latitudeBounds": [-65, 75], "attributionUrl": f"{ATLAS}/lp/"
        }
    }


def nasa_default_date():
    url = layers(0)["nighttimeSatellite"]["capabilities"]
    ns = {"w": "http://www.opengis.net/wmts/1.0", "o": "http://www.opengis.net/ows/1.1"}
    for layer in ET.fromstring(get(url)).findall(".//w:Layer", ns):
        if layer.findtext("o:Identifier", namespaces=ns) == NASA_LAYER:
            for dimension in layer.findall("w:Dimension", ns):
                if (dimension.findtext("o:Identifier", namespaces=ns) or "").lower() == "time":
                    value = dimension.findtext("w:Default", namespaces=ns)
                    return dt.date.fromisoformat(value[:10]).isoformat()
    raise ValueError("NASA WMTS catalogue did not advertise a default date for the expected layer")
