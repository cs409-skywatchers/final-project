# SkyWindow observing map

Search 6,393 observing spots across all 50 states by city or GPS, darkness, parking, and cell service.

## Cell service

Filter by carrier for predicted outdoor 4G LTE or 5G, by nearby measurements for a mobile test in the spot’s map tile, or by park-reported service. Filters combine. Each pin shows all three sources, including conflicting reports. An empty match means the source has no matching evidence.

Carrier records come from [FCC filings via Esri Living Atlas](https://www.arcgis.com/home/item.html?id=dd4bdbfa87df4910a08ee727e5e36614), matched by resolution-9 H3 hexagon. Test counts come from the latest four published quarters of [Speedtest by Ookla](https://registry.opendata.aws/speedtest-global-performance/), matched by zoom-16 tile. These derived counts use [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). Tests can be elsewhere in the same tile and do not identify a carrier. Source dates and counts are in `data/manifest.json`.

## Run locally

From the repository root, run `python3 -m http.server 8000 --directory skywindow-map` and open [localhost:8000](http://localhost:8000). The bundled data works without an API key. To verify the snapshot, run `python3 skywindow-map/skywindow_data/check.py skywindow-map/data`.

## Data and refresh

Locations come from [Campsite Atlas / Recreation.gov](https://github.com/kirkwood-justin/campsite-atlas-data), [NPS campgrounds and parking lots](https://www.nps.gov/subjects/developer/api-documentation.htm), and [Wikipedia contributors](https://en.wikipedia.org/wiki/Wikipedia:Reusing_Wikipedia_content). Bortle estimates use [David Lorenz’s VIIRS atlas](https://djlorenz.github.io/astronomy/lp/) and the [ClearDarkSky scale](https://server1.cleardarksky.com/lp/2FrkRvrILlp.html). [NASA Black Marble](https://ladsweb.modaps.eosdis.nasa.gov/missions-and-measurements/products/VJ146A1) supplies daily night lights. City references use [GeoNames via Joelacus (CC BY 4.0)](https://github.com/joelacus/world-cities), and [Open-Meteo](https://open-meteo.com/en/docs/geocoding-api) handles city searches.

After merging the workflow into the default branch, set the Actions secret `NPS_API_KEY` and run **Refresh SkyWindow US data**. It publishes daily at 19:37 UTC to `skywindow-data`. For a private repo, serve that branch’s `data/` through the backend and pass its URL to the map as `?data=/api/map-data/`.

## Frontend handoff

Embed `index.html` in a same-origin iframe. Selecting a pin sends `skywindow:spot-selected` with its stable `id`. Add `?pick=1` to receive `skywindow:location-picked` with `[longitude, latitude]`.

### Daily refresh and database sync

Apply Supabase migration 005 and configure repository Actions secrets `NPS_API_KEY`, `SUPABASE_URL`, and `SUPABASE_SERVICE_ROLE_KEY`. After the workflow reaches the default branch, run **Refresh SkyWindow US data** once. Check both the published `skywindow-data/data/manifest.json` and the final Supabase sync step. Each sync reads the exact validated snapshot and upserts the source rows in one transaction. Existing spot IDs and attached reviews/photos are preserved. Production Browse must use the live API to see database updates. Mock mode uses the catalogue packaged at client build time.

For a local check, run `node server/scripts/import-catalogue.js --dry-run`. Set `CATALOGUE_FILE` to use a different snapshot. Kemil Beach is the positive example for overnight observing access. Its permission is limited to active night-sky viewing. The cell-service switch requires a positive site report. The additional controls match FCC outdoor carrier predictions and nearby Ookla mobile tests independently.
